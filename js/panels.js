/* WireLab – side panels: serial monitor, plotter, logs, variables watch, dashboard, network */
(function () {
  const WL = (globalThis.WL = globalThis.WL || {});
  const $ = (s, r) => (r || document).querySelector(s);
  const S = WL.S, net = WL.net;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const P = (WL.panels = {});

  /* ================= Serial monitor ================= */
  const BAUDS = [300, 1200, 2400, 4800, 9600, 19200, 38400, 57600, 74880, 115200, 230400, 250000, 500000, 1000000, 2000000];
  const ser = { text: '', pending: '', sketchBaud: 0, mon: 9600, lineStart: true, plotBuf: '' };
  $('#serBaud').innerHTML = BAUDS.map((b) => `<option${b === 9600 ? ' selected' : ''}>${b}</option>`).join('');
  const garble = (s) => s.replace(/[^\n\r]/g, (c) => (Math.random() < 0.7 ? '��ÿþ▯¿¶§'[Math.floor(Math.random() * 9)] : c));
  function tsPrefix() { const t = (WL.S.rt ? WL.S.rt.t : 0) / 1000, m = Math.floor(t / 60), s = (t % 60).toFixed(3).padStart(6, '0'); return `${String(m).padStart(2, '0')}:${s} -> `; }
  P.serialWrite = function (s) {
    P.plotter.feed(s);
    let out = s;
    if (ser.sketchBaud && ser.mon !== ser.sketchBaud) out = garble(s);
    if ($('#serTs').checked) {
      let r = '';
      for (const ch of out) { if (ser.lineStart && ch !== '\n') { r += tsPrefix(); ser.lineStart = false; } r += ch; if (ch === '\n') ser.lineStart = true; }
      out = r;
    }
    ser.pending += out;
  };
  P.serialBaud = function (b) {
    ser.sketchBaud = b;
    if ($('#serAutoBaud').checked && ser.mon !== b) { ser.mon = b; const sel = $('#serBaud'); if (![...sel.options].some((o) => +o.value === b)) sel.add(new Option(b, b)); sel.value = b; }
    P.checkBaud();
  };
  P.checkBaud = function () {
    const w = $('#serWarn');
    if (ser.sketchBaud && ser.mon !== ser.sketchBaud) { w.hidden = false; w.innerHTML = `Baud rate mismatch: the sketch uses <b>${ser.sketchBaud}</b> but the monitor is set to <b>${ser.mon}</b> – the output is garbled. <a href="#" id="serFix" style="color:#ffd58a">Match sketch</a>`; $('#serFix').onclick = (e) => { e.preventDefault(); $('#serBaud').value = ser.sketchBaud; ser.mon = ser.sketchBaud; P.checkBaud(); }; }
    else w.hidden = true;
  };
  P.serialReset = function () { ser.sketchBaud = 0; ser.lineStart = true; ser.pending = ''; P.checkBaud(); };
  P.serialFlush = function () {
    if (!ser.pending) return;
    ser.text += ser.pending; ser.pending = '';
    if (ser.text.length > 60000) ser.text = ser.text.slice(-40000);
    const o = $('#serOut'); o.textContent = ser.text; if ($('#serAuto').checked) o.scrollTop = o.scrollHeight;
  };
  $('#serBaud').onchange = (e) => { ser.mon = +e.target.value; P.checkBaud(); };
  $('#serClear').onclick = () => { ser.text = ''; ser.pending = ''; $('#serOut').textContent = ''; };
  function sendSerial() {
    const inp = $('#serIn'), v = inp.value, end = $('#serEnd').value.replace('\\n', '\n').replace('\\r', '\r');
    if (!S.rt || S.rt.state === 'stopped') { P.out('Start the simulation first – nobody is listening on the serial port.', 'w'); return; }
    const txt = v + end; for (const ch of txt) S.rt.rx.push(ch);
    ser.pending += ''; inp.value = '';
  }
  $('#serSend').onclick = sendSerial; $('#serIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') sendSerial(); });

  /* ================= Plotter ================= */
  const pl = { series: {}, order: [], max: 400 };
  const COLORS = ['#19c3a6', '#ff7b9c', '#ffd166', '#6bb8ff', '#c586c0', '#ff9f43'];
  P.plotter = {
    buf: '',
    feed(s) {
      this.buf += s; let i;
      while ((i = this.buf.indexOf('\n')) >= 0) { const line = this.buf.slice(0, i).trim(); this.buf = this.buf.slice(i + 1); if (line) this.line(line); }
      if (this.buf.length > 500) this.buf = '';
    },
    line(line) {
      if (!/^\s*(?:[A-Za-z_][\w ]*\s*[:=]\s*)?-?\d*\.?\d+(?:[eE][-+]?\d+)?(?:[,\s;\t]+(?:[A-Za-z_][\w ]*\s*[:=]\s*)?-?\d*\.?\d+(?:[eE][-+]?\d+)?)*\s*$/.test(line)) return;
      let k = 0;
      for (const m of line.matchAll(/(?:([A-Za-z_][\w ]*?)\s*[:=]\s*)?(-?\d*\.?\d+(?:[eE][-+]?\d+)?)/g)) {
        const name = (m[1] || 'value' + (k + 1)).trim(); k++;
        if (!pl.series[name]) { if (pl.order.length >= 6) continue; pl.series[name] = []; pl.order.push(name); }
        const a = pl.series[name]; a.push(parseFloat(m[2])); if (a.length > pl.max) a.shift();
      }
    },
    draw() {
      const cv = $('#plotCv'); if (!cv.offsetParent) return;
      const dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
      if (cv.width !== w * dpr || cv.height !== h * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
      const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
      let lo = Infinity, hi = -Infinity;
      pl.order.forEach((n) => pl.series[n].forEach((v) => { lo = Math.min(lo, v); hi = Math.max(hi, v); }));
      if (!pl.order.length) { c.fillStyle = '#5c6e82'; c.font = '13px Segoe UI'; c.fillText('Print numbers with Serial.println(value) – or "name:value" pairs – and they will be plotted here.', 16, 28); return; }
      if (lo === hi) { lo -= 1; hi += 1; } const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
      const L = 46, T = 10, B = 18, R = 10, pw = w - L - R, ph = h - T - B;
      c.strokeStyle = '#1f2b3a'; c.fillStyle = '#6b7e93'; c.font = '11px Consolas'; c.lineWidth = 1;
      for (let i = 0; i <= 4; i++) { const y = T + (ph * i) / 4, v = hi - ((hi - lo) * i) / 4; c.beginPath(); c.moveTo(L, y); c.lineTo(w - R, y); c.stroke(); c.fillText(v.toFixed(Math.abs(hi - lo) < 10 ? 2 : 0), 4, y + 4); }
      pl.order.forEach((n, si) => {
        const a = pl.series[n]; c.strokeStyle = COLORS[si % 6]; c.lineWidth = 1.8; c.beginPath();
        a.forEach((v, i) => { const x = L + (pw * i) / Math.max(pl.max - 1, a.length - 1), y = T + ph - ((v - lo) / (hi - lo)) * ph; i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke();
      });
      $('#plotLegend').innerHTML = pl.order.map((n, i) => `<span style="color:${COLORS[i % 6]}">● ${esc(n)} ${pl.series[n].length ? pl.series[n][pl.series[n].length - 1] : ''}</span>`).join('');
    },
    clear() { pl.series = {}; pl.order = []; },
  };
  $('#plotClear').onclick = () => P.plotter.clear();

  /* ================= Logs ================= */
  let outErr = 0;
  const fmtT = (ms) => (ms / 1000).toFixed(2).padStart(7) + 's';
  P.out = function (msg, cls) {
    const b = $('#outOut'), d = document.createElement('div'); d.className = 'll ' + (cls || ''); d.textContent = msg; b.appendChild(d); b.scrollTop = b.scrollHeight;
    if (cls === 'e') { outErr++; const bd = $('#outCount'); bd.hidden = false; bd.textContent = outErr; }
  };
  P.outClear = function () { $('#outOut').innerHTML = ''; outErr = 0; $('#outCount').hidden = true; };
  $('#outClear').onclick = P.outClear;
  let nl = 0;
  net.on((type, e) => {
    if (type !== 'log') return;
    const b = $('#nlOut'), d = document.createElement('div'); d.className = 'll';
    d.innerHTML = `<span class="t">${fmtT(e.t)}</span><span class="k k-${e.kind}">${e.kind}</span> ${esc(e.dir)} ${esc(e.text)}`;
    b.appendChild(d); if (b.childNodes.length > 500) b.removeChild(b.firstChild); b.scrollTop = b.scrollHeight;
    nl++; const bd = $('#netCount'); if (!$('#dp-netlog').classList.contains('on')) { bd.hidden = false; bd.textContent = nl; }
  });
  $('#nlClear').onclick = () => { $('#nlOut').innerHTML = ''; nl = 0; $('#netCount').hidden = true; };

  /* ================= Variables ================= */
  const prevVars = {};
  const fmtV = (v) => {
    if (v === undefined) return '<i style="color:#667">—</i>'; if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(+v.toFixed(4));
    if (typeof v === 'string') return '"' + esc(v) + '"'; if (v && v.__f !== undefined) return String(v.__f);
    if (Array.isArray(v)) return '[' + v.slice(0, 16).map((x) => (typeof x === 'string' ? '"' + esc(x) + '"' : x)).join(', ') + (v.length > 16 ? ', …' : '') + ']';
    if (v && typeof v === 'object') return '<span style="color:#667">' + esc(v.constructor ? v.constructor.name : 'object') + '</span>'; return esc(String(v));
  };
  P.vars = function (rt) {
    const body = $('#varsBody');
    if (!rt || rt.state === 'stopped') { return; }
    const g = rt.globalsSnapshot(); let h = '<table>';
    const keys = Object.keys(g);
    if (keys.length) h += '<tr class="sec"><td colspan="2">GLOBAL</td></tr>';
    for (const k of keys) { const s = fmtV(g[k]); h += `<tr><td>${k}</td><td class="${prevVars[k] !== undefined && prevVars[k] !== s ? 'changed' : ''}">${s}</td></tr>`; prevVars[k] = s; }
    if (rt.state === 'paused' && rt.locals) {
      let loc = {}; try { loc = rt.locals(); } catch (e) { }
      const lk = Object.keys(loc).filter((k) => loc[k] !== undefined);
      if (lk.length) { h += '<tr class="sec"><td colspan="2">LOCAL (line ' + rt.line + ')</td></tr>'; lk.forEach((k) => (h += `<tr><td>${k}</td><td>${fmtV(loc[k])}</td></tr>`)); }
    }
    body.innerHTML = h + '</table>';
    $('#varsNote').textContent = rt.state === 'paused' ? 'paused' : 'live';
  };
  P.varsReset = function () { for (const k in prevVars) delete prevVars[k]; $('#varsBody').innerHTML = '<em>Start the simulation to watch your variables. Click the line-number gutter to set a breakpoint.</em>'; $('#varsNote').textContent = ''; };

  /* ================= Dashboard ================= */
  const dash = { edit: false };
  const isNum = (v) => v !== '' && !Number.isNaN(parseFloat(v)) && Number.isFinite(+v);
  function setVal(w, v) {
    w._v = v; w._t = Date.now();
    if (isNum(v)) { (w._h = w._h || []).push(+v); if (w._h.length > 80) w._h.shift(); }
    if (w.type === 'text') { (w._log = w._log || []).push(v); if (w._log.length > 60) w._log.shift(); }
    paintWidget(w);
  }
  function arc(cx, cy, r, a0, a1) {
    const p = (a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    const [x0, y0] = p(a0), [x1, y1] = p(a1);
    return `M${x0.toFixed(1)} ${y0.toFixed(1)} A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  }
  function widgetBody(w) {
    const v = w._v, num = isNum(v) ? +v : null;
    switch (w.type) {
      case 'gauge': {
        const f = num === null ? 0 : Math.max(0, Math.min(1, (num - w.min) / (w.max - w.min || 1)));
        const col = f > 0.85 ? '#ff6370' : f > 0.6 ? '#ffb020' : '#19c3a6';
        return `<svg class="gauge" viewBox="0 0 200 118"><path d="${arc(100, 100, 80, Math.PI, 2 * Math.PI)}" stroke="#2a3748" stroke-width="16" fill="none" stroke-linecap="round"/>${f > 0 ? `<path d="${arc(100, 100, 80, Math.PI, Math.PI + f * Math.PI)}" stroke="${col}" stroke-width="16" fill="none" stroke-linecap="round"/>` : ''}<text x="100" y="92" text-anchor="middle" font-size="34" font-weight="700" fill="#e8f0f8">${num === null ? '—' : +num.toFixed(1)}</text><text x="100" y="112" text-anchor="middle" font-size="13" fill="#8497ab">${esc(w.unit || '')}</text><text x="14" y="116" font-size="10" fill="#667">${w.min}</text><text x="186" y="116" text-anchor="end" font-size="10" fill="#667">${w.max}</text></svg>`;
      }
      case 'value': return `<div class="big">${v === undefined ? '—' : esc(num !== null ? +num.toFixed(2) : v)}<small>${esc(w.unit || '')}</small></div>`;
      case 'chart': return '<canvas data-ch="1"></canvas>';
      case 'switch': { const on = String(v) === String(w.on); return `<div class="tg${on ? ' on' : ''}" data-act="sw"></div>`; }
      case 'button': return `<button data-act="btn" style="padding:12px 26px;font-size:15px">${esc(w.title)}</button>`;
      case 'slider': return `<div style="width:100%"><input type="range" min="${w.min}" max="${w.max}" value="${num === null ? w.min : num}" data-act="sl"><div style="text-align:center;font-size:20px;font-weight:700">${num === null ? '—' : num}</div></div>`;
      case 'led': return `<div class="ledw${String(v) === String(w.on) || (num !== null && num > 0 && w.on === '1') ? ' on' : ''}"></div>`;
      case 'bar': { const f = num === null ? 0 : Math.max(0, Math.min(1, (num - w.min) / (w.max - w.min || 1))); return `<div style="width:100%"><div style="display:flex;justify-content:space-between;font-size:20px;font-weight:700"><span>${num === null ? '—' : +num.toFixed(1)}${esc(w.unit || '')}</span><small style="color:var(--mut);font-weight:400">${w.max}</small></div><div class="barx"><i style="width:${(f * 100).toFixed(1)}%"></i></div></div>`; }
      case 'text': return `<div class="logt">${esc((w._log || []).join('\n'))}</div>`;
    }
    return '';
  }
  function paintWidget(w) {
    const el = document.getElementById('wd-' + w.id); if (!el) return;
    const wb = el.querySelector('.wb'); if (w.type === 'slider' && document.activeElement && document.activeElement.dataset && document.activeElement.dataset.act === 'sl' && wb.contains(document.activeElement)) return;
    wb.innerHTML = widgetBody(w); wireWidget(w, el); drawChart(w, el);
  }
  function drawChart(w, el) {
    const cv = el.querySelector('canvas[data-ch]'); if (!cv) return;
    const dpr = window.devicePixelRatio || 1, W = cv.clientWidth || 200, H = cv.clientHeight || 100; cv.width = W * dpr; cv.height = H * dpr;
    const c = cv.getContext('2d'); c.scale(dpr, dpr); const h = w._h || [];
    c.strokeStyle = '#223042'; c.fillStyle = '#6b7e93'; c.font = '10px Consolas';
    for (let i = 0; i <= 2; i++) { const y = 6 + ((H - 18) * i) / 2; c.beginPath(); c.moveTo(28, y); c.lineTo(W, y); c.stroke(); c.fillText(String(+(w.max - ((w.max - w.min) * i) / 2).toFixed(0)), 0, y + 3); }
    if (h.length < 2) return;
    c.strokeStyle = '#19c3a6'; c.lineWidth = 2; c.beginPath();
    h.forEach((v, i) => { const x = 28 + ((W - 30) * i) / Math.max(h.length - 1, 1), y = 6 + (H - 18) * (1 - Math.max(0, Math.min(1, (v - w.min) / (w.max - w.min || 1)))); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke();
  }
  const topicOf = (w) => (w.source === 'adafruit' ? `${net.cfg.aioUser || 'user'}/feeds/${w.feed || ''}` : w.topic || '');
  function sendWidget(w, val) {
    if (w.source === 'mqtt' || w.source === 'adafruit') net.dashPublish(topicOf(w), val, !!w.retain);
    else if (w.source === 'blynk') net.blynkAppWrite(+w.pin, String(val));
  }
  function wireWidget(w, el) {
    const sw = el.querySelector('[data-act=sw]'); if (sw) sw.onclick = () => sendWidget(w, String(w._v) === String(w.on) ? w.off : w.on);
    const bt = el.querySelector('[data-act=btn]'); if (bt) { bt.onmousedown = () => sendWidget(w, w.on || '1'); bt.onmouseup = bt.onmouseleave = () => { if (w._down) { } }; bt.onclick = () => setTimeout(() => sendWidget(w, w.off || '0'), 250); }
    const sl = el.querySelector('[data-act=sl]'); if (sl) sl.oninput = () => { w._v = sl.value; sl.nextElementSibling.textContent = sl.value; sendWidget(w, sl.value); };
  }
  P.dashStatus = function () {
    const el = $('#dStat'); if (!el) return;
    const ws = net.wifi && net.wifiUp(), mq = Object.values(net.clients).filter((c) => net.mqttAlive(c.id)), ad = mq.filter((c) => /adafruit/i.test(c.host)).length, bl = net.blynk.connected;
    el.innerHTML = `<span class="pill ${ws ? 'ok' : 'bad'}">Wi-Fi ${ws ? 'connected' : 'offline'}</span> <span class="pill ${mq.length - ad ? 'ok' : ''}">MQTT ${mq.length - ad ? 'online' : '—'}</span> <span class="pill ${ad ? 'ok' : ''}">Adafruit IO ${ad ? 'online' : '—'}</span> <span class="pill ${bl ? 'ok' : ''}">Blynk ${bl ? 'online' : '—'}</span>`;
  };
  let blynkBound = false;
  P.dashBind = function () {
    net.clearListeners();
    S.dash.forEach((w) => { if ((w.source === 'mqtt' || w.source === 'adafruit') && topicOf(w)) net.addListener(topicOf(w), (t, pl) => setVal(w, pl)); });
    if (!blynkBound) { blynkBound = true; net.on((type, d) => { if (type === 'blynk') S.dash.forEach((w) => { if (w.source === 'blynk' && +w.pin === d.pin) setVal(w, d.val); }); if (type === 'state') { P.dashStatus(); P.netStatus(); } }); }
  };
  // widgets bound to a pin of the simulated board read the live pin state
  P.dashPoll = function () {
    const pins = S.dash.filter((w) => w.source === 'pin' && w.pinName);
    if (!pins.length || !sim.powered) return;
    for (const w of pins) {
      const bp = WL.BOARDS[S.boardId].pins.find((q) => q.n === w.pinName); if (!bp) continue;
      let v;
      if (w.pinMode === 'volts') v = sim.V('board.' + bp.n).toFixed(2);
      else if (bp.num === undefined) continue;
      else { const st = sim.pinState[bp.num]; v = !st ? 0 : w.pinMode === 'duty' ? Math.round((st.duty === null ? st.level : st.duty) * 100) : (st.mode === 1 ? st.level : sim.readDigital(bp.num)); }
      if (String(w._v) !== String(v)) setVal(w, v);
    }
  };
  P.dashClearValues = function () { S.dash.forEach((w) => { w._v = undefined; w._h = []; w._log = []; }); P.dashRender(); };
  P.dash = { setVal, paintWidget, widgetBody, drawChart, topicOf, sendWidget, isNum };
  P.dashRender = P.dashRender || function () { };

  /* ================= Network panel ================= */
  const sw = (on, id) => `<span class="swt${on ? ' on' : ''}" data-sw="${id}"></span>`;
  P.netRender = function () {
    const c = net.cfg, pane = $('#pane-net');
    pane.innerHTML = `
<div class="nbox"><h3>Virtual cloud <span id="nStat"></span></h3>
 <div class="mini" style="margin-bottom:8px">Break the network on purpose to see how your sketch copes – exactly the problems you'd debug with real hardware.</div>
 <div class="presets"><button data-pre="ok">✔ Everything works</button><button data-pre="wifi">Wi-Fi access point off</button><button data-pre="inet">No internet</button><button data-pre="broker">Broker outage</button><button data-pre="flaky">Flaky (30% loss, 800 ms)</button></div></div>
<div class="nbox"><h3>Wi-Fi access points <button id="apAdd">+ Add</button></h3>
 <table class="ap"><tr><th>SSID</th><th>Password</th><th>Signal</th><th>On</th><th></th></tr>
 ${c.aps.map((a, i) => `<tr><td><input type="text" data-ap="${i}|ssid" value="${esc(a.ssid)}"></td><td><input type="text" data-ap="${i}|pass" value="${esc(a.pass)}" placeholder="(open)"></td><td style="width:120px"><input type="range" min="-95" max="-30" value="${a.rssi}" data-ap="${i}|rssi" style="width:80px;accent-color:var(--acc)"> <span class="mini" id="ar${i}">${a.rssi}</span></td><td>${sw(a.enabled, 'ap' + i)}</td><td><button class="ghost" data-apdel="${i}">✕</button></td></tr>`).join('')}</table>
 <div class="mini" style="margin-top:6px">Tip: an empty password makes the network open. ESP32 + ADC2 pins stop working while Wi-Fi is on, and weaker than −88 dBm fails to associate.</div></div>
<div class="nbox"><h3>Internet &amp; servers</h3>
 <div class="nrow"><label>Internet</label>${sw(c.internet, 'internet')}</div>
 <div class="nrow"><label>MQTT broker up</label>${sw(c.brokerUp, 'brokerUp')}</div>
 <div class="nrow"><label>Blynk cloud up</label>${sw(c.blynkUp, 'blynkUp')}</div>
 <div class="nrow"><label>Latency</label><input type="range" min="10" max="2000" step="10" value="${c.latency}" data-rg="latency"><span class="mini" id="rl-latency">${c.latency} ms</span></div>
 <div class="nrow"><label>Packet loss</label><input type="range" min="0" max="90" value="${c.loss}" data-rg="loss"><span class="mini" id="rl-loss">${c.loss} %</span></div></div>
<div class="nbox"><h3>MQTT broker &amp; Blynk settings</h3>
 <div class="nrow"><label>Known brokers</label><input type="text" id="brList" value="${esc(c.brokers.join(', '))}" style="flex:1"></div>
 <div class="nrow"><label>Broker user / pass</label><input type="text" id="brUser" value="${esc(c.brokerUser)}" placeholder="(anonymous)" style="width:130px"><input type="text" id="brPass" value="${esc(c.brokerPass)}" style="width:130px"></div>
 <div class="nrow"><label>Blynk auth token</label><input type="text" id="blTok" value="${esc(c.blynkToken)}" placeholder="(accept any non-empty token)" style="flex:1"></div>
 <div class="nrow"><label>Retained messages</label><button id="clrRet">Clear retained</button><span class="mini" id="retN"></span></div></div>`;
    pane.querySelectorAll('[data-sw]').forEach((s) => (s.onclick = () => {
      const k = s.dataset.sw; if (k.startsWith('ap')) c.aps[+k.slice(2)].enabled = !c.aps[+k.slice(2)].enabled; else c[k] = !c[k];
      s.classList.toggle('on'); net.emit('cfg'); P.netStatus();
    }));
    pane.querySelectorAll('[data-ap]').forEach((i) => (i.oninput = () => {
      const [n, k] = i.dataset.ap.split('|'), a = c.aps[+n]; a[k] = k === 'rssi' ? +i.value : i.value; if (k === 'pass') a.open = i.value === ''; if (k === 'rssi') $('#ar' + n).textContent = i.value; net.emit('cfg');
    }));
    pane.querySelectorAll('[data-apdel]').forEach((b) => (b.onclick = () => { c.aps.splice(+b.dataset.apdel, 1); P.netRender(); net.emit('cfg'); }));
    $('#apAdd').onclick = () => { c.aps.push({ ssid: 'MyNetwork', pass: 'password1', rssi: -60, enabled: true, open: false }); P.netRender(); net.emit('cfg'); };
    pane.querySelectorAll('[data-rg]').forEach((r) => (r.oninput = () => { c[r.dataset.rg] = +r.value; $('#rl-' + r.dataset.rg).textContent = r.value + (r.dataset.rg === 'loss' ? ' %' : ' ms'); net.emit('cfg'); }));
    $('#brList').onchange = (e) => { c.brokers = e.target.value.split(',').map((x) => x.trim()).filter(Boolean); net.emit('cfg'); };
    $('#brUser').onchange = (e) => { c.brokerUser = e.target.value; net.emit('cfg'); }; $('#brPass').onchange = (e) => { c.brokerPass = e.target.value; net.emit('cfg'); };
    $('#blTok').onchange = (e) => { c.blynkToken = e.target.value.trim(); net.emit('cfg'); };
    $('#clrRet').onclick = () => { net.retained = {}; P.netStatus(); };
    pane.querySelectorAll('[data-pre]').forEach((b) => (b.onclick = () => {
      const p = b.dataset.pre; Object.assign(c, { internet: true, brokerUp: true, blynkUp: true, latency: 80, loss: 0 }); c.aps.forEach((a) => (a.enabled = true));
      if (p === 'wifi') c.aps.forEach((a) => (a.enabled = false)); if (p === 'inet') c.internet = false; if (p === 'broker') c.brokerUp = false; if (p === 'flaky') { c.loss = 30; c.latency = 800; }
      net.emit('cfg'); P.netRender();
    }));
    P.netStatus();
  };
  P.netStatus = function () {
    const el = $('#nStat'); if (!el) return;
    const w = net.wifi, up = w && net.wifiUp(), mq = Object.values(net.clients).filter((x) => net.mqttAlive(x.id)).length;
    el.innerHTML = `<span class="pill ${up ? 'ok' : 'bad'}">${up ? 'Wi-Fi ' + esc(w.ssid) + ' · ' + net.ip() : w && w.state === 'connecting' ? 'connecting…' : 'device offline'}</span> <span class="pill ${mq ? 'ok' : ''}">${mq} MQTT</span> <span class="pill ${net.blynk.connected ? 'ok' : ''}">Blynk ${net.blynk.connected ? 'on' : 'off'}</span>`;
    const r = $('#retN'); if (r) r.textContent = Object.keys(net.retained).length + ' topics';
  };
})();
