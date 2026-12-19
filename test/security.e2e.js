// Browser attack tests. Needs: npm i playwright (or set NODE_PATH) and Edge or Chrome.
// Serves this folder with the security headers from vercel.json, then tries XSS, code injection and auth bypass.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const headers = {};
try { for (const r of JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'))).headers || []) for (const h of r.headers) headers[h.key] = h.value; } catch (e) { }
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((q, s) => {
  const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!p.startsWith(ROOT) || /[\\/]\./.test(p.slice(ROOT.length)) || !fs.existsSync(p)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, Object.assign({ 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }, headers));
  fs.createReadStream(p).pipe(s);
});
const X = '"><img src=x onerror="window.__pwn=1">';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(async () => {
  await new Promise((r) => server.listen(0, r));
  const U = 'http://localhost:' + server.address().port + '/';
  const b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge' });
  const fresh = async (url) => {
    const c = await b.newContext(); const p = await c.newPage(); p.on('dialog', (d) => d.accept());
    p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
    await p.goto(U + url); await p.waitForTimeout(500); return p;
  };
  const hit = async (p) => { await p.waitForTimeout(300); return p.evaluate(() => { const r = !!window.__pwn; delete window.__pwn; return r; }); };
  const load = (p, proj) => p.evaluate((o) => { try { WL.ui.loadProject(JSON.parse(o)); return 'ok'; } catch (e) { return e.message; } }, JSON.stringify(proj));
  const tabs = async (p) => { for (const t of await p.$$('[data-view], [data-tab], .tabs button')) await t.click({ timeout: 300 }).catch(() => { }); };

  // ---- accounts ----
  let p = await fresh('index.html');
  const auth = await p.evaluate(async (X) => {
    const A = WL.auth, tryIt = async (f) => { try { await f(); return true; } catch (e) { return false; } };
    await A.register(X, 'a@b.co', 'secret123'); const raw = localStorage.getItem('wirelab.users'); A.logout();
    const bypass = [];
    for (const s of ["' OR '1'='1", "a@b.co' --", '{"$ne":null}', '', 'undefined', 'a@b.co']) if (await tryIt(() => A.login('a@b.co', s))) bypass.push(s);
    for (const s of ["' OR 1=1 --", "admin'--"]) if (await tryIt(() => A.login(s, s))) bypass.push(s);
    return { bypass, plain: raw.includes('secret123'), dup: await tryIt(() => A.register('Zed', 'A@B.co', 'secret123')), good: await tryIt(() => A.login('a@b.co', 'secret123')) };
  }, X);
  ok(auth.bypass.length === 0, 'SQL/NoSQL-injection strings and wrong passwords cannot log in');
  ok(!auth.plain, 'password is not stored in plain text');
  ok(!auth.dup, 'duplicate email (different case) is rejected');
  ok(auth.good, 'correct password logs in');
  await p.goto(U + 'app.html'); await p.waitForTimeout(700); ok(!(await hit(p)), 'XSS in account name');

  // ---- the real sign-up form works under the security policy ----
  p = await fresh('index.html'); await p.click('[data-auth="signup"] >> nth=0');
  await p.fill('#aName', 'Test User'); await p.fill('#aEmail', 't@e.co'); await p.fill('#aPass', 'secret123'); await p.fill('#aPass2', 'secret123');
  await p.click('#aGo'); await p.waitForURL(/app/, { timeout: 8000 }).catch(() => { });
  ok(/app/.test(p.url()) && p.errs.length === 0, 'sign-up form creates an account and opens the workspace');

  // ---- URL and project names ----
  p = await fresh('app.html?guest&p=' + encodeURIComponent(X)); ok(!(await hit(p)), 'XSS in ?p= parameter');
  p = await fresh('app.html?guest#ex=' + encodeURIComponent(X)); ok(!(await hit(p)), 'XSS in URL hash');
  p = await fresh('app.html?guest');
  await p.evaluate((X) => { WL.auth.create(X, { board: 'uno', parts: [], wires: [], code: '' }); }, X);
  await p.goto(U + 'app.html'); await p.waitForTimeout(700); ok(!(await hit(p)), 'XSS in project name');

  // ---- malicious imported project file ----
  const evil = {
    board: 'uno', code: 'void setup(){}\nvoid loop(){}',
    parts: [{ type: 'resistor', id: 'r' + X, x: 300, y: 80, props: { r: X, value: X, ohms: X } }, { type: 'led', id: 'led1', x: 400, y: 80, props: { color: X } }],
    wires: [{ a: 'board.13', b: 'led1.A', color: 'red' + X }],
    dash: ['value', 'gauge', 'slider', 'switch', 'chart'].map((t, i) => ({ type: t, id: 'w' + i + X, title: X, source: ['mqtt', 'blynk', 'pin', 'adafruit', 'mqtt'][i], topic: X, feed: X, pin: X, pinName: X, min: X, max: X, unit: X, on: X, off: X, color: X, x: 10 + i * 210, y: 10, w: 200, h: 140 })),
    net: { ssid: X, password: X, brokers: [X], brokerUser: X, brokerPass: X, aioUser: X, aioKey: X, blynkToken: X },
  };
  p = await fresh('app.html?guest');
  await load(p, evil); ok(!(await hit(p)), 'XSS in imported project (on load)');
  await p.evaluate(() => {
    const fire = (el) => { el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); };
    document.querySelectorAll('.whit, [data-id]').forEach((el) => { if (el.isConnected) fire(el); });
  });
  await tabs(p); ok(!(await hit(p)), 'XSS in imported project (inspector, widgets, tabs)');

  // ---- serial monitor and MQTT payloads ----
  const xs = X.replace(/"/g, '\\"');
  p = await fresh('app.html?guest');
  await load(p, { board: 'esp32', parts: [], wires: [], dash: [], code: '#include <WiFi.h>\n#include <PubSubClient.h>\nWiFiClient c; PubSubClient m(c);\nvoid setup(){ Serial.begin(9600); WiFi.begin("Wokwi-GUEST",""); delay(3000); m.setServer("broker.hivemq.com",1883); m.connect("a"); m.publish("' + xs + '","' + xs + '"); Serial.println("' + xs + '"); }\nvoid loop(){ delay(100); }' });
  await p.$eval('#btnRun', (b) => b.click()); await p.waitForTimeout(5000); await tabs(p); ok(!(await hit(p)), 'XSS in serial monitor / MQTT log');

  // ---- a sketch must not reach the browser (it may come from someone else's project file) ----
  const escapes = [
    'window.__pwn = 1;', 'globalThis.__pwn = 1;', 'self.__pwn = 1;', 'top.__pwn = 1;', 'parent.__pwn = 1;', 'frames.__pwn = 1;', 'this.__pwn = 1;',
    'document.title = "x"; window.__pwn = 1;', 'localStorage.setItem("wirelab.users","[]"); window.__pwn = 1;',
    'eval("window.__pwn=1");', 'Function("window.__pwn=1")();', 'delay.constructor("window.__pwn=1")();', '"".constructor.constructor("window.__pwn=1")();',
    'delay["constr" "uctor"]("window.__pwn=1")();', 'delay["const" + "ructor"]("window.__pwn=1")();',
    'char c = \'\\";window.__pwn=1;//\';', 'char c = \'\\"\'; window.__pwn=1;',
    'x = /"/, delay.constructor("window.__pwn=1")(); x = "";', 'if (1) /"/.test(1), delay.constructor("window.__pwn=1")(); //"',
    'auto o = {"constr" "uctor": 1};', '__idx = 0; __rt.__pwn = 1;', 'delay?.["constr" "uctor"]("window.__pwn=1")();',
    'String k = "constr"; k += "uctor"; delay[k]("window.__pwn=1")();', 'import("data:text/javascript,window.__pwn=1");', '\\u0077indow.__pwn = 1;',
  ];
  for (const s of escapes) {
    p = await fresh('app.html?guest');
    await load(p, { board: 'uno', parts: [], wires: [], dash: [], code: 'void setup(){\n ' + s + '\n}\nvoid loop(){}' });
    await p.$eval('#btnRun', (b) => b.click()); ok(!(await hit(p)), 'sketch sandbox: ' + s); await p.context().close();
  }

  // every built-in example must still compile and run, with nothing blocked by the security policy
  p = await fresh('app.html?guest'); const blocked = [];
  p.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) blocked.push(m.text()); });
  const bad = await p.evaluate(async () => {
    const out = [];
    for (const ex of WL.EXAMPLES) {
      const x = WL.resolveExample ? WL.resolveExample(ex) : ex;
      const c = WL.compile(x.code, x.board); if (!c.ok) out.push(x.id + ': ' + c.errors[0].msg);
    }
    return { out, n: WL.EXAMPLES.length };
  });
  ok(bad.out.length === 0, 'all ' + bad.n + ' examples compile in the sandbox ' + bad.out.slice(0, 3).join(' | '));
  await p.goto(U + 'index.html'); await p.waitForTimeout(500);
  ok(blocked.length === 0 && p.errs.length === 0, 'landing and workspace pages work under the security policy');

  p = await fresh('app.html?guest');
  await load(p, { board: 'uno', parts: [], wires: [], dash: [], code: 'int a[3]={1,2,3};\nvoid setup(){ Serial.begin(9600); }\nvoid loop(){ for(int i=0;i<3;i++) Serial.println(a[i]); delay(200); }' });
  await p.$eval('#btnRun', (b) => b.click()); await p.waitForTimeout(1500);
  ok(await p.evaluate(() => WL.S.rt && WL.S.rt.state === 'running'), 'normal sketch still runs');
  ok(p.errs.length === 0, 'no page errors ' + p.errs.slice(0, 2).join(' | '));

  await b.close(); server.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
