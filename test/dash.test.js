// Dashboard <-> device round trips over the virtual cloud: node test/dash.test.js
const path = require('path'); globalThis.window = globalThis;
for (const f of ['solver', 'boards', 'parts', 'parts2', 'parts3', 'parts4', 'sim', 'guard', 'compiler', 'cloud', 'runtime', 'libs2', 'examples', 'examples2']) require(path.join(__dirname, '..', 'js', f + '.js'));
const WL = globalThis.WL; let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
function boot(id, code, cfg) {
  const ex = WL.resolveExample(WL.EXAMPLES.find((e) => e.id === id)), sim = new WL.Sim();
  const parts = ex.parts.map((p) => ({ id: p.id, type: p.type, rt: {}, props: Object.assign({}, WL.PARTS[p.type].props, p.props) }));
  sim.load(ex.board, parts, ex.wires.map(([a, b]) => ({ a, b })));
  const out = []; const io = { state() {}, line() {}, log: (m) => out.push('[log]' + m), error: (m) => out.push('[ERR]' + m), serialWrite: (s) => out.push(s), serialBaud() {} };
  WL.net.setCfg(cfg || {}); WL.net.retained = {}; WL.net.clearListeners();
  const c = WL.compile(code || ex.code, ex.board); if (!c.ok) throw new Error(JSON.stringify(c.errors));
  const rt = new WL.Runtime(sim, io); rt.load(c);
  return { sim, rt, out, run(ms) { for (let i = 0; i < ms / 16; i++) { rt.tick(16); sim.ensure(); } }, text: () => out.join('') };
}
// 1. Adafruit IO: device publishes, dashboard listens; dashboard commands LED
let d = boot('esp32-adafruit'); const got = [];
WL.net.addListener('wirelab_user/feeds/temperature', (t, p) => got.push(p));
d.run(9000);
ok(got.length >= 2 && /^\d+(\.\d+)?$/.test(got[0]), 'Adafruit IO: dashboard receives temperature feed (' + got.slice(0, 2) + ')');
const led = () => d.sim.pinState[2] && d.sim.pinState[2].level;
ok(!led(), 'LED initially off');
WL.net.dashPublish('wirelab_user/feeds/led', 'ON'); d.run(1500);
ok(led() === 1, 'dashboard switch ON turns the device LED on'); ok(/led feed: ON/.test(d.text()), 'device saw "ON"');
WL.net.dashPublish('wirelab_user/feeds/led', 'OFF'); d.run(1500);
ok(led() === 0, 'dashboard switch OFF turns it off');
// 2. wrong AIO key is rejected
d = boot('esp32-adafruit', null, { aioKey: 'something-else' }); d.run(8000);
ok(/not authorized|Not authorized/i.test(d.text() + WL.net.traffic.map((t) => t.text).join('')), 'wrong AIO key → not authorized');
// 3. plain MQTT through generated-style sketch exists in esp32-mqtt example
d = boot('esp32-mqtt'); const mq = []; WL.net.addListener('#', (t, p) => mq.push(t)); d.run(9000);
ok(mq.length > 0, 'MQTT example publishes topics: ' + [...new Set(mq)].slice(0, 3));
// 4. Nano board compiles & blinks
{ const sim = new WL.Sim(); sim.load('nano', [], []); const out = [];
  const c = WL.compile('void setup(){pinMode(13,OUTPUT);Serial.begin(9600);}\nvoid loop(){digitalWrite(13,HIGH);delay(100);digitalWrite(13,LOW);delay(100);Serial.println(analogRead(A6));}', 'nano');
  const rt = new WL.Runtime(sim, { state() {}, line() {}, log() {}, error: (m) => out.push(m), serialWrite: () => {}, serialBaud() {} }); rt.load(c); for (let i = 0; i < 100; i++) { rt.tick(16); sim.ensure(); }
  ok(c.ok && !out.length && rt.state === 'running', 'Arduino Nano compiles & runs'); }
// 5. every board has the pins its art labels
for (const b of Object.values(WL.BOARDS)) ok(b.pins.length > 10 && typeof b.art(null, {}) === 'string', b.name + ' board defined (' + b.pins.length + ' pins)');
console.log(bad ? 'FAILURES: ' + bad : 'ALL PASSED'); process.exit(bad ? 1 : 0);
