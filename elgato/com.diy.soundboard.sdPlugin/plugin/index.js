// Soundboard: Stream Dock plugin that plays short sounds into the microphone, together with the user's voice.
// The audio itself runs in bin/sbhelper.exe; this file handles keys, knobs, settings and drawing.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');
const { spawn } = require('child_process');
const WebSocket = require('ws');
const KEY = require('./sounds'), STRIP = require('./strip')(KEY);
let R = KEY; // image() draws a key or, for a dial, the 200x100 touch strip

// ---------- log ----------
const logDir = path.join(__dirname, 'log');
try { fs.mkdirSync(logDir, { recursive: true }); } catch (_) {}
const logFile = path.join(logDir, 'plugin.log');
try { if (fs.statSync(logFile).size > 512 * 1024) fs.unlinkSync(logFile); } catch (_) {}
function log(...a) {
    try { fs.appendFileSync(logFile, `[${new Date().toISOString()}] ${a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' ')}\n`); } catch (_) {}
}
process.on('uncaughtException', e => log('uncaught', String(e && e.stack || e)));
process.on('unhandledRejection', e => log('unhandled', String(e && e.stack || e)));

// ---------- arguments from Stream Dock ----------
const arg = (name) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined; };
const port = arg('-port') || process.argv[3];
const pluginUUID = arg('-pluginUUID') || process.argv[5];
const registerEvent = arg('-registerEvent') || process.argv[7];

const PREFIX = 'com.diy.soundboard.';
const DEFAULTS = {
    sound: { file: '', name: '', icon: '', number: 0, color: '#3ddc5a', mode: 'toggle', volume: 100 }, // mode: toggle | restart | hold; icon '' = the track number
    stopall: {},
    picker: { source: 'keys', folder: '', color: '#4ea1ff' }, // source: keys | folder
    volume: { target: 'others', step: 5 },                    // target: others | ears
};
const GLOBAL = { mic: 'auto', ears: 'auto', cable: 'auto', duck: true, duckTo: 60, hear: true, vol: 80, mon: 50, volOff: false, monOff: false };
const HOLD_MS = 500;
const GLOW_MS = 800;
const AUDIO = /\.(mp3|wav|flac)$/i;

// ---------- state ----------
let g = Object.assign({}, GLOBAL);
let audio = { mic: { name: '', ok: false }, cable: { name: '', ok: false }, ears: { name: '', ok: false }, capture: [], playback: [] };
let helperOk = false;
const contexts = new Map();   // context -> { kind, settings, lastSvg, timer, held, multiDone, glowUntil, error, sel }
const inspectors = new Map(); // context -> action (open settings windows)
let now = null;               // the sound that plays: { id, context, file, len, at, all }
let seq = 0, ticker = null;

// ---------- Stream Dock ----------
const ws = new WebSocket('ws://127.0.0.1:' + port);
const send = (o) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(o)); };
const alert = (context) => send({ event: 'showAlert', context });

ws.on('open', () => {
    send({ event: registerEvent, uuid: pluginUUID });
    send({ event: 'getGlobalSettings', context: pluginUUID });
    log('registered');
});
ws.on('close', () => { stopHelper(); process.exit(0); });
ws.on('error', e => log('ws error', String(e)));
ws.on('message', raw => {
    let m; try { m = JSON.parse(raw.toString()); } catch (_) { return; }
    const { event, action, context, payload } = m;
    const kind = action && action.startsWith(PREFIX) ? action.slice(PREFIX.length) : null;
    switch (event) {
        case 'didReceiveGlobalSettings': {
            const s = (payload && payload.settings) || {};
            if (Object.keys(s).length) { g = clean(s); configure(); drawAll(); broadcast(); }
            else saveGlobal(); // nothing in Stream Dock yet: move the backup copy there
            break;
        }
        case 'willAppear': {
            if (!DEFAULTS[kind]) return;
            const c = { kind, knob: !!(payload && payload.controller === 'Encoder'), settings: Object.assign({}, DEFAULTS[kind], payload && payload.settings), lastSvg: null };
            contexts.set(context, c);
            onSettings(context, c);
            drawAll();
            break;
        }
        case 'willDisappear': {
            const c = contexts.get(context);
            if (c) { clearTimeout(c.timer); clearTimeout(c.glowTimer); if (c.playingHeld) stop(); }
            contexts.delete(context);
            drawAll();
            break;
        }
        case 'didReceiveSettings':
            setSettings(context, payload && payload.settings);
            break;
        case 'propertyInspectorDidAppear':
            inspectors.set(context, action);
            sendState(context, action);
            break;
        case 'propertyInspectorDidDisappear':
            inspectors.delete(context);
            break;
        case 'sendToPlugin':
            if (!payload) return;
            if (payload.type === 'hello') { inspectors.set(context, action); sendState(context, action); }
            else if (payload.type === 'settings') setSettings(context, payload.settings);
            else if (payload.type === 'global' && payload.patch) { g = clean(Object.assign({}, g, payload.patch)); configure(); saveGlobal(); drawAll(); broadcast(); }
            else if (payload.type === 'listen') { const c = contexts.get(context); if (c && c.kind === 'sound') toggle(target(context, c), false, context); }
            break;
        case 'keyDown': pressDown(context, payload || {}); break;
        case 'keyUp': pressUp(context, payload || {}); break;
        case 'dialDown': pressDown(context, {}); break;
        case 'dialUp': pressUp(context, {}); break;
        case 'dialPress': (payload && payload.pressed === false ? pressUp : pressDown)(context, {}); break; // older SDKs
        case 'touchTap': // the touch strip works like pressing the dial
            pressDown(context, {});
            if (payload && payload.hold) setTimeout(() => pressUp(context, {}), HOLD_MS + 60); else pressUp(context, {});
            break;
        case 'dialRotate': rotate(context, (payload && payload.ticks) || 0); break;
    }
});

function setSettings(context, s) {
    const c = contexts.get(context);
    if (!c || !s) return;
    const old = c.settings;
    c.settings = Object.assign({}, DEFAULTS[c.kind], s);
    if (c.kind === 'sound' && !c.settings.number) c.settings.number = old.number;
    if (now && now.context === context && old.file !== c.settings.file) stop();
    onSettings(context, c);
    drawAll(); broadcast();
}
function onSettings(context, c) {
    if (c.kind !== 'sound') return;
    if (!c.settings.number) {
        // a new key gets the smallest number no other key on screen has
        const used = new Set([...contexts].filter(([ctx, x]) => ctx !== context && x.kind === 'sound').map(([, x]) => x.settings.number));
        let n = 1; while (used.has(n)) n++;
        c.settings.number = n;
        send({ event: 'setSettings', context, payload: c.settings });
    }
    check(c);
    if (c.settings.file && !c.error) helperSend('load ' + oneLine(c.settings.file)); // decoded ahead, so the first press is instant
}
// Is the file still there?
function check(c) { c.error = c.settings.file && !fs.existsSync(c.settings.file) ? 'missing' : ''; }

// ---------- settings shared by all keys ----------
const backupFile = path.join(os.homedir(), '.soundboard-streamdeck.json');
const clamp = (v, max) => Math.max(0, Math.min(max || 100, Math.round(+v || 0)));
function clean(s) {
    const o = Object.assign({}, GLOBAL);
    for (const k of Object.keys(GLOBAL)) if (typeof s[k] === typeof GLOBAL[k]) o[k] = s[k];
    for (const k of ['vol', 'mon', 'duckTo']) o[k] = clamp(o[k]);
    for (const k of ['mic', 'ears', 'cable']) o[k] = oneLine(o[k]) || 'auto';
    return o;
}
function saveGlobal() {
    send({ event: 'setGlobalSettings', context: pluginUUID, payload: g });
    try { fs.writeFileSync(backupFile, JSON.stringify(g, null, 2)); } catch (_) {}
}
let saveTimer = null;
function saveSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(saveGlobal, 600); } // a knob turns many times a second
function oneLine(s) { return String(s || '').replace(/[\r\n]+/g, ' ').trim(); }
try { g = clean(JSON.parse(fs.readFileSync(backupFile, 'utf8'))); } catch (_) {}

// ---------- audio helper ----------
let helper = null, helperRestarts = 0, sent = {};
function startHelper() {
    let cmd = path.join(__dirname, '..', 'bin', 'sbhelper.exe'), args = [];
    if (process.env.SB_HELPER) { const parts = process.env.SB_HELPER.split(' '); cmd = parts[0]; args = parts.slice(1); }
    if (process.platform !== 'win32' && !process.env.SB_HELPER) { log('Windows only'); return; }
    try {
        helper = spawn(cmd, args, { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    } catch (e) { log('helper spawn failed', String(e)); helper = null; return; }
    readline.createInterface({ input: helper.stdout }).on('line', line => {
        let m; try { m = JSON.parse(line); } catch (_) { return; }
        if (m.type === 'state') { audio = m; helperOk = true; helperRestarts = 0; drawAll(); broadcast(); }
        else if (m.type === 'play') onPlay(m);
        else if (m.type === 'end') { if (now && now.id === m.id) finish(); }
        else if (m.type === 'error') onError(m);
    });
    helper.stderr.on('data', d => log('helper stderr', d.toString().slice(0, 300)));
    helper.on('error', e => log('helper error', String(e)));
    helper.stdin.on('error', e => log('helper stdin', String(e)));
    let closed = false;
    const onClose = (code) => {
        if (closed) return;
        closed = true;
        log('helper exit', code);
        helper = null; helperOk = false; finish(); broadcast();
        if (helperRestarts++ < 20) setTimeout(startHelper, Math.min(30000, 1000 * helperRestarts));
    };
    helper.on('exit', onClose);
    helper.on('error', () => onClose('not started'));
    sent = {};
    configure();
    for (const c of contexts.values()) if (c.kind === 'sound' && c.settings.file && !c.error) helperSend('load ' + oneLine(c.settings.file));
}
function helperSend(line) { if (helper && helper.stdin.writable) helper.stdin.write(line + '\n'); }
function stopHelper() { if (helper) { try { helper.stdin.end(); helper.kill(); } catch (_) {} } }
// Only what changed, so a turning knob does not touch the devices.
function configure() {
    if (!helper) return;
    const want = { mic: g.mic, ears: g.ears, cable: g.cable, duck: g.duck ? g.duckTo : 100, hear: g.hear ? 1 : 0, vol: g.volOff ? 0 : g.vol, mon: g.monOff ? 0 : g.mon };
    for (const [k, v] of Object.entries(want)) if (sent[k] !== v) { sent[k] = v; helperSend(k + ' ' + v); }
}

// ---------- playing ----------
// What a key or the picker plays: { context, file, volume, label, icon, color }
const stem = (file) => String(file || '').split(/[\\/]/).pop().replace(/\.[^.]*$/, '');
function target(context, c) {
    const s = c.settings;
    return { context, file: s.file, volume: s.volume, label: s.name || (s.file ? stem(s.file) : 'Track ' + s.number), icon: s.icon || 'track:' + s.number, color: s.color, error: c.error };
}
const isPlaying = (t) => !!now && !!t && (t.context ? now.context === t.context : !now.context && now.file === t.file);

function play(t, all, context) {
    const c = t && t.context && contexts.get(t.context);
    if (c) check(c);
    if (!t || !t.file || !helperOk || (c && c.error)) { drawAll(); return alert(context); }
    now = { id: 's' + (++seq), context: t.context, file: t.file, len: 0, at: 0, all, from: context };
    helperSend(`play ${now.id} ${all ? 'all' : 'me'} ${clamp(t.volume, 200)} ${oneLine(t.file)}`);
}
function toggle(t, all, context) { if (isPlaying(t)) stop(); else play(t, all, context); }
function stop() { helperSend('stop'); finish(); }
function finish() { now = null; clearInterval(ticker); drawAll(); }

function onPlay(m) {
    if (!now || now.id !== m.id) return; // stopped or replaced while the file was read
    now.len = m.len; now.at = Date.now(); now.all = m.all;
    clearInterval(ticker);
    ticker = setInterval(() => {
        // the helper reports the end; this is only for a lost report
        if (now && Date.now() - now.at > now.len * 1000 + 3000) return finish();
        for (const [ctx, c] of contexts) if (c.kind === 'sound' || c.kind === 'picker') draw(ctx);
    }, 200);
    drawAll();
}
function onError(m) {
    log('helper', m);
    if (!m.id || !now || now.id !== m.id) return;
    const c = now.context && contexts.get(now.context);
    if (c && m.code !== 'output') { c.error = m.code; broadcast(); }
    alert(now.from);
    finish();
}

// ---------- Sound Picker ----------
const folders = new Map(); // folder -> { at, files }
function filesIn(folder) {
    if (!folder) return [];
    const old = folders.get(folder);
    if (old && Date.now() - old.at < 3000) return old.files;
    let files = [];
    try { files = fs.readdirSync(folder).filter(f => AUDIO.test(f)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).map(f => path.join(folder, f)); } catch (_) {}
    folders.set(folder, { at: Date.now(), files });
    return files;
}
function pickList(s) {
    if (s.source === 'folder') return filesIn(s.folder).map(file => ({ file, volume: 100, label: stem(file), icon: 'note', color: s.color }));
    return [...contexts].filter(([, c]) => c.kind === 'sound' && c.settings.file).map(([ctx, c]) => target(ctx, c)).sort((a, b) => contexts.get(a.context).settings.number - contexts.get(b.context).settings.number);
}
const pickKey = (t) => t.context || t.file;
function picked(c) {
    const list = pickList(c.settings);
    let i = list.findIndex(t => pickKey(t) === c.sel);
    if (i < 0) i = 0;
    return { list, i, cur: list[i] || null };
}

// ---------- presses ----------
// Keys and knob presses share this: a short press is a tap, 0.5 s is a hold.
function pressDown(context, payload) {
    const c = contexts.get(context);
    if (!c) return;
    if (payload.isInMultiAction) { c.multiDone = true; tap(c, context); return; } // no hold inside a Multi Action
    c.held = false; c.multiDone = false;
    if (c.kind === 'sound' && c.settings.mode === 'hold') { c.playingHeld = true; play(target(context, c), true, context); return; }
    clearTimeout(c.timer);
    c.timer = setTimeout(() => { c.held = true; hold(c, context); }, HOLD_MS);
}
function pressUp(context, payload) {
    const c = contexts.get(context);
    if (!c) return;
    clearTimeout(c.timer);
    if (c.multiDone) { c.multiDone = false; return; }
    if (c.playingHeld) { c.playingHeld = false; if (now && now.context === context) stop(); return; }
    if (payload.isInMultiAction || !c.held) tap(c, context);
}
function tap(c, context) {
    switch (c.kind) {
        case 'sound': return c.settings.mode === 'toggle' ? toggle(target(context, c), true, context) : play(target(context, c), true, context);
        case 'stopall': return stop();
        case 'picker': return toggle(picked(c).cur, true, context);
        case 'volume': { const k = volKeys(c.settings); g[k.off] = !g[k.off]; return volumeChanged(context); }
    }
}
// Hold: hear it alone, others do not.
function hold(c, context) {
    if (c.kind === 'sound') return play(target(context, c), false, context);
    if (c.kind === 'picker') return play(picked(c).cur, false, context);
    tap(c, context);
}
function rotate(context, ticks) {
    const c = contexts.get(context);
    if (!c || !ticks) return;
    if (c.kind === 'picker') {
        const { list, i } = picked(c);
        if (!list.length) return;
        c.sel = pickKey(list[((i + Math.sign(ticks)) % list.length + list.length) % list.length]);
        return draw(context);
    }
    if (c.kind !== 'volume') return;
    const k = volKeys(c.settings);
    g[k.vol] = clamp(g[k.vol] + ticks * clamp(c.settings.step || 5, 20));
    if (ticks > 0) g[k.off] = false; // turning up unmutes, like the Windows volume keys
    volumeChanged(context);
}
const volKeys = (s) => s.target === 'ears' ? { vol: 'mon', off: 'monOff' } : { vol: 'vol', off: 'volOff' };
function volumeChanged(context) {
    configure(); saveSoon();
    const src = contexts.get(context), until = Date.now() + GLOW_MS;
    for (const [ctx, c] of contexts) {
        if (c.kind !== 'volume' || c.settings.target !== src.settings.target) continue;
        c.glowUntil = until;
        draw(ctx);
        clearTimeout(c.glowTimer);
        c.glowTimer = setTimeout(() => draw(ctx), GLOW_MS + 50);
    }
}

// ---------- drawing ----------
const ERRORS = { missing: 'NO FILE', format: 'BAD FILE' };
function soundKey(t, extra) {
    if (isPlaying(t) && now.at) return R.playing({ icon: t.icon, label: t.label, color: t.color, len: now.len, at: (Date.now() - now.at) / 1000, preview: !now.all });
    if (t.error) return R.key({ icon: t.icon, offline: true, note: ERRORS[t.error] || 'BAD FILE' });
    return R.key(Object.assign({ icon: t.icon, label: t.label, color: t.color,
        caption: !t.file ? 'choose a sound' : !audio.cable.ok ? 'no cable' : '',
        micMuted: audio.cable.ok && !audio.mic.ok }, extra)); // the badge: others hear the sounds but not the voice
}
function image(c, context) {
    const s = c.settings;
    if (c.kind === 'volume') {
        const ears = s.target === 'ears', k = volKeys(s);
        return R.metric({ icon: ears ? 'headphones' : 'speakerSound', value: g[k.vol], muted: g[k.off], glow: (c.glowUntil || 0) > Date.now(),
            caption: ears ? 'My ears' : 'Sounds', color: ears ? '#4ea1ff' : '#3ddc5a' });
    }
    if (!helperOk) return R.key({ icon: c.kind === 'stopall' ? 'stop' : c.kind === 'picker' ? 'note' : target(context, c).icon, note: process.platform === 'win32' || process.env.SB_HELPER ? '…' : 'WINDOWS', offline: true });
    if (c.kind === 'stopall') return R.key({ icon: 'stop', label: 'Stop All', color: '#ff3b30', active: !!now });
    if (c.kind === 'picker') {
        const { cur, list, i } = picked(c);
        if (!cur) return R.key({ icon: 'note', note: s.source === 'folder' && s.folder ? 'NO SOUNDS' : 'SET UP', offline: true });
        return soundKey(cur, audio.cable.ok ? { caption: `${i + 1} of ${list.length}` } : {});
    }
    return soundKey(target(context, c));
}
function draw(context) {
    const c = contexts.get(context);
    if (!c) return;
    let svg;
    try { R = c.knob ? STRIP : KEY; svg = image(c, context); } catch (e) { log('render', String(e && e.stack || e)); return; } finally { R = KEY; }
    if (svg === c.lastSvg) return;
    c.lastSvg = svg;
    const data = 'data:image/svg+xml;base64,' + Buffer.from(svg, 'utf8').toString('base64');
    send(c.knob ? { event: 'setFeedback', context, payload: { strip: data } } : { event: 'setImage', context, payload: { target: 0, image: data } });
}
function drawAll() { for (const ctx of contexts.keys()) draw(ctx); }

// ---------- settings window ----------
function sendState(context, action) {
    const c = contexts.get(context);
    send({ event: 'sendToPropertyInspector', action, context, payload: {
        type: 'state', helperOk, global: g, audio, number: c ? c.settings.number || 0 : 0, error: c ? c.error || '' : '',
        folderCount: c && c.kind === 'picker' ? filesIn(c.settings.folder).length : 0,
    } });
}
let broadcastTimer = null;
function broadcast() {
    if (broadcastTimer) return;
    broadcastTimer = setTimeout(() => { broadcastTimer = null; for (const [ctx, action] of inspectors) sendState(ctx, action); }, 100);
}

startHelper();
