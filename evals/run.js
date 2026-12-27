// Soundboard audio evals: the shipped mixer (source/mixcore.h) against measurable goals.
// Run: g++ -O2 -std=c++17 mixcli.cpp -o mixcli && node run.js   (writes results.json)
// Signals are synthetic: a speech-like voice, five clips of different loudness, fan noise and key clicks.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');

const RATE = 48000, LOOK = 239; // samples the limiter delays everything by: 5 ms
const CLI = process.env.MIXCLI || path.join(__dirname, process.platform === 'win32' ? 'mixcli.exe' : 'mixcli');
const db = (x) => 20 * Math.log10(Math.max(x, 1e-9));
const lin = (d) => 10 ** (d / 20);
// RMS over 50 ms blocks above -50 dBFS
const loudness = (x) => {
  let sum = 0, count = 0;
  for (let i = 0; i + 2400 <= x.length; i += 2400) {
    let e = 0; for (let j = i; j < i + 2400; j++) e += x[j] * x[j];
    if (db(Math.sqrt(e / 2400)) > -50) { sum += e / 2400; count++; }
  }
  return count ? db(Math.sqrt(sum / count)) : -120;
};
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sbeval-'));
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
// Voice and sound through the real mixer; returns the mix and its two parts, without the 5 ms delay.
function mix(voice, sound, options, stopAt = -1) {
  const file = (n) => path.join(dir, n), n = voice.length;
  const padded = new Float32Array(n + LOOK); padded.set(voice);
  fs.writeFileSync(file('v'), Buffer.from(padded.buffer)); fs.writeFileSync(file('s'), Buffer.from(Float32Array.from(sound).buffer));
  execFileSync(CLI, ['mix', file('v'), file('s'), file('o'), String(stopAt), ...Object.entries(options).map(([k, v]) => `${k}=${v}`)]);
  const b = fs.readFileSync(file('o')), all = new Float32Array(b.buffer, b.byteOffset, b.length / 4), len = n + LOOK;
  const part = (k) => all.slice(k * len + LOOK, (k + 1) * len);
  return { out: part(0), voice: part(1), sound: part(2) };
}

let seed = 7;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2147483648 - 1; };
const make = (sec, f) => Float32Array.from({ length: Math.round(sec * RATE) }, (_, i) => f(i / RATE, i));
const level = (x, d) => { const k = lin(d - loudness(x)); return x.map((s) => s * k); };
const TAU = 2 * Math.PI;

// Speech-like: gliding harmonics in syllables, talking from 1.0 to 3.0 s, silent before and after.
const talks = (t) => t >= 1 && t < 3;
const voice = (d) => level(make(4, (t) => {
  if (!talks(t)) return 0;
  const f = 120 + 15 * Math.sin(TAU * 0.7 * t), e = 0.35 + 0.65 * Math.abs(Math.sin(TAU * 2.2 * (t - 1) + 0.6));
  let s = 0; for (let h = 1; h < 12; h++) s += Math.sin(TAU * f * h * t + h) / h;
  return s * e;
}), d);
const noise = (d) => level(make(4, () => rnd()), d);
const clicks = make(4, (t) => rnd() * 0.25 * Math.exp(-(t % 0.18) * 220));
const add = (a, b) => a.map((x, i) => x + b[i]);

const CLIPS = {
  applause: level(make(4, (t) => rnd() * (0.5 + 0.5 * Math.abs(Math.sin(t * 41)))), -24),
  horn: level(make(4, (t) => Math.tanh(4 * Math.sin(TAU * 466 * t))), -6),
  jingle: level(make(4, (t) => Math.sin(TAU * 660 * t) * Math.exp(-(t % 0.4) * 3)), -16),
  bass: level(make(4, (t) => Math.sin(TAU * 90 * t)), -12),
  whisper: level(make(4, (t) => rnd() * Math.abs(Math.sin(TAU * 1.5 * t))), -36),
};
const each = (f) => Object.values(CLIPS).map(f);
const rms = (x, a, b) => { let e = 0; const i0 = a * RATE, i1 = b * RATE; for (let i = i0; i < i1; i++) e += x[i] * x[i]; return db(Math.sqrt(e / (i1 - i0))); };
const peak = (x) => x.reduce((m, s) => Math.max(m, Math.abs(s)), 0);
const quiet = new Float32Array(4 * RATE);

// Each eval returns one number, the worst case over its clips. ok: does it pass?
const EVALS = [
  { id: 'voice_over_sound', name: 'Voice louder than the sound while talking', unit: 'dB', goal: '>= 6', ok: (x) => x >= 6,
    run: (o) => Math.min(...each((c) => { const r = mix(voice(-20), c, o); return rms(r.voice, 1.3, 2.8) - rms(r.sound, 1.3, 2.8); })) },
  { id: 'sound_audible', name: 'Sound still audible under the voice', unit: 'dB', goal: '<= 15', ok: (x) => x <= 15,
    run: (o) => Math.max(...each((c) => { const r = mix(voice(-20), c, o); return rms(r.voice, 1.3, 2.8) - rms(r.sound, 1.3, 2.8); })) },
  { id: 'loudness_spread', name: 'Loudness difference between clips', unit: 'dB', goal: '<= 3', ok: (x) => x <= 3,
    run: (o) => { const l = each((c) => loudness(mix(quiet, c, o).out)); return Math.max(...l) - Math.min(...l); } },
  { id: 'peak', name: 'Peak level, loud voice and loud sound', unit: 'dBFS', goal: '<= -1', ok: (x) => x <= -0.99,
    run: (o) => Math.max(...each((c) => db(peak(mix(voice(-9), c, o).out)))) },
  { id: 'stop_click', name: 'Click when a sound is stopped', unit: 'x', goal: '<= 1.5', ok: (x) => x <= 1.5,
    // biggest step around Stop, against the biggest step of the bass clip itself, when stopped on a crest
    run: (o) => { const at = 2 * RATE + Math.round(RATE / 90 / 4), x = mix(quiet, CLIPS.bass, o, at).out;
      const step = (a, b) => { let m = 0; for (let i = a; i < b; i++) m = Math.max(m, Math.abs(x[i] - x[i - 1])); return m; };
      return step(at - 100, at + RATE / 10) / step(RATE, 2 * RATE - 100); } },
  { id: 'voice_clean', name: 'Change to the voice when no sound plays', unit: 'dB', goal: '<= -60', ok: (x) => x <= -60,
    run: (o) => { const v = voice(-20), r = mix(v, quiet, o).out; return Math.max(-120, db(peak(r.map((s, i) => s - v[i])) / peak(v))); } },
  { id: 'duck_reaction', name: 'Time to lower the sound after speech starts', unit: 'ms', goal: '<= 150', ok: (x) => x <= 150,
    run: (o) => { const r = mix(voice(-20), CLIPS.horn, o), before = rms(r.sound, 0.9, 1);
      for (let t = 1; t < 2; t += 0.01) if (rms(r.sound, t, t + 0.01) < before - 3) return Math.round((t - 1) * 1000 + 10); return Infinity; } },
  { id: 'false_duck', name: 'Sound lowered by fan noise or key clicks', unit: '% of time', goal: '<= 5', ok: (x) => x <= 5,
    run: (o) => { const a = add(noise(-52), clicks), r = mix(a, CLIPS.horn, o), free = mix(quiet, CLIPS.horn, o); let n = 0, all = 0;
      for (let t = 0.1; t < 3.9; t += 0.02) { all++; if (rms(r.sound, t, t + 0.02) < rms(free.sound, t, t + 0.02) - 1) n++; } return 100 * n / all; } },
];

// Two people never talk through the same clock: the voice must survive a microphone and a cable that drift apart.
const drift = (ppm) => JSON.parse(execFileSync(CLI, ['drift', String(ppm), '60']));

const VARIANTS = {
  'Default (lower to 60%)': {},
  'Strong (lower to 40%)': { duck: 0.4 },
  'Quiet knob (volume 40%)': { volume: 0.4 },
  'Lowering off': { duck: 1 },
};

const results = {};
for (const [name, o] of Object.entries(VARIANTS)) {
  results[name] = {};
  for (const e of EVALS) { seed = 7; const value = e.run(o); results[name][e.id] = { value: Number.isFinite(value) ? Math.round(value * 10) / 10 : null, pass: e.ok(value) }; }
}
if (require.main === module) {
  const names = Object.keys(VARIANTS);
  console.log(['eval'.padEnd(46), 'goal'.padEnd(8), ...names.map((n) => n.split(' ')[0].padStart(9))].join(''));
  for (const e of EVALS) console.log([`${e.name}, ${e.unit}`.padEnd(56), e.goal.padEnd(8), ...names.map((n) => { const r = results[n][e.id]; return `${r.value ?? 'never'}${r.pass ? ' +' : ' -'}`.padStart(9); })].join(''));
  for (const n of names) console.log(n.padEnd(24), Object.values(results[n]).filter((r) => r.pass).length + '/' + EVALS.length);
  for (const ppm of [-300, 100, 300]) { const d = drift(ppm); results['drift ' + ppm + ' ppm'] = d; console.log(`clock drift ${ppm} ppm, 60 s: ran dry ${d.dry} times, worst tone-to-noise ${d.snr} dB`); }
  fs.writeFileSync(path.join(__dirname, 'results.json'), JSON.stringify(results, null, 2) + '\n');
}
