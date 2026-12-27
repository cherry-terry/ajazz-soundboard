// Soundboard mixer core: voice + short sounds -> one microphone signal.
// Mono float at 48 kHz, streaming, no allocation in process(). No Windows code here, so the evals run it as is.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <memory>
#include <string>
#include <vector>

namespace sb {

const int RATE = 48000;
inline float lin(float db) { return std::pow(10.f, db / 20.f); }
inline float todb(float x) { return 20.f * std::log10(std::max(x, 1e-9f)); }

// Loudness of the parts that are not silent: RMS over 50 ms blocks above -50 dBFS.
inline float loudness(const std::vector<float> &x) {
    const size_t n = RATE / 20;
    double sum = 0; size_t count = 0;
    for (size_t i = 0; i + n <= x.size(); i += n) {
        double e = 0;
        for (size_t j = i; j < i + n; j++) e += (double)x[j] * x[j];
        if (todb((float)std::sqrt(e / n)) > -50) { sum += e / n; count++; }
    }
    if (!count) { // shorter than a block, or very quiet: use the whole clip
        double e = 0; for (float s : x) e += (double)s * s;
        return x.empty() ? -120.f : todb((float)std::sqrt(e / x.size()));
    }
    return todb((float)std::sqrt(sum / count));
}

struct Clip {
    std::vector<float> s;
    float level = 1; // brings every file to the same loudness
    void normalize(float target = -20.f) {
        const float l = loudness(s);
        level = l < -90 ? 1 : lin(std::min(20.f, target - l));
    }
};
typedef std::shared_ptr<Clip> ClipPtr;

struct Options {
    float duck = 0.6f;       // level of the sound while the user talks, 1 = off
    float threshold = -40;   // dBFS, louder than this counts as speech
    int sustain = 20;        // ms over the threshold before it counts, so key clicks do not
    int hold = 400, attack = 30, release = 250; // ms
    int fade = 8;            // ms, start and stop of a sound
    float ceiling = -1;      // dBFS, peak limiter
};

class Mixer {
public:
    static const int LOOK = RATE / 200; // 5 ms limiter look-ahead: the only delay the mixer adds
    Options opt;

    Mixer() { reset(); }
    void reset() {
        for (Slot &s : slots) s = Slot();
        env = 0; above = held = 0; duckGain = 1; volNow = vol; limGain = 1; pos = 0; sum = LOOK;
        for (int i = 0; i < LOOK; i++) { dv[i] = ds[i] = 0; need[i] = 1; box[i] = 1; }
    }
    void setVolume(float v) { vol = v; }
    bool talking() const { return held > 0; }

    // A new sound fades the current one out and starts at once.
    void start(ClipPtr clip, float gain, uint32_t id) {
        stop();
        Slot *best = &slots[0];
        for (Slot &s : slots) { if (!s.clip) { best = &s; break; } if (s.fadeLeft < best->fadeLeft) best = &s; }
        *best = Slot();
        best->clip = clip; best->gain = gain * clip->level; best->id = id; best->fadeLeft = 1 << 30;
    }
    void stop() { for (Slot &s : slots) if (s.clip && s.fadeLeft > fadeLen()) s.fadeLeft = fadeLen(); }
    // Id of the sound that plays (not one that is fading out), 0 = none.
    uint32_t playing() const { for (const Slot &s : slots) if (s.clip && s.fadeLeft > fadeLen()) return s.id; return 0; }

    // mic may be null (no voice). voiceOut and soundOut, if given, receive the two parts of the output.
    void process(const float *mic, float *out, int n, float *voiceOut = nullptr, float *soundOut = nullptr) {
        const float th = lin(opt.threshold), ceil = lin(opt.ceiling);
        const float envK = std::exp(-1.f / (RATE * 0.005f)), relK = 1 - std::exp(-1.f / (RATE * 0.08f));
        const float volK = 1 - std::exp(-1.f / (RATE * 0.01f));
        const float down = coef(opt.attack), up = coef(opt.release);
        const int fade = fadeLen(), sustain = opt.sustain * RATE / 1000, hold = opt.hold * RATE / 1000;
        for (int i = 0; i < n; i++) {
            const float v = mic ? mic[i] : 0;
            env = envK * env + (1 - envK) * v * v;
            above = std::sqrt(env) > th ? std::min(above + 1, 1 << 30) : 0;
            if (above > sustain) held = hold; else if (held > 0) held--;
            const float target = held > 0 ? opt.duck : 1;
            duckGain += (target - duckGain) * (target < duckGain ? down : up);
            volNow += (vol - volNow) * volK;

            float s = 0;
            for (Slot &c : slots) {
                if (!c.clip) continue;
                const size_t len = c.clip->s.size();
                if (c.at >= len || c.fadeLeft <= 0) { done(c); continue; }
                float k = c.gain;
                if (c.at < (size_t)fade) k *= (float)c.at / fade;
                if (len - c.at < (size_t)fade) k *= (float)(len - c.at) / fade;
                if (c.fadeLeft <= fade) k *= (float)c.fadeLeft-- / fade;
                s += c.clip->s[c.at++] * k;
            }
            s *= duckGain * volNow;

            // Limiter: the smallest gain needed in the last 5 ms, eased back up, averaged over 5 ms, on the signal 5 ms ago.
            const float peak = std::fabs(v + s);
            need[pos] = peak > ceil ? ceil / peak : 1;
            float m = 1;
            if (need[pos] < 1) quiet = 0; else if (quiet < LOOK) quiet++;
            if (quiet < LOOK) m = *std::min_element(need, need + LOOK);
            limGain = std::min(m, limGain + (1 - limGain) * relK);
            sum += limGain - box[pos]; box[pos] = limGain;
            dv[pos] = v; ds[pos] = s;
            pos = pos + 1 == LOOK ? 0 : pos + 1;
            if (pos == 0) { sum = 0; for (float b : box) sum += b; } // no rounding drift
            const float g = std::min(1.0, sum / LOOK);
            const float vo = dv[pos] * g, so = ds[pos] * g;
            out[i] = std::max(-1.f, std::min(1.f, vo + so));
            if (voiceOut) voiceOut[i] = vo;
            if (soundOut) soundOut[i] = so;
        }
    }

private:
    struct Slot { ClipPtr clip; size_t at = 0; float gain = 0; int fadeLeft = 0; uint32_t id = 0; };
    Slot slots[4];
    float vol = 0.8f, volNow = 0.8f, env = 0, duckGain = 1, limGain = 1;
    int above = 0, held = 0, pos = 0, quiet = LOOK;
    double sum = LOOK;
    float dv[LOOK], ds[LOOK], need[LOOK], box[LOOK];
    int fadeLen() const { return std::max(1, opt.fade * RATE / 1000); }
    static float coef(int ms) { return 1 - std::exp(-3.f / (RATE * std::max(1, ms) / 1000.f)); }
    static void done(Slot &c) { c = Slot(); }
};

// Carries the voice from the microphone's clock to the virtual cable's clock.
// Two devices never run at exactly the same speed, so the reader speeds up or slows down by at most 0.5%.
class Bridge {
public:
    explicit Bridge(int targetMs = 15) : target(targetMs * RATE / 1000), buf(SIZE, 0.f) {}
    void reset() { head = 0; at = 0; primed = false; avg = 0; }
    void write(const float *x, int n) {
        for (int i = 0; i < n; i++) buf[head++ & (SIZE - 1)] = x[i];
        if (primed && (double)head - at > SIZE / 2) at = (double)head - goal(n); // far behind: jump ahead
    }
    void read(float *out, int n) {
        const double want = goal(n);
        double fill = (double)head - at;
        if (!primed) {
            if (fill < want + 4) { std::fill(out, out + n, 0.f); return; }
            at = (double)head - want; fill = want; avg = want; primed = true;
        }
        avg += (fill - avg) * 0.005; // slow on purpose: a quick change of speed is heard as a wobble
        const double step = 1 + std::max(-0.005, std::min(0.005, (avg - want) / want * 0.004));
        for (int i = 0; i < n; i++) {
            if ((double)head - at < 4) { // ran dry: silence until refilled
                std::fill(out + i, out + n, 0.f); primed = false; dry++; return;
            }
            const uint64_t k = (uint64_t)at; const float f = (float)(at - (double)k);
            const float a = get(k), b = get(k + 1), c = get(k + 2), d = get(k + 3);
            out[i] = b + 0.5f * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
            at += step;
        }
    }
    int dry = 0; // how many times the voice ran out
private:
    static const int SIZE = 1 << 14;
    int target;
    std::vector<float> buf;
    uint64_t head = 0; double at = 0, avg = 0; bool primed = false;
    double goal(int n) const { return target + n; }
    float get(uint64_t i) const { return buf[i & (SIZE - 1)]; }
};

} // namespace sb
