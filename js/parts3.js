/* WireLab – more sensors & inputs: flame, rain, sound, MQ-135 gas, DS18B20, limit switch */
(function () {
  const WL = (globalThis.WL = globalThis.WL || {});
  const PARTS = WL.PARTS;
  const P = (n, x, y, d, o) => Object.assign({ n, x, y, d }, o || {});
  const leg = (x1, y1, x2, y2) => `<path d="M${x1} ${y1} L${x2} ${y2}" stroke="#b9bfc4" stroke-width="2.4" stroke-linecap="round" fill="none"/>`;
  const txt = (x, y, s, size, fill, anchor) => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="${anchor || 'middle'}" font-family="Arial,sans-serif">${s}</text>`;

  // generic 4-pin module: VCC GND AO DO with a threshold potentiometer
  function module(o) {
    return {
      name: o.name, cat: 'Sensors', w: 76, h: 104, props: { [o.key]: o.def, thr: 50 },
      ctrls: [{ k: o.key, label: o.lab, type: 'range', min: 0, max: 100, step: 1, unit: '%' }],
      schema: [{ k: 'thr', label: 'Threshold (DO trips at)', type: 'number', min: 0, max: 100 }],
      pins: [P('VCC', 9, 4, 'u'), P('GND', 28, 4, 'u'), P('AO', 47, 4, 'u'), P('DO', 66, 4, 'u')],
      art: (p) => `${[9, 28, 47, 66].map((x) => leg(x, 4, x, 18)).join('')}
<rect x="2" y="14" width="72" height="40" rx="3" fill="${o.col}" stroke="#00000055"/>
<rect x="8" y="22" width="14" height="10" rx="1" fill="#14161a"/><circle cx="58" cy="32" r="7" fill="#2a6fb0" stroke="#123c66"/><path d="M54 32h8" stroke="#dfe9f5" stroke-width="1.4"/>
<circle cx="30" cy="26" r="2.4" fill="${p.rt.do === 0 ? '#ff5252' : '#3a1515'}"/><circle cx="38" cy="26" r="2.4" fill="#4ade80"/>
${txt(38, 49, 'VCC GND AO DO', 5.5, o.acc)}${o.glyph(p)}`,
      elems: (p, E) => {
        const v = E.vd('VCC', 'GND'); p.rt.pw = v > 2.7; if (v < 2.7) { p.rt.do = undefined; return; }
        E.R('VCC', 'GND', 1500);
        const lvl = o.level(+p.props[o.key] || 0), trip = o.trip(+p.props[o.key] || 0, +p.props.thr);
        E.V('AO', 'GND', v * lvl, 800); p.rt.do = trip ? 0 : 1; E.V('DO', 'GND', trip ? 0 : v, 150);
      },
      label: (p) => `${o.name} ${p.props[o.key]}%`,
    };
  }
  PARTS.flame = module({
    name: 'Flame sensor', key: 'flame', lab: 'Flame intensity', def: 0, col: '#8a1f1f', acc: '#ffd0d0',
    level: (f) => 1 - 0.92 * (f / 100), trip: (f, thr) => f >= thr,      // IR flame modules: AO drops, DO goes LOW when a flame is seen
    glyph: (p) => `<path d="M30 96 q-14-18 -2-40 q2 12 10 14 q-4-14 6-26 q2 16 12 26 q6 14 -4 26 Z" fill="${+p.props.flame > 0 ? '#ff9a1f' : '#555'}" stroke="#222" transform="translate(0,-4) scale(.85) translate(4,8)" opacity="${+p.props.flame > 0 ? 1 : .45}"/>`,
  });
  PARTS.rain = module({
    name: 'Rain sensor', key: 'rain', lab: 'Wetness', def: 0, col: '#1d3d6b', acc: '#cfe0ff',
    level: (r) => 1 - 0.9 * (r / 100), trip: (r, thr) => r >= thr,
    glyph: (p) => `<rect x="14" y="62" width="48" height="36" rx="3" fill="#3a2a20" stroke="#000"/><g stroke="#d9b45a" stroke-width="1.6" fill="none"><path d="M18 66 H58 M18 72 H58 M18 78 H58 M18 84 H58 M18 90 H58"/></g>${+p.props.rain > 5 ? '<g fill="#5aa8ff"><circle cx="24" cy="75" r="2.4"/><circle cx="40" cy="83" r="2.8"/><circle cx="52" cy="71" r="2.2"/></g>' : ''}`,
  });
  PARTS.sound = module({
    name: 'Sound sensor', key: 'sound', lab: 'Loudness', def: 10, col: '#2a2f45', acc: '#cdd5ff',
    level: (s) => 0.08 + 0.84 * (s / 100), trip: (s, thr) => s >= thr,
    glyph: () => `<circle cx="38" cy="78" r="15" fill="#c8ccd0" stroke="#555"/><circle cx="38" cy="78" r="6" fill="#222"/>`,
  });
  PARTS.mq135 = module({
    name: 'Air quality sensor (MQ-135)', key: 'gas', lab: 'Gas / air pollution', def: 15, col: '#14543f', acc: '#c9ffe9',
    level: (g) => 0.05 + 0.9 * (g / 100), trip: (g, thr) => g >= thr,
    glyph: () => `<rect x="18" y="62" width="40" height="36" rx="7" fill="#c9ced2" stroke="#6d7578"/><rect x="23" y="67" width="30" height="26" rx="5" fill="#9aa0a5"/>${txt(38, 83, 'MQ-135', 7, '#222')}`,
  });

  /* ---- DS18B20 digital thermometer (1-Wire) ---- */
  PARTS.ds18b20 = {
    name: 'DS18B20 temperature sensor', cat: 'Sensors', w: 44, h: 74, props: { temp: 22 },
    ctrls: [{ k: 'temp', label: 'Temperature', type: 'range', min: -55, max: 125, step: 0.0625, unit: '°C' }],
    pins: [P('GND', 8, 70, 'd'), P('DQ', 22, 70, 'd'), P('VDD', 36, 70, 'd')],
    art: (p) => `${leg(8, 40, 8, 70)}${leg(22, 40, 22, 70)}${leg(36, 40, 36, 70)}
<path d="M3 40 V22 A19 19 0 0 1 41 22 V40 Z" fill="#1b1b1d" stroke="#000" stroke-width="1.2"/>${txt(22, 28, 'DS18', 6, '#ddd')}${txt(22, 35, 'B20', 6, '#ddd')}
${txt(8, 56, '−', 8, '#445')}${txt(22, 56, 'DQ', 6, '#445')}${txt(36, 56, '+', 7, '#445')}`,
    elems: (p, E) => { if (E.vd('VDD', 'GND') > 2.7) E.R('VDD', 'GND', 80000); },
    label: (p) => `DS18B20 ${p.props.temp}°C`,
  };

  /* ---- limit (micro) switch with lever ---- */
  PARTS.limitswitch = {
    name: 'Limit switch (lever)', cat: 'Input', w: 78, h: 64, props: {},
    ctrls: [{ k: 'pressed', label: 'Lever pressed', type: 'toggle' }],
    pins: [P('COM', 12, 60, 'd'), P('NO', 39, 60, 'd'), P('NC', 66, 60, 'd')],
    art: (p) => {
      const pr = p.rt.pressed;
      return `${[12, 39, 66].map((x) => leg(x, 44, x, 60)).join('')}
<rect x="4" y="18" width="70" height="28" rx="3" fill="#3b3e44" stroke="#000"/><circle cx="12" cy="32" r="3" fill="#15171a"/><circle cx="66" cy="32" r="3" fill="#15171a"/>
<rect x="30" y="${pr ? 17 : 12}" width="14" height="8" rx="2" fill="#b9bfc4" stroke="#555"/>
<path d="M12 ${pr ? 22 : 8} L${pr ? 54 : 58} ${pr ? 16 : 5}" stroke="#d0d4d8" stroke-width="5" stroke-linecap="round" data-action="press" style="cursor:pointer"/>
<circle cx="${pr ? 56 : 60}" cy="${pr ? 16 : 5}" r="5" fill="#e03131" stroke="#601" data-action="press" style="cursor:pointer"/>
${txt(12, 41, 'COM', 5, '#bcc')}${txt(39, 41, 'NO', 5, '#bcc')}${txt(66, 41, 'NC', 5, '#bcc')}`;
    },
    elems: (p, E) => { if (p.rt.pressed) E.R('COM', 'NO', 0.03); else E.R('COM', 'NC', 0.03); },
    label: () => 'Limit switch',
  };

  Object.keys(PARTS).forEach((k) => { PARTS[k].type = k; });
})();
