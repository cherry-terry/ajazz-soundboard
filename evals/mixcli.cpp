// Offline runner for the evals.
//   mix <voice.f32> <sound.f32> <out.f32> <stopAt|-1> key=value...   writes out, voice part, sound part, one after another
//   drift <ppm> <seconds>   a 440 Hz voice through the bridge between two clocks: prints {"dry","snr","delay"}
#include "../source/mixcore.h"
#include <cstdio>
#include <cstdlib>
#include <cstring>
using namespace sb;
static std::vector<float> read(const char *p) {
    FILE *f = fopen(p, "rb"); if (!f) exit(2);
    fseek(f, 0, SEEK_END); std::vector<float> v(ftell(f) / 4); rewind(f);
    if (fread(v.data(), 4, v.size(), f) != v.size()) exit(2);
    fclose(f); return v;
}
int main(int c, char **a) {
    if (c > 3 && !strcmp(a[1], "drift")) {
        const double ppm = atof(a[2]), sec = atof(a[3]), w = 2 * M_PI * 440 / RATE;
        Bridge b; std::vector<float> in(480), out(480), all;
        uint64_t t = 0; double owed = 0;
        for (int k = 0; k < sec * 100; k++) {
            for (owed += 1 + ppm / 1e6; owed >= 1; owed -= 1) { for (float &x : in) x = 0.5f * (float)std::sin(w * t++); b.write(in.data(), 480); }
            b.read(out.data(), 480); all.insert(all.end(), out.begin(), out.end());
        }
        // tone against everything else, in 100 ms windows, after the first 5 s; the worst window counts
        double worst = 200;
        for (size_t s = 5 * RATE; s + 4800 <= all.size(); s += 4800) {
            double best = 1e9, power = 0;
            for (int i = 0; i < 4800; i++) power += all[s + i] * all[s + i];
            for (double r = 0.995; r <= 1.0051; r += 0.00005) { // the reader may run up to 0.5% fast or slow
                double x = 0, y = 0;
                for (int i = 0; i < 4800; i++) { x += all[s + i] * std::cos(w * r * i); y += all[s + i] * std::sin(w * r * i); }
                best = std::min(best, power - 2 * (x * x + y * y) / 4800);
            }
            worst = std::min(worst, 10 * std::log10(power / std::max(best, 1e-12)));
        }
        printf("{\"dry\":%d,\"snr\":%.1f}\n", b.dry, worst);
        return 0;
    }
    if (c < 6) return 1;
    std::vector<float> v = read(a[2]), snd = read(a[3]);
    const long stopAt = atol(a[5]);
    Mixer m; float vol = 0.8f, norm = -20;
    for (int i = 6; i < c; i++) {
        char *eq = strchr(a[i], '='); if (!eq) return 1;
        *eq = 0; const float x = (float)atof(eq + 1);
        if (!strcmp(a[i], "volume")) vol = x;
        else if (!strcmp(a[i], "normalize")) norm = x;
        else if (!strcmp(a[i], "duck")) m.opt.duck = x;
        else if (!strcmp(a[i], "sustain")) m.opt.sustain = (int)x;
        else if (!strcmp(a[i], "threshold")) m.opt.threshold = x;
        else return 1;
    }
    ClipPtr clip = std::make_shared<Clip>(); clip->s = snd; clip->normalize(norm);
    m.setVolume(vol); m.reset(); m.start(clip, 1, 1);
    const size_t n = v.size(); std::vector<float> o(n), vo(n), so(n);
    for (size_t i = 0; i < n;) { // the block sizes of a real device, cut at Stop
        size_t k = std::min<size_t>(480, n - i);
        if (stopAt >= 0 && i < (size_t)stopAt && i + k > (size_t)stopAt) k = stopAt - i;
        if ((long)i == stopAt) m.stop();
        m.process(&v[i], &o[i], (int)k, &vo[i], &so[i]); i += k;
    }
    FILE *f = fopen(a[4], "wb");
    for (auto *p : {&o, &vo, &so}) fwrite(p->data(), 4, n, f);
    fclose(f); return 0;
}
