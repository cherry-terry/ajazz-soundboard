// Stand-in for Stream Dock: runs the real plugin with a real helper and records what it draws.
const { WebSocketServer } = require(__dirname + '/../com.diy.soundboard.sdPlugin/plugin/node_modules/ws');
const { spawn } = require('child_process');
module.exports = async (env = {}) => {
  const wss = new WebSocketServer({ port: 0, host: '127.0.0.1' }); await new Promise(r => wss.on('listening', r));
  const d = { port: wss.address().port, img: {}, log: [], pi: {}, global: {}, settings: {}, sockets: {} };
  const ready = new Promise(res => wss.on('connection', s => s.on('message', raw => {
    const m = JSON.parse(raw); d.log.push(m);
    if (m.event === 'registerPlugin') { d.plugin = s; res(); }
    else if (m.event === 'registerPI') d.sockets[m.uuid] = s;
    else if (m.event === 'getGlobalSettings') s.send(JSON.stringify({ event: 'didReceiveGlobalSettings', payload: { settings: d.global } }));
    else if (m.event === 'setGlobalSettings') d.global = m.payload;
    else if (m.event === 'setSettings') { d.settings[m.context] = m.payload; if (s !== d.plugin) d.ev('didReceiveSettings', m.context, { settings: m.payload }); }
    else if (m.event === 'sendToPlugin') d.plugin.send(JSON.stringify(m));
    else if (m.event === 'sendToPropertyInspector') { d.pi[m.context] = m.payload; if (d.sockets[m.context]) d.sockets[m.context].send(JSON.stringify(m)); }
    else if (m.event === 'setImage') d.img[m.context] = Buffer.from(m.payload.image.split(',')[1], 'base64').toString();
  })));
  d.kinds = {};
  d.ev = (event, context, payload) => d.plugin.send(JSON.stringify({ event, action: 'com.diy.soundboard.' + d.kinds[context], context, payload }));
  d.add = (context, kind, settings, controller = 'Keypad') => { d.kinds[context] = kind; d.settings[context] = settings; d.ev('willAppear', context, { settings, controller }); };
  d.down = c => d.ev('keyDown', c, {}); d.up = c => d.ev('keyUp', c, {});
  d.tap = async c => { d.down(c); await d.wait(60); d.up(c); };
  d.wait = ms => new Promise(r => setTimeout(r, ms));
  d.text = c => [...(d.img[c] || '').matchAll(/<text[^>]*>([^<]*)</g)].map(m => m[1]).join(' | ');
  d.until = async (f, ms = 4000) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await d.wait(30); } return false; };
  d.child = spawn('node', [__dirname + '/../com.diy.soundboard.sdPlugin/plugin/index.js', '-port', d.port, '-pluginUUID', 'P', '-registerEvent', 'registerPlugin'], { env: { ...process.env, ...env }, stdio: 'inherit' });
  await ready; d.close = () => { wss.clients.forEach(c => c.terminate()); wss.close(); };
  return d;
};
