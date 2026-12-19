// New sensors: node test/sensors.test.js
const path = require('path'); globalThis.window = globalThis;
for (const f of ['solver', 'boards', 'parts', 'parts2', 'parts3', 'parts4', 'parts5', 'sim', 'guard', 'compiler', 'cloud', 'runtime', 'libs2', 'libs3']) require(path.join(__dirname, '..', 'js', f + '.js'));
const WL = globalThis.WL; let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
function run(board, parts, wires, code, ms, tweak) {
  const sim = new WL.Sim(); const ps = parts.map((p) => ({ id: p[0], type: p[1], rt: {}, props: Object.assign({}, WL.PARTS[p[1]].props, p[2]) }));
  sim.load(board, ps, wires.map(([a, b]) => ({ a, b }))); const out = [];
  const c = WL.compile(code, board); if (!c.ok) { out.push('COMPILE ' + JSON.stringify(c.errors)); return { out: out.join(''), sim, ps }; }
  const rt = new WL.Runtime(sim, { state() {}, line() {}, log: (m) => out.push('[log]' + m), error: (m) => out.push('ERR ' + m), serialWrite: (s) => out.push(s), serialBaud() {} }); rt.load(c);
  for (let i = 0; i < ms / 16; i++) { if (tweak && i === 20) tweak(ps, sim, rt); rt.tick(16); sim.ensure(); }
  return { out: out.join(''), sim, ps, rt };
}
const mod = (type, props) => run('uno', [['s', type, props]], [['s.VCC', 'board.5V'], ['s.GND', 'board.GND2'], ['s.AO', 'board.A0'], ['s.DO', 'board.D7']],
  'void setup(){Serial.begin(9600);pinMode(7,INPUT);}\nvoid loop(){Serial.print(analogRead(A0));Serial.print(",");Serial.println(digitalRead(7));delay(100);}', 800);
for (const [t, key, hi] of [['flame', 'flame', 90], ['rain', 'rain', 90], ['sound', 'sound', 90], ['mq135', 'gas', 90]]) {
  const lo = mod(t, { [key]: 0 }).out.trim().split('\n').pop().split(','), hv = mod(t, { [key]: hi }).out.trim().split('\n').pop().split(',');
  ok(lo.length === 2 && hv.length === 2 && lo[0] !== hv[0] && lo[1] !== hv[1], `${t}: AO ${lo[0]}→${hv[0]}, DO ${lo[1]}→${hv[1]}`);
}
// DS18B20 with pull-up
const ds = 'D';
const code = '#include <OneWire.h>\n#include <DallasTemperature.h>\nOneWire ow(4);\nDallasTemperature sensors(&ow);\nvoid setup(){Serial.begin(9600);sensors.begin();Serial.print("devices=");Serial.println(sensors.getDeviceCount());}\nvoid loop(){sensors.requestTemperatures();Serial.println(sensors.getTempCByIndex(0));delay(500);}';
let r = run('uno', [['t', 'ds18b20', { temp: 23.5 }], ['r', 'resistor', { ohms: 4700 }]], [['t.GND', 'board.GND2'], ['t.VDD', 'board.5V'], ['t.DQ', 'board.D4'], ['r.1', 't.DQ'], ['r.2', 't.VDD']], code, 3000);
ok(/devices=1/.test(r.out) && /23\.5/.test(r.out), 'DS18B20 reads 23.5 with 4.7k pull-up: ' + r.out.replace(/\n/g, ' ').slice(0, 60));
r = run('uno', [['t', 'ds18b20', { temp: 23.5 }]], [['t.GND', 'board.GND2'], ['t.VDD', 'board.5V'], ['t.DQ', 'board.D4']], code, 3000);
ok(/devices=0/.test(r.out) && /-127/.test(r.out) && /pulled up/.test(r.out), 'DS18B20 without pull-up → not found, -127, warning');
// limit switch
const lim = 'void setup(){Serial.begin(9600);pinMode(2,INPUT_PULLUP);}\nvoid loop(){Serial.println(digitalRead(2));delay(100);}';
r = run('uno', [['l', 'limitswitch', {}]], [['l.COM', 'board.GND2'], ['l.NO', 'board.D2']], lim, 1000, (ps, sim) => { ps[0].rt.pressed = true; sim.dirty = true; });
ok(/^1\n/.test(r.out) && /0\n$/.test(r.out), 'limit switch NO: open=1 then pressed=0');
r = run('uno', [['l', 'limitswitch', {}]], [['l.COM', 'board.GND2'], ['l.NC', 'board.D2']], lim, 1000, (ps, sim) => { ps[0].rt.pressed = true; sim.dirty = true; });
ok(/^0\n/.test(r.out) && /1\n$/.test(r.out), 'limit switch NC: closed=0 then pressed=1');
require(path.join(__dirname, '..', 'js', 'guide.js'));
for (const rc of WL.GUIDE_RECIPES) {
  const x = run('uno', [], [], rc.code, 2500);
  ok(!/COMPILE|ERR/.test(x.out) && x.rt && x.rt.state === 'running', 'guide recipe compiles & runs: ' + rc.title);
}

// recipes wired exactly as the guide says
const rc = (id) => WL.GUIDE_RECIPES.find((x) => x.id === id).code;
const W = (pairs) => pairs.map(([a, b]) => [a, b]);
let x = run('uno', [['s', 'soil', { moist: 70 }]], W([['s.VCC', 'board.5V'], ['s.GND', 'board.GND2'], ['s.AO', 'board.A0']]), rc('soil'), 1500);
ok(/Soil moisture: (\d+) %/.test(x.out) && +/Soil moisture: (\d+)/.exec(x.out)[1] > 40, 'soil recipe prints a plausible % (' + (/Soil moisture: \d+ %/.exec(x.out) || [''])[0] + ')');
x = run('uno', [['d', 'dht22', { temp: 27, hum: 40 }]], W([['d.VCC', 'board.5V'], ['d.GND', 'board.GND2'], ['d.DATA', 'board.D2']]), rc('dht'), 4500);
ok(/Temp: 2[67]\.\d+\s+C\s+Humidity: 4\d/.test(x.out), 'DHT22 recipe: ' + x.out.split('\n')[0]);
x = run('uno', [['u', 'hcsr04', { dist: 50 }]], W([['u.VCC', 'board.5V'], ['u.GND', 'board.GND2'], ['u.TRIG', 'board.D9'], ['u.ECHO', 'board.D10']]), rc('hcsr04'), 1500);
ok(/Distance: 5\d(\.\d+)? cm/.test(x.out) || /Distance: 4\d\.\d+ cm/.test(x.out), 'ultrasonic recipe: ' + x.out.split('\n')[0]);
x = run('uno', [['f', 'flame', { flame: 80 }]], W([['f.VCC', 'board.5V'], ['f.GND', 'board.GND2'], ['f.AO', 'board.A0'], ['f.DO', 'board.D7']]), rc('flame'), 1500);
ok(/FLAME DETECTED/.test(x.out), 'flame recipe detects flame');
for (const [pr, lo, hi, blk] of [[100, 1000, 1023, true], [60, 560, 660, true], [30, 250, 360, false], [0, 0, 5, false]]) {
  x = run('uno', [['i', 'irsensor', { prox: pr }]], W([['i.VCC', 'board.5V'], ['i.GND', 'board.GND2'], ['i.AO', 'board.A0'], ['i.DO', 'board.D2']]), rc('ir'), 1000);
  const m = /Proximity: (\d+)\s+(Obstacle ahead!|clear)/.exec(x.out);
  ok(m && +m[1] >= lo && +m[1] <= hi && (m[2] !== 'clear') === blk, `IR sensor at ${pr}% → AO ${m && m[1]} ${m && m[2]}`);
}
x = run('uno', [['g', 'mq2', { gas: 90 }]], W([['g.VCC', 'board.5V'], ['g.GND', 'board.GND2'], ['g.AO', 'board.A0']]), rc('gas'), 1500);
ok(/DANGER/.test(x.out), 'gas recipe raises DANGER');
x = run('uno', [['l', 'ldr', {}], ['r', 'resistor', { ohms: 10000 }]], W([['l.1', 'board.5V'], ['l.2', 'board.A0'], ['r.1', 'board.A0'], ['r.2', 'board.GND2']]), rc('ldr'), 1000);
ok(/Light: \d+/.test(x.out) && +/Light: (\d+)/.exec(x.out)[1] > 0 && +/Light: (\d+)/.exec(x.out)[1] < 1023, 'LDR divider reads mid-range: ' + (/Light: \d+/.exec(x.out) || [''])[0]);
x = run('uno', [['t', 'lm35', { temp: 31 }]], W([['t.VS', 'board.5V'], ['t.GND', 'board.GND2'], ['t.VOUT', 'board.A0']]), rc('lm35'), 1000);
ok(/Temperature: 3[01]\.\d+ C/.test(x.out), 'LM35 recipe: ' + (/Temperature: [\d.]+ C/.exec(x.out) || [''])[0]);
x = run('uno', [['l', 'lcd', {}]], W([['l.VCC', 'board.5V'], ['l.GND', 'board.GND2'], ['l.SDA', 'board.A4'], ['l.SCL', 'board.A5']]), rc('lcd'), 1500);
ok(x.ps[0].rt.rows && /Hello, WireLab!/.test(x.ps[0].rt.rows[0]), 'LCD recipe shows text: ' + JSON.stringify(x.ps[0].rt.rows));
x = run('uno', [['t', 'ds18b20', { temp: 19.25 }], ['r', 'resistor', { ohms: 4700 }]], W([['t.GND', 'board.GND2'], ['t.VDD', 'board.5V'], ['t.DQ', 'board.D4'], ['r.1', 't.DQ'], ['r.2', 't.VDD']]), rc('ds18b20'), 3000);
ok(/Devices found: 1/.test(x.out) && /19\.25 C/.test(x.out), 'DS18B20 recipe');
x = run('uno', [['l', 'limitswitch', {}]], W([['l.COM', 'board.GND2'], ['l.NO', 'board.D2']]), rc('limit'), 1200, (ps, sim) => { ps[0].rt.pressed = true; sim.dirty = true; });
ok(/Moving/.test(x.out) && /Limit reached/.test(x.out), 'limit recipe flips between states');
console.log(bad ? 'FAILURES: ' + bad : 'ALL PASSED'); process.exit(bad ? 1 : 0);
