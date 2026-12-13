/* WireLab – workspace: state, drawing parts and wires, pan/zoom, wiring, selection, inspector, palette, live controls */
(function () {
  const WL = (globalThis.WL = globalThis.WL || {});
  const $ = (s, r) => (r || document).querySelector(s);
  const NS = 'http://www.w3.org/2000/svg';
  const S = (WL.S = {
    boardId: 'esp32', board: { id: 'board', type: 'esp32', x: 40, y: 40, rot: 0, props: {}, rt: {} }, parts: [], wires: [], code: '', dash: [],
    sel: null, view: { tx: 40, ty: 60, s: 0.9 }, sim: new WL.Sim(), rt: null, undo: [], redo: [], uid: 1, draft: null, hooks: {},
  });
  const sim = S.sim;
  const ABBR = { resistor: 'r', led: 'led', rgbled: 'rgb', button: 'btn', switch: 'sw', pot: 'pot', ldr: 'ldr', dht22: 'dht', dht11: 'dht', hcsr04: 'us', pir: 'pir', soil: 'soil', mq2: 'gas', buzzer: 'bz', servo: 'srv', relay: 'rly', lcd: 'lcd', battery: 'bat', multimeter: 'mm', breadboard: 'bb', oled: 'oled', dcmotor: 'm', l298n: 'drv', stepper: 'stp', diode: 'd', npn: 'q', nmos: 'q', sevenseg: 'seg', joystick: 'joy', irsensor: 'ir', lm35: 'ts', neopixel: 'np' };
  const ws = $('#ws'), vp = $('#vp'), layerParts = $('#layerParts'), layerWires = $('#layerWires'), layerPins = $('#layerPins'), layerDraft = $('#layerDraft');

  /* ---------- geometry ---------- */
  const defOf = (p) => (p.id === 'board' ? WL.BOARDS[S.boardId] : WL.PARTS[p.type]);
  const allParts = () => [S.board].concat(S.parts);
  const partById = (id) => (id === 'board' ? S.board : S.parts.find((p) => p.id === id));
  const DIR = { l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] };
  function pinWorld(p, pin) {
    const d = defOf(p), cx = d.w / 2, cy = d.h / 2, a = ((p.rot || 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    const dx = pin.x - cx, dy = pin.y - cy, v = DIR[pin.d] || [0, 1];
    return { x: p.x + cx + dx * c - dy * s, y: p.y + cy + dx * s + dy * c, dx: v[0] * c - v[1] * s, dy: v[0] * s + v[1] * c };
  }
  function resolve(ref) {
    const i = ref.indexOf('.'), id = ref.slice(0, i), name = ref.slice(i + 1), p = partById(id); if (!p) return null;
    const pin = defOf(p).pins.find((x) => x.n === name); if (!pin) return null;
    return { part: p, pin, pos: pinWorld(p, pin) };
  }
  const refLabel = (ref) => { const r = resolve(ref); if (!r) return ref; const d = defOf(r.part); return (r.part.id === 'board' ? d.short : r.part.id) + ' · ' + (r.pin.label || r.pin.n); };

  /* ---------- project mutation ---------- */
  function snap() {
    return JSON.stringify({ b: S.boardId, bp: [S.board.x, S.board.y, S.board.rot], parts: S.parts.map((p) => ({ id: p.id, type: p.type, x: p.x, y: p.y, rot: p.rot, props: p.props })), wires: S.wires });
  }
  function restoreSnap(j) {
    const o = JSON.parse(j);
    S.boardId = o.b; S.board.type = o.b; [S.board.x, S.board.y, S.board.rot] = o.bp;
    S.parts = o.parts.map((p) => Object.assign({ rt: {} }, p)); S.wires = o.wires; S.sel = null;
    syncSim(); renderAll(); WL.ui.afterStructure();
  }
  function pushUndo() { S.undo.push(snap()); if (S.undo.length > 80) S.undo.shift(); S.redo = []; }
  function undo() { if (!S.undo.length) return; S.redo.push(snap()); restoreSnap(S.undo.pop()); }
  function redo() { if (!S.redo.length) return; S.undo.push(snap()); restoreSnap(S.redo.pop()); }
  function computeLinks() {
    const bbs = S.parts.filter((p) => p.type === 'breadboard'), links = [];
    if (!bbs.length) return links;
    for (const bb of bbs) {
      const holes = defOf(bb).pins.map((pin) => ({ n: pin.n, pos: pinWorld(bb, pin) }));
      for (const q of S.parts) {
        if (q === bb || q.type === 'breadboard') continue;
        for (const pin of defOf(q).pins) {
          const w = pinWorld(q, pin); let best = null, bd = 7.5;
          for (const h of holes) { const d = Math.hypot(h.pos.x - w.x, h.pos.y - w.y); if (d < bd) { bd = d; best = h; } }
          if (best) links.push({ a: bb.id + '.' + best.n, b: q.id + '.' + pin.n });
        }
      }
    }
    return links;
  }
  function snapToBB(p) {
    const bbs = S.parts.filter((q) => q.type === 'breadboard'); if (!bbs.length || p.type === 'breadboard') return;
    let best = null, bd = 18;
    for (const pin of defOf(p).pins) {
      const w = pinWorld(p, pin);
      for (const bb of bbs) for (const hp of defOf(bb).pins) { const h = pinWorld(bb, hp), d = Math.hypot(h.x - w.x, h.y - w.y); if (d < bd) { bd = d; best = { dx: h.x - w.x, dy: h.y - w.y }; } }
    }
    if (best) { p.x = Math.round((p.x + best.dx) * 10) / 10; p.y = Math.round((p.y + best.dy) * 10) / 10; }
  }
  function syncSim() {
    S.board.type = S.boardId; sim.links = computeLinks(); sim.load(S.boardId, S.parts, S.wires);
    S.board.rt = sim.boardRt;
  }
  function changed() { syncSim(); renderWires(); renderPins(); updateHint(); WL.ui.afterStructure(); }
  function newId(type) {
    const a = ABBR[type] || 'p'; let n = 1; while (partById(a + n)) n++; return a + n;
  }
  function addPart(type, x, y, props, rot, id) {
    const d = WL.PARTS[type]; if (!d) return null;
    const p = { id: id || newId(type), type, x: Math.round(x / 10) * 10, y: Math.round(y / 10) * 10, rot: rot || 0, props: Object.assign({}, d.props, props || {}), rt: {} };
    S.parts.push(p); return p;
  }
  function removeSel() {
    const sl = S.sel; if (!sl) return;
    pushUndo();
    if (sl.kind === 'part' && sl.id !== 'board') { S.parts = S.parts.filter((p) => p.id !== sl.id); S.wires = S.wires.filter((w) => !w.a.startsWith(sl.id + '.') && !w.b.startsWith(sl.id + '.')); }
    else if (sl.kind === 'wire') S.wires = S.wires.filter((w) => w.id !== sl.id);
    S.sel = null; renderAll(); changed(); showInspector();
  }
  function autoColor(a, b) {
    const n = a + ' ' + b;
    if (/GND/.test(n)) return '#2b2b2b';
    if (/\.(5V|3V3\w?|VIN|VCC|\+|V\+)\b/.test(n)) return '#e03131';
    const cs = ['#1c7ed6', '#f08c00', '#2f9e44', '#ae3ec9', '#0ca678', '#e8590c', '#1098ad', '#d6336c'];
    return cs[S.uid++ % cs.length];
  }
  function addWire(a, b, color, silent) {
    if (a === b || !resolve(a) || !resolve(b)) return null;
    if (S.wires.some((w) => (w.a === a && w.b === b) || (w.a === b && w.b === a))) return null;
    if (!silent) pushUndo();
    const w = { id: 'w' + S.uid++, a, b, color: color || autoColor(a, b) };
    S.wires.push(w); return w;
  }

  /* ---------- rendering ---------- */
  function partSig(p) {
    if (p.id === 'board') return 'b' + Math.round(((sim.boardRt && sim.boardRt.led) || 0) * 20) + ':' + p.rot + ':' + S.boardId;
    return JSON.stringify([p.props, p.rt, p.rot]);
  }
  function artOf(p) {
    const d = defOf(p);
    try { return p.id === 'board' ? d.art(p, { led: (sim.boardRt && sim.boardRt.led) || 0 }) : d.art(p); } catch (e) { return `<text y="14" fill="red">${e.message}</text>`; }
  }
  function partGroup(p) {
    const d = defOf(p);
    let g = document.getElementById('pg-' + p.id);
    if (!g) { g = document.createElementNS(NS, 'g'); g.id = 'pg-' + p.id; g.dataset.id = p.id; if (p.type === 'breadboard') layerParts.insertBefore(g, layerParts.firstChild); else layerParts.appendChild(g); }
    g.setAttribute('class', 'part' + (S.sel && S.sel.kind === 'part' && S.sel.id === p.id ? ' sel' : ''));
    const cx = d.w / 2, cy = d.h / 2, rot = p.rot || 0, sideways = rot % 180 !== 0;
    const lbl = p.id === 'board' ? '' : (d.label ? d.label(p) : '');
    const ly = sideways ? cy + d.w / 2 + 14 : d.h + 13;
    g.setAttribute('transform', `translate(${p.x},${p.y})`);
    g.innerHTML = `<g transform="rotate(${rot} ${cx} ${cy})"><rect class="hitr" x="-4" y="-4" width="${d.w + 8}" height="${d.h + 8}" fill="transparent"/><g class="body">${artOf(p)}</g><rect class="selbox" x="-5" y="-5" width="${d.w + 10}" height="${d.h + 10}" rx="6"/></g>` +
      (lbl ? `<text x="${cx}" y="${ly}" text-anchor="middle" font-size="10.5" fill="#4b5a6a" font-family="Segoe UI,Arial" pointer-events="none">${lbl.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>` : '');
    p._sig = partSig(p);
    return g;
  }
  function renderPins() {
    layerPins.innerHTML = '';
    const dr = S.draft;
    const ordered = allParts().sort((a, b) => (b.type === 'breadboard') - (a.type === 'breadboard'));
    for (const p of ordered) {
      const d = defOf(p);
      for (const pin of d.pins) {
        const w = pinWorld(p, pin), ref = p.id + '.' + pin.n;
        const c = document.createElementNS(NS, 'circle');
        c.setAttribute('cx', w.x); c.setAttribute('cy', w.y); c.setAttribute('r', pin.bb ? 3.4 : 5.5);
        c.setAttribute('class', 'pin' + (sim.connected && sim.connected.has(ref) ? ' used' : '') + (dr && dr.from === ref ? ' start' : ''));
        c.dataset.ref = ref; layerPins.appendChild(c);
      }
    }
  }
  function wirePath(w) {
    const a = resolve(w.a), b = resolve(w.b); if (!a || !b) return null;
    const dist = Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y), L = Math.max(24, Math.min(110, dist * 0.55));
    return `M${a.pos.x},${a.pos.y} C${a.pos.x + a.pos.dx * L},${a.pos.y + a.pos.dy * L} ${b.pos.x + b.pos.dx * L},${b.pos.y + b.pos.dy * L} ${b.pos.x},${b.pos.y}`;
  }
  function renderWires() {
    layerWires.innerHTML = '';
    for (const w of S.wires) {
      const d = wirePath(w); if (!d) continue;
      const g = document.createElementNS(NS, 'g');
      g.setAttribute('class', 'wire' + (S.sel && S.sel.kind === 'wire' && S.sel.id === w.id ? ' sel' : '')); g.dataset.wid = w.id;
      g.innerHTML = `<path class="wout" d="${d}"/><path class="win" d="${d}" stroke="${w.color}"/><path class="whit" d="${d}"/>`;
      layerWires.appendChild(g);
    }
  }
  function renderAll() {
    layerParts.innerHTML = '';
    allParts().forEach(partGroup);
    renderWires(); renderPins(); updateHint(); applyView();
  }
  function refreshVisuals() {
    for (const p of allParts()) { if (p._sig !== partSig(p)) partGroup(p); }
  }
  function updateHint() { $('#emptyHint').hidden = S.parts.length > 0 || S.wires.length > 0; }

  /* ---------- view ---------- */
  function applyView() { const v = S.view; vp.setAttribute('transform', `translate(${v.tx},${v.ty}) scale(${v.s})`); }
  function toWorld(cx, cy) { const r = ws.getBoundingClientRect(), v = S.view; return { x: (cx - r.left - v.tx) / v.s, y: (cy - r.top - v.ty) / v.s }; }
  function zoomAt(f, cx, cy) {
    const r = ws.getBoundingClientRect(), v = S.view, ns = Math.max(0.2, Math.min(3, v.s * f));
    const mx = (cx === undefined ? r.width / 2 : cx - r.left), my = (cy === undefined ? r.height / 2 : cy - r.top);
    v.tx = mx - ((mx - v.tx) / v.s) * ns; v.ty = my - ((my - v.ty) / v.s) * ns; v.s = ns; applyView();
  }
  function fit() {
    const r = ws.getBoundingClientRect(); if (!r.width) return;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const p of allParts()) {
      const d = defOf(p), cx = p.x + d.w / 2, cy = p.y + d.h / 2, h = Math.max(d.w, d.h) / 2 + ((p.rot || 0) % 180 ? 0 : 0);
      const sw = (p.rot || 0) % 180 ? d.h : d.w, sh = (p.rot || 0) % 180 ? d.w : d.h;
      x0 = Math.min(x0, cx - sw / 2 - 14); y0 = Math.min(y0, cy - sh / 2 - 14); x1 = Math.max(x1, cx + sw / 2 + 14); y1 = Math.max(y1, cy + sh / 2 + 34);
    }
    const bottomPad = 90, w = x1 - x0, h = y1 - y0, s = Math.max(0.25, Math.min(1.3, Math.min((r.width - 40) / w, (r.height - bottomPad - 20) / h)));
    S.view.s = s; S.view.tx = (r.width - w * s) / 2 - x0 * s; S.view.ty = (r.height - bottomPad - h * s) / 2 - y0 * s + 10; applyView();
  }

  /* ---------- selection / inspector ---------- */
  function select(sel) {
    S.sel = sel;
    document.querySelectorAll('.part').forEach((g) => g.classList.toggle('sel', !!sel && sel.kind === 'part' && g.dataset.id === sel.id));
    document.querySelectorAll('.wire').forEach((g) => g.classList.toggle('sel', !!sel && sel.kind === 'wire' && g.dataset.wid === sel.id));
    showInspector();
  }
  const SI = { k: 1e3, K: 1e3, M: 1e6, m: 1e-3, u: 1e-6 };
  function parseVal(s) { s = String(s).trim().replace(/[ΩohmsV]/gi, (c) => (c.toLowerCase() === 'm' ? c : '')); const m = /^([-+]?\d*\.?\d+)\s*([kKMmu])?/.exec(s); if (!m) return NaN; return parseFloat(m[1]) * (m[2] ? SI[m[2]] : 1); }
  function showInspector() {
    const el = $('#inspector'), sl = S.sel;
    if (!sl) { el.hidden = true; return; }
    el.hidden = false;
    if (sl.kind === 'wire') {
      const w = S.wires.find((x) => x.id === sl.id); if (!w) { el.hidden = true; return; }
      const cols = ['#e03131', '#2b2b2b', '#1c7ed6', '#f08c00', '#2f9e44', '#ae3ec9', '#f2c200', '#d6336c', '#ffffff'];
      el.innerHTML = `<h4>Wire</h4><div class="mini">${refLabel(w.a)} ↔ ${refLabel(w.b)}</div><div class="row"><label>Color</label><div class="swatches">${cols.map((c) => `<span class="sw${c === w.color ? ' on' : ''}" data-c="${c}" style="background:${c}"></span>`).join('')}</div></div><div class="btns"><button class="danger" id="inDel">Delete wire</button></div>`;
      el.querySelectorAll('.sw').forEach((s) => (s.onclick = () => { pushUndo(); w.color = s.dataset.c; renderWires(); showInspector(); }));
      $('#inDel').onclick = removeSel; return;
    }
    const p = partById(sl.id); if (!p) { el.hidden = true; return; }
    const d = defOf(p);
    if (p.id === 'board') {
      const used = sim.connected ? [...sim.connected].filter((r) => r.startsWith('board.')).length : 0;
      el.innerHTML = `<h4>${d.name}</h4><div class="mini">${d.cpu} · ${d.vcc} V logic · ${d.adcBits}-bit ADC${d.wifi ? ' · Wi-Fi' : ' · no Wi-Fi'}<br>${d.pins.filter((q) => q.num !== undefined).length} GPIO pins · ${used} pins wired<br>Flash ${(d.mem.flash / 1024).toFixed(0)} KB · RAM ${(d.mem.ram / 1024).toFixed(0)} KB</div><div class="btns"><button id="inRot">⟳ Rotate</button><button class="danger" id="inClr">Remove board wires</button></div>`;
      $('#inRot').onclick = () => rotateSel(); $('#inClr').onclick = () => { pushUndo(); S.wires = S.wires.filter((w) => !w.a.startsWith('board.') && !w.b.startsWith('board.')); renderAll(); changed(); };
      return;
    }
    let h = `<h4><span>${d.name} <small style="color:var(--mut)">${p.id}</small></span></h4>`;
    for (const f of d.schema || []) {
      if (f.type === 'select') h += `<div class="row"><label>${f.label}</label><select data-k="${f.k}">${f.options.map((o) => `<option${String(p.props[f.k]) === String(o) ? ' selected' : ''}>${o}</option>`).join('')}</select></div>`;
      else h += `<div class="row"><label>${f.label}</label><input type="text" data-k="${f.k}" value="${p.props[f.k]}"><span class="mini">${f.unit || ''}</span></div>`;
    }
    if (d.hint) h += `<div class="mini" style="display:block;margin:6px 0">${d.hint}</div>`;
    if (p.type === 'led' && p.rt.burnt) h += `<div class="mini" style="color:var(--err)">This LED is burnt out.</div><div class="btns"><button id="inFix">Replace LED</button></div>`;
    h += `<div class="btns"><button id="inRot">⟳ Rotate (R)</button><button id="inDup">Duplicate</button><button class="danger" id="inDel">Delete</button></div>`;
    el.innerHTML = h;
    el.querySelectorAll('[data-k]').forEach((inp) => {
      inp.onchange = () => {
        const f = d.schema.find((x) => x.k === inp.dataset.k); pushUndo();
        if (f.type === 'select') p.props[f.k] = inp.value;
        else { let v = parseVal(inp.value); if (Number.isNaN(v)) v = d.props[f.k]; if (f.min !== undefined) v = Math.max(f.min, v); if (f.max !== undefined) v = Math.min(f.max, v); p.props[f.k] = v; inp.value = v; }
        sim.dirty = true; partGroup(p); WL.ui.renderLive();
      };
    });
    $('#inRot').onclick = () => rotateSel(); $('#inDel').onclick = removeSel;
    $('#inDup').onclick = () => { pushUndo(); const q = addPart(p.type, p.x + 30, p.y + 30, JSON.parse(JSON.stringify(p.props)), p.rot); renderAll(); select({ kind: 'part', id: q.id }); changed(); };
    const fix = $('#inFix'); if (fix) fix.onclick = () => { p.rt.burnt = false; sim.dirty = true; partGroup(p); showInspector(); };
  }
  function rotateSel() {
    const sl = S.sel; if (!sl || sl.kind !== 'part') return;
    const p = partById(sl.id); pushUndo(); p.rot = ((p.rot || 0) + 90) % 360; partGroup(p); renderWires(); renderPins();
  }

  /* ---------- pointer interaction ---------- */
  let drag = null, pan = null, knob = null, pressedPart = null, spaceDown = false, slide = null;
  function moveSlide(e) {   // drag the knob of an on-part slider (works with any zoom / rotation)
    const { p, k } = slide, g = document.getElementById('pg-' + p.id), el = g && g.querySelector('[data-action="slide"][data-k="' + k + '"]'); if (!el) return;
    const x0 = +el.dataset.x0, y0 = +el.dataset.y0, x1 = +el.dataset.x1, y1 = +el.dataset.y1, pt = ws.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const l = pt.matrixTransform(el.getScreenCTM().inverse()), dx = x1 - x0, dy = y1 - y0, t = Math.max(0, Math.min(1, ((l.x - x0) * dx + (l.y - y0) * dy) / (dx * dx + dy * dy)));
    const c = WL.PARTS[p.type].ctrls.find((q) => q.k === k); if (!c) return; const st = c.step || 1;
    const v = +(Math.round((c.min + t * (c.max - c.min)) / st) * st).toFixed(4);
    if (k in p.props) p.props[k] = v; else p.rt[k] = v; sim.dirty = true; partGroup(p); WL.ui.renderLive(true);
  }
  function pinAt(e) { const el = document.elementFromPoint(e.clientX, e.clientY); return el && el.closest ? el.closest('.pin') : null; }
  function finishDraft(toRef) {
    const d = S.draft; S.draft = null; layerDraft.innerHTML = '';
    if (d && toRef && toRef !== d.from) { addWire(d.from, toRef); renderWires(); changed(); }
    renderPins();
  }
  function drawDraft(e) {
    const d = S.draft; if (!d) return;
    const a = resolve(d.from), m = toWorld(e.clientX, e.clientY);
    const L = Math.max(24, Math.min(90, Math.hypot(a.pos.x - m.x, a.pos.y - m.y) * 0.5));
    layerDraft.innerHTML = `<path d="M${a.pos.x},${a.pos.y} C${a.pos.x + a.pos.dx * L},${a.pos.y + a.pos.dy * L} ${m.x},${m.y} ${m.x},${m.y}" fill="none" stroke="#19c3a6" stroke-width="3.2" stroke-dasharray="6 4" stroke-linecap="round"/>`;
  }
  ws.addEventListener('pointerdown', (e) => {
    if (e.button === 2) return;
    const t = e.target, pinEl = t.closest('.pin');
    if (e.button === 1 || spaceDown) { pan = { x: e.clientX, y: e.clientY, tx: S.view.tx, ty: S.view.ty }; ws.classList.add('panning'); e.preventDefault(); return; }
    if (pinEl) {
      if (S.draft) { finishDraft(pinEl.dataset.ref); return; }
      S.draft = { from: pinEl.dataset.ref, sx: e.clientX, sy: e.clientY, click: false }; renderPins(); drawDraft(e); e.preventDefault(); return;
    }
    if (S.draft) finishDraft(null);
    const act = t.closest('[data-action]'), partEl = t.closest('.part');
    if (act && partEl) {
      const p = partById(partEl.dataset.id), a = act.dataset.action;
      select({ kind: 'part', id: p.id });
      if (a === 'press') { p.rt.pressed = true; sim.dirty = true; pressedPart = p; partGroup(p); WL.ui.renderLive(true); e.preventDefault(); return; }
      if (a === 'switch') { pushUndo(); p.props.on = +p.props.on ? 0 : 1; sim.dirty = true; partGroup(p); WL.ui.renderLive(true); return; }
      if (a === 'slide') { pushUndo(); slide = { p, k: act.dataset.k }; moveSlide(e); e.preventDefault(); return; }
      if (a === 'pulse') { const k = act.dataset.k, c = WL.PARTS[p.type].ctrls.find((q) => q.k === k); p.rt[k] = 1; sim.dirty = true; partGroup(p); setTimeout(() => { p.rt[k] = 0; sim.dirty = true; partGroup(p); }, (c && c.ms) || 3000); e.preventDefault(); return; }
      if (a === 'knob') { knob = { p, x: e.clientX, v: p.props.pos }; pushUndo(); e.preventDefault(); return; }
    }
    if (partEl) {
      const p = partById(partEl.dataset.id), m = toWorld(e.clientX, e.clientY);
      select({ kind: 'part', id: p.id });
      const group = p.type === 'breadboard' ? [...new Set((sim.links || []).filter((l) => l.a.startsWith(p.id + '.')).map((l) => l.b.split('.')[0]))].map((id) => partById(id)).filter(Boolean).map((q) => ({ q, x0: q.x, y0: q.y })) : [];
      drag = { p, ox: p.x - m.x, oy: p.y - m.y, moved: false, sx: e.clientX, sy: e.clientY, group, px0: p.x, py0: p.y }; e.preventDefault(); return;
    }
    const wEl = t.closest('.wire');
    if (wEl) { select({ kind: 'wire', id: wEl.dataset.wid }); return; }
    select(null);
    pan = { x: e.clientX, y: e.clientY, tx: S.view.tx, ty: S.view.ty }; ws.classList.add('panning');
  });
  window.addEventListener('pointermove', (e) => {
    if (pan) { S.view.tx = pan.tx + e.clientX - pan.x; S.view.ty = pan.ty + e.clientY - pan.y; applyView(); return; }
    if (slide) { moveSlide(e); return; }
    if (knob) { const v = Math.max(0, Math.min(100, knob.v + (e.clientX - knob.x) / 1.6)); knob.p.props.pos = Math.round(v); sim.dirty = true; partGroup(knob.p); WL.ui.renderLive(true); return; }
    if (drag) {
      if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 4) return;
      if (!drag.moved) { drag.moved = true; pushUndo(); }
      const m = toWorld(e.clientX, e.clientY), p = drag.p;
      p.x = Math.round((m.x + drag.ox) / 10) * 10; p.y = Math.round((m.y + drag.oy) / 10) * 10;
      document.getElementById('pg-' + p.id).setAttribute('transform', `translate(${p.x},${p.y})`);
      for (const g of drag.group) { g.q.x = g.x0 + (p.x - drag.px0); g.q.y = g.y0 + (p.y - drag.py0); document.getElementById('pg-' + g.q.id).setAttribute('transform', `translate(${g.q.x},${g.q.y})`); }
      renderWires(); renderPins(); return;
    }
    if (S.draft) drawDraft(e);
    const pe = e.target.closest ? e.target.closest('.pin') : null, tip = $('#tip');
    if (pe) {
      const ref = pe.dataset.ref; let txt = refLabel(ref);
      if (sim.powered) txt += `  ·  ${sim.V(ref).toFixed(2)} V`;
      tip.textContent = txt; tip.hidden = false; tip.style.left = e.clientX + 14 + 'px'; tip.style.top = e.clientY + 14 + 'px';
    } else tip.hidden = true;
  });
  window.addEventListener('pointerup', (e) => {
    if (pan) { pan = null; ws.classList.remove('panning'); }
    if (knob) knob = null;
    if (slide) slide = null;
    if (pressedPart) { pressedPart.rt.pressed = false; sim.dirty = true; partGroup(pressedPart); WL.ui.renderLive(true); pressedPart = null; }
    if (drag) {
      if (drag.moved) { if (drag.p.type !== 'breadboard') { snapToBB(drag.p); document.getElementById('pg-' + drag.p.id).setAttribute('transform', `translate(${drag.p.x},${drag.p.y})`); } renderWires(); changed(); }
      drag = null;
    }
    if (S.draft && !S.draft.click) {
      const d = S.draft, pe = pinAt(e);
      if (pe && pe.dataset.ref !== d.from) finishDraft(pe.dataset.ref);
      else if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 5) d.click = true; // click-click wiring
      else finishDraft(null);
    }
  });
  ws.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX, e.clientY); }, { passive: false });
  ws.addEventListener('dblclick', (e) => { const w = e.target.closest('.wire'); if (w) { select({ kind: 'wire', id: w.dataset.wid }); } });
  ws.addEventListener('contextmenu', (e) => e.preventDefault());
  ws.addEventListener('dragover', (e) => e.preventDefault());
  ws.addEventListener('drop', (e) => {
    e.preventDefault(); const bd = e.dataTransfer.getData('application/x-wl-board'); if (bd) { WL.ui.switchBoard(bd); return; } const type = e.dataTransfer.getData('application/x-wl-part'); if (!type) return;
    const m = toWorld(e.clientX, e.clientY), d = WL.PARTS[type];
    pushUndo(); const p = addPart(type, m.x - d.w / 2, m.y - d.h / 2); snapToBB(p); renderAll(); select({ kind: 'part', id: p.id }); changed();
  });
  window.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase(), typing = tag === 'input' || tag === 'textarea' || tag === 'select';
    if (e.code === 'Space' && !typing) { spaceDown = true; }
    if (typing) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { removeSel(); e.preventDefault(); }
    else if (e.key === 'r' || e.key === 'R') rotateSel();
    else if (e.key === 'Escape') { if (S.draft) finishDraft(null); else select(null); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
  });
  window.addEventListener('keyup', (e) => { if (e.code === 'Space') spaceDown = false; });
  $('#zoomIn').onclick = () => zoomAt(1.25); $('#zoomOut').onclick = () => zoomAt(0.8); $('#zoomFit').onclick = fit;

  /* ---------- palette ---------- */
  function thumb(type) {
    const d = WL.PARTS[type], p = { id: 'x', props: Object.assign({}, d.props), rt: {}, rot: 0 };
    let art = ''; try { art = d.art(p); } catch (e) { }
    return `<svg viewBox="-6 -6 ${d.w + 12} ${d.h + 12}" xmlns="http://www.w3.org/2000/svg">${art}</svg>`;
  }
  function buildPalette(filter) {
    const cats = {}; const f = (filter || '').toLowerCase();
    Object.entries(WL.PARTS).forEach(([k, d]) => { if (f && !(d.name + ' ' + d.cat + ' ' + k).toLowerCase().includes(f)) return; (cats[d.cat] = cats[d.cat] || []).push(k); });
    const order = WL.PALETTE_ORDER || ['Basic', 'Input', 'Sensors', 'Output', 'Power'];
    let h = '';
    const bl = Object.values(WL.BOARDS).filter((b) => !f || (b.name + ' board arduino').toLowerCase().includes(f));
    if (bl.length) h += '<div class="pcat">Boards</div>' + bl.map((b) => `<div class="pitem bitem${b.id === S.boardId ? ' cur' : ''}" draggable="true" data-board="${b.id}" title="Click or drag onto the workspace to use this board"><svg viewBox="-14 -4 ${b.w + 28} ${b.h + 8}" preserveAspectRatio="xMidYMid meet">${b.art(null, {})}</svg><span>${b.name}</span></div>`).join('');
    order.concat(Object.keys(cats).filter((c) => !order.includes(c))).forEach((c) => {
      if (!cats[c]) return;
      h += `<div class="pcat">${c}</div>` + cats[c].map((k) => `<div class="pitem" draggable="true" data-type="${k}" title="Drag onto the workspace, or click to add">${thumb(k)}<span>${WL.PARTS[k].name}</span></div>`).join('');
    });
    $('#palList').innerHTML = h || '<div class="mini" style="padding:10px">No components match.</div>';
    $('#palList').querySelectorAll('.bitem').forEach((it) => { it.addEventListener('dragstart', (e) => { e.dataTransfer.setData('application/x-wl-board', it.dataset.board); e.dataTransfer.effectAllowed = 'copy'; }); it.addEventListener('click', () => WL.ui.switchBoard(it.dataset.board)); });
    $('#palList').querySelectorAll('.pitem:not(.bitem)').forEach((it) => {
      it.addEventListener('dragstart', (e) => { e.dataTransfer.setData('application/x-wl-part', it.dataset.type); e.dataTransfer.effectAllowed = 'copy'; });
      it.addEventListener('click', () => {
        const r = ws.getBoundingClientRect(), m = toWorld(r.left + r.width * 0.55, r.top + r.height * 0.3), d = WL.PARTS[it.dataset.type];
        pushUndo(); const p = addPart(it.dataset.type, m.x - d.w / 2 + (S.parts.length % 5) * 14, m.y - d.h / 2 + (S.parts.length % 5) * 14); renderAll(); select({ kind: 'part', id: p.id }); changed();
      });
    });
  }
  $('#palSearch').addEventListener('input', (e) => buildPalette(e.target.value));

  /* ---------- live controls ---------- */
  const cget = (p, c) => (c.k in p.props ? p.props[c.k] : p.rt[c.k]);
  const cset = (p, c, v) => { if (c.k in p.props) p.props[c.k] = v; else p.rt[c.k] = v; sim.dirty = true; if (c.type !== 'range') partGroup(p); else partGroup(p); };
  function renderLive(valuesOnly) {
    const box = $('#liveCtl');
    const list = S.parts.filter((p) => WL.PARTS[p.type].ctrls);
    if (valuesOnly) {
      box.querySelectorAll('[data-pc]').forEach((inp) => {
        const [id, k] = inp.dataset.pc.split('|'), p = partById(id); if (!p) return; const c = WL.PARTS[p.type].ctrls.find((x) => x.k === k), v = cget(p, c);
        if (inp.type === 'checkbox') inp.checked = c.on !== undefined ? +v === c.on : !!v; else if (document.activeElement !== inp) inp.value = v;
        const lab = inp.parentNode.querySelector('.v'); if (lab) lab.textContent = (+v).toFixed(c.step < 1 ? 1 : 0) + (c.unit || '');
      });
      return;
    }
    box.innerHTML = list.map((p) => {
      const d = WL.PARTS[p.type];
      return `<div class="lc"><b>${d.name} <small style="color:var(--mut)">${p.id}</small></b>${d.ctrls.map((c) => {
        const v = cget(p, c), key = p.id + '|' + c.k;
        if (c.type === 'range') return `<div class="crow"><span class="l">${c.label}</span><input type="range" data-pc="${key}" min="${c.min}" max="${c.max}" step="${c.step}" value="${v}"><span class="v">${(+v).toFixed(c.step < 1 ? 1 : 0)}${c.unit || ''}</span></div>`;
        if (c.type === 'toggle') return `<div class="crow"><span class="l">${c.label}</span><input type="checkbox" data-pc="${key}" ${c.on !== undefined ? (+v === c.on ? 'checked' : '') : (v ? 'checked' : '')}></div>`;
        return `<div class="crow"><span class="l">${c.label}</span><button data-pulse="${key}">Trigger</button></div>`;
      }).join('')}</div>`;
    }).join('');
    box.querySelectorAll('input[data-pc]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const [id, k] = inp.dataset.pc.split('|'), p = partById(id), c = WL.PARTS[p.type].ctrls.find((x) => x.k === k);
        const v = inp.type === 'checkbox' ? (c.on !== undefined ? (inp.checked ? c.on : c.off) : inp.checked) : parseFloat(inp.value);
        cset(p, c, v);
        const lab = inp.parentNode.querySelector('.v'); if (lab) lab.textContent = (+v).toFixed(c.step < 1 ? 1 : 0) + (c.unit || '');
      });
    });
    box.querySelectorAll('[data-pulse]').forEach((b) => b.addEventListener('click', () => {
      const [id, k] = b.dataset.pulse.split('|'), p = partById(id), c = WL.PARTS[p.type].ctrls.find((x) => x.k === k);
      p.rt[k] = 1; sim.dirty = true; partGroup(p); setTimeout(() => { p.rt[k] = 0; sim.dirty = true; partGroup(p); }, c.ms || 3000);
    }));
  }

  WL.ws = { computeLinks, snapToBB, defOf, allParts, partById, pinWorld, resolve, snap, restoreSnap, pushUndo, undo, redo, syncSim, changed, addPart, addWire, removeSel, renderAll, renderWires, renderPins, refreshVisuals, partGroup, fit, select, showInspector, buildPalette, renderLive, zoomAt, applyView, toWorld, refLabel };
})();
