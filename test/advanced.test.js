// Advanced sensors: node test/advanced.test.js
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
const last = (r) => r.out.trim().split('\n').pop();
const I2C = (id, vcc) => [[id + '.' + vcc, 'board.5V'], [id + '.GND', 'board.GND2'], [id + '.SDA', 'board.A4'], [id + '.SCL', 'board.A5']];

// new MQ modules
for (const t of ['mq3', 'mq4', 'mq7', 'mq137']) {
  const m = (g) => run('uno', [['s', t, { gas: g }]], [['s.VCC', 'board.5V'], ['s.GND', 'board.GND2'], ['s.AO', 'board.A0'], ['s.DO', 'board.D7']],
    'void setup(){Serial.begin(9600);pinMode(7,INPUT);}\nvoid loop(){Serial.print(analogRead(A0));Serial.print(",");Serial.println(digitalRead(7));delay(100);}', 800);
  const a = last(m(0)).split(','), b = last(m(90)).split(',');
  ok(+b[0] > +a[0] + 300 && a[1] === '1' && b[1] === '0', `${t}: AO ${a[0]}→${b[0]}, DO ${a[1]}→${b[1]}`);
}
// BME680
const bme = '#include <Wire.h>\n#include <Adafruit_BME680.h>\nAdafruit_BME680 bme;\nvoid setup(){Serial.begin(9600);if(!bme.begin(0x77)){Serial.println("no bme");return;}bme.setTemperatureOversampling(BME680_OS_8X);bme.setGasHeater(320,150);}\nvoid loop(){if(!bme.performReading()){Serial.println("fail");delay(100);return;}Serial.print(bme.temperature);Serial.print(" ");Serial.print(bme.pressure/100.0);Serial.print(" ");Serial.print(bme.humidity);Serial.print(" ");Serial.println(bme.gas_resistance/1000.0);delay(200);}';
let r = run('uno', [['b', 'bme680', { temp: 21.5, hum: 60, pres: 1000, gas: 120 }]], I2C('b', 'VCC'), bme, 1500);
ok(/^21\.5\d? 1000(\.0+)? 60(\.0+)? 120(\.0+)?$/.test(last(r)), 'BME680 readings: ' + last(r));
r = run('uno', [['b', 'bme680', { addr: '0x76' }]], I2C('b', 'VCC'), bme, 800);
ok(/no bme/.test(r.out) && /not found at I2C address 0x77/.test(r.out), 'BME680 wrong address → not found + warning');
r = run('uno', [['b', 'bme680', {}]], [], bme, 800);
ok(/no bme/.test(r.out), 'BME680 unwired → not found');
// BME280
r = run('uno', [['b', 'bme280', { temp: 30, hum: 40, pres: 990 }]], I2C('b', 'VCC'), '#include <Adafruit_BME280.h>\nAdafruit_BME280 bme;\nvoid setup(){Serial.begin(9600);if(!bme.begin(0x76)){Serial.println("none");return;}}\nvoid loop(){Serial.print(bme.readTemperature());Serial.print(" ");Serial.print(bme.readHumidity());Serial.print(" ");Serial.print(bme.readPressure()/100.0F);Serial.print(" ");Serial.println(bme.readAltitude(1013.25));delay(300);}', 1200);
ok(/^30(\.0+)? 40(\.0+)? 990(\.0+)? \d+\.\d+$/.test(last(r)), 'BME280 readings + altitude: ' + last(r));
// ADS1115 with a 3.3 V potentiometer-like divider from 5V via two resistors (2.5 V)
const ads = '#include <Adafruit_ADS1X15.h>\nAdafruit_ADS1115 ads;\nvoid setup(){Serial.begin(9600);if(!ads.begin(0x48)){Serial.println("ads missing");return;}ads.setGain(GAIN_ONE);}\nvoid loop(){int16_t a=ads.readADC_SingleEnded(0);Serial.print(a);Serial.print(" ");Serial.println(ads.computeVolts(a),3);delay(100);}';
const W = [...I2C('a', 'VDD'), ['a.A0', 'r1.2'], ['r1.1', 'board.5V'], ['r1.2', 'r2.1'], ['r2.2', 'board.GND2']];
r = run('uno', [['a', 'ads1115', {}], ['r1', 'resistor', { ohms: 10000 }], ['r2', 'resistor', { ohms: 10000 }]], W, ads, 800);
const m = last(r).split(' '); ok(Math.abs(+m[1] - 2.5) < 0.02 && Math.abs(+m[0] - 2.5 / 4.096 * 32768) < 100, 'ADS1115 reads 2.5 V at GAIN_ONE: ' + last(r));
r = run('uno', [['a', 'ads1115', {}]], [...I2C('a', 'VDD'), ['a.ADDR', 'board.5V']], ads, 800);
ok(/ads missing/.test(r.out), 'ADS1115 ADDR→VDD = 0x49, begin(0x48) fails');
// AD8232: waveform varies over time; leads off pulls LO+ high
const ecg = 'void setup(){Serial.begin(9600);pinMode(10,INPUT);pinMode(11,INPUT);}\nvoid loop(){if(digitalRead(10)==1||digitalRead(11)==1)Serial.println("leads off");else Serial.println(analogRead(A0));delay(4);}';
const EW = [['e.3V3', 'board.3V3'], ['e.GND', 'board.GND2'], ['e.OUTPUT', 'board.A0'], ['e.LO-', 'board.D11'], ['e.LO+', 'board.D10']];
r = run('uno', [['e', 'ad8232', { bpm: 60 }]], EW, ecg, 3000);
const vals = r.out.trim().split('\n').map(Number).filter((x) => !isNaN(x)); const mx = Math.max(...vals), mn = Math.min(...vals);
ok(vals.length > 200 && mx - mn > 150, `AD8232 ECG waveform varies (${mn}…${mx} over ${vals.length} samples)`);
r = run('uno', [['e', 'ad8232', { leadsOff: 1 }]], EW, ecg, 600);
ok(/leads off/.test(last(r)), 'AD8232 electrodes detached → LO+/LO− HIGH');
// pulse sensor
r = run('uno', [['q', 'pulse', { bpm: 90 }]], [['q.VCC', 'board.5V'], ['q.GND', 'board.GND2'], ['q.S', 'board.A0']], 'void setup(){Serial.begin(9600);}\nvoid loop(){Serial.println(analogRead(A0));delay(10);}', 3000);
const pv = r.out.trim().split('\n').map(Number); ok(Math.max(...pv) - Math.min(...pv) > 100, `Pulse sensor waveform ${Math.min(...pv)}…${Math.max(...pv)}`);
r = run('uno', [['q', 'pulse', { finger: 0 }]], [['q.VCC', 'board.5V'], ['q.GND', 'board.GND2'], ['q.S', 'board.A0']], 'void setup(){Serial.begin(9600);}\nvoid loop(){Serial.println(analogRead(A0));delay(10);}', 1000);
const fv = r.out.trim().split('\n').map(Number); ok(Math.max(...fv) - Math.min(...fv) < 5, 'Pulse sensor without finger is flat');
// NPK over RS-485
const npk = '#include <SoftwareSerial.h>\nSoftwareSerial mod(2, 3);\nconst int DE_RE = 4;\nconst byte req[] = {0x01,0x03,0x00,0x1E,0x00,0x03,0x65,0xCD};\nbyte buf[11];\nvoid setup(){Serial.begin(9600);mod.begin(9600);pinMode(DE_RE,OUTPUT);}\nvoid loop(){digitalWrite(DE_RE,HIGH);delay(10);for(int i=0;i<8;i++)mod.write(req[i]);mod.flush();digitalWrite(DE_RE,LOW);delay(100);int n=0;while(mod.available()&&n<11){buf[n++]=mod.read();}if(n==11){Serial.print("N=");Serial.print((buf[3]<<8)|buf[4]);Serial.print(" P=");Serial.print((buf[5]<<8)|buf[6]);Serial.print(" K=");Serial.println((buf[7]<<8)|buf[8]);}else{Serial.print("no reply ");Serial.println(n);}delay(500);}';
const NW = [['m.RO', 'board.D2'], ['m.DI', 'board.D3'], ['m.DE', 'board.D4'], ['m.RE', 'board.D4'], ['m.VCC', 'board.5V'], ['m.GND', 'board.GND2'], ['m.A', 'n.A'], ['m.B', 'n.B'], ['n.VCC', 'ps.+'], ['n.GND', 'board.GND2'], ['ps.-', 'board.GND2']];
r = run('uno', [['m', 'max485', {}], ['n', 'npk', { n: 120, p: 45, k: 160 }], ['ps', 'battery', { volts: 12 }]], NW, npk, 2500);
ok(/N=120 P=45 K=160/.test(last(r)), 'NPK Modbus reply decoded: ' + last(r));
r = run('uno', [['m', 'max485', {}], ['n', 'npk', {}]], NW.filter((w) => !w[0].startsWith('ps') && w[1] !== 'ps.+').concat([['n.VCC', 'board.5V']]), npk, 1500);
ok(/no reply/.test(last(r)) && /not powered/.test(r.out), 'NPK without 12 V → no reply + warning');
r = run('uno', [['m', 'max485', {}], ['n', 'npk', {}], ['ps', 'battery', { volts: 12 }]], NW.map((w) => (w[0] === 'm.DE' ? ['m.DE', 'board.GND2'] : w)), npk, 1500);
ok(/no reply/.test(last(r)) && /DE is LOW/.test(r.out), 'NPK with DE tied low → driver disabled warning');
// buzzer modules
r = run('uno', [['z', 'buzzer_active', {}]], [['z.VCC', 'board.5V'], ['z.GND', 'board.GND2'], ['z.SIG', 'board.D8']], 'void setup(){pinMode(8,OUTPUT);digitalWrite(8,HIGH);}\nvoid loop(){}', 300);
ok(r.ps[0].rt.freq === 2300, 'active buzzer module beeps when SIG HIGH');
r = run('uno', [['z', 'buzzer_passive', {}]], [['z.VCC', 'board.5V'], ['z.GND', 'board.GND2'], ['z.SIG', 'board.D8']], 'void setup(){tone(8,880);}\nvoid loop(){}', 300);
ok(r.ps[0].rt.freq === 880, 'passive buzzer module plays tone(8, 880): ' + r.ps[0].rt.freq);
// art renders for every new part
for (const k of ['mq3', 'mq4', 'mq7', 'mq137', 'bme680', 'bme280', 'ads1115', 'ad8232', 'pulse', 'max485', 'npk', 'buzzer_active', 'buzzer_passive']) {
  const d = WL.PARTS[k]; let s = ''; try { s = d.art({ props: Object.assign({}, d.props), rt: { pw: true } }); } catch (e) { s = ''; }
  ok(s.length > 200 && d.pins.every((p) => p.x >= 0 && p.y >= 0 && p.x <= d.w + 2 && p.y <= d.h + 2), `${k}: art + pins inside ${d.w}×${d.h}`);
}
globalThis.document = undefined;
try { require(path.join(__dirname, '..', 'js', 'guide.js')); } catch (e) { /* DOM-only parts */ }
if (WL.GUIDE_RECIPES) {
  const rc = (id) => WL.GUIDE_RECIPES.find((x) => x.id === id).code;
  for (const id of ['mq3', 'bme680', 'ads1115', 'ad8232', 'npk', 'buzzer']) { const x = run('uno', [], [], rc(id), 2000); ok(!/COMPILE|ERR/.test(x.out) && x.rt.state === 'running', 'recipe compiles: ' + id); }
  let x = run('uno', [['b', 'bme680', { temp: 25 }]], I2C('b', 'VCC'), rc('bme680'), 1500); ok(/T: 25 C\s+H: 45/.test(x.out), 'BME680 recipe: ' + x.out.split('\n')[0]);
  x = run('uno', [['a', 'ads1115', {}], ['r1', 'resistor', { ohms: 10000 }], ['r2', 'resistor', { ohms: 10000 }]], W, rc('ads1115'), 1000); ok(/volts: 2\.4\d+|volts: 2\.5/.test(x.out), 'ADS1115 recipe: ' + last(x));
  x = run('uno', [['m', 'max485', {}], ['n', 'npk', {}], ['ps', 'battery', { volts: 12 }]], NW, rc('npk'), 2500); ok(/N: 120\s+P: 45\s+K: 160 mg\/kg/.test(x.out), 'NPK recipe: ' + last(x));
  x = run('uno', [['z', 'buzzer_passive', {}]], [['z.VCC', 'board.5V'], ['z.GND', 'board.GND2'], ['z.SIG', 'board.D8']], rc('buzzer'), 200); ok(x.ps[0].rt.freq === 523, 'buzzer recipe plays 523 Hz');
}
console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); process.exit(bad ? 1 : 0);
