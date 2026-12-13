/* WireLab – component library: artwork (SVG), electrical model, controls */
(function () {
  const WL = (globalThis.WL = globalThis.WL || {});
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const P = (n, x, y, d) => ({ n, x, y, d });
  const LEDC = {
    red: ['#ff2a2a', 1.9], green: ['#22e060', 2.1], yellow: ['#ffd51f', 2.0],
    blue: ['#2f6bff', 3.0], white: ['#f2f4ff', 3.1], orange: ['#ff8a1f', 2.0],
  };
  const BANDC = ['#111', '#7a4a21', '#d32f2f', '#f57c00', '#fbc02d', '#2e9b45', '#1976d2', '#8e3fb5', '#9e9e9e', '#fafafa'];
  function bands(ohms) {
    ohms = Math.max(ohms, 0.1);
    let exp = Math.floor(Math.log10(ohms)) - 1, sig = Math.round(ohms / Math.pow(10, exp));
    if (sig >= 100) { sig = Math.round(sig / 10); exp++; }
    const mult = exp >= 0 ? BANDC[Math.min(exp, 9)] : exp === -1 ? '#d4af37' : '#c0c0c0';
    return [BANDC[Math.floor(sig / 10) % 10], BANDC[sig % 10], mult, '#d4af37'];
  }
  WL.fmtOhm = (v) => (v >= 1e6 ? +(v / 1e6).toFixed(2) + 'MΩ' : v >= 1e3 ? +(v / 1e3).toFixed(2) + 'kΩ' : +v.toFixed(2) + 'Ω');
  const glowCircle = (cx, cy, r, col, op) => (op > 0.02 ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${col}" opacity="${op}" filter="url(#glow)"/>` : '');
  const leg = (x1, y1, x2, y2) => `<path d="M${x1} ${y1} L${x2} ${y2}" stroke="#b9bfc4" stroke-width="2.4" stroke-linecap="round" fill="none"/>`;

  const PARTS = {};

  /* ---- passive ---- */
  PARTS.resistor = {
    name: 'Resistor', cat: 'Basic', w: 90, h: 24, props: { ohms: 220 },
    schema: [{ k: 'ohms', label: 'Resistance', type: 'num', unit: 'Ω', min: 0.1 }],
    pins: [P('1', 2, 12, 'l'), P('2', 88, 12, 'r')],
    art: (p) => {
      const b = bands(p.props.ohms);
      return `<path d="M2 12H24M66 12H88" stroke="#b9bfc4" stroke-width="2.6" stroke-linecap="round"/>
<path d="M22 5 Q18 12 22 19 H68 Q72 12 68 5 Z" fill="#d8c08a" stroke="#8c7447" stroke-width=".8"/>
<rect x="29" y="5.4" width="4" height="13.2" fill="${b[0]}"/><rect x="37" y="5.4" width="4" height="13.2" fill="${b[1]}"/><rect x="45" y="5.4" width="4" height="13.2" fill="${b[2]}"/><rect x="58" y="5.4" width="4" height="13.2" fill="${b[3]}"/>
<path d="M22 5 Q18 12 22 19 H68 Q72 12 68 5 Z" fill="url(#shine)" opacity=".5"/>`;
    },
    elems: (p, E) => E.R('1', '2', p.props.ohms, (i) => { p.rt.i = i; }),
    label: (p) => WL.fmtOhm(p.props.ohms),
  };

  PARTS.pot = {
    name: 'Potentiometer', cat: 'Basic', w: 70, h: 76, props: { ohms: 10000, pos: 50 },
    schema: [{ k: 'ohms', label: 'Total resistance', type: 'num', unit: 'Ω', min: 100 }],
    ctrls: [{ k: 'pos', label: 'Knob', type: 'range', min: 0, max: 100, step: 1, unit: '%' }],
    pins: [P('A', 15, 72, 'd'), P('W', 35, 72, 'd'), P('B', 55, 72, 'd')],
    art: (p) => {
      const a = -135 + (p.props.pos / 100) * 270;
      return `<rect x="4" y="38" width="62" height="30" rx="3" fill="#2b5fb4" stroke="#17356b"/>
<circle cx="35" cy="34" r="29" fill="#2f66c1" stroke="#17356b" stroke-width="1.5"/>
<circle cx="35" cy="34" r="22" fill="url(#metal)" stroke="#6d7578"/>
<g data-action="knob" transform="rotate(${a} 35 34)" style="cursor:ew-resize"><circle cx="35" cy="34" r="15" fill="#e8ecef" stroke="#8b9296"/><rect x="33" y="19" width="4" height="15" rx="1.5" fill="#222"/></g>
${leg(15, 66, 15, 72)}${leg(35, 66, 35, 72)}${leg(55, 66, 55, 72)}
<text x="35" y="64" font-size="6.5" fill="#cfe0ff" text-anchor="middle" font-family="Arial">${WL.fmtOhm(p.props.ohms)}</text>`;
    },
    elems: (p, E) => {
      const t = clamp(p.props.pos / 100, 0, 1), R = p.props.ohms;
      E.R('A', 'W', Math.max(R * t, 0.5)); E.R('W', 'B', Math.max(R * (1 - t), 0.5));
    },
    label: (p) => WL.fmtOhm(p.props.ohms),
  };

  PARTS.ldr = {
    name: 'Photoresistor (LDR)', cat: 'Sensors', w: 44, h: 70, props: { light: 60 },
    ctrls: [{ k: 'light', label: 'Light', type: 'range', min: 0, max: 100, step: 1, unit: '%' }],
    pins: [P('1', 13, 66, 'd'), P('2', 31, 66, 'd')],
    art: (p) => {
      const l = p.props.light / 100;
      return `${leg(13, 36, 13, 66)}${leg(31, 36, 31, 66)}
<circle cx="22" cy="24" r="21" fill="#caa05a" stroke="#6e5226" stroke-width="1.2"/><circle cx="22" cy="24" r="17.5" fill="#d9b673" stroke="#9a7a3a" stroke-width=".6"/>
<path d="M9 17 H35 M9 22 H35 M9 27 H35 M9 32 H35 M12 14 V34 M18 14 V34" stroke="#7b4b17" stroke-width="2.2" fill="none" opacity=".8"/>
<path d="M13 24 q4-8 9 0 t9 0" stroke="#5a3510" stroke-width="2.4" fill="none"/>
<g opacity="${0.25 + 0.75 * l}" stroke="#ffd54a" stroke-width="2" stroke-linecap="round"><path d="M40 4 l6 -4 M44 12 l7 0 M40 20 l6 4"/></g>`;
    },
    elems: (p, E) => {
      const l = clamp(p.props.light, 0, 100) / 100;
      const r = 200000 * Math.pow(0.005, l) + 300; // 200k dark -> ~1.3k bright
      E.R('1', '2', r, () => { p.rt.r = r; });
    },
    label: (p) => `LDR ${p.props.light}%`,
  };

  /* ---- LEDs ---- */
  PARTS.led = {
    name: 'LED', cat: 'Output', w: 36, h: 84, props: { color: 'red' },
    schema: [{ k: 'color', label: 'Color', type: 'select', options: Object.keys(LEDC) }],
    pins: [P('A', 10, 80, 'd'), P('K', 26, 80, 'd')],
    art: (p) => {
      const c = LEDC[p.props.color] || LEDC.red, br = p.rt.burnt ? 0 : p.rt.br || 0;
      return `${glowCircle(18, 22, 30, c[0], 0.85 * br)}
<path d="M10 80 V60 Q10 54 14 52 M26 80 V50" stroke="#b9bfc4" stroke-width="2.4" fill="none" stroke-linecap="round"/>
<path d="M5 50 V24 A13 13 0 0 1 31 24 V50 Z" fill="${c[0]}" opacity="${0.32 + 0.5 * br}" stroke="${p.rt.burnt ? '#000' : c[0]}" stroke-width="1"/>
<path d="M5 50 V24 A13 13 0 0 1 31 24 V50 Z" fill="${p.rt.burnt ? '#222' : '#fff'}" opacity="${p.rt.burnt ? 0.8 : 0.18}"/>
<rect x="3" y="49" width="30" height="5" rx="2" fill="${c[0]}" opacity=".7" stroke="#222" stroke-width=".6"/>
<path d="M13 24 V46 M23 24 V46 M13 34 H23" stroke="#bbb" stroke-width="1.6" opacity="${0.6 - 0.4 * br}" fill="none"/>
<ellipse cx="14" cy="18" rx="3" ry="6" fill="#fff" opacity="${0.35}"/>
${br > 0.05 ? `<circle cx="18" cy="26" r="9" fill="#fff" opacity="${0.5 * br}"/>` : ''}
${p.rt.burnt ? '<text x="18" y="30" font-size="14" text-anchor="middle" fill="#ff6b3d">✖</text>' : ''}
<text x="10" y="76" font-size="6" fill="#444" text-anchor="middle" font-family="Arial">+</text>`;
    },
    elems: (p, E) => {
      if (p.rt.burnt) return;
      const c = LEDC[p.props.color] || LEDC.red;
      E.D('A', 'K', c[1], 6, (i) => {
        p.rt.i = i;
        const duty = E.dutyAround('A');
        p.rt.br = clamp(i / 0.012, 0, 1) ** 0.65 * duty;
        if (i > 0.075) { p.rt.burnt = true; E.warn(`${p.id} burned out (${(i * 1000).toFixed(0)} mA)! Always use a series resistor with an LED.`); E.changed(); }
      });
    },
    label: (p) => `LED ${p.props.color}`,
  };

  PARTS.rgbled = {
    name: 'RGB LED', cat: 'Output', w: 48, h: 92, props: {},
    pins: [P('R', 8, 88, 'd'), P('K', 20, 88, 'd'), P('G', 32, 88, 'd'), P('B', 44, 88, 'd')],
    art: (p) => {
      const r = p.rt.br ? p.rt.br[0] : 0, g = p.rt.br ? p.rt.br[1] : 0, b = p.rt.br ? p.rt.br[2] : 0;
      const col = `rgb(${Math.round(255 * r)},${Math.round(255 * g)},${Math.round(255 * b)})`, any = Math.max(r, g, b);
      return `${glowCircle(24, 26, 32, col, 0.9 * any)}
<path d="M8 88 V62 M20 88 V52 M32 88 V62 M44 88 V62" stroke="#b9bfc4" stroke-width="2.4" fill="none"/>
<path d="M8 54 V28 A16 16 0 0 1 40 28 V54 Z" fill="${any > 0.02 ? col : '#e8ecee'}" opacity="${any > 0.02 ? 0.5 + 0.4 * any : 0.45}" stroke="#aab" stroke-width="1"/>
<rect x="6" y="53" width="36" height="6" rx="2" fill="#dfe3e6" stroke="#778" stroke-width=".6"/>
<path d="M17 28 V50 M31 28 V50" stroke="#999" stroke-width="1.5" opacity=".5"/><ellipse cx="17" cy="20" rx="3" ry="7" fill="#fff" opacity=".4"/>
<text x="8" y="80" font-size="5.5" fill="#d33" text-anchor="middle" font-family="Arial">R</text><text x="32" y="80" font-size="5.5" fill="#2a2" text-anchor="middle" font-family="Arial">G</text><text x="44" y="80" font-size="5.5" fill="#33d" text-anchor="middle" font-family="Arial">B</text>`;
    },
    elems: (p, E) => {
      p.rt.br = p.rt.br || [0, 0, 0];
      [['R', 1.95], ['G', 3.0], ['B', 3.1]].forEach(([pin, vf], k) => E.D(pin, 'K', vf, 6, (i) => { p.rt.br[k] = clamp(i / 0.012, 0, 1) ** 0.65 * E.dutyAround(pin); }));
    },
    label: () => 'RGB LED (common cathode)',
  };

  /* ---- switches ---- */
  PARTS.button = {
    name: 'Pushbutton', cat: 'Input', w: 52, h: 52, props: { color: 'red' },
    schema: [{ k: 'color', label: 'Cap color', type: 'select', options: ['red', 'green', 'blue', 'yellow', 'black'] }],
    ctrls: [{ k: 'pressed', label: 'Hold', type: 'toggle' }],
    pins: [P('1a', 3, 10, 'l'), P('1b', 3, 42, 'l'), P('2a', 49, 10, 'r'), P('2b', 49, 42, 'r')],
    ties: [['1a', '1b'], ['2a', '2b']],
    art: (p) => {
      const cc = { red: '#e03131', green: '#2f9e44', blue: '#1c7ed6', yellow: '#f2c200', black: '#2b2b2b' }[p.props.color] || '#e03131', pr = p.rt.pressed;
      return `<path d="M3 10 H10 M3 42 H10 M42 10 H49 M42 42 H49" stroke="#b9bfc4" stroke-width="2.4" stroke-linecap="round"/>
<rect x="8" y="6" width="36" height="40" rx="4" fill="#2b2d31" stroke="#000" stroke-width="1"/>
<rect x="10" y="8" width="32" height="36" rx="3" fill="#3b3e44"/>
<circle cx="26" cy="26" r="${pr ? 12 : 13}" fill="${cc}" stroke="#00000066" stroke-width="1.4" data-action="press" style="cursor:pointer"/>
<circle cx="26" cy="26" r="${pr ? 7.5 : 9}" fill="#ffffff" opacity="${pr ? 0.08 : 0.22}" pointer-events="none"/>
${pr ? '' : '<ellipse cx="22" cy="21" rx="4" ry="2.4" fill="#fff" opacity=".35" pointer-events="none"/>'}`;
    },
    elems: (p, E) => { if (p.rt.pressed) E.R('1a', '2a', 0.03); },
    label: (p) => 'Pushbutton',
  };

  PARTS.switch = {
    name: 'Slide switch', cat: 'Input', w: 66, h: 52, props: { on: 0 },
    ctrls: [{ k: 'on', label: 'Position', type: 'toggle', on: 1, off: 0 }],
    pins: [P('1', 12, 48, 'd'), P('2', 33, 48, 'd'), P('3', 54, 48, 'd')],
    art: (p) => {
      const on = +p.props.on;
      return `${leg(12, 34, 12, 48)}${leg(33, 34, 33, 48)}${leg(54, 34, 54, 48)}
<rect x="3" y="12" width="60" height="24" rx="3" fill="#b8bec3" stroke="#6d7578"/><rect x="9" y="19" width="48" height="10" rx="2" fill="#15171a"/>
<g data-action="switch" style="cursor:pointer"><rect x="${on ? 34 : 11}" y="14" width="20" height="20" rx="3" fill="#262a2e" stroke="#000"/><path d="M${on ? 38 : 15} 18v12m4-12v12m4-12v12" stroke="#555" stroke-width="1.2"/></g>`;
    },
    elems: (p, E) => E.R('2', +p.props.on ? '3' : '1', 0.03),
    label: (p) => 'Slide switch',
  };

  /* ---- sensors ---- */
  function dhtArt(p, name, col, dot) {
    return `${leg(8, 66, 8, 80)}${leg(21, 66, 21, 80)}${leg(34, 66, 34, 80)}${leg(47, 66, 47, 80)}
<rect x="2" y="2" width="52" height="66" rx="4" fill="${col}" stroke="#00000033"/>
<g fill="#00000022">${Array.from({ length: 6 }, (_, r) => Array.from({ length: 5 }, (_, c) => `<rect x="${9 + c * 8.2}" y="${8 + r * 6.4}" width="5.2" height="3.4" rx="1"/>`).join('')).join('')}</g>
<text x="28" y="56" font-size="9" font-weight="700" fill="${dot}" text-anchor="middle" font-family="Arial">${name}</text>
<text x="8" y="63" font-size="4.5" fill="${dot}" text-anchor="middle" font-family="Arial">+</text><text x="47" y="63" font-size="4.5" fill="${dot}" text-anchor="middle" font-family="Arial">-</text>`;
  }
  const dhtDef = (name, col, dot, tmin, tmax, hmin, hmax) => ({
    name: name, cat: 'Sensors', w: 56, h: 82, props: { temp: 25, hum: 55 },
    ctrls: [{ k: 'temp', label: 'Temperature', type: 'range', min: tmin, max: tmax, step: 0.1, unit: '°C' }, { k: 'hum', label: 'Humidity', type: 'range', min: hmin, max: hmax, step: 0.5, unit: '%' }],
    pins: [P('VCC', 8, 80, 'd'), P('DATA', 21, 80, 'd'), P('NC', 34, 80, 'd'), P('GND', 47, 80, 'd')],
    art: (p) => dhtArt(p, name, col, dot),
    elems: (p, E) => { E.R('VCC', 'GND', 5000); },
    label: (p) => `${name} ${p.props.temp}°C / ${p.props.hum}%`, dht: name === 'DHT22' ? 22 : 11,
  });
  PARTS.dht22 = dhtDef('DHT22', '#f1f2f4', '#4a4f55', -40, 80, 0, 100);
  PARTS.dht11 = dhtDef('DHT11', '#3d8fd6', '#eaf4ff', 0, 50, 20, 90);

  PARTS.hcsr04 = {
    name: 'Ultrasonic HC-SR04', cat: 'Sensors', w: 124, h: 76, props: { dist: 100 },
    ctrls: [{ k: 'dist', label: 'Distance', type: 'range', min: 1, max: 450, step: 1, unit: 'cm' }],
    pins: [P('VCC', 38, 72, 'd'), P('TRIG', 50, 72, 'd'), P('ECHO', 62, 72, 'd'), P('GND', 74, 72, 'd')],
    art: (p) => {
      const eye = (cx) => `<circle cx="${cx}" cy="28" r="22" fill="#9aa2a8" stroke="#555"/><circle cx="${cx}" cy="28" r="18" fill="#c8cdd1" stroke="#7a8288"/><circle cx="${cx}" cy="28" r="14" fill="#2b2f33"/>${Array.from({ length: 6 }, (_, i) => `<circle cx="${cx}" cy="28" r="${2 + i * 2.2}" fill="none" stroke="#555a60" stroke-width=".7"/>`).join('')}`;
      return `${leg(38, 58, 38, 72)}${leg(50, 58, 50, 72)}${leg(62, 58, 62, 72)}${leg(74, 58, 74, 72)}
<rect x="2" y="2" width="120" height="58" rx="3" fill="#1c6bb8" stroke="#0d3f73" stroke-width="1.2"/>
${eye(30)}${eye(94)}<rect x="52" y="14" width="20" height="9" rx="2" fill="#cfd5d8"/><rect x="48" y="30" width="28" height="9" fill="#111"/>
<text x="62" y="49" font-size="7.5" fill="#fff" font-weight="700" text-anchor="middle" font-family="Arial">HC-SR04</text>
<text x="38" y="56" font-size="4.5" fill="#fff" text-anchor="middle" font-family="Arial">VCC</text><text x="50" y="56" font-size="4.5" fill="#fff" text-anchor="middle" font-family="Arial">TRIG</text><text x="62" y="56" font-size="4.5" fill="#fff" text-anchor="middle" font-family="Arial">ECHO</text><text x="74" y="56" font-size="4.5" fill="#fff" text-anchor="middle" font-family="Arial">GND</text>`;
    },
    elems: (p, E) => { E.R('VCC', 'GND', 400); },
    label: (p) => `HC-SR04 ${p.props.dist} cm`,
  };

  PARTS.pir = {
    name: 'PIR motion sensor', cat: 'Sensors', w: 76, h: 90, props: { motion: 0 },
    ctrls: [{ k: 'motion', label: 'Motion', type: 'pulse', ms: 4000 }],
    pins: [P('VCC', 18, 86, 'd'), P('OUT', 38, 86, 'd'), P('GND', 58, 86, 'd')],
    art: (p) => {
      const m = p.rt.out;
      return `${leg(18, 66, 18, 86)}${leg(38, 66, 38, 86)}${leg(58, 66, 58, 86)}
<rect x="2" y="30" width="72" height="38" rx="3" fill="#1d8a4a" stroke="#0e4d28"/>
<circle cx="38" cy="30" r="29" fill="#f4f5f2" stroke="#b8bcb4"/><circle cx="38" cy="30" r="24" fill="${m ? '#ffe9a8' : '#fbfbf8'}" stroke="#d8dbd2"/>
${glowCircle(38, 30, 36, '#ffb020', m ? 0.55 : 0)}
<g stroke="#c9cdc2" stroke-width="1" fill="none"><path d="M38 6 V54 M14 30 H62 M21 13 L55 47 M55 13 L21 47"/><circle cx="38" cy="30" r="12"/></g>
<text x="38" y="63" font-size="6" fill="#d8ffe6" text-anchor="middle" font-family="Arial">HC-SR501</text>`;
    },
    elems: (p, E) => {
      const vcc = E.vd('VCC', 'GND');
      if (vcc > 2.7) { E.R('VCC', 'GND', 3000); p.rt.out = p.rt.motion; E.V('OUT', 'GND', p.rt.out ? 3.3 : 0, 150); } else p.rt.out = 0;
    },
    label: () => 'PIR sensor',
  };

  function analogSensor(name, col, accent, glyph, key, lab) {
    return {
      name, cat: 'Sensors', w: 56, h: 100, props: { [key]: 50 },
      ctrls: [{ k: key, label: lab, type: 'range', min: 0, max: 100, step: 1, unit: '%' }],
      pins: [P('VCC', 10, 4, 'u'), P('GND', 28, 4, 'u'), P('AO', 46, 4, 'u')],
      art: (p) => `${leg(10, 4, 10, 18)}${leg(28, 4, 28, 18)}${leg(46, 4, 46, 18)}
<rect x="2" y="14" width="52" height="36" rx="3" fill="${col}" stroke="#00000055"/>
<rect x="8" y="22" width="14" height="10" rx="1" fill="#14161a"/><circle cx="40" cy="30" r="6" fill="#b66a2a" stroke="#6a3b12"/>
<text x="28" y="45" font-size="6" fill="${accent}" text-anchor="middle" font-family="Arial">VCC GND AO</text>
${glyph(p)}`,
      elems: (p, E) => {
        const vcc = E.vd('VCC', 'GND');
        if (vcc > 2.7) { E.R('VCC', 'GND', 1500); E.V('AO', 'GND', vcc * p.analogLevel(p), 800); }
      },
      label: (p) => `${name} ${p.props[key]}%`,
    };
  }
  PARTS.soil = analogSensor('Soil moisture sensor', '#16241a', '#9be39b',
    (p) => `<path d="M6 50 H50 V84 L42 96 H36 V58 H20 V96 H14 L6 84 Z" fill="#8b6a2a" stroke="#4e3a14"/><path d="M12 62 V90 M44 62 V90" stroke="#d9b45a" stroke-width="2"/>
<rect x="6" y="${50 + 46 * (1 - p.props.moist / 100)}" width="44" height="${46 * p.props.moist / 100}" fill="#2a74d6" opacity=".25"/>`, 'moist', 'Soil moisture');
  PARTS.soil.analogLevel = (p) => 1 - p.props.moist / 100;
  PARTS.mq2 = analogSensor('Gas sensor (MQ-2)', '#1b3a72', '#cfe0ff',
    (p) => `<rect x="12" y="54" width="32" height="40" rx="6" fill="#c9ced2" stroke="#6d7578"/><rect x="16" y="58" width="24" height="32" rx="4" fill="#9aa0a5"/>
<g stroke="#5a6066" stroke-width=".8">${Array.from({ length: 8 }, (_, i) => `<path d="M16 ${61 + i * 4} H40"/>`).join('')}</g><text x="28" y="76" font-size="7" text-anchor="middle" fill="#222" font-family="Arial">MQ-2</text>`, 'gas', 'Gas level');
  PARTS.mq2.analogLevel = (p) => 0.05 + 0.9 * (p.props.gas / 100);
  [PARTS.soil, PARTS.mq2].forEach((d) => { const inner = d.elems; d.elems = (p, E) => { p.analogLevel = d.analogLevel; inner(p, E); }; });

  /* ---- outputs ---- */
  PARTS.buzzer = {
    name: 'Buzzer', cat: 'Output', w: 52, h: 66, props: { kind: 'passive' },
    schema: [{ k: 'kind', label: 'Type', type: 'select', options: ['passive', 'active'] }],
    pins: [P('+', 13, 62, 'd'), P('-', 39, 62, 'd')],
    art: (p) => {
      const on = p.rt.freq > 0;
      return `${leg(13, 40, 13, 62)}${leg(39, 40, 39, 62)}
<circle cx="26" cy="26" r="24" fill="#1a1a1c" stroke="#000" stroke-width="1.5"/><circle cx="26" cy="26" r="20" fill="#26262a"/><circle cx="26" cy="26" r="4" fill="#0a0a0b"/>
<text x="13" y="17" font-size="9" fill="#ddd" font-family="Arial" font-weight="700">+</text>
${on ? `<g fill="none" stroke="#ffd54a" stroke-width="2" stroke-linecap="round" opacity=".85"><path d="M48 14 q6 12 0 24"/><path d="M54 8 q10 18 0 36"/></g>` : ''}`;
    },
    elems: (p, E) => {
      E.R('+', '-', p.props.kind === 'active' ? 60 : 16, (i, va, vb) => {
        const v = va - vb;
        if (p.props.kind === 'active') p.rt.freq = v > 2 ? 2300 : 0;
        else p.rt.freq = E.toneAt('+') || 0;
        if (p.props.kind !== 'active' && p.rt.freq && v < 0.5 && Math.abs(v) < 0.5 && !E.toneAtHasPath) { /* signal with return to GND */ }
      });
    },
    label: (p) => `Buzzer (${p.props.kind})`,
  };

  PARTS.servo = {
    name: 'Servo SG90', cat: 'Output', w: 118, h: 86, props: {},
    pins: [P('SIG', 3, 28, 'l'), P('V+', 3, 42, 'l'), P('GND', 3, 56, 'l')],
    art: (p) => {
      const a = p.rt.angle === undefined ? 90 : p.rt.angle;
      return `<path d="M3 28 H26 M3 42 H26 M3 56 H26" stroke="#b9bfc4" stroke-width="2"/>
<path d="M12 28 H34" stroke="#ff9a1f" stroke-width="3.2"/><path d="M12 42 H34" stroke="#e03131" stroke-width="3.2"/><path d="M12 56 H34" stroke="#6b4423" stroke-width="3.2"/>
<rect x="30" y="22" width="22" height="40" rx="2" fill="#15171a"/>
<rect x="50" y="20" width="62" height="44" rx="3" fill="#2a74d6" stroke="#123b73" stroke-width="1.2"/>
<rect x="44" y="30" width="14" height="24" fill="#2a74d6" stroke="#123b73"/><rect x="104" y="30" width="14" height="24" rx="2" fill="#2a74d6" stroke="#123b73" transform="translate(-6 0)"/>
<circle cx="52" cy="42" r="2" fill="#0d2447"/><circle cx="110" cy="42" r="2" fill="#0d2447"/>
<text x="84" y="56" font-size="8" fill="#cfe3ff" font-weight="700" font-family="Arial" text-anchor="middle">SG90</text>
<circle cx="92" cy="30" r="9" fill="#e6e8ea" stroke="#777"/>
<g transform="rotate(${a - 90} 92 30)"><rect x="88" y="-4" width="8" height="36" rx="4" fill="#f4f5f6" stroke="#888"/><circle cx="92" cy="-0" r="1.6" fill="#777"/><circle cx="92" cy="30" r="3.5" fill="#999"/></g>
<text x="92" y="82" font-size="8" text-anchor="middle" fill="#445" font-family="Arial">${Math.round(a)}°</text>`;
    },
    elems: (p, E) => { E.R('V+', 'GND', 80); },
    label: () => 'Servo',
  };

  PARTS.relay = {
    name: 'Relay module', cat: 'Output', w: 110, h: 100, props: { trigger: 'High' },
    schema: [{ k: 'trigger', label: 'Trigger level', type: 'select', options: ['High', 'Low'] }],
    pins: [P('VCC', 25, 96, 'd'), P('GND', 45, 96, 'd'), P('IN', 65, 96, 'd'), P('COM', 18, 4, 'u'), P('NO', 56, 4, 'u'), P('NC', 94, 4, 'u')],
    art: (p) => {
      const on = p.rt.on;
      return `${leg(25, 84, 25, 96)}${leg(45, 84, 45, 96)}${leg(65, 84, 65, 96)}
<rect x="2" y="16" width="106" height="68" rx="3" fill="#1f7a4a" stroke="#0f4529"/>
<rect x="8" y="2" width="102" height="22" rx="2" fill="#2a74d6" stroke="#123b73"/>${[18, 56, 94].map((x, i) => `<circle cx="${x}" cy="12" r="6" fill="#d8dde0" stroke="#666"/><path d="M${x - 3.5} 12 H${x + 3.5}" stroke="#555" stroke-width="1.4"/><text x="${x}" y="22" font-size="4.5" fill="#fff" text-anchor="middle" font-family="Arial">${['COM', 'NO', 'NC'][i]}</text>`).join('')}
<rect x="14" y="30" width="52" height="42" rx="2" fill="#2a74d6" stroke="#123b73"/><text x="40" y="49" font-size="7" fill="#fff" text-anchor="middle" font-family="Arial" font-weight="700">SRD-05VDC-SL-C</text><text x="40" y="60" font-size="5.5" fill="#cfe3ff" text-anchor="middle" font-family="Arial">10A 250VAC</text>
<rect x="74" y="34" width="20" height="12" rx="1" fill="#111"/>${glowCircle(98, 66, 12, '#ff3030', on ? 0.8 : 0)}<circle cx="98" cy="66" r="3.4" fill="${on ? '#ff4040' : '#5a1a1a'}"/>
<text x="25" y="80" font-size="5" fill="#d8ffe6" text-anchor="middle" font-family="Arial">VCC</text><text x="45" y="80" font-size="5" fill="#d8ffe6" text-anchor="middle" font-family="Arial">GND</text><text x="65" y="80" font-size="5" fill="#d8ffe6" text-anchor="middle" font-family="Arial">IN</text>
<text x="82" y="94" font-size="6.5" fill="${on ? '#ffd0d0' : '#aaa'}" font-family="Arial" font-weight="700">${on ? 'CLICK ON' : 'OFF'}</text>`;
    },
    elems: (p, E) => {
      const vcc = E.vd('VCC', 'GND');
      let on = false;
      if (vcc > 3.0) {
        E.R('VCC', 'GND', 90);
        const vin = E.vd('IN', 'GND'), high = vin > 0.55 * vcc;
        on = p.props.trigger === 'High' ? high : !high;
        if (p.props.trigger === 'Low' && E.floating('IN')) on = false;
      }
      if (on !== !!p.rt.on) { p.rt.on = on; E.changed(); }
      E.R('COM', 'NO', on ? 0.05 : 1e9); E.R('COM', 'NC', on ? 1e9 : 0.05);
    },
    label: () => 'Relay',
  };

  PARTS.lcd = {
    name: 'LCD 16x2 (I2C)', cat: 'Output', w: 184, h: 92, props: { addr: '0x27' },
    schema: [{ k: 'addr', label: 'I2C address', type: 'select', options: ['0x27', '0x3F'] }],
    pins: [P('GND', 30, 88, 'd'), P('VCC', 48, 88, 'd'), P('SDA', 66, 88, 'd'), P('SCL', 84, 88, 'd')],
    art: (p) => {
      const on = p.rt.lit, rows = p.rt.rows || ['', ''];
      let t = '';
      for (let r = 0; r < 2; r++) for (let c = 0; c < 16; c++) {
        const ch = rows[r][c];
        if (ch && ch !== ' ') t += `<text x="${22.5 + c * 9.55}" y="${40 + r * 20}" font-size="14" font-family="Consolas,monospace" font-weight="700" fill="#10303a" text-anchor="middle">${ch === '<' ? '&lt;' : ch === '&' ? '&amp;' : ch}</text>`;
      }
      let blocks = '';
      for (let r = 0; r < 2; r++) for (let c = 0; c < 16; c++) blocks += `<rect x="${18 + c * 9.55}" y="${27 + r * 20}" width="8.3" height="14.5" fill="#0d3a44" opacity="${on ? 0.09 : 0.03}"/>`;
      return `${leg(30, 74, 30, 88)}${leg(48, 74, 48, 88)}${leg(66, 74, 66, 88)}${leg(84, 74, 84, 88)}
<rect x="2" y="2" width="180" height="76" rx="4" fill="#1d6b3a" stroke="#0e3d20" stroke-width="1.4"/>
<rect x="9" y="10" width="166" height="46" rx="2" fill="#0b2a30" stroke="#000"/>
<rect x="13" y="14" width="158" height="38" rx="1" fill="${on ? '#7fd8c0' : '#2f5a50'}"/>${blocks}${on ? t : ''}
<rect x="22" y="62" width="64" height="12" rx="1" fill="#14161a"/><text x="54" y="71" font-size="6" fill="#aaa" text-anchor="middle" font-family="Arial">I2C ${p.props.addr}</text>
<circle cx="14" cy="68" r="3" fill="#0e3d20"/><circle cx="168" cy="68" r="3" fill="#0e3d20"/>
${on ? '' : '<text x="92" y="38" font-size="8" fill="#7fb8a8" text-anchor="middle" font-family="Arial">no signal</text>'}`;
    },
    elems: (p, E) => { E.R('VCC', 'GND', 700); },
    label: (p) => `LCD ${p.props.addr}`,
  };

  /* ---- power & measurement ---- */
  PARTS.battery = {
    name: 'DC power supply', cat: 'Power', w: 66, h: 110, props: { volts: 9 },
    schema: [{ k: 'volts', label: 'Voltage', type: 'num', unit: 'V', min: 0.1, max: 48 }],
    ctrls: [{ k: 'volts', label: 'Voltage', type: 'range', min: 1, max: 24, step: 0.5, unit: 'V' }],
    pins: [P('+', 18, 6, 'u'), P('-', 48, 6, 'u')],
    art: (p) => `<rect x="2" y="14" width="62" height="94" rx="5" fill="#1a1a1c" stroke="#000" stroke-width="1.4"/>
<rect x="2" y="14" width="62" height="30" rx="5" fill="#d9a21b" stroke="#7a5a0a"/>
<circle cx="18" cy="12" r="8" fill="#c9ced2" stroke="#555"/><circle cx="48" cy="12" r="8" fill="#c9ced2" stroke="#555"/>
<text x="18" y="16" font-size="12" font-weight="900" fill="#c00" text-anchor="middle" font-family="Arial">+</text><text x="48" y="16" font-size="14" font-weight="900" fill="#222" text-anchor="middle" font-family="Arial">−</text>
<text x="33" y="76" font-size="20" font-weight="800" fill="#eee" text-anchor="middle" font-family="Arial">${+p.props.volts}V</text><text x="33" y="94" font-size="7.5" fill="#999" text-anchor="middle" font-family="Arial">DC SUPPLY</text>`,
    elems: (p, E) => E.V('+', '-', +p.props.volts, 0.3, (i) => { p.rt.i = i; }),
    label: (p) => `${p.props.volts}V supply`,
  };

  PARTS.multimeter = {
    name: 'Multimeter', cat: 'Power', w: 112, h: 168, props: { mode: 'Voltage' },
    schema: [{ k: 'mode', label: 'Mode', type: 'select', options: ['Voltage', 'Current'] }],
    pins: [P('+', 32, 164, 'd'), P('COM', 80, 164, 'd')],
    art: (p) => {
      const v = p.rt.value, cur = p.props.mode === 'Current';
      let txt = '----';
      if (v !== undefined && p.rt.live) txt = cur ? (Math.abs(v) * 1000).toFixed(2) : v.toFixed(3);
      return `${leg(32, 150, 32, 164)}${leg(80, 150, 80, 164)}
<rect x="3" y="2" width="106" height="150" rx="14" fill="#f2b316" stroke="#7a5a0a" stroke-width="2"/>
<rect x="12" y="10" width="88" height="40" rx="4" fill="#9cc9a6" stroke="#2f4a38" stroke-width="2"/>
<text x="94" y="40" font-size="23" font-family="Consolas,monospace" font-weight="700" fill="#17301f" text-anchor="end">${txt}</text>
<text x="18" y="22" font-size="7" fill="#17301f" font-family="Arial">${cur ? 'DC mA' : 'DC V'}</text>
<circle cx="56" cy="96" r="33" fill="#222" stroke="#000"/><circle cx="56" cy="96" r="12" fill="#444"/><path d="M56 96 L${cur ? 38 : 74} ${cur ? 72 : 72}" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/>
<text x="56" y="62" font-size="7" fill="#fff" text-anchor="middle" font-family="Arial">OFF</text><text x="84" y="76" font-size="8" fill="#fff" font-family="Arial" font-weight="700">V</text><text x="22" y="76" font-size="8" fill="#fff" font-family="Arial" font-weight="700">A</text>
<text x="32" y="146" font-size="8" fill="#c00" text-anchor="middle" font-family="Arial" font-weight="700">+</text><text x="80" y="146" font-size="8" fill="#111" text-anchor="middle" font-family="Arial" font-weight="700">COM</text>`;
    },
    elems: (p, E) => {
      if (p.props.mode === 'Current') E.R('+', 'COM', 0.1, (i) => { p.rt.value = i; p.rt.live = true; });
      else E.R('+', 'COM', 1e7, (i, va, vb) => { p.rt.value = va - vb; p.rt.live = true; });
    },
    label: (p) => `Multimeter (${p.props.mode})`,
  };

  WL.LEDC = LEDC;
  WL.PARTS = PARTS;
  Object.keys(PARTS).forEach((k) => { PARTS[k].type = k; });
})();
