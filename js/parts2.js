/* WireLab – extra components: breadboard, OLED, motors, L298N, stepper, transistors, diode, 7-segment, joystick, IR, LM35, NeoPixel */
(function () {
  const WL = (globalThis.WL = globalThis.WL || {});
  const PARTS = WL.PARTS;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const P = (n, x, y, d, o) => Object.assign({ n, x, y, d }, o || {});
  const leg = (x1, y1, x2, y2) => `<path d="M${x1} ${y1} L${x2} ${y2}" stroke="#b9bfc4" stroke-width="2.4" stroke-linecap="round" fill="none"/>`;
  const txt = (x, y, s, size, fill, anchor, w) => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="${anchor || 'middle'}" font-family="Arial,sans-serif"${w ? ' font-weight="700"' : ''}>${s}</text>`;

  /* ================= Breadboard (half size, 30 columns) ================= */
  const BB = { cols: 30, pitch: 12, x0: 22, w: 392, h: 232 };
  const bbRowY = { a: 56, b: 68, c: 80, d: 92, e: 104, f: 128, g: 140, h: 152, i: 164, j: 176 };
  const bbPins = [], bbTies = [];
  for (let c = 1; c <= BB.cols; c++) {
    for (const r of 'abcdefghij') bbPins.push(P(c + r, BB.x0 + (c - 1) * BB.pitch, bbRowY[r], 'd', { bb: true, label: c + r }));
    bbTies.push([c + 'a', c + 'b', c + 'c', c + 'd', c + 'e'], [c + 'f', c + 'g', c + 'h', c + 'i', c + 'j']);
  }
  const railY = { 'T+': 14, 'T-': 26, 'B+': 206, 'B-': 218 };
  for (const [rn, y] of Object.entries(railY)) {
    const grp = [];
    for (let k = 0; k < 25; k++) { const n = rn + (k + 1); grp.push(n); bbPins.push(P(n, BB.x0 + 6 + (k + Math.floor(k / 5)) * BB.pitch, y, 'd', { bb: true, label: rn + (k + 1) })); }
    bbTies.push(grp);
  }
  let bbArt = null;
  function breadboardArt() {
    if (bbArt) return bbArt;
    let holes = '', lab = '';
    for (const p of bbPins) holes += `M${p.x - 2.2} ${p.y - 2.2}h4.4v4.4h-4.4z`;
    for (let c = 1; c <= BB.cols; c++) if (c === 1 || c % 5 === 0) lab += txt(BB.x0 + (c - 1) * BB.pitch, 48, c, 6.5, '#8a8472') + txt(BB.x0 + (c - 1) * BB.pitch, 192, c, 6.5, '#8a8472');
    for (const r of 'abcdefghij') lab += txt(9, bbRowY[r] + 2.4, r, 6.5, '#8a8472') + txt(BB.w - 9, bbRowY[r] + 2.4, r, 6.5, '#8a8472');
    const rail = (y, col) => `<rect x="10" y="${y - 3}" width="${BB.w - 20}" height="1.4" fill="${col}"/>`;
    bbArt = `<rect x="0" y="0" width="${BB.w}" height="${BB.h}" rx="6" fill="#ebe5d3" stroke="#b9b29a" stroke-width="1.5"/>
<rect x="6" y="112" width="${BB.w - 12}" height="10" fill="#d4ccb3"/><rect x="6" y="114.5" width="${BB.w - 12}" height="5" fill="#c4bba0"/>
${rail(14, '#e03131')}${rail(26, '#1c7ed6')}${rail(206, '#e03131')}${rail(218, '#1c7ed6')}
<path d="${holes}" fill="#3a372e"/>${lab}
${txt(18, 14 + 2.5, '+', 8, '#e03131')}${txt(18, 26 + 2.5, '−', 9, '#1c7ed6')}${txt(18, 206 + 2.5, '+', 8, '#e03131')}${txt(18, 218 + 2.5, '−', 9, '#1c7ed6')}`;
    return bbArt;
  }
  PARTS.breadboard = {
    name: 'Breadboard (half)', cat: 'Wiring', w: BB.w, h: BB.h, props: {}, pins: bbPins, ties: bbTies, bb: true,
    art: () => breadboardArt(), elems: () => { }, label: () => '',
    hint: 'Drop parts so their legs sit in the holes – columns (a-e, f-j) and the rails are connected inside.',
  };

  /* ================= OLED SSD1306 ================= */
  PARTS.oled = {
    name: 'OLED 128×64 (SSD1306)', cat: 'Output', w: 160, h: 138, props: { addr: '0x3C', color: 'white' },
    schema: [{ k: 'addr', label: 'I2C address', type: 'select', options: ['0x3C', '0x3D'] }, { k: 'color', label: 'Pixel color', type: 'select', options: ['white', 'blue', 'yellow'] }],
    pins: [P('GND', 36, 134, 'd'), P('VCC', 62, 134, 'd'), P('SCL', 88, 134, 'd'), P('SDA', 114, 134, 'd')],
    art: (p) => {
      const col = { white: '#e8f4ff', blue: '#5ab4ff', yellow: '#ffd23f' }[p.props.color] || '#e8f4ff';
      const sh = p.rt.shown, on = p.rt.lit; let path = '';
      if (on && sh) {
        for (let y = 0; y < 64; y++) {
          let x = 0;
          while (x < 128) { if (sh[y * 128 + x]) { let e = x; while (e < 128 && sh[y * 128 + e]) e++; path += `M${x} ${y}h${e - x}v1h-${e - x}z`; x = e; } else x++; }
        }
      }
      return `${leg(36, 118, 36, 134)}${leg(62, 118, 62, 134)}${leg(88, 118, 88, 134)}${leg(114, 118, 114, 134)}
<rect x="2" y="2" width="156" height="118" rx="5" fill="#13244f" stroke="#08122c" stroke-width="1.5"/>
<rect x="8" y="8" width="144" height="76" rx="2" fill="#050607" stroke="#000"/>
<rect x="12" y="12" width="136" height="68" fill="#000"/>
<g transform="translate(16 14) scale(1.0 1.0)" fill="${col}" shape-rendering="crispEdges"><path d="${path}"/></g>
${on ? '' : txt(80, 50, p.rt.powered ? 'not initialised' : 'no power', 8, '#2a3d5e')}
${txt(36, 108, 'GND', 6, '#cfe0ff')}${txt(62, 108, 'VCC', 6, '#cfe0ff')}${txt(88, 108, 'SCL', 6, '#cfe0ff')}${txt(114, 108, 'SDA', 6, '#cfe0ff')}
${txt(80, 94, '0.96" OLED', 6.5, '#8fb1ee')}`;
    },
    elems: (p, E) => { E.R('VCC', 'GND', 8000); },
    label: (p) => `OLED ${p.props.addr}`,
  };

  /* ================= DC motor ================= */
  PARTS.dcmotor = {
    name: 'DC gear motor + wheel', cat: 'Motors', w: 130, h: 84, props: { ratedV: 6, maxRpm: 200, ohms: 8 },
    schema: [{ k: 'ratedV', label: 'Rated voltage', type: 'num', unit: 'V', min: 1 }, { k: 'maxRpm', label: 'Speed at rated V', type: 'num', unit: 'rpm', min: 10 }, { k: 'ohms', label: 'Coil resistance', type: 'num', unit: 'Ω', min: 1 }],
    pins: [P('A', 3, 30, 'l'), P('B', 3, 54, 'l')],
    art: (p) => {
      const a = p.rt.ang || 0, rpm = p.rt.rpm || 0;
      return `<path d="M3 30 H26" stroke="#e03131" stroke-width="3"/><path d="M3 54 H26" stroke="#222" stroke-width="3"/>
<rect x="22" y="16" width="50" height="52" rx="3" fill="#f2c200" stroke="#9a7a00" stroke-width="1.2"/><rect x="26" y="22" width="42" height="40" rx="2" fill="#ffd633"/>
<rect x="68" y="24" width="14" height="36" fill="#c9ced2" stroke="#6d7578"/>
<circle cx="47" cy="42" r="9" fill="#e6b800" stroke="#9a7a00"/><circle cx="47" cy="42" r="3" fill="#7a5f00"/>
<g transform="translate(100 42) rotate(${a})"><circle r="24" fill="#222" stroke="#000" stroke-width="2"/><circle r="17" fill="#3a3a3a"/>
<g stroke="#bbb" stroke-width="3" stroke-linecap="round"><path d="M0 -14 V14 M-14 0 H14 M-10 -10 L10 10 M10 -10 L-10 10"/></g><circle r="4.5" fill="#d33"/><circle cx="0" cy="-19" r="2.4" fill="#ffd633"/></g>
${txt(100, 82, Math.abs(rpm) < 1 ? 'stopped' : `${rpm > 0 ? '↻' : '↺'} ${Math.abs(rpm)} rpm`, 8, '#445')}`;
    },
    elems: (p, E) => {
      const rated = +p.props.ratedV || 6, mx = +p.props.maxRpm || 200;
      E.R('A', 'B', +p.props.ohms || 8, (i, va, vb) => {
        const v = va - vb, d = E.dutyAround('A'), eff = Math.max(0, Math.abs(v) * d - 0.6) / Math.max(rated - 0.6, 0.5);
        const rpm = Math.round(Math.sign(v) * Math.min(eff, 1.5) * mx); p.rt.rpm = rpm; p.rt.i = i;
        if (Math.abs(v) > rated * 1.6 && !p.rt.warned) { p.rt.warned = true; E.warn(`${p.id}: ${Math.abs(v).toFixed(1)} V is far above the ${rated} V rating – the motor would overheat.`); }
      });
    },
    label: (p) => 'DC motor',
  };

  /* ================= L298N dual H-bridge ================= */
  PARTS.l298n = {
    name: 'L298N motor driver', cat: 'Motors', w: 170, h: 150, props: { jumper5v: 'on', jumperEN: 'removed' },
    schema: [{ k: 'jumper5v', label: '5V regulator jumper', type: 'select', options: ['on', 'off'] }, { k: 'jumperEN', label: 'ENA/ENB jumpers', type: 'select', options: ['removed', 'fitted'] }],
    pins: [P('ENA', 30, 4, 'u'), P('IN1', 48, 4, 'u'), P('IN2', 66, 4, 'u'), P('IN3', 104, 4, 'u'), P('IN4', 122, 4, 'u'), P('ENB', 140, 4, 'u'),
      P('OUT1', 3, 52, 'l'), P('OUT2', 3, 76, 'l'), P('OUT3', 167, 52, 'r'), P('OUT4', 167, 76, 'r'),
      P('VS', 46, 146, 'd'), P('GND', 85, 146, 'd'), P('5V', 124, 146, 'd')],
    art: (p) => `${leg(30, 4, 30, 16)}${leg(48, 4, 48, 16)}${leg(66, 4, 66, 16)}${leg(104, 4, 104, 16)}${leg(122, 4, 122, 16)}${leg(140, 4, 140, 16)}
<rect x="8" y="14" width="154" height="128" rx="4" fill="#b3202a" stroke="#6d1118" stroke-width="1.4"/>
<rect x="48" y="38" width="74" height="64" rx="2" fill="#1b1d20" stroke="#000"/><g fill="#3a3d42">${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${52 + i * 11}" y="42" width="8" height="56"/>`).join('')}</g>
${txt(85, 112, 'L298N', 9, '#f0d0d0', 'middle', 1)}
<rect x="12" y="40" width="22" height="48" rx="2" fill="#2a74d6" stroke="#123b73"/><rect x="136" y="40" width="22" height="48" rx="2" fill="#2a74d6" stroke="#123b73"/>
<circle cx="23" cy="52" r="5" fill="#d8dde0" stroke="#666"/><circle cx="23" cy="76" r="5" fill="#d8dde0" stroke="#666"/><circle cx="147" cy="52" r="5" fill="#d8dde0" stroke="#666"/><circle cx="147" cy="76" r="5" fill="#d8dde0" stroke="#666"/>
<rect x="28" y="124" width="112" height="14" rx="2" fill="#2a74d6" stroke="#123b73"/>
${[46, 85, 124].map((x) => `<circle cx="${x}" cy="131" r="5" fill="#d8dde0" stroke="#666"/>`).join('')}
${txt(46, 121, '12V', 6, '#fff')}${txt(85, 121, 'GND', 6, '#fff')}${txt(124, 121, '5V', 6, '#fff')}
${txt(30, 28, 'ENA', 6, '#fff')}${txt(48, 28, 'IN1', 6, '#fff')}${txt(66, 28, 'IN2', 6, '#fff')}${txt(104, 28, 'IN3', 6, '#fff')}${txt(122, 28, 'IN4', 6, '#fff')}${txt(140, 28, 'ENB', 6, '#fff')}
${txt(38, 48, 'OUT1', 5.5, '#fff', 'start')}${txt(38, 72, 'OUT2', 5.5, '#fff', 'start')}${txt(132, 48, 'OUT3', 5.5, '#fff', 'end')}${txt(132, 72, 'OUT4', 5.5, '#fff', 'end')}
${p.props.jumper5v === 'on' ? '<rect x="22" y="104" width="12" height="6" fill="#111"/>' : ''}
${p.props.jumperEN === 'fitted' ? '<rect x="22" y="22" width="14" height="5" fill="#111"/><rect x="134" y="22" width="14" height="5" fill="#111"/>' : ''}
${p.rt.pwr ? '<circle cx="146" cy="108" r="3.5" fill="#ff3030"/>' : '<circle cx="146" cy="108" r="3.5" fill="#521"/>'}`,
    elems: (p, E) => {
      const vs = E.vd('VS', 'GND'); let logic = E.vd('5V', 'GND');
      if (p.props.jumper5v === 'on' && vs > 7) { E.V('5V', 'GND', 5, 4); logic = 5; }
      p.rt.pwr = vs > 5 && logic > 4.2;
      if (vs > 0.5) E.R('VS', 'GND', 4000);
      if (!p.rt.pwr) return;
      const hi = (n) => E.vd(n, 'GND') > 2.3, hv = Math.max(vs - 1.8, 0), fit = p.props.jumperEN === 'fitted';
      const chan = (en, i1, i2, o1, o2) => {
        if (!(fit || hi(en))) return;
        const d = fit ? 1 : E.dutyAround(en);
        E.V(o1, 'GND', hi(i1) ? hv : 0.4, 1.8); E.V(o2, 'GND', hi(i2) ? hv : 0.4, 1.8); E.setDuty(o1, d); E.setDuty(o2, d);
      };
      chan('ENA', 'IN1', 'IN2', 'OUT1', 'OUT2'); chan('ENB', 'IN3', 'IN4', 'OUT3', 'OUT4');
    },
    label: () => 'L298N',
  };

  /* ================= Stepper 28BYJ-48 + ULN2003 ================= */
  PARTS.stepper = {
    name: 'Stepper 28BYJ-48 + ULN2003', cat: 'Motors', w: 180, h: 150, props: {},
    pins: [P('IN1', 30, 146, 'd'), P('IN2', 48, 146, 'd'), P('IN3', 66, 146, 'd'), P('IN4', 84, 146, 'd'), P('GND', 118, 146, 'd'), P('VCC', 136, 146, 'd')],
    art: (p) => {
      const a = p.rt.angle || 0, lv = p.rt.lv || [0, 0, 0, 0];
      return `${[30, 48, 66, 84, 118, 136].map((x) => leg(x, 130, x, 146)).join('')}
<rect x="14" y="78" width="152" height="54" rx="3" fill="#2f8f4a" stroke="#175a2a"/>
<rect x="60" y="84" width="40" height="18" rx="1" fill="#16181b"/>${txt(80, 96, 'ULN2003', 6.5, '#ddd')}
${[0, 1, 2, 3].map((i) => `<circle cx="${112 + i * 12}" cy="92" r="3.4" fill="${lv[i] ? '#ffb020' : '#5a4a1a'}" stroke="#222" stroke-width=".6"/>`).join('')}
${txt(30, 124, 'IN1', 5.5, '#fff')}${txt(48, 124, 'IN2', 5.5, '#fff')}${txt(66, 124, 'IN3', 5.5, '#fff')}${txt(84, 124, 'IN4', 5.5, '#fff')}${txt(118, 124, '−', 8, '#fff')}${txt(136, 124, '+', 8, '#fff')}
<circle cx="90" cy="40" r="38" fill="url(#metal)" stroke="#6d7578" stroke-width="1.6"/><circle cx="90" cy="40" r="32" fill="#c5cbcf" stroke="#8e969b"/>
<rect x="124" y="30" width="22" height="20" fill="#c5cbcf" stroke="#8e969b"/><path d="M146 40 h10" stroke="#e8b0b0" stroke-width="3"/>
<g transform="translate(90 40) rotate(${a})"><circle r="9" fill="#f2c200" stroke="#9a7a00"/><rect x="-3" y="-24" width="6" height="24" rx="2" fill="#f2c200" stroke="#9a7a00"/><circle r="2.5" fill="#7a5f00"/></g>
${txt(90, 74, `${(((a % 360) + 360) % 360).toFixed(0)}°`, 8, '#445')}`;
    },
    elems: (p, E) => { E.R('VCC', 'GND', 600); },
    label: () => 'Stepper',
  };

  /* ================= semiconductors ================= */
  PARTS.diode = {
    name: 'Diode', cat: 'Basic', w: 74, h: 22, props: { model: '1N4007' },
    schema: [{ k: 'model', label: 'Model', type: 'select', options: ['1N4007', '1N4148', 'Schottky 1N5819'] }],
    pins: [P('A', 2, 11, 'l'), P('K', 72, 11, 'r')],
    art: () => `<path d="M2 11H20M54 11H72" stroke="#b9bfc4" stroke-width="2.4" stroke-linecap="round"/><rect x="20" y="4" width="34" height="14" rx="4" fill="#1b1b1d" stroke="#000"/><rect x="46" y="4" width="5" height="14" fill="#cfd3d6"/>`,
    elems: (p, E) => { const vf = /Schottky/.test(p.props.model) ? 0.3 : /4148/.test(p.props.model) ? 0.65 : 0.75; E.D('A', 'K', vf, 1.5, (i) => { p.rt.i = i; }); },
    label: (p) => p.props.model,
  };
  PARTS.npn = {
    name: 'NPN transistor (2N2222)', cat: 'Basic', w: 44, h: 72, props: {},
    pins: [P('C', 8, 68, 'd'), P('B', 22, 68, 'd'), P('E', 36, 68, 'd')],
    art: (p) => `${leg(8, 40, 8, 68)}${leg(22, 40, 22, 68)}${leg(36, 40, 36, 68)}
<path d="M3 40 V22 A19 19 0 0 1 41 22 V40 Z" fill="#1b1b1d" stroke="#000" stroke-width="1.2"/><ellipse cx="17" cy="18" rx="6" ry="9" fill="#fff" opacity=".12"/>
${txt(22, 32, '2N2222', 6.5, '#ddd')}${p.rt.on ? '<circle cx="22" cy="10" r="3" fill="#4ade80"/>' : ''}
${txt(8, 58, 'C', 6, '#445')}${txt(22, 58, 'B', 6, '#445')}${txt(36, 58, 'E', 6, '#445')}`,
    elems: (p, E) => {
      E.D('B', 'E', 0.68, 15, (i) => { const on = i > 4e-5; if (on !== !!p.rt.on) { p.rt.on = on; E.changed(); } p.rt.ib = i; });
      E.R('C', 'E', p.rt.on ? 0.25 : 1e9); if (p.rt.on) E.setDuty('C', E.dutyAround('B'));
    },
    label: () => 'NPN (switch model)',
  };
  PARTS.nmos = {
    name: 'N-MOSFET (logic level)', cat: 'Basic', w: 52, h: 82, props: {},
    pins: [P('G', 10, 78, 'd'), P('D', 26, 78, 'd'), P('S', 42, 78, 'd')],
    art: (p) => `${leg(10, 50, 10, 78)}${leg(26, 50, 26, 78)}${leg(42, 50, 42, 78)}
<rect x="4" y="2" width="44" height="14" fill="#9aa2a8" stroke="#5a6066"/><circle cx="26" cy="9" r="3" fill="#3a3f44"/>
<rect x="4" y="16" width="44" height="34" rx="2" fill="#1b1b1d" stroke="#000"/>${txt(26, 36, 'IRLZ44N', 6.5, '#ddd')}${p.rt.on ? '<circle cx="42" cy="24" r="2.6" fill="#4ade80"/>' : ''}
${txt(10, 66, 'G', 6, '#445')}${txt(26, 66, 'D', 6, '#445')}${txt(42, 66, 'S', 6, '#445')}`,
    elems: (p, E) => {
      const on = E.vd('G', 'S') > 2.5;
      if (on !== !!p.rt.on) { p.rt.on = on; E.changed(); }
      E.R('D', 'S', on ? 0.04 : 1e9); E.R('G', 'S', 1e8); if (on) E.setDuty('D', E.dutyAround('G'));
    },
    label: () => 'N-MOSFET',
  };

  /* ================= 7-segment ================= */
  PARTS.sevenseg = {
    name: '7-segment display', cat: 'Output', w: 84, h: 112, props: {},
    pins: [P('e', 12, 108, 'd'), P('d', 26, 108, 'd'), P('COM', 40, 108, 'd'), P('c', 54, 108, 'd'), P('dp', 68, 108, 'd'),
      P('b', 12, 4, 'u'), P('a', 26, 4, 'u'), P('COM2', 40, 4, 'u'), P('f', 54, 4, 'u'), P('g', 68, 4, 'u')],
    ties: [['COM', 'COM2']],
    art: (p) => {
      const br = p.rt.br || [], on = (i) => (br[i] || 0), col = (i) => { const b = on(i); return b > 0.04 ? `rgba(255,${Math.round(60 + 40 * (1 - b))},40,${0.35 + 0.65 * b})` : '#3b1a1a'; };
      const h = (x, y, i) => `<polygon points="${x},${y} ${x + 4},${y - 4} ${x + 24},${y - 4} ${x + 28},${y} ${x + 24},${y + 4} ${x + 4},${y + 4}" fill="${col(i)}"/>`;
      const v = (x, y, i) => `<polygon points="${x},${y} ${x + 4},${y + 4} ${x + 4},${y + 24} ${x},${y + 28} ${x - 4},${y + 24} ${x - 4},${y + 4}" fill="${col(i)}"/>`;
      const anyOn = br.some((b) => b > 0.1);
      return `${[12, 26, 40, 54, 68].map((x) => leg(x, 96, x, 108)).join('')}${[12, 26, 40, 54, 68].map((x) => leg(x, 4, x, 16)).join('')}
<rect x="2" y="14" width="80" height="84" rx="3" fill="#161618" stroke="#000"/>
${anyOn ? `<g filter="url(#glow)" opacity=".5">${h(22, 28, 0)}${v(52, 32, 1)}${v(52, 62, 2)}${h(22, 90, 3)}${v(22, 62, 4)}${v(22, 32, 5)}${h(22, 58, 6)}</g>` : ''}
${h(26, 30, 0)}${v(52, 34, 1)}${v(52, 64, 2)}${h(26, 92, 3)}${v(24, 64, 4)}${v(24, 34, 5)}${h(26, 61, 6)}<circle cx="64" cy="92" r="3.2" fill="${col(7)}"/>`;
    },
    elems: (p, E) => {
      p.rt.br = p.rt.br || [0, 0, 0, 0, 0, 0, 0, 0];
      ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'dp'].forEach((s, k) => E.D(s, 'COM', 1.9, 8, (i) => { p.rt.br[k] = clamp(i / 0.01, 0, 1) ** 0.65 * E.dutyAround(s); }));
    },
    label: () => '7-segment (common cathode)',
  };

  /* ================= joystick ================= */
  PARTS.joystick = {
    name: 'Analog joystick', cat: 'Input', w: 90, h: 96, props: { x: 50, y: 50 },
    ctrls: [{ k: 'x', label: 'X axis', type: 'range', min: 0, max: 100, step: 1, unit: '%' }, { k: 'y', label: 'Y axis', type: 'range', min: 0, max: 100, step: 1, unit: '%' }, { k: 'pressed', label: 'Push', type: 'toggle' }],
    pins: [P('GND', 14, 92, 'd'), P('VCC', 30, 92, 'd'), P('VRX', 46, 92, 'd'), P('VRY', 62, 92, 'd'), P('SW', 78, 92, 'd')],
    art: (p) => {
      const dx = (p.props.x - 50) * 0.32, dy = (p.props.y - 50) * 0.32;
      return `${[14, 30, 46, 62, 78].map((x) => leg(x, 78, x, 92)).join('')}
<rect x="2" y="2" width="86" height="80" rx="4" fill="#1a1d22" stroke="#000"/><circle cx="45" cy="40" r="30" fill="#2b2f36" stroke="#111" stroke-width="2"/><circle cx="45" cy="40" r="22" fill="#15171b"/>
<g transform="translate(${45 + dx} ${40 + dy})"><circle r="15" fill="#3a3f48" stroke="#000"/><circle r="11" fill="${p.rt.pressed ? '#555' : '#6a707a'}"/><circle r="6" fill="#222" opacity=".4"/></g>
${txt(14, 76, 'GND', 5, '#aaa')}${txt(30, 76, '5V', 5, '#aaa')}${txt(46, 76, 'VRx', 5, '#aaa')}${txt(62, 76, 'VRy', 5, '#aaa')}${txt(78, 76, 'SW', 5, '#aaa')}`;
    },
    elems: (p, E) => {
      const tx = clamp(p.props.x / 100, 0, 1), ty = clamp(p.props.y / 100, 0, 1), R = 10000;
      E.R('VCC', 'VRX', Math.max(R * (1 - tx), 1), null); E.R('VRX', 'GND', Math.max(R * tx, 1));
      E.R('VCC', 'VRY', Math.max(R * (1 - ty), 1)); E.R('VRY', 'GND', Math.max(R * ty, 1));
      if (p.rt.pressed) E.R('SW', 'GND', 0.05);
    },
    label: () => 'Joystick',
  };

  /* ================= IR obstacle sensor / LM35 ================= */
  PARTS.irsensor = {
    name: 'IR obstacle sensor', cat: 'Sensors', w: 70, h: 84, props: { obstacle: 0 },
    ctrls: [{ k: 'obstacle', label: 'Obstacle', type: 'toggle', on: 1, off: 0 }],
    pins: [P('VCC', 14, 80, 'd'), P('GND', 35, 80, 'd'), P('OUT', 56, 80, 'd')],
    art: (p) => `${leg(14, 64, 14, 80)}${leg(35, 64, 35, 80)}${leg(56, 64, 56, 80)}
<rect x="2" y="2" width="66" height="64" rx="3" fill="#1c6bb8" stroke="#0d3f73"/>
<ellipse cx="20" cy="16" rx="7" ry="9" fill="#e6e6ea" stroke="#777"/><ellipse cx="50" cy="16" rx="7" ry="9" fill="#2a1a1a" stroke="#000"/>
<circle cx="35" cy="42" r="6" fill="#c9a24a" stroke="#6a4b10"/>${p.props.obstacle ? '<circle cx="58" cy="50" r="3" fill="#4ade80"/>' : '<circle cx="58" cy="50" r="3" fill="#254"/>'}
${txt(35, 59, 'IR', 7, '#cfe3ff')}`,
    elems: (p, E) => { const v = E.vd('VCC', 'GND'); if (v > 2.7) { E.R('VCC', 'GND', 1500); E.V('OUT', 'GND', +p.props.obstacle ? 0 : v, 120); } },
    label: (p) => (+p.props.obstacle ? 'IR: obstacle' : 'IR: clear'),
  };
  PARTS.lm35 = {
    name: 'Temp sensor (LM35 / TMP36)', cat: 'Sensors', w: 44, h: 72, props: { model: 'LM35', temp: 25 },
    schema: [{ k: 'model', label: 'Model', type: 'select', options: ['LM35', 'TMP36'] }],
    ctrls: [{ k: 'temp', label: 'Temperature', type: 'range', min: -10, max: 120, step: 0.5, unit: '°C' }],
    pins: [P('VS', 8, 68, 'd'), P('VOUT', 22, 68, 'd'), P('GND', 36, 68, 'd')],
    art: (p) => `${leg(8, 40, 8, 68)}${leg(22, 40, 22, 68)}${leg(36, 40, 36, 68)}
<path d="M3 40 V22 A19 19 0 0 1 41 22 V40 Z" fill="#1b1b1d" stroke="#000" stroke-width="1.2"/>${txt(22, 32, p.props.model, 7, '#ddd')}
${txt(8, 58, '+', 7, '#445')}${txt(22, 58, 'out', 6, '#445')}${txt(36, 58, '−', 8, '#445')}`,
    elems: (p, E) => {
      const v = E.vd('VS', 'GND'); if (v < 2.7) return; E.R('VS', 'GND', 50000);
      const t = +p.props.temp, out = p.props.model === 'TMP36' ? 0.5 + 0.01 * t : 0.01 * t;
      E.V('VOUT', 'GND', clamp(out, 0, v), 200);
    },
    label: (p) => `${p.props.model} ${p.props.temp}°C`,
  };

  /* ================= NeoPixel strip ================= */
  PARTS.neopixel = {
    name: 'NeoPixel strip (8 × WS2812B)', cat: 'Output', w: 200, h: 48, props: {},
    pins: [P('GND', 3, 10, 'l'), P('DIN', 3, 24, 'l'), P('VCC', 3, 38, 'l')],
    art: (p) => {
      const cols = p.rt.cols || [], powered = p.rt.powered;
      return `<path d="M3 10H16M3 24H16M3 38H16" stroke="#b9bfc4" stroke-width="2.2"/><rect x="14" y="4" width="184" height="40" rx="3" fill="#f2f2f2" stroke="#999"/>
${Array.from({ length: 8 }, (_, i) => { const c = powered && cols[i] ? cols[i] : '#222'; const lit = powered && cols[i] && cols[i] !== '#000000'; return `${lit ? `<circle cx="${34 + i * 22}" cy="24" r="14" fill="${c}" opacity=".6" filter="url(#glow)"/>` : ''}<rect x="${24 + i * 22}" y="14" width="20" height="20" rx="3" fill="${c}" stroke="#333"/><rect x="${28 + i * 22}" y="18" width="12" height="12" rx="2" fill="#fff" opacity="${lit ? 0.35 : 0.08}"/>`; }).join('')}
${txt(20, 14, 'GND DIN 5V', 4.5, '#999', 'start')}`;
    },
    elems: (p, E) => { E.R('VCC', 'GND', 500); },
    label: () => 'NeoPixel ×8',
  };

  Object.keys(PARTS).forEach((k) => { PARTS[k].type = k; });
  // categories used by the palette
  PARTS.servo.cat = 'Motors'; PARTS.diode.cat = 'Basic'; PARTS.npn.cat = 'Basic'; PARTS.nmos.cat = 'Basic';
  WL.PALETTE_ORDER = ['Wiring', 'Basic', 'Input', 'Sensors', 'Output', 'Motors', 'Power'];
})();
