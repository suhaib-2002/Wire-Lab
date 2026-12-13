/* WireLab – app shell: login guard, section navigation (Projects / Circuit Designer / Dashboard Designer),
   per-user project library, autosave, user menu. */
(function () {
  const WL = (globalThis.WL = globalThis.WL || {});
  const $ = (s, r) => (r || document).querySelector(s);
  const A = WL.auth, S = WL.S, esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

  /* ---------- login guard ---------- */
  const q = new URLSearchParams(location.search);
  if (!A.current() && (q.has('guest') || /autorun/.test(location.hash))) A.guest();      // test hooks
  const user = A.current();
  if (!user) { location.replace('index.html#login'); return; }
  $('#userName').textContent = user.name.split(' ')[0]; $('#userAv').textContent = user.name.trim()[0].toUpperCase();
  $('#umName').textContent = user.name; $('#umEmail').textContent = user.email;

  const shell = (WL.shell = { view: 'circuit', id: null, lastJson: '' });
  const STARTER = {
    avr: '// Blink the on-board LED and talk to the Serial Monitor\nvoid setup() {\n  pinMode(LED_BUILTIN, OUTPUT);\n  Serial.begin(9600);\n  Serial.println("Hello from WireLab!");\n}\n\nvoid loop() {\n  digitalWrite(LED_BUILTIN, HIGH);\n  delay(500);\n  digitalWrite(LED_BUILTIN, LOW);\n  delay(500);\n}\n',
    esp32: '#include <WiFi.h>\n\nconst char* ssid = "WireLab-WiFi";\nconst char* password = "wirelab123";\n\nvoid setup() {\n  Serial.begin(115200);\n  WiFi.begin(ssid, password);\n  Serial.print("Connecting");\n  while (WiFi.status() != WL_CONNECTED) {\n    delay(500);\n    Serial.print(".");\n  }\n  Serial.println();\n  Serial.print("Connected! IP: ");\n  Serial.println(WiFi.localIP());\n}\n\nvoid loop() {\n  delay(1000);\n}\n',
  };
  const blank = (board) => ({ board, parts: [], wires: [], code: board === 'esp8266' ? STARTER.esp32.replace('<WiFi.h>', '<ESP8266WiFi.h>') : board === 'esp32' ? STARTER.esp32 : STARTER.avr, dash: [], net: null });
  const fromExample = (ex) => {
    ex = WL.resolveExample ? WL.resolveExample(ex) : ex;
    return { board: ex.board, parts: ex.parts.map((p) => ({ id: p.id, type: p.type, x: p.x, y: p.y, rot: p.rot, props: p.props })), wires: ex.wires.map(([a, b]) => ({ a, b })), code: ex.code, dash: WL.ui.clone(ex.dashboard || []), net: null };
  };

  /* ---------- views ---------- */
  shell.setView = function (v) {
    shell.view = v; document.body.classList.remove('v-projects', 'v-circuit', 'v-dash', 'v-guide'); document.body.classList.add('v-' + v);
    document.querySelectorAll('#navTabs button').forEach((b) => b.classList.toggle('on', b.dataset.view === v));
    const inProj = v !== 'projects' && v !== 'guide' && shell.id; $('#projName').hidden = !inProj; $('#saveState').hidden = !inProj; $('#navRunBox').hidden = true;
    if (v === 'projects') renderProjects();
    if (v === 'guide') WL.guide.render();
    if (v === 'dash') { WL.panels.dashRender(); WL.panels.dashDesigner.setMode(WL.panels.dashDesigner.state.mode); }
    if (v === 'circuit') { WL.ui.editor.render(); WL.ws.renderAll(); }
    document.body.classList.toggle('dedit', v === 'dash' && WL.panels.dashDesigner.state.mode === 'edit');
    if (v === 'circuit' && !shell.id) { /* scratch space – not saved */ }
    window.dispatchEvent(new Event('resize'));
  };
  document.querySelectorAll('#navTabs button').forEach((b) => (b.onclick = () => {
    if (b.dataset.view !== 'projects' && b.dataset.view !== 'guide' && !shell.id) { WL.ui.toast('Open or create a project first.'); shell.setView('projects'); return; }
    shell.setView(b.dataset.view);
  }));

  /* ---------- projects ---------- */
  const when = (t) => { const d = (Date.now() - t) / 1000; if (d < 60) return 'just now'; if (d < 3600) return Math.floor(d / 60) + ' min ago'; if (d < 86400) return Math.floor(d / 3600) + ' h ago'; return new Date(t).toLocaleDateString(); };
  function thumb(p) {
    const d = p.data, b = d && WL.BOARDS[d.board]; if (!b) return '';
    return `<svg viewBox="-14 -6 ${b.w + 28} ${b.h + 12}">${b.art(null, {})}</svg>`;
  }
  function renderProjects() {
    const list = A.list(), box = $('#view-projects');
    box.innerHTML = `<div class="ph">
<h1>Welcome, ${esc(user.name.split(' ')[0])} 👋</h1><div class="sub">Open a project, or start a new circuit. Everything is saved to your account automatically.</div>
<h2>Your projects <span class="pill">${list.length}</span></h2>
<div class="pgrid"><div class="pcard new" id="pNew"><span class="plus">+</span>New project</div>
${list.map((p) => `<div class="pcard" data-open="${p.id}"><div class="th">${thumb(p)}</div><div class="bd"><b>${esc(p.name)}</b><small>${esc((WL.BOARDS[p.data && p.data.board] || {}).name || '')} · ${(p.data && p.data.parts ? p.data.parts.length : 0)} parts · ${when(p.updated)}</small></div><div class="acts"><button data-dup="${p.id}">Duplicate</button><button data-del="${p.id}" class="danger">Delete</button></div></div>`).join('')}</div>
${list.length ? '' : '<div class="empty" style="margin-top:16px">No projects yet – create one, or start from a template below.</div>'}
<div class="gstart"><div><b>New to WireLab?</b><span>Learn how to add components, wire them, write code and run – plus ready-made wiring &amp; code for every sensor.</span></div><button class="primary" id="pGuide">Open the guide →</button></div></div>`;
    $('#pNew').onclick = newDialog; $('#pGuide').onclick = () => shell.setView('guide');
    box.querySelectorAll('[data-open]').forEach((c) => (c.onclick = (e) => { if (e.target.closest('button')) return; openProject(c.dataset.open); }));
    box.querySelectorAll('[data-dup]').forEach((b) => (b.onclick = () => { A.duplicate(b.dataset.dup); renderProjects(); }));
    box.querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => { const p = A.get(b.dataset.del); if (p && confirm('Delete "' + p.name + '"? This cannot be undone.')) { A.remove(p.id); if (shell.id === p.id) { shell.id = null; history.replaceState(null, '', 'app.html'); } renderProjects(); } }));
  }
  function newDialog() {
    const m = $('#modal'), c = $('#modalCard');
    c.innerHTML = `<h2>New project</h2>
<div class="nrow"><label>Name</label><input id="npName" value="My project" style="flex:1"></div>
<div class="nrow"><label>Board</label><select id="npBoard" style="flex:1">${Object.values(WL.BOARDS).map((b) => `<option value="${b.id}">${b.name}${b.wifi ? ' (Wi-Fi)' : ''}</option>`).join('')}</select></div>
<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px"><button id="npCancel">Cancel</button><button class="primary" id="npOk">Create project</button></div>`;
    m.hidden = false; $('#npName').focus(); $('#npName').select();
    $('#npCancel').onclick = () => (m.hidden = true);
    const go = () => { m.hidden = true; createAndOpen($('#npName').value.trim() || 'Untitled project', blank($('#npBoard').value)); };
    $('#npOk').onclick = go; $('#npName').onkeydown = (e) => { if (e.key === 'Enter') go(); };
  }
  $('#modal').addEventListener('mousedown', (e) => { if (e.target.id === 'modal') $('#modal').hidden = true; });
  function createAndOpen(name, data, ex) {
    const p = A.create(name, data); openProject(p.id);
    if (ex) { WL.ui.toast(ex.desc, 7000); WL.ui.setTab('code'); WL.panels.out(ex.title + ' – ' + ex.desc); }
  }
  function openProject(id) {
    const p = A.get(id); if (!p) return;
    if (S.rt && S.rt.state !== 'stopped') WL.ui.stop();
    shell.id = id; history.replaceState(null, '', 'app.html?p=' + id);
    WL.ui.loadProject(p.data || blank('uno'), true);
    shell.lastJson = JSON.stringify(WL.ui.serialize());
    $('#projName').value = p.name; WL.ui.setTab('code');
    shell.setView('circuit'); setSaved('Saved');
    setTimeout(() => WL.ws.fit(), 60);
  }
  function setSaved(t) { const el = $('#saveState'); el.textContent = t === 'Saved' ? '✓ Saved' : t; el.style.color = t === 'Saved' ? '' : 'var(--warn)'; }
  shell.autosave = function (data) {
    if (!shell.id) return; const j = JSON.stringify(data); if (j === shell.lastJson) return;
    setSaved('Saving…');
    const ok = A.save(shell.id, { data });
    shell.lastJson = j; setSaved(ok ? 'Saved' : '⚠ Not saved (storage full?)');
  };
  $('#projName').onchange = (e) => { const n = e.target.value.trim() || 'Untitled project'; e.target.value = n; if (shell.id) A.save(shell.id, { name: n }); };

  /* ---------- user menu ---------- */
  $('#userBtn').onclick = (e) => { e.stopPropagation(); $('#userDrop').hidden = !$('#userDrop').hidden; };
  document.addEventListener('click', () => ($('#userDrop').hidden = true));
  document.querySelectorAll('#userDrop [data-go]').forEach((b) => (b.onclick = () => shell.setView(b.dataset.go)));
  $('#umHelp').onclick = () => $('#btnHelp').click();
  $('#umOut').onclick = () => { if (S.rt) S.rt.stop(); A.logout(); location.href = 'index.html'; };
  $('#navRun').onclick = () => WL.ui.start(); $('#navStop').onclick = () => WL.ui.stop();

  /* ---------- boot ---------- */
  const want = q.get('p'), hash0 = location.hash; shell.hash0 = hash0;
  if (want && A.get(want)) openProject(want);
  else if (/autorun/.test(hash0)) {            // test hook: scratch project from an example
    const hx = /ex=([\w-]+)/.exec(hash0), ex = WL.EXAMPLES.find((x) => x.id === (hx ? hx[1] : 'uno-blink'));
    const p = A.create(ex.title, fromExample(ex)); openProject(p.id);
    if (/dash/.test(hash0)) shell.setView('dash'); if (/guide/.test(hash0)) { shell.setView('guide'); if (/recipes/.test(hash0)) setTimeout(() => document.getElementById('g-recipes').scrollIntoView(), 100); }
    setTimeout(() => WL.ui.start(), 300);
  } else shell.setView('projects');
})();

/* ---------- headless self-test hook (#selftest): exercises the designer API and reports in <title> ---------- */
(function () {
  const WL = globalThis.WL; if (!/selftest/.test(location.hash) || !WL.shell) return;
  setTimeout(() => {
    const out = [], gen = {}; const D = WL.panels.dashDesigner, S = WL.S; window.confirm = () => true;
    try {
      WL.shell.setView('dash'); WL.ui.switchBoard('esp32');
      for (const src of ['mqtt', 'adafruit', 'blynk']) {
        S.dash = []; D.state.lastSrc = src; D.addWidget('gauge'); D.addWidget('switch'); D.addWidget('led'); D.addWidget('chart');
        const sn = S.dash.map((w) => D.snippetFor(w).length).every((n) => n > 20);
        D.generateFull(); const code = WL.ui.editor.getValue(), c = WL.compile(code, 'esp32'); gen[src] = code;
        out.push(src + ':' + (c.ok ? 'compiles' : 'ERR ' + JSON.stringify(c.errors)) + (sn ? '' : ' snippets-short') + ' widgets=' + document.querySelectorAll('#dcanvas .wd').length);
      }
      D.setMode('live'); out.push('live-mode ok'); D.setMode('edit');
      { // synthetic drag + resize
        const w0 = S.dash[0], el = document.getElementById('wd-' + w0.id), x0 = w0.x, y0 = w0.y, w00 = w0.w;
        const ev = (t, x, y, tg) => (tg || document).dispatchEvent(new PointerEvent(t, { bubbles: true, clientX: x, clientY: y }));
        el.querySelector('.wh').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 100, clientY: 100 })); ev('pointermove', 172, 148); ev('pointerup', 172, 148);
        out.push('moved=' + (S.dash[0].x - x0) + ',' + (S.dash[0].y - y0));
        const el2 = document.getElementById('wd-' + w0.id); el2.querySelector('.rz').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 300, clientY: 300 })); ev('pointermove', 360, 300); ev('pointerup', 360, 300);
        out.push('resized=' + (S.dash[0].w - w00));
        // palette drop
        const n = S.dash.length; D.addWidget('slider', { x: 700, y: 500 }); out.push('added=' + (S.dash.length - n));
      }
      // projects: create via the real API and open the list
      WL.auth.create('Self-test project', WL.ui.serialize()); WL.shell.setView('projects'); out.push('cards=' + document.querySelectorAll('#view-projects .pcard').length);
      out.push('props=' + (document.querySelector('#dprops') ? document.querySelector('#dprops').children.length : 0));
    } catch (e) { out.push('EXC ' + e.message + ' ' + (e.stack || '').split('\n')[1]); }
    document.body.dataset.gen = JSON.stringify(gen); document.title = 'SELFTEST ' + out.join(' | ');
  }, 600);
})();

/* ---------- headless hook (#showsensors): lay out every sensor and test the on-part slider ---------- */
(function () {
  const WL = globalThis.WL; if (!WL.shell || !/showsensors/.test(WL.shell.hash0 || '')) return;
  setTimeout(() => {
    const W = WL.ws, S = WL.S; const m = /showsensors=([\w,]+)/.exec(WL.shell.hash0), types = m ? m[1].split(',') : ['irsensor'];
    let x = 20, out = [];
    S.parts = []; types.forEach((t) => { const d = WL.PARTS[t]; W.addPart(t, x, 300); x += d.w + 26; });
    W.renderAll(); W.select(null); S.view.s = Math.min(2.4, 760 / x); S.view.tx = 6; S.view.ty = -300 * S.view.s + 10; W.applyView();
    if (m) { document.title = 'SHOWN'; return; }
    const ir = S.parts.find((p) => p.type === 'irsensor') || S.parts[0]; if (setB) { document.title = 'B'; return; }
    const ir0 = S.parts.find((p) => p.type === 'irsensor'), g = document.getElementById('pg-' + ir.id), knob = g.querySelector('circle[data-action="slide"]');
    const r = knob.getBoundingClientRect(), ev = (t, X, Y, tg) => (tg || window).dispatchEvent(new PointerEvent(t, { bubbles: true, clientX: X, clientY: Y }));
    const track = g.querySelector('rect[data-action="slide"]').getBoundingClientRect();
    knob.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 }));
    ev('pointermove', track.right - 2, r.y + r.height / 2); ev('pointerup', track.right - 2, r.y + r.height / 2);
    out.push('IR prox after drag to right end = ' + ir.props.prox);
    knob.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: track.right - 12, clientY: r.y + r.height / 2 }));
    ev('pointermove', track.left + track.width * 0.25, r.y + r.height / 2); ev('pointerup', 0, 0);
    out.push('after drag to 25% = ' + ir.props.prox);
    document.title = 'SENSORS ' + out.join(' | ');
  }, 700);
})();
