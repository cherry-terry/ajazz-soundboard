// See README.md in this folder.
const dock = require('./dock.js'), fs = require('fs'), os = require('os'), path = require('path');
const S = '\u0437\u0432\u0443\u043a'; // a file name that is not ASCII
let n = 0, bad = 0; const ok = (c, name, extra) => { n++; if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', name, c ? '' : extra); };
const tone = (file, sec) => { // 16-bit mono WAV
  const n = sec * 48000, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(48000, 24); b.writeUInt32LE(96000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(8000 * Math.sin(i / 20)), 44 + i * 2);
  fs.writeFileSync(file, b);
};
(async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'sbtest-')), at = (f) => path.join(home, f);
  tone(at('snd.wav'), 2); tone(at('a.wav'), 0.5); fs.writeFileSync(at('bad.mp3'), 'x');
  const d = await dock({ HOME: home, USERPROFILE: home });
  d.add('k1', 'sound', {}); d.add('k2', 'sound', { file: at('snd.wav'), name: 'Beep' }); d.add('k3', 'sound', { file: at('none.mp3'), name: 'Gone' }); d.add('k4', 'sound', { file: at('bad.mp3') });
  d.add('k5', 'sound', { file: at('a.wav'), mode: 'hold', name: 'Held' }); d.add('st', 'stopall', {}); d.add('pk', 'picker', {}, 'Knob'); d.add('vo', 'volume', {}, 'Knob'); d.add('ve', 'volume', { target: 'ears' });
  const cable = !!process.env.CABLE, me = cable ? 'BEEP' : 'ONLY ME';
  await d.until(() => /BEEP/.test(d.text('k2')) && /TRACK 1/.test(d.text('k1')) && (!cable || !/no cable/.test(d.text('k2'))), 9000);
  ok(d.text('k1') === '1 | TRACK 1 | choose a sound', 'new key', d.text('k1'));
  ok(d.settings.k2.number === 2 && d.settings.k5.number === 5, 'numbers', JSON.stringify(d.settings));
  ok(d.text('k2') === (cable ? '2 | BEEP' : '2 | BEEP | no cable'), 'idle', d.text('k2')); ok(/NO FILE/.test(d.text('k3')), 'missing file', d.text('k3'));
  const a0 = d.log.filter(m => m.event === 'showAlert').length;
  d.tap('k1'); await d.tap('k3'); await d.wait(200); ok(d.log.filter(m => m.event === 'showAlert').length === a0 + 2, 'alerts');
  await d.tap('k2'); ok(await d.until(() => / s \|/.test(d.text('k2')) && d.text('k2').includes(me)), 'plays', d.text('k2')); ok(/fill="#ff3b30"\/>/.test(d.img.st), 'stop key lit');
  const t1 = d.text('k2'); await d.wait(500); ok(d.text('k2') !== t1, 'countdown');
  await d.tap('k2'); ok(await d.until(() => !/ s \|/.test(d.text('k2'))), 'tap again stops');
  await d.tap('k2'); ok(await d.until(() => / s \|/.test(d.text('k2')), 1000), 'plays 2'); ok(await d.until(() => !/ s \|/.test(d.text('k2')), 3500), 'ends by itself', d.text('k2'));
  d.down('k2'); ok(await d.until(() => /ONLY ME/.test(d.text('k2')), 1500), 'hold: hear alone', d.text('k2')); d.up('k2'); await d.wait(200); ok(/ONLY ME/.test(d.text('k2')), 'release keeps it');
  await d.tap('st'); ok(await d.until(() => !/ s \|/.test(d.text('k2'))), 'stop all');
  d.down('k5'); ok(await d.until(() => / s \|/.test(d.text('k5')), 400), 'play while held'); d.up('k5'); ok(await d.until(() => !/ s \|/.test(d.text('k5')), 300), 'release stops');
  await d.tap('k4'); ok(await d.until(() => /BAD FILE/.test(d.text('k4'))), 'bad file', d.text('k4'));
  ok(/BEEP/.test(d.text('pk')), 'picker first', d.text('pk')); d.ev('dialRotate', 'pk', { ticks: 1 }); d.ev('dialRotate', 'pk', { ticks: 1 }); d.ev('dialRotate', 'pk', { ticks: 1 }); ok(await d.until(() => /HELD/.test(d.text('pk'))), 'picker turns', d.text('pk'));
  d.ev('dialRotate', 'pk', { ticks: 1 }); await d.until(() => /BEEP/.test(d.text('pk'))); d.ev('dialDown', 'pk', {}); await d.wait(50); d.ev('dialUp', 'pk', {}); ok(await d.until(() => / s \|/.test(d.text('pk')) && / s \|/.test(d.text('k2'))), 'picker plays, key shows it');
  await d.tap('st');
  fs.mkdirSync(home + '/snd'); fs.copyFileSync(at('snd.wav'), path.join(home, 'snd', S + ' 10.wav')); fs.copyFileSync(at('a.wav'), path.join(home, 'snd', S + ' 2.wav')); fs.writeFileSync(home + '/snd/x.txt', '');
  d.ev('didReceiveSettings', 'pk', { settings: { source: 'folder', folder: home + '/snd' } }); ok(await d.until(() => new RegExp(S + ' 2 ', 'i').test(d.text('pk'))), 'folder, natural order', d.text('pk'));
  d.ev('dialRotate', 'pk', { ticks: 1 }); await d.wait(50); d.ev('dialDown', 'pk', {}); await d.wait(50); d.ev('dialUp', 'pk', {}); ok(await d.until(() => new RegExp(' s \\| (ONLY|' + S + ' 10)', 'i').test(d.text('pk'))), 'folder plays', d.text('pk'));
  await d.tap('k2'); ok(await d.until(() => / s \|/.test(d.text('k2')) && !/ s \|/.test(d.text('pk'))), 'new sound replaces old');
  d.ev('dialRotate', 'vo', { ticks: 2 }); ok(await d.until(() => /90%/.test(d.text('vo'))), 'volume', d.text('vo')); d.ev('dialDown', 'vo', {}); d.ev('dialUp', 'vo', {}); ok(await d.until(() => /MUTED/.test(d.text('vo'))), 'mute'); d.ev('dialRotate', 'vo', { ticks: 1 }); ok(await d.until(() => /95%/.test(d.text('vo'))), 'turn up unmutes');
  ok(/50%/.test(d.text('ve')), 'ears separate'); await d.wait(800); ok(d.global.vol === 95 && JSON.parse(fs.readFileSync(home + '/.soundboard-streamdock.json')).vol === 95, 'saved');
  d.ev('propertyInspectorDidAppear', 'k2'); ok(await d.until(() => d.pi.k2 && d.pi.k2.number === 2), 'settings window state');
  d.close(); const code = await new Promise(r => { const t = setTimeout(() => r('hung'), 4000); d.child.on('exit', c => { clearTimeout(t); r(c); }); }); ok(code === 0, 'exits with Stream Dock', code);
  console.log(n - bad + '/' + n); process.exit(bad ? 1 : 0);
})();
