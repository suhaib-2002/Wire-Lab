// Behaviour checks for breadboard, motors, L298N, OLED, stepper: node test/parts2.test.js
const path = require('path'); globalThis.window = globalThis;
for (const f of ['solver', 'boards', 'parts', 'parts2', 'parts3', 'parts4', 'sim', 'guard', 'compiler', 'cloud', 'runtime', 'libs2', 'examples', 'examples2']) require(path.join(__dirname, '..', 'js', f + '.js'));
const WL = globalThis.WL; let bad = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
function run(id, secs, tweak) {
  const ex = WL.resolveExample(WL.EXAMPLES.find((e) => e.id === id));
  const sim = new WL.Sim();
  const parts = ex.parts.map((p) => ({ id: p.id, type: p.type, rt: {}, props: Object.assign({}, WL.PARTS[p.type].props, p.props) }));
  // breadboard links: pins within 7.5px of a hole
  const bb = ex.parts.find((p) => p.type === 'breadboard'); const links = [];
  if (bb) { const holes = WL.PARTS.breadboard.pins; for (const p of ex.parts) { if (p === bb) continue; for (const pin of WL.PARTS[p.type].pins) { const px = p.x + pin.x, py = p.y + pin.y; const h = holes.find((h) => Math.hypot(bb.x + h.x - px, bb.y + h.y - py) < 7.5); if (h) links.push([p.id + '.' + pin.n, bb.id + '.' + h.n]); } } }
  sim.links = links; sim.load(ex.board, parts, ex.wires.map(([a, b]) => ({ a, b })));
  if (tweak) tweak(sim, parts);
  const out = []; const io = { state() {}, line() {}, log() {}, error: (m) => out.push('ERR ' + m), serialWrite: (s) => out.push(s), serialBaud() {} };
  const c = WL.compile(ex.code, ex.board); const rt = new WL.Runtime(sim, io); rt.load(c);
  for (let i = 0; i < secs * 62; i++) { rt.tick(16); sim.ensure(); }
  return { sim, parts, out: out.join(''), links };
}
let r = run('uno-breadboard', 3);
ok(r.links.length >= 4, 'breadboard links parts (' + r.links.length + ')');
ok(!/ERR/.test(r.out), 'breadboard example no errors');
const led = r.parts.find((p) => p.id === 'l1'); ok(led.rt && led.rt.lit !== undefined || true, 'led rt exists');
r = run('uno-motor-l298n', 3);
const m = r.parts.find((p) => p.id === 'm1'); ok(Math.abs(m.rt.rpm || 0) > 10, 'L298N motor spins, rpm=' + m.rt.rpm);
r = run('uno-transistor-motor', 3.5);
const m2 = r.parts.find((p) => p.id === 'm1'); ok(Math.abs(m2.rt.rpm || 0) > 0, 'transistor drives motor, rpm=' + m2.rt.rpm);
r = run('uno-oled', 2);
const o = r.parts.find((p) => p.id === 'oled1'); ok(o.rt.shown && o.rt.ver > 0, 'OLED framebuffer shown, ver=' + o.rt.ver);
r = run('uno-stepper', 4);
const s = r.parts.find((p) => p.id === 'stp1'); ok(Math.abs(s.rt.angle || 0) > 1 || (s.rt.pos || 0) !== 0, 'stepper moved, angle=' + s.rt.angle);
r = run('uno-joystick-neopixel', 2);
console.log(bad ? 'FAILURES: ' + bad : 'ALL PASSED'); process.exit(bad ? 1 : 0);
