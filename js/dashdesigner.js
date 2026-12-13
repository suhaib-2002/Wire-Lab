/* WireLab – Dashboard Designer: drag & drop widget canvas, data-source binding (MQTT / Adafruit IO / Blynk / board pin),
   live mode, connection settings and generated device code. */
(function () {
  const WL = (globalThis.WL = globalThis.WL || {});
  const $ = (s, r) => (r || document).querySelector(s);
  const S = WL.S, net = WL.net, P = WL.panels, D = P.dash;
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const GRID = 12;
  const snap = (v) => Math.round(v / GRID) * GRID;

  const ic = {
    gauge: '<svg width="26" height="20" viewBox="0 0 26 20"><path d="M3 17a10 10 0 0 1 20 0" stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round" opacity=".35"/><path d="M3 17a10 10 0 0 1 12-9.8" stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round"/></svg>',
    value: '<b style="font-size:17px">42</b>', bar: '<svg width="26" height="12"><rect width="26" height="8" y="2" rx="4" fill="currentColor" opacity=".3"/><rect width="16" height="8" y="2" rx="4" fill="currentColor"/></svg>',
    chart: '<svg width="26" height="18"><path d="M1 14 7 8l5 4 6-9 7 6" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    switch: '<svg width="26" height="14"><rect width="26" height="14" rx="7" fill="currentColor"/><circle cx="19" cy="7" r="5" fill="#0f151d"/></svg>',
    button: '<svg width="26" height="16"><rect width="26" height="16" rx="5" fill="currentColor"/></svg>',
    slider: '<svg width="26" height="12"><rect y="5" width="26" height="3" rx="1.5" fill="currentColor" opacity=".35"/><circle cx="16" cy="6.5" r="5" fill="currentColor"/></svg>',
    led: '<svg width="20" height="20"><circle cx="10" cy="10" r="7" fill="currentColor"/></svg>',
    text: '<svg width="26" height="18"><path d="M1 3h24M1 9h18M1 15h22" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  };
  const TYPES = {
    gauge: { name: 'Gauge', sub: 'Show a value on a dial', w: 240, h: 192, min: 0, max: 100 },
    value: { name: 'Number', sub: 'Big readout', w: 204, h: 120 },
    bar: { name: 'Bar', sub: 'Level / progress', w: 264, h: 120, min: 0, max: 100 },
    chart: { name: 'Line chart', sub: 'Value over time', w: 384, h: 216, min: 0, max: 100 },
    switch: { name: 'Switch', sub: 'On / off control', w: 192, h: 120, ctl: true, on: 'on', off: 'off' },
    button: { name: 'Button', sub: 'Momentary push', w: 192, h: 120, ctl: true, on: '1', off: '0' },
    slider: { name: 'Slider', sub: 'Send a number', w: 264, h: 120, ctl: true, min: 0, max: 100 },
    led: { name: 'LED indicator', sub: 'Light when on', w: 156, h: 120, on: 'on', off: 'off' },
    text: { name: 'Log', sub: 'Scrolling messages', w: 324, h: 204 },
  };
  const SRC = { mqtt: 'MQTT', adafruit: 'Adafruit IO', blynk: 'Blynk', pin: 'Board pin' };
  const dd = { mode: 'edit', sel: null, lastSrc: 'mqtt' };
  const byId = (id) => S.dash.find((w) => w.id === id);
  const slug = (s) => String(s || 'value').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'value';
  const save = () => WL.ui.save();

  /* ---------- palette ---------- */
  function buildPalette() {
    $('#dpalList').innerHTML = Object.entries(TYPES).map(([k, t]) => `<div class="wpi" draggable="true" data-w="${k}"><div class="wi">${ic[k]}</div><div>${t.name}<small>${t.sub}</small></div></div>`).join('');
    document.querySelectorAll('#dpalList .wpi').forEach((el) => {
      el.addEventListener('dragstart', (e) => { e.dataTransfer.setData('application/x-wl-widget', el.dataset.w); e.dataTransfer.effectAllowed = 'copy'; });
      el.addEventListener('click', () => addWidget(el.dataset.w));
    });
  }

  /* ---------- model ---------- */
  function defaultsFor(type, src) {
    const t = TYPES[type], n = S.dash.length + 1, title = t.name + ' ' + n;
    const w = { id: 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4), type, title, source: src, min: t.min === undefined ? 0 : t.min, max: t.max === undefined ? 100 : t.max, unit: '', on: t.on || '1', off: t.off || '0', retain: false, w: t.w, h: t.h };
    if (src === 'mqtt') w.topic = 'wirelab/' + slug(title);
    else if (src === 'adafruit') w.feed = slug(title);
    else if (src === 'blynk') w.pin = Math.max(-1, ...S.dash.filter((x) => x.source === 'blynk').map((x) => +x.pin || 0)) + 1;
    else { const p = pinChoices()[0]; w.pinName = p ? p.n : ''; w.pinMode = 'level'; }
    return w;
  }
  function freeSpot(w, hint) {
    if (hint) return { x: Math.max(12, snap(hint.x - w.w / 2)), y: Math.max(12, snap(hint.y - 20)) };
    const cw = Math.max(760, ($('#dscroll').clientWidth || 900) - 40);
    let x = 24, y = 24;
    for (let tries = 0; tries < 200; tries++) {
      const hit = S.dash.find((o) => o.x !== undefined && x < o.x + o.w && x + w.w > o.x && y < o.y + o.h && y + w.h > o.y);
      if (!hit) break; x = hit.x + hit.w + 24; if (x + w.w > cw) { x = 24; y = hit.y + hit.h + 24; if (tries > 40) y += 24; }
    }
    return { x, y };
  }
  function ensureLayout() {
    S.dash.forEach((w) => {
      if (!w.id) w.id = 'w' + Math.random().toString(36).slice(2, 8);
      const t = TYPES[w.type] || TYPES.value; if (!w.source) w.source = 'mqtt';
      if (!w.w) w.w = t.w; if (!w.h) w.h = t.h; if (w.min === undefined) w.min = 0; if (w.max === undefined) w.max = 100;
    });
    S.dash.forEach((w) => { if (w.x === undefined || w.y === undefined) { const p = freeSpot(w); w.x = p.x; w.y = p.y; } });
  }
  function addWidget(type, at) {
    const w = defaultsFor(type, dd.lastSrc === 'pin' && TYPES[type].ctl ? 'mqtt' : dd.lastSrc);
    const p = freeSpot(w, at); w.x = p.x; w.y = p.y; S.dash.push(w);
    dd.mode === 'live' && setMode('edit');
    P.dashBind(); render(); select(w.id); save();
  }

  /* ---------- canvas ---------- */
  const srcLabel = (w) => (w.source === 'mqtt' ? w.topic : w.source === 'adafruit' ? 'feeds/' + w.feed : w.source === 'blynk' ? 'V' + w.pin : w.pinName ? w.pinName : '—');
  function render() {
    ensureLayout();
    const cv = $('#dcanvas'); if (!cv) return;
    const keep = $('#dempty');
    cv.innerHTML = '';
    cv.appendChild(keep); keep.hidden = S.dash.length > 0;
    S.dash.forEach((w) => {
      const el = document.createElement('div');
      el.className = 'wd' + (dd.sel === w.id ? ' sel' : ''); el.id = 'wd-' + w.id; el.dataset.id = w.id;
      el.style.cssText = `left:${w.x}px;top:${w.y}px;width:${w.w}px;height:${w.h}px`;
      el.innerHTML = `<button class="del" data-del="${w.id}" title="Delete widget">✕</button><div class="wh"><span>${esc(w.title)}</span><span class="src">${esc(srcLabel(w))}</span></div><div class="wb"></div><i class="rz"></i>`;
      cv.appendChild(el);
    });
    let mx = 1400, my = 1000; S.dash.forEach((w) => { mx = Math.max(mx, w.x + w.w + 200); my = Math.max(my, w.y + w.h + 200); });
    cv.style.width = mx + 'px'; cv.style.height = my + 'px';
    cv.querySelectorAll('[data-del]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); removeWidget(b.dataset.del); }));
    S.dash.forEach((w) => D.paintWidget(w));
    document.body.classList.toggle('dedit', dd.mode === 'edit' && document.body.classList.contains('v-dash'));
    renderProps(); P.dashStatus(); deviceInfo();
  }
  function removeWidget(id) { S.dash = S.dash.filter((w) => w.id !== id); if (dd.sel === id) dd.sel = null; P.dashBind(); render(); save(); }
  function select(id) {
    dd.sel = id;
    document.querySelectorAll('#dcanvas .wd').forEach((el) => el.classList.toggle('sel', el.dataset.id === id));
    renderProps();
  }
  function setMode(m) {
    dd.mode = m; $('#dmEdit').classList.toggle('on', m === 'edit'); $('#dmLive').classList.toggle('on', m === 'live');
    document.body.classList.toggle('dedit', m === 'edit' && document.body.classList.contains('v-dash'));
    if (m === 'live') select(null); else renderProps();
    S.dash.forEach((w) => D.paintWidget(w));
  }

  // move / resize
  let drag = null;
  document.addEventListener('pointerdown', (e) => {
    const cv = $('#dcanvas'); if (!cv || !cv.contains(e.target)) return;
    const el = e.target.closest('.wd');
    if (dd.mode !== 'edit') return;
    if (!el) { select(null); return; }
    if (e.target.closest('[data-del]')) return;
    const w = byId(el.dataset.id); if (!w) return;
    if (dd.sel !== w.id) select(w.id);
    drag = { w, el, mode: e.target.classList.contains('rz') ? 'rz' : 'mv', sx: e.clientX, sy: e.clientY, ox: w.x, oy: w.y, ow: w.w, oh: w.h };
    e.preventDefault();
  });
  document.addEventListener('pointermove', (e) => {
    if (!drag) return; const { w, el } = drag, dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (drag.mode === 'mv') { w.x = Math.max(0, snap(drag.ox + dx)); w.y = Math.max(0, snap(drag.oy + dy)); el.style.left = w.x + 'px'; el.style.top = w.y + 'px'; }
    else { w.w = Math.max(120, snap(drag.ow + dx)); w.h = Math.max(84, snap(drag.oh + dy)); el.style.width = w.w + 'px'; el.style.height = w.h + 'px'; }
  });
  document.addEventListener('pointerup', () => {
    if (!drag) return; const d = drag; drag = null;
    if (d.w.x !== d.ox || d.w.y !== d.oy || d.w.w !== d.ow || d.w.h !== d.oh) { D.paintWidget(d.w); save(); render(); }
  });
  document.addEventListener('keydown', (e) => {
    if (!document.body.classList.contains('v-dash') || !dd.sel) return;
    const tag = (e.target.tagName || '').toLowerCase(); if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeWidget(dd.sel); }
  });
  // palette drop
  (function () {
    const sc = () => $('#dscroll'), cv = () => $('#dcanvas');
    document.addEventListener('dragover', (e) => { if (cv() && cv().contains(e.target) && [...e.dataTransfer.types].includes('application/x-wl-widget')) { e.preventDefault(); cv().classList.add('drop'); } });
    document.addEventListener('dragleave', (e) => { if (e.target === cv()) cv().classList.remove('drop'); });
    document.addEventListener('drop', (e) => {
      if (!cv() || !cv().contains(e.target)) return; const t = e.dataTransfer.getData('application/x-wl-widget'); cv().classList.remove('drop'); if (!t) return;
      e.preventDefault(); const r = cv().getBoundingClientRect(); addWidget(t, { x: e.clientX - r.left, y: e.clientY - r.top });
    });
  })();

  /* ---------- properties panel ---------- */
  function pinChoices() { return WL.BOARDS[S.boardId].pins.filter((p) => p.kind === 'io' || /^[0-9]$/.test(p.n)); }
  function fld(label, inner) { return `<div class="pf"><label>${label}</label>${inner}</div>`; }
  function renderProps() {
    const pane = $('#dprops'); if (!pane) return;
    const w = dd.sel ? byId(dd.sel) : null; let h = '';
    if (w) h += widgetPanel(w);
    else h += `<h3>Dashboard</h3><div class="hintbox">${S.dash.length ? 'Select a widget to edit its title, range and data source.' : 'Drag widgets from the left onto the canvas. Then pick where each one gets its data: an MQTT topic, an Adafruit IO feed, a Blynk virtual pin, or a pin of your simulated board.'}<br><br><b>Design</b> mode moves &amp; resizes widgets. <b>Live</b> mode lets you click switches and sliders while the simulation runs.</div>`;
    h += connectionsPanel(!w);
    pane.innerHTML = h; wireProps(w);
  }
  function widgetPanel(w) {
    const t = TYPES[w.type] || TYPES.value, ctl = !!t.ctl, showRange = ['gauge', 'bar', 'chart', 'slider'].includes(w.type);
    let h = `<h3>${t.name} <button class="danger" id="pDel">Delete</button></h3>`;
    h += fld('Title', `<input type="text" data-f="title" value="${esc(w.title)}">`);
    h += fld('Type', `<select data-f="type">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}"${k === w.type ? ' selected' : ''}>${v.name}</option>`).join('')}</select>`);
    h += `<div class="pf" style="margin-bottom:0"><label style="flex:none">Data source</label></div><div class="srcseg">${Object.entries(SRC).map(([k, v]) => `<button data-src="${k}" class="${w.source === k ? 'on' : ''}"${k === 'pin' && ctl ? ' disabled title="Board pins are read-only – use MQTT, Adafruit IO or Blynk for controls"' : ''}>${v}</button>`).join('')}</div>`;
    if (w.source === 'mqtt') h += fld('Topic', `<input type="text" data-f="topic" value="${esc(w.topic)}">`) + (ctl ? fld('', `<label class="mini"><input type="checkbox" data-f="retain"${w.retain ? ' checked' : ''}> retain messages</label>`) : '');
    else if (w.source === 'adafruit') h += fld('Feed key', `<input type="text" data-f="feed" value="${esc(w.feed)}">`) + `<div class="tpv">${esc(D.topicOf(w))}</div>`;
    else if (w.source === 'blynk') h += fld('Virtual pin', `<input type="number" min="0" max="255" data-f="pin" value="${w.pin}">`);
    else {
      const pc = pinChoices();
      h += fld('Pin', `<select data-f="pinName">${pc.map((p) => `<option value="${p.n}"${p.n === w.pinName ? ' selected' : ''}>${p.n}${p.pwm ? ' (PWM)' : ''}${p.adc ? ' (ADC)' : ''}</option>`).join('')}</select>`);
      h += fld('Show', `<select data-f="pinMode"><option value="level"${w.pinMode === 'level' ? ' selected' : ''}>Logic level (0 / 1)</option><option value="duty"${w.pinMode === 'duty' ? ' selected' : ''}>PWM duty (%)</option><option value="volts"${w.pinMode === 'volts' ? ' selected' : ''}>Voltage at pin (V)</option></select>`);
      h += `<div class="hintbox">Reads the pin of the <b>${esc(WL.BOARDS[S.boardId].short)}</b> in your circuit directly – no network and no extra code. Run the simulation to see it move.</div>`;
    }
    if (showRange || w.type === 'value') h += `<div class="pf two"><label>Range / unit</label>${showRange ? `<input type="number" data-f="min" value="${w.min}" title="Minimum"><input type="number" data-f="max" value="${w.max}" title="Maximum">` : ''}<input type="text" data-f="unit" value="${esc(w.unit || '')}" placeholder="unit" title="Unit"></div>`;
    if (w.type === 'switch' || w.type === 'led' || w.type === 'button') h += `<div class="pf two"><label>On / off value</label><input type="text" data-f="on" value="${esc(w.on)}"><input type="text" data-f="off" value="${esc(w.off)}"></div>`;
    // snippet
    const sn = snippetFor(w);
    h += `<h3 style="margin-top:16px">Device code</h3><pre class="snip">${esc(sn)}</pre><div style="display:flex;gap:6px"><button id="pCopy">Copy</button><button id="pAdd" class="primary">Add to sketch</button><button id="pDup">Duplicate</button></div>`;
    return h + '<hr style="border:none;border-top:1px solid var(--bd);margin:16px 0 4px">';
  }
  function connectionsPanel(open) {
    const c = net.cfg;
    return `<details class="cx" ${open ? 'open' : ''}><summary>Connections &amp; accounts</summary><div class="in">
 <div class="mini" style="margin:4px 0 8px">The simulated cloud only accepts devices that use these credentials – just like the real services.</div>
 <div class="pf"><label>MQTT broker</label><select id="cxBroker">${c.brokers.filter((b) => b !== 'io.adafruit.com').map((b) => `<option${b === (dd.broker || 'broker.hivemq.com') ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select></div>
 <div class="pf"><label>MQTT user</label><input type="text" id="cxMu" value="${esc(c.brokerUser)}" placeholder="(anonymous)"></div>
 <div class="pf"><label>MQTT pass</label><input type="text" id="cxMp" value="${esc(c.brokerPass)}"></div>
 <hr style="border:none;border-top:1px solid var(--bd);margin:10px 0">
 <div class="pf"><label>Adafruit user</label><input type="text" id="cxAu" value="${esc(c.aioUser)}"></div>
 <div class="pf"><label>AIO key</label><input type="text" id="cxAk" value="${esc(c.aioKey)}"></div>
 <div class="mini">Server <b>io.adafruit.com</b>, port 1883. Feeds are <code>${esc(c.aioUser || 'user')}/feeds/&lt;key&gt;</code>.</div>
 <hr style="border:none;border-top:1px solid var(--bd);margin:10px 0">
 <div class="pf"><label>Blynk token</label><input type="text" id="cxBt" value="${esc(c.blynkToken)}" placeholder="(accept any token)"></div>
 <div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap"><button id="cxGen" class="primary">Generate full sketch</button><button id="cxNet">Network settings…</button></div>
 <div class="mini" style="margin-top:6px">“Generate full sketch” writes a complete ${WL.BOARDS[S.boardId].wifi ? esc(WL.BOARDS[S.boardId].short) : 'ESP32'} program for the sources your widgets use.</div>
</div></details>`;
  }
  function wireProps(w) {
    const pane = $('#dprops');
    pane.querySelectorAll('[data-f]').forEach((inp) => {
      const k = inp.dataset.f;
      const handler = () => {
        if (!w) return; let v = inp.type === 'checkbox' ? inp.checked : inp.value;
        if (['min', 'max', 'pin'].includes(k)) v = parseFloat(v) || 0;
        if (k === 'type') { const t = TYPES[v]; w.type = v; w.w = t.w; w.h = t.h; if (t.ctl && w.source === 'pin') { w.source = 'mqtt'; w.topic = 'wirelab/' + slug(w.title); } if (t.min !== undefined) { w.min = t.min; w.max = t.max; } if (t.on !== undefined) { w.on = t.on; w.off = t.off || '0'; } P.dashBind(); render(); save(); return; }
        w[k] = v;
        if (k === 'feed') { w.feed = slug(v) || ''; }
        const el = $('#wd-' + w.id); if (el) { el.querySelector('.wh span').textContent = w.title; el.querySelector('.src').textContent = srcLabel(w); }
        if (['topic', 'feed', 'pin', 'pinName', 'pinMode', 'retain'].includes(k)) { P.dashBind(); w._v = undefined; w._h = []; }
        D.paintWidget(w);
        if (k === 'feed' || k === 'topic' || k === 'pin') { const sn = pane.querySelector('pre.snip'); if (sn) sn.textContent = snippetFor(w); const tv = pane.querySelector('.tpv'); if (tv) tv.textContent = D.topicOf(w); }
        save();
      };
      inp.addEventListener(inp.tagName === 'SELECT' || inp.type === 'checkbox' ? 'change' : 'input', handler);
    });
    pane.querySelectorAll('[data-src]').forEach((b) => (b.onclick = () => {
      if (!w || b.disabled) return; dd.lastSrc = b.dataset.src; const d = defaultsFor(w.type, b.dataset.src);
      w.source = b.dataset.src; ['topic', 'feed', 'pin', 'pinName', 'pinMode'].forEach((k) => delete w[k]);
      ['topic', 'feed', 'pin', 'pinName', 'pinMode'].forEach((k) => { if (d[k] !== undefined) w[k] = d[k]; });
      if (w.source === 'mqtt') w.topic = 'wirelab/' + slug(w.title); if (w.source === 'adafruit') w.feed = slug(w.title);
      w._v = undefined; w._h = []; P.dashBind(); render(); save();
    }));
    const on = (id, fn) => { const el = $(id); if (el) el.onclick = fn; };
    on('#pDel', () => w && removeWidget(w.id));
    on('#pDup', () => { if (!w) return; const c = Object.assign({}, w, { id: 'w' + Date.now().toString(36), x: w.x + 24, y: w.y + 24 }); Object.keys(c).filter((k) => k[0] === '_').forEach((k) => delete c[k]); if (c.feed) c.feed += '-2'; if (c.topic) c.topic += '-2'; S.dash.push(c); P.dashBind(); render(); select(c.id); save(); });
    on('#pCopy', () => { const t = snippetFor(w); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => WL.ui.toast('Code copied.'), () => WL.ui.toast('Select the code and press Ctrl+C.')); });
    on('#pAdd', () => { const ed = WL.ui.editor; ed.setValue(ed.getValue().replace(/\s*$/, '') + '\n\n' + snippetFor(w) + '\n'); WL.ui.toast('Snippet added to the end of your sketch – move the lines to the right places (see the comments).', 6000); });
    on('#cxGen', generateFull); on('#cxNet', () => { WL.shell.setView('circuit'); WL.ui.setTab('net'); });
    const cfg = (id, k) => { const el = $(id); if (el) el.onchange = () => { net.cfg[k] = el.value.trim(); net.emit('cfg'); P.dashBind(); renderProps(); }; };
    cfg('#cxMu', 'brokerUser'); cfg('#cxMp', 'brokerPass'); cfg('#cxAu', 'aioUser'); cfg('#cxAk', 'aioKey'); cfg('#cxBt', 'blynkToken');
    const br = $('#cxBroker'); if (br) br.onchange = () => (dd.broker = br.value);
  }

  /* ---------- code generation ---------- */
  const isCtl = (w) => !!(TYPES[w.type] || {}).ctl;
  function ident(s) { return (slug(s).replace(/-/g, '_') || 'v').replace(/^(\d)/, '_$1'); }
  function snippetFor(w) {
    const t = TYPES[w.type] || TYPES.value, ctl = isCtl(w), nm = ident(w.title), pay = (x) => String(x).replace(/"/g, '\\"');
    if (w.source === 'pin') return `// "${w.title}" reads pin ${w.pinName} of the simulated board directly.\n// No code needed – just drive that pin from your sketch, e.g.\n//   pinMode(${(WL.BOARDS[S.boardId].pins.find((p) => p.n === w.pinName) || {}).num ?? 2}, OUTPUT);`;
    if (w.source === 'mqtt') return ctl
      ? `// "${w.title}" sends "${pay(w.on)}" / "${pay(w.off)}" on topic ${w.topic}\n// setup(), after the MQTT connection is up:\nclient.subscribe("${w.topic}");\n// inside your callback(topic, payload, length):\nif (String(topic) == "${w.topic}") {\n  String msg;\n  for (unsigned int i = 0; i < length; i++) msg += (char)payload[i];\n  Serial.println(msg);   // use msg here\n}`
      : `// "${w.title}" listens to topic ${w.topic}\n// in loop(), when you have a new reading:\nclient.publish("${w.topic}", String(value).c_str());`;
    if (w.source === 'adafruit') return ctl
      ? `// "${w.title}" – Adafruit IO feed ${w.feed}\n// global:\nAdafruit_MQTT_Subscribe ${nm} = Adafruit_MQTT_Subscribe(&mqtt, AIO_USERNAME "/feeds/${w.feed}");\n// setup():\nmqtt.subscribe(&${nm});\n// loop():\nAdafruit_MQTT_Subscribe *sub;\nwhile ((sub = mqtt.readSubscription(200))) {\n  if (sub == &${nm}) {\n    Serial.println((char *)${nm}.lastread);   // "${pay(w.on)}" / "${pay(w.off)}"\n  }\n}`
      : `// "${w.title}" – Adafruit IO feed ${w.feed}\n// global:\nAdafruit_MQTT_Publish ${nm} = Adafruit_MQTT_Publish(&mqtt, AIO_USERNAME "/feeds/${w.feed}");\n// loop():\n${nm}.publish(value);`;
    return ctl
      ? `// "${w.title}" – Blynk virtual pin V${w.pin}\nBLYNK_WRITE(V${w.pin}) {\n  int value = param.asInt();\n  Serial.println(value);   // use value here\n}`
      : `// "${w.title}" – Blynk virtual pin V${w.pin}\n// in a timer function:\nBlynk.virtualWrite(V${w.pin}, value);`;
  }
  function generateFull() {
    const ws = S.dash.filter((w) => w.source !== 'pin');
    if (!ws.length) { WL.ui.toast('Add at least one MQTT, Adafruit IO or Blynk widget first.'); return; }
    const count = { mqtt: 0, adafruit: 0, blynk: 0 }; ws.forEach((w) => count[w.source]++);
    const src = Object.keys(count).sort((a, b) => count[b] - count[a])[0], use = ws.filter((w) => w.source === src);
    const b = WL.BOARDS[S.boardId], esp8266 = S.boardId === 'esp8266', c = net.cfg;
    if (!b.wifi) { WL.ui.toast('Switch to an ESP32 or ESP8266 board in the Circuit Designer first – ' + b.short + ' has no Wi-Fi.', 6000); return; }
    const ap = c.aps.find((a) => a.enabled && !a.open) || c.aps[0], wifiH = esp8266 ? 'ESP8266WiFi.h' : 'WiFi.h';
    const outs = use.filter((w) => !isCtl(w)), ins = use.filter(isCtl);
    const rnd = (w) => (w.type === 'gauge' || w.type === 'bar' || w.type === 'chart' || w.type === 'value' ? `random(${Math.round(w.min * 10)}, ${Math.round(w.max * 10)}) / 10.0` : w.type === 'led' ? `random(0, 2) ? "${w.on}" : "${w.off}"` : `random(0, 100)`);
    let out = `// Generated by WireLab Dashboard Designer – ${src === 'mqtt' ? 'MQTT' : src === 'adafruit' ? 'Adafruit IO' : 'Blynk'}\n`;
    const led = 2;
    if (src === 'mqtt') {
      const host = dd.broker || 'broker.hivemq.com';
      out += `#include <${wifiH}>\n#include <PubSubClient.h>\n\nconst char* ssid = "${ap.ssid}";\nconst char* password = "${ap.pass}";\nconst char* mqtt_server = "${host}";\n\nWiFiClient espClient;\nPubSubClient client(espClient);\n\nvoid callback(char* topic, byte* payload, unsigned int length) {\n  String msg;\n  for (unsigned int i = 0; i < length; i++) msg += (char)payload[i];\n  Serial.print(topic); Serial.print(" -> "); Serial.println(msg);\n`;
      ins.forEach((w, i) => { out += `  if (String(topic) == "${w.topic}") {\n    // "${w.title}"\n${i === 0 ? `    digitalWrite(${led}, msg == "${w.on}" ? HIGH : LOW);\n` : ''}  }\n`; });
      out += `}\n\nvoid reconnect() {\n  while (!client.connected()) {\n    Serial.print("Connecting to MQTT...");\n    if (client.connect("wirelab-device"${c.brokerUser ? `, "${c.brokerUser}", "${c.brokerPass}"` : ''})) {\n      Serial.println("connected");\n${ins.map((w) => `      client.subscribe("${w.topic}");`).join('\n')}\n    } else {\n      Serial.print("failed, rc="); Serial.println(client.state());\n      delay(2000);\n    }\n  }\n}\n\nvoid setup() {\n  Serial.begin(115200);\n  pinMode(${led}, OUTPUT);\n  WiFi.begin(ssid, password);\n  while (WiFi.status() != WL_CONNECTED) { delay(500); Serial.print("."); }\n  Serial.println("\\nWiFi connected");\n  client.setServer(mqtt_server, 1883);\n  client.setCallback(callback);\n}\n\nunsigned long lastMsg = 0;\n\nvoid loop() {\n  if (!client.connected()) reconnect();\n  client.loop();\n  if (millis() - lastMsg > 2000) {\n    lastMsg = millis();\n${outs.map((w, i) => `    auto v${i} = ${rnd(w)};   // TODO: replace with a real sensor reading\n    client.publish("${w.topic}", String(v${i}).c_str());`).join('\n')}\n  }\n}\n`;
    } else if (src === 'adafruit') {
      out += `#include <${wifiH}>\n#include "Adafruit_MQTT.h"\n#include "Adafruit_MQTT_Client.h"\n\n#define WLAN_SSID  "${ap.ssid}"\n#define WLAN_PASS  "${ap.pass}"\n#define AIO_SERVER     "io.adafruit.com"\n#define AIO_SERVERPORT 1883\n#define AIO_USERNAME   "${c.aioUser}"\n#define AIO_KEY        "${c.aioKey}"\n\nWiFiClient client;\nAdafruit_MQTT_Client mqtt(&client, AIO_SERVER, AIO_SERVERPORT, AIO_USERNAME, AIO_KEY);\n\n`;
      const seen = {}; use.forEach((w) => { if (seen[w.feed]) return; seen[w.feed] = 1; out += isCtl(w) ? `Adafruit_MQTT_Subscribe ${ident(w.feed)} = Adafruit_MQTT_Subscribe(&mqtt, AIO_USERNAME "/feeds/${w.feed}");\n` : `Adafruit_MQTT_Publish ${ident(w.feed)} = Adafruit_MQTT_Publish(&mqtt, AIO_USERNAME "/feeds/${w.feed}");\n`; });
      out += `\nvoid MQTT_connect() {\n  if (mqtt.connected()) return;\n  Serial.print("Connecting to Adafruit IO... ");\n  int8_t ret;\n  while ((ret = mqtt.connect()) != 0) {\n    Serial.println(mqtt.connectErrorString(ret));\n    mqtt.disconnect();\n    delay(3000);\n  }\n  Serial.println("connected!");\n}\n\nvoid setup() {\n  Serial.begin(115200);\n  pinMode(${led}, OUTPUT);\n  WiFi.begin(WLAN_SSID, WLAN_PASS);\n  while (WiFi.status() != WL_CONNECTED) { delay(500); Serial.print("."); }\n  Serial.println("\\nWiFi connected");\n${ins.map((w) => `  mqtt.subscribe(&${ident(w.feed)});`).join('\n')}\n}\n\nunsigned long lastSend = 0;\n\nvoid loop() {\n  MQTT_connect();\n`;
      if (ins.length) { out += `  Adafruit_MQTT_Subscribe *sub;\n  while ((sub = mqtt.readSubscription(200))) {\n`; ins.forEach((w, i) => { out += `    if (sub == &${ident(w.feed)}) {\n      Serial.print("${w.feed}: "); Serial.println((char *)${ident(w.feed)}.lastread);\n${i === 0 ? `      digitalWrite(${led}, strcmp((char *)${ident(w.feed)}.lastread, "${w.on}") == 0 ? HIGH : LOW);\n` : ''}    }\n`; }); out += `  }\n`; }
      out += `  if (millis() - lastSend > 3000) {\n    lastSend = millis();\n${outs.map((w) => `    ${ident(w.feed)}.publish(${rnd(w)});   // TODO: replace with a real sensor reading`).join('\n')}\n  }\n}\n`;
    } else {
      const sp = ap;
      out += `#define BLYNK_TEMPLATE_ID   "TMPL_wirelab"\n#define BLYNK_TEMPLATE_NAME "WireLab Dashboard"\n#define BLYNK_AUTH_TOKEN    "${c.blynkToken || 'wirelab-demo-token-123'}"\n\n#include <${wifiH}>\n#include <${esp8266 ? 'BlynkSimpleEsp8266.h' : 'BlynkSimpleEsp32.h'}>\n\nchar ssid[] = "${sp.ssid}";\nchar pass[] = "${sp.pass}";\nBlynkTimer timer;\n\n`;
      ins.forEach((w, i) => { out += `// "${w.title}"\nBLYNK_WRITE(V${w.pin}) {\n  int value = param.asInt();\n${i === 0 ? `  digitalWrite(${led}, value);\n` : ''}  Serial.print("V${w.pin} = "); Serial.println(value);\n}\n\n`; });
      out += `void sendData() {\n${outs.map((w) => `  Blynk.virtualWrite(V${w.pin}, ${rnd(w)});   // "${w.title}" – TODO: real sensor reading`).join('\n')}\n}\n\nvoid setup() {\n  Serial.begin(115200);\n  pinMode(${led}, OUTPUT);\n  Blynk.begin(BLYNK_AUTH_TOKEN, ssid, pass);\n  timer.setInterval(2000L, sendData);\n}\n\nvoid loop() {\n  Blynk.run();\n  timer.run();\n}\n`;
    }
    const ed = WL.ui.editor;
    if (ed.getValue().trim() && !confirm('Replace the sketch in the Circuit Designer with the generated ' + (src === 'adafruit' ? 'Adafruit IO' : src === 'mqtt' ? 'MQTT' : 'Blynk') + ' sketch?')) return;
    ed.setValue(out); WL.ui.toast('Sketch generated. Open the Circuit Designer, add an LED on GPIO 2 if you like, and press Upload & run.', 7000);
  }

  /* ---------- toolbar ---------- */
  function deviceInfo() {
    const b = WL.BOARDS[S.boardId], el = $('#dDevice'); if (!el) return;
    el.textContent = 'Device: ' + b.name + (b.wifi ? '' : ' (no Wi-Fi – pin widgets only)');
  }
  $('#dmEdit').onclick = () => setMode('edit'); $('#dmLive').onclick = () => setMode('live');
  $('#dRun').onclick = () => WL.ui.start(); $('#dStop').onclick = () => WL.ui.stop();
  $('#dClear').onclick = () => { if (S.dash.length && confirm('Remove all widgets from this dashboard?')) { S.dash = []; dd.sel = null; P.dashBind(); render(); save(); } };

  P.dashRender = render;
  P.dashDesigner = { render, select, setMode, buildPalette, state: dd, snippetFor, generateFull, addWidget };
  buildPalette();
})();
