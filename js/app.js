/* WireLab – application glue: run control, debugger UI, persistence, examples, audio, layout */
(function () {
  const WL = (globalThis.WL = globalThis.WL || {});
  const $ = (s, r) => (r || document).querySelector(s);
  const S = WL.S, sim = S.sim, net = WL.net, P = WL.panels, W = WL.ws;
  const clone = (o) => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)));

  /* ---------- toast ---------- */
  function toast(msg, ms) {
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t);
    setTimeout(() => t.remove(), ms || 5000);
  }

  /* ---------- editor ---------- */
  const editor = (WL.editor = new WL.Editor($('#editor'), {
    onChange: (v) => { S.code = v; save(); },
    onBreakpoints: (set) => { if (S.rt) S.rt.bps = set; },
  }));

  /* ---------- run state ---------- */
  function setState(st) {
    const label = { stopped: 'Stopped', running: 'Running', paused: 'Paused', faulted: 'Runtime error' }[st] || st;
    $('#status').className = st; $('#stTxt').textContent = label;
    const cs = $('#codeStatus'); cs.className = 'chip ' + st; cs.textContent = st === 'paused' ? 'paused · line ' + (S.rt ? S.rt.line : '') : label.toLowerCase();
    const live = st === 'running' || st === 'paused';
    $('#btnRun').disabled = live; $('#cRun').disabled = live; $('#btnStop').disabled = !(live || st === 'faulted'); $('#cStop').disabled = !(live || st === 'faulted');
    $('#dRun').disabled = live; $('#dStop').disabled = !(live || st === 'faulted');
    $('#cPause').disabled = st !== 'running'; $('#cStep').disabled = st !== 'paused'; $('#cCont').disabled = st !== 'paused';
    if (st === 'stopped') { editor.setCurrent(0); }
    if (st === 'paused') { editor.setCurrent(S.rt.line); P.vars(S.rt); }
  }
  const io = {
    serialWrite: (s) => P.serialWrite(s), serialBaud: (b) => P.serialBaud(b),
    log: (m) => P.out(m, /^⚠/.test(m) ? 'w' : ''),
    error: (m, line) => { P.out(m, 'e'); if (line) editor.setErrors([{ line, msg: m }]); showDock('out'); },
    state: setState, line: (n) => editor.setCurrent(n),
  };
  sim.onWarn = (m) => { P.out('⚠ ' + m, 'w'); toast('⚠ ' + m, 6000); };

  function showProblems(errs) {
    const el = $('#probs');
    if (!errs.length) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false; el.innerHTML = errs.map((e) => `<div data-l="${e.line}">${e.line ? 'line ' + e.line + ': ' : ''}${e.msg.replace(/</g, '&lt;')}</div>`).join('');
    el.querySelectorAll('div').forEach((d) => (d.onclick = () => d.dataset.l > 0 && editor.gotoLine(+d.dataset.l)));
  }
  function start() {
    if (S.rt && (S.rt.state === 'running' || S.rt.state === 'paused')) return;
    editor.setErrors([]); showProblems([]); P.outClear();
    const c = WL.compile(editor.getValue(), S.boardId);
    if (!c.ok) {
      editor.setErrors(c.errors); showProblems(c.errors);
      c.errors.forEach((e) => P.out(`${e.line ? 'sketch:' + e.line + ': ' : ''}${e.msg}`, 'e')); P.out('Compilation failed – simulation not started.', 'e'); showDock('out'); setTab('code'); WL.shell && WL.shell.view === 'dash' && WL.shell.setView('circuit'); return;
    }
    W.syncSim(); net.reset(); P.serialReset(); P.varsReset(); P.plotter.clear(); P.dashClearValues();
    const rt = new WL.Runtime(sim, io); rt.speed = +$('#speedSel').value; rt.bps = editor.bps;
    try { rt.load(c); } catch (e) { P.out('Error while starting: ' + e.message, 'e'); showDock('out'); sim.resetPower(false); setState('stopped'); return; }
    S.rt = rt; audio.resume();
    P.out(`Sketch compiled for ${W.defOf(S.board).name} – running.`, '');
    WL.ws.renderAll();
  }
  function stop() { if (S.rt) { S.rt.stop(); } W.renderAll(); setState('stopped'); }
  $('#btnRun').onclick = start; $('#cRun').onclick = start; $('#btnStop').onclick = stop; $('#cStop').onclick = stop;
  $('#cPause').onclick = () => S.rt && S.rt.pause(); $('#cStep').onclick = () => S.rt && S.rt.resume(true); $('#cCont').onclick = () => S.rt && S.rt.resume(false);
  $('#speedSel').onchange = (e) => { if (S.rt) S.rt.speed = +e.target.value; };
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); start(); }
    else if (e.key === 'F8') { e.preventDefault(); S.rt && S.rt.resume(false); }
    else if (e.key === 'F10') { e.preventDefault(); S.rt && S.rt.resume(true); }
  });

  /* ---------- audio (buzzers) ---------- */
  const audio = {
    ctx: null, osc: {},
    resume() { try { if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)(); if (this.ctx.state === 'suspended') this.ctx.resume(); } catch (e) { } },
    set(id, f) {
      if (!this.ctx) return; const o = this.osc[id];
      if (f > 0) {
        if (!o) { const os = this.ctx.createOscillator(), g = this.ctx.createGain(); os.type = 'square'; g.gain.value = 0.03; os.connect(g); g.connect(this.ctx.destination); os.frequency.value = f; os.start(); this.osc[id] = { os, g, f }; }
        else if (o.f !== f) { o.os.frequency.setValueAtTime(f, this.ctx.currentTime); o.f = f; }
      } else if (o) { try { o.os.stop(); } catch (e) { } delete this.osc[id]; }
    },
  };

  /* ---------- main loop ---------- */
  let last = performance.now(), tPlot = 0, tVars = 0, tNet = 0;
  function frame(ts) {
    const dt = Math.min(50, ts - last); last = ts;
    const rt = S.rt;
    try {
      if (rt && rt.state === 'running') rt.tick(dt);
      if (sim.powered) sim.ensure();
      W.refreshVisuals();
      for (const p of S.parts) {
        if (p.type === 'buzzer' || WL.PARTS[p.type].buzzer) audio.set(p.id, sim.powered ? p.rt.freq || 0 : 0);
        else if (p.type === 'dcmotor' && p.rt.rpm) p.rt.ang = Math.round((((p.rt.ang || 0) + p.rt.rpm * 6 * (dt * (rt ? rt.speed : 1)) / 1000) % 360) * 2) / 2;
      }
      P.serialFlush();
      if (ts - tPlot > 100) { tPlot = ts; P.plotter.draw(); }
      if (rt && ts - tVars > 250 && (rt.state === 'running' || rt.state === 'paused')) { tVars = ts; P.vars(rt); }
      if (ts - tNet > 250) { tNet = ts; P.netStatus(); P.dashStatus(); P.dashPoll && P.dashPoll(); }
    } catch (e) { console.error(e); }
    requestAnimationFrame(frame);
  }

  /* ---------- tabs & layout ---------- */
  function setTab(name) {
    document.querySelectorAll('#rightTabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
    document.querySelectorAll('#right .pane').forEach((p) => p.classList.toggle('on', p.id === 'pane-' + name));
    if (name === 'dash') { WL.shell && WL.shell.setView('dash'); return; } if (name === 'net') P.netRender(); if (name === 'code') editor.render();
  }
  document.querySelectorAll('#rightTabs button').forEach((b) => (b.onclick = () => setTab(b.dataset.tab)));
  function showDock(name) {
    document.body.classList.remove('dock-collapsed'); $('#dockToggle').textContent = '▾';
    document.querySelectorAll('#dockTabs button[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
    document.querySelectorAll('#dock .dpane').forEach((p) => p.classList.toggle('on', p.id === 'dp-' + name));
    if (name === 'netlog') $('#netCount').hidden = true; if (name === 'out') $('#outCount').hidden = true;
    P.plotter.draw();
  }
  document.querySelectorAll('#dockTabs button[data-tab]').forEach((b) => (b.onclick = () => showDock(b.dataset.tab)));
  $('#dockToggle').onclick = () => { const c = document.body.classList.toggle('dock-collapsed'); $('#dockToggle').textContent = c ? '▴' : '▾'; };
  function splitter(el, axis) {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault(); el.setPointerCapture(e.pointerId);
      const mv = (ev) => {
        if (axis === 'x') { const pct = Math.max(25, Math.min(75, ((window.innerWidth - ev.clientX) / window.innerWidth) * 100)); document.documentElement.style.setProperty('--rw', pct + '%'); }
        else { const px = Math.max(80, Math.min(window.innerHeight - 220, window.innerHeight - ev.clientY)); document.documentElement.style.setProperty('--dockh', px + 'px'); document.body.classList.remove('dock-collapsed'); }
        editor.render();
      };
      const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); };
      el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up);
    });
  }
  splitter($('#vsplit'), 'x'); splitter($('#hsplit'), 'y');
  window.addEventListener('resize', () => editor.render());

  /* ---------- project persistence ---------- */
  function serialize() {
    return { v: 1, board: S.boardId, bp: [S.board.x, S.board.y, S.board.rot], parts: S.parts.map((p) => ({ id: p.id, type: p.type, x: p.x, y: p.y, rot: p.rot, props: p.props })), wires: S.wires, code: editor.getValue(),
      dash: S.dash.map((w) => { const o = Object.assign({}, w); Object.keys(o).filter((k) => k[0] === '_').forEach((k) => delete o[k]); return o; }), net: net.cfg };
  }
  function loadProject(o, fit) {
    o = WL.guard.cleanProject(o);
    if (S.rt) { S.rt.stop(); }
    sim.resetPower(false);
    S.boardId = WL.BOARDS[o.board] ? o.board : 'uno'; S.board.type = S.boardId; S.board.rot = o.bp ? o.bp[2] : 0; S.board.x = o.bp ? o.bp[0] : 40; S.board.y = o.bp ? o.bp[1] : 40;
    S.parts = []; S.wires = []; S.sel = null; S.undo = []; S.redo = [];
    (o.parts || []).forEach((p) => { if (WL.PARTS[p.type]) W.addPart(p.type, p.x, p.y, p.props, p.rot, p.id).x = p.x; });
    S.parts.forEach((p, i) => { const q = o.parts[i]; if (q) { p.x = q.x; p.y = q.y; } });
    (o.wires || []).forEach((w) => { const x = W.addWire(w.a, w.b, w.color, true); });
    S.code = o.code || ''; editor.setValue(S.code); editor.clearBps(); editor.setErrors([]); showProblems([]);
    S.dash = (o.dash || []).map((w) => Object.assign({ id: 'w' + Math.random().toString(36).slice(2, 8) }, w));
    net.setCfg(o.net); net.retained = {};
    $('#boardSel').value = S.boardId;
    W.syncSim(); W.renderAll(); renderBoardSel(); P.dashBind(); P.dashRender(); P.netRender(); W.renderLive(); W.showInspector();
    P.serialReset(); P.varsReset(); setState('stopped'); if (fit !== false) setTimeout(W.fit, 30);
  }
  let saveT = 0;
  function save() { clearTimeout(saveT); saveT = setTimeout(() => { try { WL.shell && WL.shell.autosave(serialize()); } catch (e) { console.error(e); } }, 500); }
  net.on((t) => { if (t === 'cfg') save(); });
  const download = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type || 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  $('#btnSave').onclick = () => download('wirelab-project.json', JSON.stringify(serialize(), null, 1));
  $('#btnOpen').onclick = () => $('#fileOpen').click();
  $('#fileOpen').onchange = (e) => { const f = e.target.files[0]; if (!f) return; f.text().then((t) => { try { loadProject(JSON.parse(t)); toast('Project loaded.'); } catch (err) { toast('Could not read that file: ' + err.message); } }); e.target.value = ''; };
  $('#cInfo').onclick = () => download('sketch.ino', editor.getValue(), 'text/plain');
  const STARTER = {
    uno: `void setup() {\n  pinMode(LED_BUILTIN, OUTPUT);\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  digitalWrite(LED_BUILTIN, HIGH);\n  delay(500);\n  digitalWrite(LED_BUILTIN, LOW);\n  delay(500);\n}\n`,
    wifi: `#include <WiFi.h>\n\nconst char* ssid = "Wokwi-GUEST";\nconst char* password = "";\n\nvoid setup() {\n  Serial.begin(115200);\n  WiFi.begin(ssid, password);\n  while (WiFi.status() != WL_CONNECTED) {\n    delay(500);\n    Serial.print(".");\n  }\n  Serial.println(WiFi.localIP());\n}\n\nvoid loop() {\n}\n`,
  };
  $('#btnNew').onclick = () => {
    if (!confirm('Clear the workspace and start a new project?')) return;
    const b = S.boardId, esp = b === 'esp32' || b === 'esp8266';
    let code = esp ? STARTER.wifi : STARTER.uno; if (b === 'esp8266') code = code.replace('<WiFi.h>', '<ESP8266WiFi.h>');
    loadProject({ board: b, parts: [], wires: [], code, dash: [], net: null }, true);
  };

  /* ---------- boards & examples ---------- */
  function renderBoardSel() { $('#boardSel').innerHTML = Object.values(WL.BOARDS).map((b) => `<option value="${b.id}"${b.id === S.boardId ? ' selected' : ''}>${b.name}</option>`).join(''); }
  function switchBoard(id) {
    if (!WL.BOARDS[id] || id === S.boardId) return;
    if (S.rt && S.rt.state !== 'stopped') stop();
    W.pushUndo(); S.boardId = id; S.board.type = id; $('#boardSel').value = id;
    const def = WL.BOARDS[id], names = new Set(def.pins.map((p) => p.n)), before = S.wires.length;
    S.wires = S.wires.filter((w) => [w.a, w.b].every((r) => !r.startsWith('board.') || names.has(r.slice(6))));
    if (before !== S.wires.length) toast(`${before - S.wires.length} wire(s) removed because ${def.short} has no such pin.`);
    W.syncSim(); W.renderAll(); W.buildPalette($('#palSearch').value); W.changed(); P.dashRender(); setTimeout(W.fit, 20);
  }
  $('#boardSel').onchange = (e) => switchBoard(e.target.value);
  /* ---------- help ---------- */
  $('#btnHelp').onclick = () => {
    $('#modalCard').innerHTML = `<h2>WireLab quick guide</h2>
<h4>Build</h4><p>Drag parts from the left onto the board area. Click a pin, then another pin to draw a wire (or drag from pin to pin). Click a wire or part to edit it; <kbd>R</kbd> rotates, <kbd>Del</kbd> removes, <kbd>Ctrl</kbd>+<kbd>Z</kbd> undoes. Scroll to zoom, drag the background to pan.</p>
<h4>Run</h4><p><kbd>Ctrl</kbd>+<kbd>Enter</kbd> compiles the sketch and powers the circuit. A real DC solver computes every voltage, so LEDs without resistors burn out, floating inputs read 0 and a missing GND wire means nothing works. Click a pushbutton cap, drag a potentiometer knob, or use the sliders at the bottom for temperature, distance, light…</p>
<h4>Code &amp; debug</h4><p>Write Arduino C++ (setup/loop, Serial, Servo, DHT, LiquidCrystal_I2C, WiFi, PubSubClient, HTTPClient, Blynk…). Click the line-number gutter for a breakpoint; <kbd>F10</kbd> steps, <kbd>F8</kbd> continues. Global and local variables show live under the editor. Use the speed selector to fast-forward long delays.</p>
<h4>IoT</h4><p>ESP32 / ESP8266 sketches talk to a virtual cloud: Wi-Fi access points, an MQTT broker, Blynk and HTTP. Use the <b>Dashboard Designer</b> section for gauges, charts and switches bound to MQTT topics, Adafruit IO feeds, Blynk pins or board pins, and the <b>Network</b> tab to break Wi-Fi, internet or the broker, add latency and packet loss. Everything is visible in the <b>Network log</b>.</p>
<p style="text-align:right"><button class="primary" onclick="document.getElementById('modal').hidden=true">Got it</button></p>`;
    $('#modal').hidden = false;
  };

  /* ---------- hooks used by workspace ---------- */
  WL.ui = { afterStructure() { W.renderLive(); W.showInspector(); save(); }, renderLive: (v) => W.renderLive(v), save, switchBoard, start, stop, toast, setTab, showDock, serialize, loadProject, editor, setState, clone };

  /* ---------- boot ---------- */
  W.buildPalette(); renderBoardSel(); P.dashBind(); P.netRender();
  try {
    const hx = /ex=([\w-]+)/.exec(location.hash); let ex = WL.EXAMPLES.find((x) => x.id === (hx ? hx[1] : 'uno-blink')); if (WL.resolveExample) ex = WL.resolveExample(ex);
    loadProject({ board: ex.board, parts: ex.parts, wires: ex.wires.map(([a, b]) => ({ a, b })), code: ex.code, dash: clone(ex.dashboard || []), net: null }, true);
  } catch (e) { console.error(e); }
  setState('stopped'); setTab('code'); showDock('serial');
  requestAnimationFrame(frame);
  window.WLApp = { start, stop, toast, loadProject, serialize };
})();
