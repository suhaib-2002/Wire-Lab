/* WireLab – realistic sensor artwork: PCB modules with labelled headers, and an on-part "test rig" slider
   (drag the knob on the sensor to change what it measures). Overrides art/pins of the sensors defined earlier. */
(function () {
  const WL = (globalThis.WL = globalThis.WL || {});
  const PARTS = WL.PARTS;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const P = (n, x, y, d, o) => Object.assign({ n, x, y, d }, o || {});
  const shade = (h, f) => '#' + [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16); return Math.round(clamp(f >= 0 ? v + (255 - v) * f : v * (1 + f), 0, 255)).toString(16).padStart(2, '0'); }).join('');
  const gid = (c) => 'pg' + c.slice(1);
  const SIL = '#f3f1e4';
  const txt = (x, y, s, size, fill, anchor, extra) => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill || SIL}" text-anchor="${anchor || 'middle'}" font-family="Arial,Helvetica,sans-serif" font-weight="700" ${extra || ''}>${s}</text>`;

  const COMMON = `<linearGradient id="gold" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8a6a1f"/><stop offset=".45" stop-color="#f1d77a"/><stop offset="1" stop-color="#a98a33"/></linearGradient>
<linearGradient id="steel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3f5f6"/><stop offset=".5" stop-color="#b9c0c5"/><stop offset="1" stop-color="#7d868c"/></linearGradient>
<radialGradient id="domeClear" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#d4e8f4"/><stop offset="1" stop-color="#7aa0ba"/></radialGradient>
<radialGradient id="domeDark" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#7a7e86"/><stop offset=".55" stop-color="#1e2024"/><stop offset="1" stop-color="#040405"/></radialGradient>
<radialGradient id="mesh" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#eef0f1"/><stop offset=".6" stop-color="#9aa2a8"/><stop offset="1" stop-color="#5b6268"/></radialGradient>
<radialGradient id="knobG" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#9fb2c6"/></radialGradient>`;
  const defs = (...cols) => `<defs>${COMMON}${cols.map((c) => `<linearGradient id="${gid(c)}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${shade(c, 0.2)}"/><stop offset=".55" stop-color="${c}"/><stop offset="1" stop-color="${shade(c, -0.3)}"/></linearGradient>`).join('')}</defs>`;

  const pcb = (x, y, w, h, col, holes) => `<rect x="${x + 1.5}" y="${y + 2.5}" width="${w}" height="${h}" rx="3.5" fill="#000" opacity=".28"/>
<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3.5" fill="url(#${gid(col)})" stroke="${shade(col, -0.55)}" stroke-width="1"/>
<rect x="${x + 1.4}" y="${y + 1.4}" width="${w - 2.8}" height="${h - 2.8}" rx="2.6" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width=".8"/>
${holes === false ? '' : [[x + 6, y + 6], [x + w - 6, y + 6], [x + 6, y + h - 6], [x + w - 6, y + h - 6]].map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="3.3" fill="url(#gold)" stroke="#5a4515" stroke-width=".4"/><circle cx="${cx}" cy="${cy}" r="1.9" fill="#15191d"/>`).join('')}`;
  const headerT = (xs) => { const a = xs[0] - 7, b = xs[xs.length - 1] + 7; return `<rect x="${a}" y="4" width="${b - a}" height="10" rx="1" fill="#17191c" stroke="#000" stroke-width=".6"/>${xs.map((x) => `<rect x="${x - 2.2}" y="6.5" width="4.4" height="5" fill="#000" opacity=".55"/><rect x="${x - 1.3}" y="0" width="2.6" height="15" fill="url(#gold)" stroke="#6b5420" stroke-width=".3"/>`).join('')}`; };
  const headerB = (xs, h) => { const a = xs[0] - 7, b = xs[xs.length - 1] + 7; return `<rect x="${a}" y="${h - 14}" width="${b - a}" height="10" rx="1" fill="#17191c" stroke="#000" stroke-width=".6"/>${xs.map((x) => `<rect x="${x - 2.2}" y="${h - 11.5}" width="4.4" height="5" fill="#000" opacity=".55"/><rect x="${x - 1.3}" y="${h - 15}" width="2.6" height="15" fill="url(#gold)" stroke="#6b5420" stroke-width=".3"/>`).join('')}`; };
  const labels = (xs, names, y) => xs.map((x, i) => txt(x, y, names[i], 5.6)).join('');
  const dome = (cx, cy, r, kind) => `<circle cx="${cx}" cy="${cy}" r="${r + 2}" fill="${kind === 'clear' ? '#c7ccd0' : '#2a2c30'}" stroke="#0007" stroke-width=".6"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${kind === 'clear' ? 'domeClear' : 'domeDark'})"/><ellipse cx="${cx - r * .3}" cy="${cy - r * .42}" rx="${r * .32}" ry="${r * .18}" fill="#fff" opacity=".6"/>`;
  const trimmer = (x, y) => `<rect x="${x}" y="${y}" width="16" height="16" rx="1.6" fill="#2f66bd" stroke="#14336b" stroke-width=".8"/><circle cx="${x + 8}" cy="${y + 8}" r="5.8" fill="url(#steel)" stroke="#6a7378" stroke-width=".6"/><path d="M${x + 4.6} ${y + 8}h6.8M${x + 8} ${y + 4.6}v6.8" stroke="#555" stroke-width="1.2"/>`;
  const chip = (x, y, name) => `<rect x="${x}" y="${y}" width="24" height="12" rx="1" fill="#1b1c1f" stroke="#000" stroke-width=".5"/>${[0, 1, 2, 3].map((i) => `<rect x="${x + 2.4 + i * 5.2}" y="${y - 2.2}" width="2.4" height="2.4" fill="#cfd3d6"/><rect x="${x + 2.4 + i * 5.2}" y="${y + 11.8}" width="2.4" height="2.4" fill="#cfd3d6"/>`).join('')}<circle cx="${x + 3.4}" cy="${y + 3.4}" r="1" fill="#444"/>${txt(x + 13, y + 8.2, name, 4.4, '#9aa0a6')}`;
  const smd = (x, y, label, w) => `<rect x="${x}" y="${y}" width="${w || 6}" height="3.4" fill="#c8b88a" stroke="#5b5030" stroke-width=".3"/><rect x="${x + (w || 6) / 2 - 1.2}" y="${y + .5}" width="2.4" height="2.4" fill="#222"/>`;
  const led = (x, y, col, on) => `${on ? `<circle cx="${x}" cy="${y}" r="6" fill="${col}" opacity=".28"/>` : ''}<rect x="${x - 3}" y="${y - 1.7}" width="6" height="3.4" rx=".6" fill="${on ? col : shade(col, -0.7)}" stroke="#000" stroke-width=".4"/>`;

  // ---- on-part slider rig ----
  const val = (p, k) => (k in p.props ? p.props[k] : (p.rt || {})[k]);
  function rig(x, y, w, p, rows) {
    return '';   // on-part sliders removed – values are set in the panel under the workspace
    const H = rows.length * 31 + 5;
    let s = `<rect x="${x}" y="${y}" width="${w}" height="${H}" rx="6" fill="#0d1319" stroke="#2f3f52" stroke-width="1"/><rect x="${x + .6}" y="${y + .6}" width="${w - 1.2}" height="${H - 1.2}" rx="5.5" fill="none" stroke="#fff" stroke-opacity=".06"/>`;
    rows.forEach((r, i) => {
      const ry = y + 3 + i * 31, v = +val(p, r.k) || 0, t = clamp((v - r.min) / (r.max - r.min || 1), 0, 1), x0 = x + 11, x1 = x + w - 11, kx = x0 + t * (x1 - x0), ty = ry + 20;
      const at = `data-action="slide" data-k="${r.k}" data-x0="${x0}" data-y0="${ty}" data-x1="${x1}" data-y1="${ty}"`;
      s += `${txt(x + 7, ry + 10.5, r.label, 6.4, '#9fb2c6', 'start')}${txt(x + w - 7, ry + 10.5, (+v.toFixed(r.step < 1 ? 1 : 0)) + (r.unit || ''), 7.4, '#2ee6c2', 'end')}
<rect x="${x0}" y="${ty - 2}" width="${x1 - x0}" height="4" rx="2" fill="#223245" stroke="#000" stroke-opacity=".4" stroke-width=".4"/><rect x="${x0}" y="${ty - 2}" width="${Math.max(0, kx - x0)}" height="4" rx="2" fill="#19c3a6"/>
<rect x="${x + 3}" y="${ty - 9}" width="${w - 6}" height="18" fill="transparent" ${at} style="cursor:ew-resize"/>
<circle cx="${kx}" cy="${ty}" r="6" fill="url(#knobG)" stroke="#19c3a6" stroke-width="1.4" ${at} style="cursor:ew-resize"/>
${txt(x0, ry + 29.5, r.lo || '', 4.8, '#6f8399', 'start')}${txt(x1, ry + 29.5, r.hi || '', 4.8, '#6f8399', 'end')}`;
    });
    return s;
  }
  const pulseBtn = (x, y, w, p, k, label) => '' && `<rect x="${x}" y="${y}" width="${w}" height="26" rx="6" fill="#0d1319" stroke="#2f3f52"/><rect x="${x + 8}" y="${y + 4}" width="${w - 16}" height="18" rx="5" fill="${(p.rt || {})[k] ? '#19c3a6' : '#1d2a38'}" stroke="#19c3a6" data-action="pulse" data-k="${k}" style="cursor:pointer"/>${txt(x + w / 2, y + 16, (p.rt || {})[k] ? 'MOTION!' : label, 7, (p.rt || {})[k] ? '#04211b' : '#bfe', 'middle', 'pointer-events="none"')}`;
  const ctl = (k, label, min, max, step, unit) => ({ k, label, type: 'range', min, max, step, unit });
  const rowOf = (def, k, label, lo, hi) => { const c = def.ctrls.find((q) => q.k === k); return { k, label, min: c.min, max: c.max, step: c.step, unit: c.unit, lo, hi }; };

  /* ================= 4-pin modules (VCC GND AO DO), pins on top ================= */
  const MX = [18, 38, 58, 78], MW = 96;
  function moduleGeom(def, name, col, rows, body) {
    Object.assign(def, { w: MW, h: 134, name: def.name,
      pins: [P('VCC', MX[0], 4, 'u'), P('GND', MX[1], 4, 'u'), P('AO', MX[2], 4, 'u'), P('DO', MX[3], 4, 'u')],
      art: (p) => {
        const pw = (p.rt || {}).pw, dO = (p.rt || {}).do;
        return `${defs(col)}${headerT(MX)}${pcb(0, 14, MW, 76, col)}${labels(MX, ['VCC', 'GND', 'AO', 'DO'], 26)}
${txt(MW / 2, 38.5, name, 5, SIL)}${led(14, 36, '#2ce05b', pw)}${led(82, 36, '#ff3b3b', pw && dO === 0)}${smd(24, 36)}${smd(70, 36)}
${body(p, pw)}${rig(0, 98, MW, p, rows(def))}`;
      } });
    return def;
  }
  // IR obstacle sensor – now with analog proximity output
  PARTS.irsensor = moduleGeom({
    name: 'IR obstacle / proximity sensor', cat: 'Sensors', props: { prox: 0, thr: 50 },
    ctrls: [ctl('prox', 'Object proximity', 0, 100, 1, '%')],
    schema: [{ k: 'thr', label: 'Threshold (DO trips at)', type: 'number', min: 0, max: 100 }],
    hint: 'Drag the knob on the sensor: right = object right in front (AO → 1023), left = nothing there (AO → 0). DO goes LOW when proximity passes the threshold.',
    elems: (p, E) => {
      const v = E.vd('VCC', 'GND'); p.rt.pw = v > 2.7; if (v < 2.7) { p.rt.do = undefined; return; }
      E.R('VCC', 'GND', 1500); const pr = clamp(+p.props.prox || 0, 0, 100), trip = pr >= +p.props.thr;
      E.V('AO', 'GND', v * pr / 100, 800); p.rt.do = trip ? 0 : 1; E.V('DO', 'GND', trip ? 0 : v, 150);
    },
    label: (p) => `IR sensor ${p.props.prox}%`,
  }, 'IR OBSTACLE', '#1a56a3', (d) => [rowOf(d, 'prox', 'Object', 'FAR', 'NEAR')], (p) => `${chip(36, 44, 'LM393')}${trimmer(40, 62)}
<rect x="6" y="80" width="20" height="3" fill="#000" opacity=".3"/>${dome(22, 82, 7.5, 'clear')}${dome(74, 82, 7.5, 'dark')}
${+p.props.prox > 3 ? `<path d="M${22} 94 q${26} ${12} ${52} 0" fill="none" stroke="#ff6a3d" stroke-width="1.2" stroke-dasharray="2 2" opacity="${0.3 + p.props.prox / 140}"/>` : ''}`);
  moduleGeom(PARTS.flame, 'FLAME SENSOR', '#1e4a8a', (d) => [rowOf(d, 'flame', 'Flame', 'NONE', 'STRONG')], (p) => `${chip(36, 44, 'LM393')}${trimmer(62, 56)}
<rect x="14" y="66" width="4" height="16" fill="url(#steel)"/><rect x="24" y="66" width="4" height="16" fill="url(#steel)"/>${dome(21, 70, 8, 'dark')}
${+p.props.flame > 0 ? `<path d="M44 84 q-8 -10 -1 -22 q2 7 6 8 q-2 -8 4 -14 q1 9 7 14 q4 8 -2 14 Z" fill="#ff9a1f" stroke="#c4580a" stroke-width=".6" opacity="${0.35 + p.props.flame / 150}"/>` : ''}`);
  moduleGeom(PARTS.rain, 'RAIN SENSOR', '#1d3f6e', (d) => [rowOf(d, 'rain', 'Wetness', 'DRY', 'SOAKED')], (p) => `${chip(36, 42, 'LM393')}${trimmer(66, 56)}
<rect x="8" y="58" width="42" height="28" rx="2" fill="#1c2b21" stroke="#000"/>${Array.from({ length: 7 }, (_, i) => `<path d="M10 ${61 + i * 3.6} H${i % 2 ? 46 : 48}" stroke="#d8c27a" stroke-width="1.6" opacity=".9"/>`).join('')}
${+p.props.rain > 4 ? `<g fill="#6db4ff" opacity=".85"><circle cx="18" cy="68" r="2.3"/><circle cx="30" cy="76" r="2.8"/><circle cx="41" cy="65" r="2.1"/></g>` : ''}`);
  moduleGeom(PARTS.sound, 'SOUND SENSOR', '#232a52', (d) => [rowOf(d, 'sound', 'Loudness', 'QUIET', 'LOUD')], (p) => `${chip(40, 44, 'LM393')}${trimmer(66, 58)}
<circle cx="26" cy="70" r="13" fill="url(#steel)" stroke="#555"/><circle cx="26" cy="70" r="9" fill="#d9dde0" stroke="#8b9399"/><circle cx="26" cy="70" r="3" fill="#111"/>${[[20, 64], [32, 64], [20, 76], [32, 76], [26, 61]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="1" fill="#555"/>`).join('')}`);
  PARTS.mq135 = moduleGeom(PARTS.mq135, 'MQ-135 AIR QUALITY', '#14543f', (d) => [rowOf(d, 'gas', 'Gas', 'CLEAN', 'POLLUTED')], (p) => `${chip(62, 44, 'LM393')}${trimmer(66, 62)}
<circle cx="28" cy="62" r="17" fill="url(#steel)" stroke="#555" stroke-width="1.2"/><circle cx="28" cy="62" r="13.5" fill="url(#mesh)" stroke="#777"/>${Array.from({ length: 6 }, (_, i) => `<circle cx="28" cy="62" r="${2 + i * 2}" fill="none" stroke="#6b7278" stroke-width=".5"/>`).join('')}${txt(28, 65, 'MQ-135', 5, '#222')}`);
  PARTS.mq2 = moduleGeom(Object.assign({}, PARTS.mq135, { name: 'Gas sensor (MQ-2)', props: { gas: 15, thr: 50 }, label: (p) => `MQ-2 ${p.props.gas}%` }), 'MQ-2 GAS / SMOKE', '#1b4f9a', (d) => [rowOf(d, 'gas', 'Gas', 'CLEAN', 'SMOKE')], (p) => `${chip(62, 44, 'LM393')}${trimmer(66, 62)}
<circle cx="28" cy="62" r="17" fill="url(#steel)" stroke="#555" stroke-width="1.2"/><circle cx="28" cy="62" r="13.5" fill="url(#mesh)" stroke="#777"/>${Array.from({ length: 6 }, (_, i) => `<circle cx="28" cy="62" r="${2 + i * 2}" fill="none" stroke="#6b7278" stroke-width=".5"/>`).join('')}${txt(28, 65, 'MQ-2', 5.5, '#222')}`);
  PARTS.mq2.elems = PARTS.mq135.elems;

  /* ================= Soil moisture (capacitive probe) ================= */
  Object.assign(PARTS.soil, {
    w: 84, h: 214, pins: [P('VCC', 24, 4, 'u'), P('GND', 42, 4, 'u'), P('AO', 60, 4, 'u')],
    art: (p) => {
      const m = clamp(+p.props.moist, 0, 100) / 100, top = 96, bot = 166, wl = bot - (bot - top) * m;
      return `${defs('#1f6b3a')}${headerT([24, 42, 60])}
<path d="M12 16 H72 V150 L42 172 L12 150 Z" fill="#000" opacity=".3" transform="translate(2,3)"/>
<path d="M12 16 H72 V150 L42 172 L12 150 Z" fill="url(#${gid('#1f6b3a')})" stroke="#0e3b1f" stroke-width="1"/>
<path d="M14 18 H70 V149 L42 169 L14 149 Z" fill="none" stroke="#fff" stroke-opacity=".15"/>
${labels([24, 42, 60], ['VCC', 'GND', 'AO'], 28)}${txt(42, 40, 'CAPACITIVE', 5.6)}${txt(42, 47, 'SOIL MOISTURE v1.2', 4.8)}
<rect x="22" y="52" width="14" height="9" rx="1" fill="#1b1c1f"/><circle cx="55" cy="56" r="4.5" fill="#d8d3c2" stroke="#8c866f"/>${led(48, 70, '#ff3b3b', false)}
<path d="M12 ${top} H72" stroke="#fff" stroke-opacity=".6" stroke-dasharray="2 2"/>${txt(42, top - 3, 'MAX DEPTH', 4.4, '#fff')}
<path d="M24 ${top + 6} V${bot - 14} M32 ${top + 6} V${bot - 10} M40 ${top + 6} V${bot - 6} M48 ${top + 6} V${bot - 10} M56 ${top + 6} V${bot - 14} M64 ${top + 6} V${bot - 22}" stroke="#d8b25a" stroke-width="3.2" opacity=".85"/>
<clipPath id="sw${p.id || 's'}"><path d="M12 16 H72 V150 L42 172 L12 150 Z"/></clipPath><rect x="0" y="${wl}" width="84" height="${bot + 10 - wl}" fill="#3a7ad6" opacity=".35" clip-path="url(#sw${p.id || 's'})"/>
${rig(0, 178, 84, p, [{ k: 'moist', label: 'Moisture', min: 0, max: 100, step: 1, unit: '%', lo: 'DRY AIR', hi: 'IN WATER' }])}`;
    },
  });

  /* ================= HC-SR04 ultrasonic (pins at the bottom, slider on top) ================= */
  const UX = [33, 53, 73, 93];
  Object.assign(PARTS.hcsr04, {
    w: 124, h: 118, pins: [P('VCC', 33, 114, 'd'), P('TRIG', 53, 114, 'd'), P('ECHO', 73, 114, 'd'), P('GND', 93, 114, 'd')],
    art: (p) => {
      const eye = (cx) => `<circle cx="${cx}" cy="70" r="25" fill="url(#steel)" stroke="#4a5258" stroke-width="1.2"/><circle cx="${cx}" cy="70" r="20.5" fill="#cfd5d9" stroke="#6d757b"/><circle cx="${cx}" cy="70" r="17" fill="#1b1e21"/>${Array.from({ length: 4 }, (_, i) => `<circle cx="${cx}" cy="70" r="${4 + i * 4}" fill="none" stroke="#3b4147" stroke-width=".9"/>`).join('')}<ellipse cx="${cx - 7}" cy="62" rx="6" ry="3" fill="#fff" opacity=".18"/>`;
      return `${defs('#1d63b3')}${pcb(0, 38, 124, 66, '#1d63b3')}${eye(30)}${eye(94)}
<ellipse cx="62" cy="84" rx="9" ry="4.5" fill="url(#steel)" stroke="#6d757b" stroke-width=".7"/>${chip(50, 60, 'MAX')}${smd(46, 80)}${smd(72, 80)}
${txt(62, 55, 'HC-SR04', 6.4)}${labels(UX, ['VCC', 'TRIG', 'ECHO', 'GND'], 97)}
${headerB(UX, 118)}${rig(0, 0, 124, p, [{ k: 'dist', label: 'Object distance', min: 1, max: 450, step: 1, unit: ' cm', lo: 'TOUCHING', hi: '4.5 m' }])}`;
    },
  });

  /* ================= DHT11 / DHT22 ================= */
  const DX = [14, 30, 46, 62];
  function dhtArt(def, name, col, edge) {
    Object.assign(def, {
      w: 76, h: 160, pins: [P('VCC', DX[0], 156, 'd'), P('DATA', DX[1], 156, 'd'), P('NC', DX[2], 156, 'd'), P('GND', DX[3], 156, 'd')],
      art: (p) => `${defs(col)}<rect x="9" y="75" width="58" height="72" rx="4" fill="#000" opacity=".25" transform="translate(2,3)"/>
<rect x="8" y="72" width="60" height="74" rx="4" fill="url(#${gid(col)})" stroke="${shade(col, -0.5)}" stroke-width="1"/>
<rect x="11" y="75" width="54" height="68" rx="3" fill="none" stroke="#fff" stroke-opacity=".25"/>
${Array.from({ length: 8 }, (_, r) => Array.from({ length: 6 }, (_, c) => `<rect x="${15 + c * 8.2}" y="${79 + r * 6.3}" width="5.4" height="3.6" rx="1.2" fill="#000" opacity=".3"/>`).join('')).join('')}
${txt(38, 134, name, 9, edge)}${txt(DX[0], 147, '+', 5.4, edge)}${txt(DX[1], 147, 'DATA', 4.6, edge)}${txt(DX[3], 147, '−', 6, edge)}
${headerB(DX, 160)}${rig(0, 0, 76, p, [rowOf(def, 'temp', 'Temp', '', ''), rowOf(def, 'hum', 'Humidity', 'DRY', 'WET')])}`,
    });
  }
  dhtArt(PARTS.dht22, 'DHT22', '#e8eaec', '#394047'); dhtArt(PARTS.dht11, 'DHT11', '#2f86d6', '#eaf5ff');

  /* ================= PIR ================= */
  Object.assign(PARTS.pir, {
    w: 96, h: 150, pins: [P('VCC', 24, 146, 'd'), P('OUT', 48, 146, 'd'), P('GND', 72, 146, 'd')],
    art: (p) => {
      const m = (p.rt || {}).motion;
      return `${defs('#2c7a3f')}${pcb(0, 32, 96, 112, '#2c7a3f')}
<circle cx="48" cy="78" r="32" fill="#ccd2d6" stroke="#6d757b" stroke-width="1.4"/>
<circle cx="48" cy="78" r="27" fill="${m ? '#fff6d8' : '#f7f8f4'}" stroke="#c9cdc0"/>${Array.from({ length: 6 }, (_, i) => `<path d="M${48 + 25 * Math.cos(i * Math.PI / 3)} ${78 + 25 * Math.sin(i * Math.PI / 3)} L48 78" stroke="#c6cabc" stroke-width="1"/>`).join('')}<circle cx="48" cy="78" r="15" fill="none" stroke="#c6cabc"/>
${m ? '<circle cx="48" cy="78" r="40" fill="#ffd54a" opacity=".22"/>' : ''}
${trimmer(5, 100)}${trimmer(75, 100)}${txt(13, 98, 'TIME', 4.2)}${txt(83, 98, 'SENS', 4.2)}${txt(48, 44, 'HC-SR501', 6)}
${labels([24, 48, 72], ['VCC', 'OUT', 'GND'], 126)}${headerB([24, 48, 72], 150)}${pulseBtn(0, 0, 96, p, 'motion', 'SIMULATE MOTION')}`;
    },
  });

  /* ================= LDR ================= */
  Object.assign(PARTS.ldr, {
    w: 84, h: 112, pins: [P('1', 34, 108, 'd'), P('2', 50, 108, 'd')],
    art: (p) => {
      const l = clamp(+p.props.light, 0, 100) / 100;
      return `${defs('#c9a45e')}<path d="M34 84 V108 M50 84 V108" stroke="#b9bfc4" stroke-width="2.6" stroke-linecap="round"/>
<circle cx="43" cy="62" r="23" fill="#000" opacity=".25" transform="translate(2,3)"/><circle cx="42" cy="60" r="23" fill="url(#${gid('#c9a45e')})" stroke="#6e5226" stroke-width="1.2"/><circle cx="42" cy="60" r="20" fill="#d9bb7c" stroke="#9a7a3a" stroke-width=".7"/>
<path d="M27 50 H57 M27 56 H57 M27 62 H57 M27 68 H57 M27 74 H57" stroke="#6b4a1f" stroke-width="2.4" opacity=".85"/><path d="M27 53 H55 M29 59 H57 M27 65 H55 M29 71 H57" stroke="#b6893f" stroke-width="2"/>
<ellipse cx="34" cy="48" rx="7" ry="3" fill="#fff" opacity=".28"/>${txt(42, 98, 'LDR', 6, '#445')}
${rig(0, 0, 84, p, [{ k: 'light', label: 'Light', min: 0, max: 100, step: 1, unit: '%', lo: 'DARK', hi: 'BRIGHT' }])}`;
    },
  });
  // keep the sun glow
  /* ================= TO-92: LM35 / TMP36 and DS18B20 ================= */
  const to92 = (def, name, names, key, lo, hi) => {
    const xs = [24, 42, 60];
    Object.assign(def, {
      w: 84, h: 124, pins: names.map((n, i) => P(n, xs[i], 120, 'd')),
      art: (p) => `${defs('#222326')}<path d="M${xs[0]} 92 V120 M${xs[1]} 92 V120 M${xs[2]} 92 V120" stroke="url(#gold)" stroke-width="2.6" stroke-linecap="round"/>
<path d="M17 94 V70 A25 25 0 0 1 67 70 V94 Z" transform="translate(1.5,2.5)" fill="#000" opacity=".28"/>
<path d="M17 94 V70 A25 25 0 0 1 67 70 V94 Z" fill="url(#${gid('#222326')})" stroke="#000" stroke-width="1.2"/><path d="M19 94 V70 A23 23 0 0 1 36 50" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="2"/>
${txt(42, 74, name, 7, '#d8d8d8')}${txt(42, 83, def === PARTS.ds18b20 ? 'DALLAS' : 'TEXAS', 4.4, '#9a9a9a')}
${txt(xs[0], 108, def === PARTS.ds18b20 ? 'GND' : (names[0]), 4.8, '#556')}${txt(xs[1], 108, names[1], 4.8, '#556')}${txt(xs[2], 108, names[2], 4.8, '#556')}
${rig(0, 0, 84, p, [rowOf(def, key, 'Temperature', lo, hi)])}`,
    });
  };
  to92(PARTS.lm35, 'LM35', ['VS', 'VOUT', 'GND'], 'temp', '−10°', '120°');
  to92(PARTS.ds18b20, 'DS18B20', ['GND', 'DQ', 'VDD'], 'temp', '−55°', '125°');

  /* ================= small silkscreen labels on other parts ================= */
  const lcd = PARTS.lcd, lcdArt = lcd.art;
  lcd.art = (p) => lcdArt(p) + ['GND', 'VCC', 'SDA', 'SCL'].map((n, i) => txt(30 + i * 18, 71, n, 4.6, '#d6ffe0')).join('');

  /* the removed sliders left empty room – tighten each part */
  const up = (d, dy) => { const a = d.art; d.art = (p) => `<g transform="translate(0,${-dy})">${a(p)}</g>`; d.h -= dy; d.pins.forEach((q) => { q.y -= dy; }); };
  ['irsensor', 'flame', 'rain', 'sound', 'mq2', 'mq135'].forEach((k) => { PARTS[k].h = 94; });
  PARTS.soil.h = 176;
  up(PARTS.hcsr04, 36); up(PARTS.dht22, 68); up(PARTS.dht11, 68); up(PARTS.pir, 30); up(PARTS.ldr, 36); up(PARTS.lm35, 36); up(PARTS.ds18b20, 36);
  PARTS.irsensor.hint = 'Set the object proximity with the slider panel under the workspace: 100% = object right in front (AO → 1023), 0% = nothing there (AO → 0). DO goes LOW when proximity passes the threshold.';

  WL.p4 = { shade, gid, defs, pcb, headerT, headerB, labels, dome, trimmer, chip, smd, led, txt, ctl, rowOf, moduleGeom, P, SIL, MX, MW };
  Object.keys(PARTS).forEach((k) => { PARTS[k].type = k; });
})();
