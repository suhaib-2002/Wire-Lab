/* WireLab – advanced / professional sensors: MQ-3/4/7/137, BME680, BME280, ADS1115, AD8232 ECG, pulse sensor, MAX485 + NPK soil probe, buzzer modules */
(function () {
  const WL = (globalThis.WL = globalThis.WL || {});
  const PARTS = WL.PARTS, X = WL.p4, { defs, pcb, headerT, headerB, labels, led, smd, chip, txt, ctl, rowOf, moduleGeom, P, SIL, shade } = X;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const xsOf = (n, x0, dx) => Array.from({ length: n }, (_, i) => x0 + i * dx);

  /* ---------- more MQ gas modules (same module factory as MQ-135 / MQ-2) ---------- */
  const mqBody = (nm) => (p) => `${chip(62, 44, 'LM393')}${X.trimmer(66, 62)}
<circle cx="28" cy="62" r="17" fill="url(#steel)" stroke="#555" stroke-width="1.2"/><circle cx="28" cy="62" r="13.5" fill="url(#mesh)" stroke="#777"/>${Array.from({ length: 6 }, (_, i) => `<circle cx="28" cy="62" r="${2 + i * 2}" fill="none" stroke="#6b7278" stroke-width=".5"/>`).join('')}${txt(28, 65, nm, 5, '#222')}`;
  [['mq3', 'MQ-3', 'Alcohol sensor (MQ-3)', 'MQ-3 ALCOHOL', '#7a2f58', 'Alcohol (breath)', 'CLEAN', 'ALCOHOL', 'Alcohol vapour 0–100 %. Breathalyser sensor: AO rises with ethanol concentration.'],
   ['mq4', 'MQ-4', 'Methane sensor (MQ-4)', 'MQ-4 METHANE', '#8a5a14', 'Methane', 'CLEAN', 'METHANE', 'Natural gas / methane 0–100 %.'],
   ['mq7', 'MQ-7', 'Carbon monoxide sensor (MQ-7)', 'MQ-7 CO', '#2b5d7a', 'CO', 'CLEAN', 'CO', 'Carbon monoxide 0–100 %.'],
   ['mq137', 'MQ-137', 'Ammonia sensor (MQ-137)', 'MQ-137 NH3', '#4b3d8f', 'Ammonia', 'CLEAN', 'NH3', 'Ammonia NH3 0–100 %. Used in farms, fish tanks and air-quality monitoring.']].forEach(([k, short, name, art, col, lab, lo, hi, hint]) => {
    const base = PARTS.mq135;
    PARTS[k] = moduleGeom(Object.assign({}, base, { name, props: { gas: 10, thr: 50 }, ctrls: [ctl('gas', lab, 0, 100, 1, '%')], hint, label: (p) => `${short} ${p.props.gas}%` }), art, col, (d) => [rowOf(d, 'gas', lab, lo, hi)], mqBody(short));
    PARTS[k].h = 94;
  });

  /* ---------- I2C breakout boards ---------- */
  const xs6 = xsOf(6, 14, 18), W6 = 118;
  const i2cArt = (title, col, names, body) => (p) => {
    const pw = (p.rt || {}).pw;
    return `${defs(col)}${headerT(xs6)}${pcb(0, 14, W6, 70, col, false)}${labels(xs6, names, 26)}${txt(W6 / 2, 38, title, 6, SIL)}${led(14, 76, '#2ce05b', pw)}${body(p, pw)}`;
  };
  const metalCan = (x, y, w, h, tag) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" fill="url(#steel)" stroke="#59626a"/><circle cx="${x + w * 0.3}" cy="${y + h * 0.5}" r="2" fill="#20262b"/><rect x="${x + w * 0.55}" y="${y + h * 0.3}" width="${w * 0.3}" height="${h * 0.4}" rx="1" fill="none" stroke="#7b848b" stroke-width=".6"/>${txt(x + w / 2, y + h + 6, tag, 4.6, SIL)}`;
  const i2cPart = (o) => Object.assign({
    cat: 'Sensors', w: W6, h: 90, vcc: 'VCC',
    pins: ['VCC', 'GND', 'SCL', 'SDA', o.p5, o.p6].map((n, i) => P(n, xs6[i], 4, 'u')),
    elems: (p, E) => { const v = E.vd('VCC', 'GND'); p.rt.pw = v > 2.7; if (v > 2.7) E.R('VCC', 'GND', 9000); },
  }, o);
  PARTS.bme680 = i2cPart({
    name: 'BME680 environment sensor', p5: 'CS', p6: 'SDO', props: { temp: 24, hum: 45, pres: 1013, gas: 80, addr: '0x77' },
    schema: [{ k: 'addr', label: 'I2C address', type: 'select', options: ['0x76', '0x77'] }],
    ctrls: [ctl('temp', 'Temperature', -40, 85, 0.1, '°C'), ctl('hum', 'Humidity', 0, 100, 1, '%'), ctl('pres', 'Pressure', 300, 1100, 1, ' hPa'), ctl('gas', 'Gas resistance (VOC)', 5, 500, 1, ' kΩ')],
    hint: 'I²C: SDA/SCL. Gas resistance falls when VOCs (alcohol, smoke, cooking fumes) increase. Address is 0x77 by default – use begin(0x76) if you change it.',
    art: i2cArt('BME680  T·H·P·GAS', '#5a2a86', ['VCC', 'GND', 'SCL', 'SDA', 'CS', 'SDO'], () => `${metalCan(36, 50, 28, 22, 'BME680')}${smd(76, 54)}${smd(76, 62)}${smd(88, 58, 5)}${X.chip(20, 46, 'REG')}`),
    label: (p) => `BME680 ${p.props.temp}°C`,
  });
  PARTS.bme280 = i2cPart({
    name: 'BME280 temp/humidity/pressure', p5: 'CSB', p6: 'SDO', props: { temp: 24, hum: 45, pres: 1013, addr: '0x76' },
    schema: [{ k: 'addr', label: 'I2C address', type: 'select', options: ['0x76', '0x77'] }],
    ctrls: [ctl('temp', 'Temperature', -40, 85, 0.1, '°C'), ctl('hum', 'Humidity', 0, 100, 1, '%'), ctl('pres', 'Pressure', 300, 1100, 1, ' hPa')],
    hint: 'GY-BME280 modules are usually 0x76, but Adafruit\'s library defaults to 0x77 – call bme.begin(0x76).',
    art: i2cArt('BME280  T·H·P', '#1e5aa8', ['VCC', 'GND', 'SCL', 'SDA', 'CSB', 'SDO'], () => `${metalCan(40, 50, 22, 18, 'BME280')}${smd(76, 54)}${smd(76, 62)}${smd(22, 58, 5)}`),
    label: (p) => `BME280 ${p.props.temp}°C`,
  });
  PARTS.bme280.elems = PARTS.bme680.elems;

  // ADS1115 – 16-bit ADC, 4 channels, ADDR pin sets the address
  const adsTop = [14, 32, 50, 68, 86, 104], adsBot = [23, 50, 77, 104];
  PARTS.ads1115 = {
    name: 'ADS1115 16-bit ADC', cat: 'Sensors', w: 118, h: 100, vcc: 'VDD', props: {},
    i2cAddr: (p, sim) => { const a = sim.node(p.id + '.ADDR'); if (a === 0) return 0x48; if (a === sim.node(p.id + '.VDD')) return 0x49; if (a === sim.node(p.id + '.SDA')) return 0x4A; if (a === sim.node(p.id + '.SCL')) return 0x4B; return 0x48; },
    hint: 'Measures the voltage on A0–A3 (relative to GND). Address: ADDR→GND 0x48 (also when unconnected), →VDD 0x49, →SDA 0x4A, →SCL 0x4B. Wire a potentiometer or a sensor output to A0 and change its value.',
    pins: [...['VDD', 'GND', 'SCL', 'SDA', 'ADDR', 'ALRT'].map((n, i) => P(n, adsTop[i], 4, 'u')), ...['A0', 'A1', 'A2', 'A3'].map((n, i) => P(n, adsBot[i], 96, 'd'))],
    art: (p) => `${defs('#1a6b8f')}${headerT(adsTop)}${pcb(0, 14, 118, 72, '#1a6b8f', false)}${labels(adsTop, ['VDD', 'GND', 'SCL', 'SDA', 'ADDR', 'ALRT'], 26)}${headerB(adsBot, 100)}${labels(adsBot, ['A0', 'A1', 'A2', 'A3'], 78)}
${txt(59, 38, 'ADS1115  16-BIT ADC', 6, SIL)}${X.chip(46, 46, 'ADS1115')}${led(14, 60, '#2ce05b', (p.rt || {}).pw)}${smd(24, 48)}${smd(24, 54)}${smd(84, 48)}${smd(84, 54)}`,
    elems: (p, E) => { const v = E.vd('VDD', 'GND'); p.rt.pw = v > 2.0; if (v < 2.0) return; E.R('VDD', 'GND', 20000); ['A0', 'A1', 'A2', 'A3'].forEach((a) => E.R(a, 'GND', 1e7)); },
    label: () => 'ADS1115 ADC',
  };

  /* ---------- AD8232 ECG front-end and optical pulse sensor (time-varying outputs) ---------- */
  const axs = xsOf(6, 14, 18);
  PARTS.ad8232 = {
    name: 'AD8232 ECG heart monitor', cat: 'Sensors', w: 118, h: 112, dynamic: true, props: { bpm: 72, amp: 100, leadsOff: 0 },
    ctrls: [ctl('bpm', 'Heart rate', 40, 180, 1, ' BPM'), ctl('amp', 'Signal strength', 20, 100, 1, '%'), { k: 'leadsOff', label: 'Electrodes detached', type: 'toggle' }],
    hint: 'OUTPUT is an analog ECG waveform (R-peaks every 60/BPM s). Detach the electrodes to see LO+ / LO− go HIGH. SDN LOW shuts the chip down. Powered from 3.3 V.',
    pins: ['GND', '3V3', 'OUTPUT', 'LO-', 'LO+', 'SDN'].map((n, i) => P(n, axs[i], 4, 'u')),
    art: (p) => { const on = (p.rt || {}).pw, off = +p.props.leadsOff;
      return `${defs('#b3262e')}${headerT(axs)}${pcb(0, 14, 118, 78, '#b3262e', false)}${labels(axs, ['GND', '3.3V', 'OUT', 'LO−', 'LO+', 'SDN'], 26)}
${txt(59, 38, 'AD8232  ECG', 6.4, SIL)}${X.chip(42, 46, 'AD8232')}${led(84, 50, '#ff3b3b', on && !off)}${led(98, 50, '#ffaa00', on && !!off)}${smd(18, 48)}${smd(18, 55)}${smd(84, 62)}${smd(98, 62)}
<path d="M8 74 h14 l3 -8 l4 14 l3 -22 l4 16 l3 -6 h16" fill="none" stroke="#ffffffcc" stroke-width="1.2"/>
<rect x="46" y="92" width="26" height="14" rx="2" fill="#17191c" stroke="#000"/><circle cx="59" cy="99" r="4" fill="#0b0c0d"/>${txt(59, 112, 'JACK 3.5mm', 4.4, '#9aa')}`; },
    elems: (p, E) => {
      const v = E.vd('3V3', 'GND'); p.rt.pw = v > 2.0; if (v < 2.0) return;
      E.R('3V3', 'GND', 3000); E.R('3V3', 'SDN', 100000);                       // module pull-up on SDN
      const off = +p.props.leadsOff, sdn = E.v('SDN') < 0.4 * v;
      E.V('LO+', 'GND', off && !sdn ? v : 0, 2000); E.V('LO-', 'GND', off && !sdn ? v : 0, 2000);
      const s = off || sdn ? 0.5 + (off ? 0.18 : 0) : 0.5 + 0.3 * (p.props.amp / 100) * WL.signals.ecg(E.time(), +p.props.bpm);
      E.V('OUTPUT', 'GND', sdn ? 0 : v * clamp(s, 0, 1), 400);
    },
    label: (p) => `AD8232 ${p.props.bpm} BPM`,
  };
  PARTS.pulse = {
    name: 'Pulse sensor (heart rate)', cat: 'Sensors', w: 56, h: 96, dynamic: true, props: { bpm: 72, finger: 1 },
    ctrls: [ctl('bpm', 'Heart rate', 40, 180, 1, ' BPM'), { k: 'finger', label: 'Finger on sensor', type: 'toggle' }],
    hint: 'S outputs an analog PPG waveform centred on Vcc/2 that rises with every heartbeat. Remove the finger and the signal goes flat.',
    pins: [P('S', 10, 4, 'u'), P('VCC', 28, 4, 'u'), P('GND', 46, 4, 'u')],
    art: (p) => `${defs('#232a2f')}${headerT([10, 28, 46])}<circle cx="29" cy="64" r="26" fill="#000" opacity=".25" transform="translate(1.5,2.5)"/><circle cx="28" cy="62" r="26" fill="url(#${X.gid('#232a2f')})" stroke="#000"/>
${[10, 28, 46].map((x, i) => txt(x, 26, ['S', '+', '−'][i], 6, '#3a4550')).join('')}<path d="M28 80 c-14 -10 -17 -20 -9 -26 c4 -3 8 -1 9 3 c1 -4 5 -6 9 -3 c8 6 5 16 -9 26 Z" fill="${(p.rt || {}).pw && +p.props.finger ? '#ff4d5e' : '#a33a44'}" stroke="#4d0f16"/>
<circle cx="19" cy="52" r="2" fill="#2f2" opacity=".8"/><rect x="36" y="50" width="5" height="5" fill="#111" stroke="#555"/>`,
    elems: (p, E) => {
      const v = E.vd('VCC', 'GND'); p.rt.pw = v > 2.7; if (v < 2.7) return; E.R('VCC', 'GND', 6000);
      const s = +p.props.finger ? 0.5 + 0.3 * (WL.signals.ppg(E.time(), +p.props.bpm) - 0.4) : 0.5;
      E.V('S', 'GND', v * clamp(s, 0, 1), 1500);
    },
    label: (p) => `Pulse sensor ${p.props.bpm} BPM`,
  };

  /* ---------- RS-485: MAX485 module + NPK soil probe ---------- */
  const mx = xsOf(6, 14, 18), mb = [40, 78];
  PARTS.max485 = {
    name: 'MAX485 RS-485 module', cat: 'Sensors', w: 118, h: 96, props: {},
    hint: 'TTL ⇄ RS-485 converter. RO→RX, DI→TX, DE+RE → one control pin (HIGH = transmit, LOW = receive). A/B go to the sensor.',
    pins: [...['RO', 'RE', 'DE', 'DI', 'VCC', 'GND'].map((n, i) => P(n, mx[i], 4, 'u')), P('A', mb[0], 92, 'd'), P('B', mb[1], 92, 'd')],
    art: (p) => `${defs('#2a6f4a')}${headerT(mx)}${pcb(0, 14, 118, 66, '#2a6f4a', false)}${labels(mx, ['RO', 'RE', 'DE', 'DI', 'VCC', 'GND'], 26)}${txt(59, 38, 'MAX485 RS-485', 6, SIL)}
${X.chip(44, 46, 'MAX485')}${led(16, 60, '#2ce05b', (p.rt || {}).pw)}
<rect x="24" y="68" width="32" height="18" rx="2" fill="#2d62c4" stroke="#12306b"/><rect x="62" y="68" width="32" height="18" rx="2" fill="#2d62c4" stroke="#12306b"/>${[32, 48, 70, 86].map((x) => `<circle cx="${x}" cy="77" r="3.4" fill="url(#steel)" stroke="#555"/>`).join('')}${txt(40, 66, 'A', 5.6, SIL)}${txt(78, 66, 'B', 5.6, SIL)}`,
    elems: (p, E) => { const v = E.vd('VCC', 'GND'); p.rt.pw = v > 2.7; if (v > 2.7) E.R('VCC', 'GND', 2500); },
    label: () => 'MAX485',
  };
  const nx = [14, 32, 50, 68];
  PARTS.npk = {
    name: 'NPK soil sensor (RS-485)', cat: 'Sensors', w: 82, h: 168, props: { n: 120, p: 45, k: 160, slave: 1 },
    schema: [{ k: 'slave', label: 'Modbus address', type: 'number', min: 1, max: 247 }],
    ctrls: [ctl('n', 'Nitrogen (N)', 0, 1999, 1, ' mg/kg'), ctl('p', 'Phosphorus (P)', 0, 1999, 1, ' mg/kg'), ctl('k', 'Potassium (K)', 0, 1999, 1, ' mg/kg')],
    hint: 'Modbus-RTU over RS-485 (9600 8N1). Request 01 03 00 1E 00 03 65 CD → reply holds N, P, K in mg/kg. Powered with 12 V on the brown wire; share GND with the board.',
    pins: [P('VCC', nx[0], 4, 'u'), P('GND', nx[1], 4, 'u'), P('A', nx[2], 4, 'u'), P('B', nx[3], 4, 'u')],
    art: (p) => `${defs('#15171a')}${[['#7a4a1c', 'VCC'], ['#111', 'GND'], ['#e0b81a', 'A'], ['#2d6ad0', 'B']].map(([c, n], i) => `<path d="M${nx[i]} 4 V30" stroke="${c}" stroke-width="3" stroke-linecap="round"/>${txt(nx[i], 40, n, 5.2, '#3a4550', 'middle')}`).join('')}
<rect x="4" y="44" width="74" height="40" rx="5" fill="#1d2126" stroke="#000"/><rect x="4" y="44" width="74" height="12" rx="5" fill="#2b3239"/>${txt(41, 72, 'NPK', 12, '#8fe3a1')}${txt(41, 80, 'SOIL SENSOR RS485', 4.6, '#9aa')}
${[18, 41, 64].map((x, i) => `<rect x="${x - 3}" y="84" width="6" height="${i === 1 ? 78 : 70}" rx="2" fill="url(#steel)" stroke="#59626a"/><path d="M${x - 3} ${i === 1 ? 162 : 154} L${x} ${i === 1 ? 168 : 160} L${x + 3} ${i === 1 ? 162 : 154} Z" fill="#8e979d"/>`).join('')}`,
    elems: (p, E) => { const v = E.vd('VCC', 'GND'); p.rt.pw = v > 9; if (v > 9) E.R('VCC', 'GND', 500); },
    label: (p) => `NPK ${p.props.n}/${p.props.p}/${p.props.k}`,
  };

  /* ---------- buzzer modules ---------- */
  const buzzer = (name, kind, col) => ({
    name, cat: 'Output', w: 76, h: 98, props: { kind }, buzzer: true,
    hint: kind === 'active' ? 'Active buzzer: has its own oscillator – SIG HIGH = beep (fixed ≈2.3 kHz).' : 'Passive buzzer: you generate the tone – use tone(pin, frequency) to play notes.',
    pins: [P('SIG', 14, 4, 'u'), P('VCC', 38, 4, 'u'), P('GND', 62, 4, 'u')],
    art: (p) => { const on = (p.rt || {}).freq > 0;
      return `${defs(col)}${headerT([14, 38, 62])}${pcb(0, 14, 76, 80, col, false)}${labels([14, 38, 62], ['SIG', 'VCC', 'GND'], 26)}
<circle cx="38" cy="62" r="26" fill="#000" opacity=".3" transform="translate(1.5,2)"/><circle cx="38" cy="60" r="25" fill="#16171a" stroke="#000" stroke-width="1.4"/><circle cx="38" cy="60" r="21" fill="#202226"/><circle cx="38" cy="60" r="4" fill="#06070a"/>
${kind === 'active' ? '' : '<circle cx="38" cy="60" r="12" fill="none" stroke="#33363c"/>'}<text x="22" y="48" font-size="9" fill="#ddd" font-family="Arial" font-weight="700">+</text>${txt(38, 90, kind === 'active' ? 'ACTIVE' : 'PASSIVE', 5, SIL)}
${on ? `<g fill="none" stroke="#ffd54a" stroke-width="2" stroke-linecap="round" opacity=".9"><path d="M64 50 q5 10 0 20"/><path d="M69 44 q9 16 0 32"/></g>` : ''}`; },
    elems: (p, E) => { const v = E.vd('VCC', 'GND'); if (v < 2.7) { p.rt.freq = 0; return; } E.R('VCC', 'GND', kind === 'active' ? 600 : 1500); p.rt.freq = kind === 'active' ? (E.v('SIG') > 0.5 * v ? 2300 : 0) : (E.toneAt('SIG') || 0); },
    label: () => name,
  });
  PARTS.buzzer_active = buzzer('Active buzzer module', 'active', '#1f4f9a');
  PARTS.buzzer_passive = buzzer('Passive buzzer module', 'passive', '#8a2a2a');

  Object.keys(PARTS).forEach((k) => { PARTS[k].type = k; });
})();
