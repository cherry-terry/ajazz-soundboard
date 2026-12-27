// sbhelper.exe: audio helper for the Soundboard plugin (Stream Dock).
// Microphone + sounds -> virtual cable (what others hear); sounds -> headphones (what you hear).
// Talks to the plugin in lines over stdin/stdout, exits when stdin closes.
//
//   in:  "mic auto|<device name>"       microphone (auto = Windows default, never the virtual cable itself)
//        "cable auto|<device name>"     where the mix goes (auto = VB-CABLE)
//        "ears auto|<device name>"      headphones
//        "vol <0-100>"  "mon <0-100>"   volume of the sounds for others / for you
//        "duck <0-100>"                 level of a sound while you talk, 100 = off
//        "hear <1|0>"                   play sounds in the headphones too
//        "load <path>"                  decode a file ahead of time
//        "play <id> <all|me> <gain %> <path>"   id: any word, returned in replies
//        "stop"  "state"  "stats"
//   out: {"type":"state","mic":{"name","ok"},"cable":{..},"ears":{..},"capture":[..],"playback":[..]}
//        {"type":"play","id","len","all":true|false}  {"type":"end","id"}  {"type":"error","id","code"}
//        {"type":"loaded","path","len"}  {"type":"stats","dry":0,...}
//
// Build with Zig (pip install ziglang):
//   python -m ziglang c++ -target x86_64-windows-gnu -O2 -std=c++17 sbhelper.cpp -o sbhelper.exe -s
#define MINIAUDIO_IMPLEMENTATION
#define MA_NO_ENCODING
#define MA_NO_GENERATION
#define MA_NO_ENGINE
#define MA_NO_NODE_GRAPH
#define MA_NO_RESOURCE_MANAGER
#include "miniaudio.h"
#include "mixcore.h"

#include <atomic>
#include <chrono>
#include <condition_variable>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <deque>
#include <filesystem>
#include <iostream>
#include <map>
#include <mutex>
#include <thread>

using sb::ClipPtr;
typedef std::chrono::steady_clock Clock;
static const int MAX_SECONDS = 120;

// ---------- output ----------
static std::string jstr(const std::string &s) {
    std::string o = "\"";
    for (unsigned char c : s) {
        if (c == '"' || c == '\\') { o += '\\'; o += (char)c; }
        else if (c < 0x20) { char b[8]; snprintf(b, sizeof b, "\\u%04x", c); o += b; }
        else o += (char)c;
    }
    return o + "\"";
}
static void say(const std::string &line) { fputs((line + "\n").c_str(), stdout); fflush(stdout); }
static std::string num(double v) { char b[32]; snprintf(b, sizeof b, "%.3f", v); return b; }

// ---------- commands from the plugin ----------
static std::mutex g_cmdLock;
static std::condition_variable g_cmdReady;
static std::deque<std::string> g_cmds;
static bool g_quit = false;

static void readCommands() {
    std::string line;
    while (std::getline(std::cin, line)) {
        if (!line.empty() && line.back() == '\r') line.pop_back();
        std::lock_guard<std::mutex> l(g_cmdLock);
        g_cmds.push_back(line);
        g_cmdReady.notify_one();
    }
    std::lock_guard<std::mutex> l(g_cmdLock);
    g_quit = true;
    g_cmdReady.notify_one();
}

// ---------- audio ----------
// The three callbacks and the main loop share this; every holder keeps the lock for microseconds.
static std::mutex g_audio;
static sb::Mixer g_mix, g_ear;
static sb::Bridge g_bridge;

static void onMic(ma_device *, void *, const void *in, ma_uint32 n) {
    std::lock_guard<std::mutex> l(g_audio);
    g_bridge.write((const float *)in, (int)n);
}
static void onCable(ma_device *, void *out, const void *, ma_uint32 n) {
    static float voice[512];
    float *o = (float *)out;
    std::lock_guard<std::mutex> l(g_audio);
    while (n) {
        const int k = (int)std::min<ma_uint32>(n, 512);
        g_bridge.read(voice, k);
        g_mix.process(voice, o, k);
        o += k; n -= k;
    }
}
static void onEars(ma_device *, void *out, const void *, ma_uint32 n) {
    std::lock_guard<std::mutex> l(g_audio);
    g_ear.process(nullptr, (float *)out, (int)n);
}

static ma_context g_ctx;
struct DeviceInfo { std::string name; ma_device_id id; bool def; };
static std::vector<DeviceInfo> g_capture, g_playback;

static bool has(const std::string &s, const char *part) { return s.find(part) != std::string::npos; }
static bool isVirtual(const std::string &n) { return has(n, "VB-Audio") || n.rfind("CABLE", 0) == 0; }

static const DeviceInfo *byName(const std::vector<DeviceInfo> &v, const std::string &n) {
    for (const DeviceInfo &d : v) if (d.name == n) return &d;
    return nullptr;
}
// The Windows default, unless that is a virtual cable (VB-CABLE likes to make itself the default).
static const DeviceInfo *realDefault(const std::vector<DeviceInfo> &v) {
    for (const DeviceInfo &d : v) if (d.def && !isVirtual(d.name)) return &d;
    for (const DeviceInfo &d : v) if (!isVirtual(d.name)) return &d;
    return nullptr;
}
static const DeviceInfo *findCable() {
    for (const DeviceInfo &d : g_playback) if (d.name.rfind("CABLE Input", 0) == 0) return &d;
    for (const DeviceInfo &d : g_playback) if (has(d.name, "VB-Audio Virtual Cable") && !has(d.name, "16")) return &d;
    return nullptr;
}

// One open device that is reopened when it stops, disappears or another one is chosen.
struct Line {
    const char *key; ma_device_type type; ma_device_data_proc proc;
    std::string want = "auto", name;
    ma_device dev; bool open = false;
    Clock::time_point retry = Clock::time_point();

    Line(const char *k, ma_device_type t, ma_device_data_proc p) : key(k), type(t), proc(p) {}
    bool running() { return open && ma_device_get_state(&dev) == ma_device_state_started; }
    void close() { if (open) { ma_device_uninit(&dev); open = false; } }
    bool idle() { return type == ma_device_type_capture && cableMissing(); } // no cable, nobody to talk to: leave the microphone alone
    static bool cableMissing();
    const DeviceInfo *choose() {
        if (type == ma_device_type_capture) {
            if (want == "auto" || want.rfind("CABLE Output", 0) == 0) return realDefault(g_capture); // never record our own mix
            return byName(g_capture, want);
        }
        const bool cable = !strcmp(key, "cable");
        if (want != "auto") if (const DeviceInfo *d = byName(g_playback, want)) return d;
        if (cable) return want == "auto" ? findCable() : nullptr;
        return realDefault(g_playback);
    }
    // Returns true when something changed.
    bool update() {
        const DeviceInfo *d = choose();
        const std::string next = d ? d->name : "";
        if (d && idle()) { const bool changed = open || next != name; close(); name = next; return changed; }
        if (next == name && (!d || running())) return false;
        if (next == name && open == false && Clock::now() < retry) return false;
        close();
        name = next;
        if (!d) return true;
        ma_device_config c = ma_device_config_init(type);
        ma_device_id id = d->id;
        c.sampleRate = sb::RATE;
        c.periodSizeInMilliseconds = 10;
        c.dataCallback = proc;
        c.playback.format = c.capture.format = ma_format_f32;
        c.playback.channels = c.capture.channels = 1;
        c.playback.pDeviceID = c.capture.pDeviceID = &id;
        if (type == ma_device_type_capture) { std::lock_guard<std::mutex> l(g_audio); g_bridge.reset(); }
        retry = Clock::now() + std::chrono::seconds(3);
        if (ma_device_init(&g_ctx, &c, &dev) != MA_SUCCESS) return true;
        open = true;
        if (ma_device_start(&dev) != MA_SUCCESS) close();
        return true;
    }
    std::string json() { return "{\"name\":" + jstr(name.empty() && want != "auto" ? want : name) + ",\"ok\":" + (running() || (idle() && !name.empty()) ? "true" : "false") + "}"; }
};
static Line g_mic("mic", ma_device_type_capture, onMic);
static Line g_cable("cable", ma_device_type_playback, onCable);
bool Line::cableMissing() { return !g_cable.running(); }
static Line g_ears("ears", ma_device_type_playback, onEars);

static void scan() {
    ma_device_info *p, *c; ma_uint32 np, nc;
    if (ma_context_get_devices(&g_ctx, &p, &np, &c, &nc) != MA_SUCCESS) return;
    auto copy = [](std::vector<DeviceInfo> &to, ma_device_info *from, ma_uint32 n) {
        to.clear();
        for (ma_uint32 i = 0; i < n; i++) to.push_back({from[i].name, from[i].id, from[i].isDefault != 0});
    };
    copy(g_playback, p, np); copy(g_capture, c, nc);
}
static std::string names(const std::vector<DeviceInfo> &v) {
    std::string o = "[";
    for (const DeviceInfo &d : v) o += (o.size() > 1 ? "," : "") + jstr(d.name);
    return o + "]";
}
static void sendState(bool force) {
    static std::string last;
    const std::string s = "{\"type\":\"state\",\"mic\":" + g_mic.json() + ",\"cable\":" + g_cable.json() + ",\"ears\":" + g_ears.json() +
        ",\"capture\":" + names(g_capture) + ",\"playback\":" + names(g_playback) + "}";
    if (force || s != last) say(s);
    last = s;
}

// ---------- files ----------
struct Cached { ClipPtr clip; std::filesystem::file_time_type time; };
static std::map<std::string, Cached> g_clips;

static ClipPtr loadClip(const std::string &path, std::string &error) {
    std::error_code ec;
    const std::filesystem::path file = std::filesystem::u8path(path);
    const auto time = std::filesystem::last_write_time(file, ec);
    if (ec) { error = "missing"; return nullptr; }
    auto it = g_clips.find(path);
    if (it != g_clips.end() && it->second.time == time) return it->second.clip;
    ma_decoder_config c = ma_decoder_config_init(ma_format_f32, 1, sb::RATE);
    ma_decoder dec;
#ifdef _WIN32
    const ma_result r = ma_decoder_init_file_w(file.c_str(), &c, &dec);
#else
    const ma_result r = ma_decoder_init_file(file.c_str(), &c, &dec);
#endif
    if (r != MA_SUCCESS) { error = "format"; return nullptr; }
    ClipPtr clip = std::make_shared<sb::Clip>();
    std::vector<float> part(sb::RATE);
    while (clip->s.size() < (size_t)MAX_SECONDS * sb::RATE) {
        ma_uint64 got = 0;
        ma_decoder_read_pcm_frames(&dec, part.data(), part.size(), &got);
        if (!got) break;
        clip->s.insert(clip->s.end(), part.begin(), part.begin() + got);
    }
    ma_decoder_uninit(&dec);
    if (clip->s.empty()) { error = "format"; return nullptr; }
    clip->normalize();
    if (g_clips.size() > 100) g_clips.clear(); // playing clips stay alive through their own pointer
    g_clips[path] = {clip, time};
    return clip;
}

// ---------- main ----------
static uint32_t g_seq = 0;
static std::string g_nowId;

static void play(const std::string &id, bool all, float gain, const std::string &path) {
    std::string error;
    ClipPtr clip = loadClip(path, error);
    if (!clip) { say("{\"type\":\"error\",\"id\":" + jstr(id) + ",\"code\":" + jstr(error) + "}"); return; }
    extern bool g_hear;
    const bool toAll = all && g_cable.running(), toMe = (!all || g_hear || !toAll) && g_ears.running();
    if (!toAll && !toMe) { say("{\"type\":\"error\",\"id\":" + jstr(id) + ",\"code\":\"output\"}"); return; }
    {
        std::lock_guard<std::mutex> l(g_audio);
        g_mix.stop(); g_ear.stop();
        g_seq++;
        if (toAll) g_mix.start(clip, gain, g_seq);
        if (toMe) g_ear.start(clip, gain, g_seq);
    }
    g_nowId = id;
    say("{\"type\":\"play\",\"id\":" + jstr(id) + ",\"len\":" + num((double)clip->s.size() / sb::RATE) + ",\"all\":" + (toAll ? "true" : "false") + "}");
}
bool g_hear = true;

static void command(const std::string &line) {
    const size_t sp = line.find(' ');
    const std::string cmd = line.substr(0, sp), arg = sp == std::string::npos ? "" : line.substr(sp + 1);
    const float pct = std::max(0.f, std::min(100.f, (float)atof(arg.c_str()))) / 100;
    for (Line *l : {&g_mic, &g_cable, &g_ears}) if (cmd == l->key) { l->want = arg.empty() ? "auto" : arg; l->retry = Clock::time_point(); l->update(); sendState(false); return; }
    if (cmd == "vol") { std::lock_guard<std::mutex> l(g_audio); g_mix.setVolume(pct); }
    else if (cmd == "mon") { std::lock_guard<std::mutex> l(g_audio); g_ear.setVolume(pct); }
    else if (cmd == "duck") { std::lock_guard<std::mutex> l(g_audio); g_mix.opt.duck = pct; }
    else if (cmd == "hear") g_hear = arg == "1";
    else if (cmd == "stop") { std::lock_guard<std::mutex> l(g_audio); g_mix.stop(); g_ear.stop(); }
    else if (cmd == "state") sendState(true);
    else if (cmd == "stats") {
        std::lock_guard<std::mutex> l(g_audio);
        say("{\"type\":\"stats\",\"dry\":" + std::to_string(g_bridge.dry) + ",\"talking\":" + (g_mix.talking() ? "true" : "false") + "}");
    }
    else if (cmd == "load") {
        std::string error;
        ClipPtr clip = loadClip(arg, error);
        if (clip) say("{\"type\":\"loaded\",\"path\":" + jstr(arg) + ",\"len\":" + num((double)clip->s.size() / sb::RATE) + "}");
        else say("{\"type\":\"error\",\"path\":" + jstr(arg) + ",\"code\":" + jstr(error) + "}");
    }
    else if (cmd == "play") {
        const size_t a = arg.find(' '), b = a == std::string::npos ? a : arg.find(' ', a + 1), c = b == std::string::npos ? b : arg.find(' ', b + 1);
        if (c == std::string::npos) return;
        const float gain = std::max(0.f, std::min(200.f, (float)atof(arg.substr(b + 1, c - b - 1).c_str()))) / 100;
        play(arg.substr(0, a), arg.substr(a + 1, b - a - 1) == "all", gain, arg.substr(c + 1));
    }
}

int main() {
    ma_context_config cc = ma_context_config_init();
    const ma_backend null = ma_backend_null; // SB_NULL=1: no real audio, for tests
    const bool test = getenv("SB_NULL") != nullptr;
    if (ma_context_init(test ? &null : nullptr, test ? 1 : 0, &cc, &g_ctx) != MA_SUCCESS) { say("{\"type\":\"error\",\"code\":\"audio\"}"); return 1; }
    g_ear.setVolume(0.5f);
    scan();
    // The plugin sends its settings first; opening devices before that would open the wrong ones.
    std::thread(readCommands).detach();
    bool started = false;
    Clock::time_point nextScan = Clock::now() + std::chrono::milliseconds(300);
    for (;;) {
        std::string line; bool got = false;
        {
            std::unique_lock<std::mutex> l(g_cmdLock);
            g_cmdReady.wait_for(l, std::chrono::milliseconds(g_nowId.empty() ? 200 : 25), [] { return g_quit || !g_cmds.empty(); });
            if (!g_cmds.empty()) { line = g_cmds.front(); g_cmds.pop_front(); got = true; }
            else if (g_quit) break;
        }
        if (got) command(line);
        if (!g_nowId.empty()) {
            uint32_t a, b;
            { std::lock_guard<std::mutex> l(g_audio); a = g_cable.running() ? g_mix.playing() : 0; b = g_ears.running() ? g_ear.playing() : 0; }
            if (a != g_seq && b != g_seq) { say("{\"type\":\"end\",\"id\":" + jstr(g_nowId) + "}"); g_nowId.clear(); }
        }
        if (Clock::now() >= nextScan) {
            nextScan = Clock::now() + std::chrono::milliseconds(1500);
            scan();
            for (Line *l : {&g_cable, &g_mic, &g_ears}) l->update();
            sendState(!started);
            started = true;
        }
    }
    for (Line *l : {&g_mic, &g_cable, &g_ears}) l->close();
    ma_context_uninit(&g_ctx);
    return 0;
}
