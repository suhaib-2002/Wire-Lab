// Compiles and runs every bundled example for 12 simulated seconds: node test/examples.test.js
const path = require('path'); globalThis.window = globalThis;
for (const f of ['solver', 'boards', 'parts', 'parts2', 'parts3', 'parts4', 'sim', 'guard', 'compiler', 'cloud', 'runtime', 'libs2', 'examples', 'examples2']) require(path.join(__dirname, '..', 'js', f + '.js'));
const WL = globalThis.WL; let bad = 0;
for (const ex of WL.EXAMPLES) {
  const sim = new WL.Sim();
  const parts = (WL.resolveExample ? WL.resolveExample(ex) : ex).parts.map((p) => ({ id: p.id, type: p.type, rt: {}, props: Object.assign({}, WL.PARTS[p.type].props, p.props) }));
  sim.load(ex.board, parts, ex.wires.map(([a, b]) => ({ a, b })));
  const miss = ex.wires.flat().filter((r) => !sim.nodeOf.hasOwnProperty(r));
  const c = WL.compile(ex.code, ex.board);
  const out = []; const io = { state() {}, line() {}, log: (m) => out.push('[log]' + m), error: (m) => out.push('[ERR]' + m), serialWrite: (s) => out.push(s), serialBaud() {} };
  WL.net.setCfg({});
  let res = 'compile-fail ' + JSON.stringify(c.errors);
  if (c.ok) { const rt = new WL.Runtime(sim, io); rt.load(c); sim.onWarn = (m) => out.push('[WARN]' + m); for (let i = 0; i < 750; i++) { rt.tick(16); sim.ensure(); } res = rt.state; }
  const text = out.join('');
  const err = /\[ERR\]|compile-fail|faulted/.test(res + text);
  if (err || miss.length) bad++;
  console.log((err || miss.length ? 'FAIL ' : 'ok   ') + ex.id + ' state=' + res + (miss.length ? ' missing pins ' + miss : '') + '\n     ' + text.replace(/\n/g, ' | ').slice(0, 230));
}
process.exit(bad ? 1 : 0);
