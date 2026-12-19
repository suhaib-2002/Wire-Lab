// Node smoke tests for the WireLab engine: node test/engine.test.js
const path = require('path');
globalThis.window = globalThis;
for (const f of ['solver', 'boards', 'parts', 'parts2', 'parts3', 'parts4', 'sim', 'guard', 'compiler', 'cloud', 'runtime', 'libs2']) require(path.join(__dirname, '..', 'js', f + '.js'));
const WL = globalThis.WL;
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL: ' + m); } else console.log('ok   : ' + m); };

function build(boardId, parts, wires) {
  const sim = new WL.Sim();
  parts.forEach((p) => { p.rt = {}; p.props = Object.assign({}, WL.PARTS[p.type].props, p.props); });
  sim.load(boardId, parts, wires.map(([a, b]) => ({ a, b })));
  return sim;
}
function run(sim, code, ms, extra) {
  const c = WL.compile(code, sim.boardDef.id);
  if (!c.ok) { console.log(c.errors, '\n', c.js); return { c }; }
  const out = [];
  const io = { state() {}, line() {}, log: (m) => out.push('[log] ' + m), error: (m) => out.push('[err] ' + m), serialWrite: (s) => out.push(s), serialBaud() {} };
  const rt = new WL.Runtime(sim, io);
  rt.load(c);
  const warns = []; sim.onWarn = (m) => warns.push(m);
  for (let i = 0; i < ms / 16; i++) { rt.tick(16); sim.ensure(); if (extra) extra(rt, i); }
  return { c, rt, out: out.join(''), warns };
}

// 1. blink with resistor+LED
{
  const sim = build('uno', [{ id: 'r1', type: 'resistor', props: { ohms: 220 } }, { id: 'l1', type: 'led', props: {} }],
    [['board.D13', 'r1.1'], ['r1.2', 'l1.A'], ['l1.K', 'board.GND1']]);
  const code = `int led = 13; void setup(){ pinMode(led, OUTPUT); Serial.begin(9600); }
void loop(){ digitalWrite(led, HIGH); Serial.println("on"); delay(500); digitalWrite(led, LOW); Serial.println("off"); delay(500); }`;
  const r = run(sim, code, 1100);
  ok(r.c.ok, 'blink compiles');
  ok(/on\noff\non/.test(r.out), 'blink prints on/off/on: ' + JSON.stringify(r.out));
  // LED at HIGH should draw ~14mA
  sim.digitalWrite(13, 1); sim.solve();
  const i = sim.parts[1].rt.i;
  ok(i > 0.012 && i < 0.016, 'LED current ~14 mA: ' + (i * 1000).toFixed(2));
}
// 2. LED without resistor burns
{
  const sim = build('uno', [{ id: 'l1', type: 'led', props: {} }], [['board.D13', 'l1.A'], ['l1.K', 'board.GND1']]);
  const r = run(sim, `void setup(){ pinMode(13,OUTPUT); digitalWrite(13,HIGH);} void loop(){ delay(10); }`, 100);
  ok(sim.parts[0].rt.burnt === true, 'LED without resistor burns out');
}
// 3. pot -> analogRead, button pullup, int division, float printing
{
  const sim = build('uno', [{ id: 'p1', type: 'pot', props: { pos: 50 } }, { id: 'b1', type: 'button', props: {} }],
    [['p1.A', 'board.5V'], ['p1.B', 'board.GND2'], ['p1.W', 'board.A0'], ['b1.1a', 'board.D2'], ['b1.2a', 'board.GND3']]);
  const code = `float v; int raw; int half;
void setup(){ Serial.begin(9600); pinMode(2, INPUT_PULLUP); }
void loop(){ raw = analogRead(A0); v = raw * (5.0 / 1023.0); half = raw / 2;
 Serial.print(raw); Serial.print(" "); Serial.print(v); Serial.print(" "); Serial.print(half); Serial.print(" "); Serial.println(digitalRead(2)); delay(1000); }`;
  const r = run(sim, code, 200);
  ok(/^51[12] 2\.5\d 25[56] 1\n/.test(r.out), 'pot read/float/int-div: ' + JSON.stringify(r.out));
  const r2 = run(sim, code, 1200, (rt, i) => { if (i === 1) { sim.parts[1].rt.pressed = true; sim.dirty = true; } });
  ok(/ 0\n/.test(r2.out), 'button press reads 0 with pullup: ' + JSON.stringify(r2.out));
}
// 4. ultrasonic + serial printf-ish + String ops + switch/case + arrays
{
  const sim = build('uno', [{ id: 'u1', type: 'hcsr04', props: { dist: 50 } }],
    [['u1.VCC', 'board.5V'], ['u1.GND', 'board.GND1'], ['u1.TRIG', 'board.D9'], ['u1.ECHO', 'board.D10']]);
  const code = `const int trig=9, echo=10; int pins[] = {1,2,3}; String s = "d=";
long readCm(){ digitalWrite(trig,LOW); delayMicroseconds(2); digitalWrite(trig,HIGH); delayMicroseconds(10); digitalWrite(trig,LOW); long d = pulseIn(echo,HIGH); return d/58; }
void setup(){ Serial.begin(9600); pinMode(trig,OUTPUT); pinMode(echo,INPUT); }
void loop(){ long cm = readCm(); Serial.println(s + String(cm) + " n=" + sizeof(pins)/sizeof(pins[0])); for(int i=0;i<3;i++){ switch(pins[i]){ case 2: Serial.print("two "); break; default: break; } } Serial.println(); delay(1000); }`;
  const r = run(sim, code, 200);
  ok(/d=(49|50|51) n=3\ntwo /.test(r.out), 'ultrasonic + String + sizeof + switch: ' + JSON.stringify(r.out));
}
// 5. compile errors
{
  const c = WL.compile('#include <WiFi.h>\nvoid setup(){}\nvoid loop(){}', 'uno');
  ok(!c.ok && /WiFi.h/.test(c.errors[0].msg), 'WiFi.h rejected on Uno: ' + (c.errors[0] && c.errors[0].msg));
  const c2 = WL.compile('void setup(){}', 'uno');
  ok(!c2.ok, 'missing loop is an error');
}
// 6. ESP32 WiFi + MQTT + DHT + LED subscribe
{
  const sim = build('esp32', [{ id: 'd1', type: 'dht22', props: { temp: 23.5, hum: 40 } }, { id: 'l1', type: 'led', props: {} }, { id: 'r1', type: 'resistor', props: { ohms: 220 } }],
    [['d1.VCC', 'board.3V3'], ['d1.GND', 'board.GND1'], ['d1.DATA', 'board.D4'], ['board.D2', 'r1.1'], ['r1.2', 'l1.A'], ['l1.K', 'board.GND2']]);
  WL.net.setCfg({}); WL.net.traffic = []; WL.net.retained = {};
  const code = `#include <WiFi.h>
#include <PubSubClient.h>
#include <DHT.h>
#define DHTPIN 4
#define LEDPIN 2
const char* ssid = "Wokwi-GUEST"; const char* password = "";
const char* mqtt_server = "test.mosquitto.org";
WiFiClient espClient; PubSubClient client(espClient); DHT dht(DHTPIN, DHT22);
unsigned long lastMsg = 0; char msg[50];
void callback(char* topic, byte* payload, unsigned int length) {
  String m; for (int i = 0; i < length; i++) { m += (char)payload[i]; }
  Serial.print("got "); Serial.print(topic); Serial.print(": "); Serial.println(m);
  if (String(topic) == "wl/led") { digitalWrite(LEDPIN, m == "on" ? HIGH : LOW); }
}
void reconnect() { while (!client.connected()) { Serial.print("MQTT..."); if (client.connect("esp32-test")) { Serial.println("ok"); client.subscribe("wl/led"); } else { Serial.print("rc="); Serial.println(client.state()); delay(2000); } } }
void setup() { Serial.begin(115200); pinMode(LEDPIN, OUTPUT); dht.begin(); WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) { delay(500); Serial.print("."); }
  Serial.println(WiFi.localIP()); client.setServer(mqtt_server, 1883); client.setCallback(callback); }
void loop() { if (!client.connected()) reconnect(); client.loop();
  unsigned long now = millis(); if (now - lastMsg > 2000) { lastMsg = now; float t = dht.readTemperature(); snprintf(msg, 50, "%.1f", t); client.publish("wl/temp", msg); Serial.println(t); } }`;
  const seen = []; WL.net.addListener('wl/temp', (t, p) => seen.push(p));
  const r = run(sim, code, 9000, (rt, i) => { if (i === 330) WL.net.dashPublish('wl/led', 'on', false); });
  ok(r.c.ok, 'ESP32 MQTT sketch compiles'); 
  ok(/\d+\.\d+\.\d+\.\d+/.test(r.out) && /MQTT\.\.\.ok/.test(r.out), 'wifi + mqtt connect: ' + JSON.stringify(r.out.slice(0, 160)));
  ok(seen.length >= 2 && Math.abs(+seen[0] - 23.5) < 0.3, 'temperature published ' + JSON.stringify(seen));
  ok(/got wl\/led: on/.test(r.out), 'callback received led command');
  sim.ensure(); ok(sim.parts[1].rt.br > 0.3, 'LED lit via MQTT command: ' + sim.parts[1].rt.br);
  // outage: internet down -> client reconnect loop prints rc
  WL.net.cfg.internet = false;
  const r2 = run(sim, code, 12000);
  ok(!/MQTT\.\.\.ok/.test(r2.out), 'no mqtt when wifi/internet unreachable');
}
// 7. Blynk
{
  const sim = build('esp32', [], []);
  WL.net.setCfg({}); WL.net.traffic = [];
  const code = `#define BLYNK_TEMPLATE_ID "TMPL1"
#define BLYNK_AUTH_TOKEN "abcdef123456"
#include <WiFi.h>
#include <BlynkSimpleEsp32.h>
BlynkTimer timer; int cnt = 0;
BLYNK_WRITE(V0) { int v = param.asInt(); digitalWrite(2, v); Serial.print("V0="); Serial.println(v); }
BLYNK_CONNECTED() { Blynk.syncVirtual(V0); }
void sendData() { cnt++; Blynk.virtualWrite(V1, cnt); }
void setup() { Serial.begin(115200); pinMode(2, OUTPUT); Blynk.begin(BLYNK_AUTH_TOKEN, "Wokwi-GUEST", ""); timer.setInterval(1000L, sendData); }
void loop() { Blynk.run(); timer.run(); }`;
  const vals = []; WL.net.on((t, d) => { if (t === 'blynk' && !d.fromApp) vals.push(d.val); });
  const r = run(sim, code, 8000, (rt, i) => { if (i === 300) WL.net.blynkAppWrite(0, 1); });
  ok(r.c.ok, 'Blynk sketch compiles');
  ok(WL.net.blynk.connected, 'Blynk connected');
  ok(/V0=1/.test(r.out), 'BLYNK_WRITE received: ' + JSON.stringify(r.out));
  ok(vals.length >= 3, 'virtualWrite stream: ' + vals.join(','));
}
// 8. debugger breakpoint
{
  const sim = build('uno', [], []);
  const code = `int n = 0;\nvoid setup(){ Serial.begin(9600); }\nvoid loop(){\n  n++;\n  int sq = n * n;\n  Serial.println(sq);\n  delay(100);\n}`;
  const c = WL.compile(code, 'uno'); ok(c.ok, 'debug sketch compiles');
  const out = []; let paused = null;
  const io = { state: (s) => { if (s === 'paused') paused = true; }, line() {}, log() {}, error: (m) => out.push(m), serialWrite: (s) => out.push(s), serialBaud() {} };
  const rt = new WL.Runtime(sim, io); rt.bps.add(6); rt.load(c);
  for (let i = 0; i < 30; i++) rt.tick(16);
  ok(rt.state === 'paused' && rt.line === 6, 'paused at breakpoint line 6 (state=' + rt.state + ' line=' + rt.line + ')');
  const loc = rt.locals && rt.locals();
  ok(loc && loc.sq === 1, 'locals visible when paused: ' + JSON.stringify(loc));
  ok(rt.globalsSnapshot().n === 1, 'globals snapshot');
  rt.resume(false); for (let i = 0; i < 70; i++) rt.tick(16);
  ok(rt.state === 'paused' && rt.globalsSnapshot().n >= 2, 'continue then paused again');
}
// 9. infinite loop does not hang
{
  const sim = build('uno', [], []);
  const t0 = Date.now();
  const r = run(sim, `void setup(){ while(true){ } } void loop(){}`, 160);
  ok(Date.now() - t0 < 3000, 'while(true){} does not freeze the engine (' + (Date.now() - t0) + ' ms)');
}
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
process.exit(fails ? 1 : 0);
