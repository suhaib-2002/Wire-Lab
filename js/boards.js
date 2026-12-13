/* WireLab – development boards: Arduino Uno, Arduino Mega 2560, ESP32 DevKit, NodeMCU ESP8266 */
(function () {
  const WL = (globalThis.WL = globalThis.WL || {});
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

  function mk(n, x, y, d, o) { return Object.assign({ n, x, y, d, kind: 'io', label: n }, o || {}); }

  function labelSvg(p, fill) {
    const t = esc(p.label);
    const f = `font-size="7" font-family="Arial,sans-serif" font-weight="600" fill="${fill || '#f1f6f6'}"`;
    if (p.d === 'u') return `<text transform="translate(${p.x + 2.8},${p.y + 10}) rotate(90)" ${f}>${t}</text>`;
    if (p.d === 'd') return `<text transform="translate(${p.x + 2.8},${p.y - 10}) rotate(-90)" ${f}>${t}</text>`;
    if (p.d === 'r') return `<text x="${p.x - 10}" y="${p.y + 2.8}" text-anchor="end" ${f}>${t}</text>`;
    return `<text x="${p.x + 10}" y="${p.y + 2.8}" ${f}>${t}</text>`;
  }
  function headers(pins, label) {
    let s = '';
    for (const p of pins) {
      s += `<rect x="${p.x - 6.3}" y="${p.y - 6.3}" width="12.6" height="12.6" fill="#17191c" stroke="#000" stroke-width=".4"/>`;
      s += `<rect x="${p.x - 2.6}" y="${p.y - 2.6}" width="5.2" height="5.2" fill="#caa24a" stroke="#6b5420" stroke-width=".4"/>`;
      s += label(p);
    }
    return s;
  }
  function led(cx, cy, br, color, r) {
    const glow = br > 0.02 ? `<circle cx="${cx}" cy="${cy}" r="${(r || 3) * 4.5}" fill="${color}" opacity="${0.55 * br}" filter="url(#glow)"/>` : '';
    return `${glow}<rect x="${cx - (r || 3)}" y="${cy - (r || 3) * 0.6}" width="${(r || 3) * 2}" height="${(r || 3) * 1.2}" rx=".8" fill="${br > 0.02 ? color : '#5b4a2f'}" stroke="#222" stroke-width=".4" opacity="${br > 0.02 ? 0.55 + 0.45 * br : 1}"/>`;
  }

  /* ---------- Arduino Uno ---------- */
  function buildUno() {
    const W = 340, H = 250, pins = [];
    const top = ['SCL', 'SDA', 'AREF', 'GND1', '13', '12', '11', '10', '9', '8', null, '7', '6', '5', '4', '3', '2', '1', '0'];
    let x = 66;
    const pwm = [3, 5, 6, 9, 10, 11];
    top.forEach((n) => {
      if (n === null) { x += 10; return; }
      if (/^\d+$/.test(n)) { const num = +n; pins.push(mk('D' + n, x, 16, 'u', { num, label: (pwm.includes(num) ? '~' : '') + n, pwm: pwm.includes(num) })); }
      else pins.push(mk(n, x, 16, 'u', { kind: n.startsWith('GND') ? 'gnd' : 'other', label: n.replace(/\d$/, '') }));
      x += 14;
    });
    const bottom = ['NC', 'IOREF', 'RESET', '3V3', '5V', 'GND2', 'GND3', 'VIN', null, 'A0', 'A1', 'A2', 'A3', 'A4', 'A5'];
    x = 98;
    bottom.forEach((n) => {
      if (n === null) { x += 12; return; }
      const o = { kind: 'other', label: n.replace(/\d$/, (m) => (n.startsWith('GND') ? '' : m)) };
      if (/^A\d$/.test(n)) { o.kind = 'io'; o.num = 14 + +n[1]; o.adc = true; o.label = n; }
      else if (n === '5V') o.kind = '5v';
      else if (n === '3V3') o.kind = '3v3';
      else if (n === 'VIN') o.kind = 'vin';
      else if (n.startsWith('GND')) { o.kind = 'gnd'; o.label = 'GND'; }
      pins.push(mk(n, x, H - 16, 'd', o));
      x += 14;
    });
    const art = (p, st) => {
      const l = (st && st.led) || 0;
      return `
<rect x="0" y="0" width="${W}" height="${H}" rx="10" fill="#0f7f8c" stroke="#0a5560" stroke-width="2"/>
<rect x="4" y="4" width="${W - 8}" height="${H - 8}" rx="8" fill="none" stroke="#27a0ad" stroke-width=".8" opacity=".7"/>
<circle cx="18" cy="18" r="4" fill="#0a5560"/><circle cx="${W - 18}" cy="18" r="4" fill="#0a5560"/><circle cx="18" cy="${H - 18}" r="4" fill="#0a5560"/><circle cx="${W - 24}" cy="${H - 70}" r="4" fill="#0a5560"/>
<g><rect x="-14" y="30" width="72" height="70" rx="3" fill="url(#metal)" stroke="#7d8488"/><rect x="-14" y="38" width="62" height="54" rx="2" fill="#aeb6ba" stroke="#6d7578" stroke-width=".6"/><rect x="40" y="46" width="14" height="38" fill="#1b1d1f"/></g>
<g><rect x="-10" y="158" width="60" height="62" rx="3" fill="#202326" stroke="#000"/><rect x="-10" y="170" width="38" height="38" rx="2" fill="#0d0e0f"/><circle cx="12" cy="189" r="9" fill="#000" stroke="#333"/></g>
<rect x="150" y="104" width="116" height="30" rx="2" fill="#17191b" stroke="#000"/><rect x="156" y="109" width="104" height="20" rx="1" fill="#222527"/>
${Array.from({ length: 14 }, (_, i) => `<rect x="${152 + i * 7.9}" y="100" width="3.6" height="5" fill="#b9bfc3"/><rect x="${152 + i * 7.9}" y="133" width="3.6" height="5" fill="#b9bfc3"/>`).join('')}
<text x="208" y="124" font-size="7.5" fill="#d8dcde" text-anchor="middle" font-family="Arial">ATMEGA328P-PU</text>
<rect x="94" y="102" width="30" height="14" rx="3" fill="#cfd5d8" stroke="#6d7578"/><circle cx="88" cy="132" r="9" fill="#3b3f42" stroke="#111"/><circle cx="88" cy="132" r="6" fill="#d33"/>
<rect x="282" y="96" width="34" height="18" rx="2" fill="#d6d2c2" stroke="#8c8878"/>
<rect x="144" y="62" width="30" height="14" rx="2" fill="#1a1c1e"/><text x="159" y="72" font-size="6" fill="#aaa" text-anchor="middle" font-family="Arial">16U2</text>
${led(116, 56, l, '#ffa31a', 3)}<text x="108" y="52" font-size="6" fill="#fff" font-family="Arial">L</text>
${led(206, 56, 0.0, '#ffa31a', 2.4)}${led(220, 56, 0.0, '#ffa31a', 2.4)}<text x="203" y="52" font-size="5" fill="#fff" font-family="Arial">TX RX</text>
${led(270, 200, 1, '#31e05b', 3)}<text x="262" y="214" font-size="6" fill="#fff" font-family="Arial">ON</text>
<text x="104" y="196" font-size="30" font-weight="900" fill="#e8fafa" font-family="Arial Black,Arial" letter-spacing="1">UNO</text>
<text x="104" y="176" font-size="12" font-weight="700" fill="#e8fafa" font-family="Arial" letter-spacing="2">ARDUINO</text>
<text x="170" y="52" font-size="6.5" fill="#d3eded" font-family="Arial">DIGITAL (PWM~)</text>
<text x="230" y="${H - 34}" font-size="6.5" fill="#d3eded" font-family="Arial">ANALOG IN</text>
<text x="126" y="${H - 34}" font-size="6.5" fill="#d3eded" font-family="Arial">POWER</text>
${headers(pins, (q) => labelSvg(q))}`;
    };
    return { id: 'uno', name: 'Arduino Uno R3', short: 'Uno', cpu: 'AVR', vcc: 5, adcBits: 10, adcRef: 5, pwmMax: 255, w: W, h: H, pins,
      ties: [['SCL', 'A5'], ['SDA', 'A4']], i2c: { sda: 'A4', scl: 'A5' }, ledPin: 13, ledColor: '#ffa31a', wifi: false,
      consts: { A0: 14, A1: 15, A2: 16, A3: 17, A4: 18, A5: 19, LED_BUILTIN: 13, SDA: 18, SCL: 19, SS: 10, MOSI: 11, MISO: 12, SCK: 13 },
      pwmPins: pwm, art, mem: { flash: 32256, ram: 2048 } };
  }


  /* ---------- Arduino Nano ---------- */
  function buildNano() {
    const W = 250, H = 104, pins = [];
    const top = ['D12', 'D11', 'D10', 'D9', 'D8', 'D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'GND1', 'RST1', 'D0', 'D1'];
    const bot = ['D13', '3V3', 'REF', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', '5V', 'RST2', 'GND2', 'VIN'];
    const pwm = [3, 5, 6, 9, 10, 11];
    const put = (n, x, y, d) => {
      let o = { kind: 'other', label: n.replace(/\d$/, (m) => (/^(GND|RST)/.test(n) ? '' : m)) };
      if (/^D\d+$/.test(n)) { const num = +n.slice(1); o = { num, kind: 'io', label: (pwm.includes(num) ? '~' : '') + num, pwm: pwm.includes(num) }; }
      else if (/^A\d$/.test(n)) { o = { num: 14 + +n[1], kind: 'io', adc: true, label: n }; }
      else if (n === '5V') o.kind = '5v'; else if (n === '3V3') o.kind = '3v3'; else if (n === 'VIN') o.kind = 'vin'; else if (/^GND/.test(n)) { o.kind = 'gnd'; o.label = 'GND'; }
      pins.push(mk(n, x, y, d, o));
    };
    top.forEach((n, i) => put(n, 20 + i * 15.2, 12, 'u')); bot.forEach((n, i) => put(n, 20 + i * 15.2, H - 12, 'd'));
    const art = (p, st) => {
      const l = (st && st.led) || 0;
      return `
<rect x="0" y="0" width="${W}" height="${H}" rx="6" fill="#0f6f9c" stroke="#0a4b6b" stroke-width="2"/>
<rect x="-12" y="30" width="34" height="44" rx="2" fill="url(#metal)" stroke="#7d8488"/><rect x="-12" y="35" width="28" height="34" fill="#aeb6ba" stroke="#6d7578" stroke-width=".5"/>
<rect x="104" y="34" width="38" height="38" rx="2" fill="#17191b" stroke="#000"/><text x="123" y="56" font-size="5.5" fill="#d8dcde" text-anchor="middle" font-family="Arial">ATMEGA</text><text x="123" y="63" font-size="5.5" fill="#d8dcde" text-anchor="middle" font-family="Arial">328P</text>
<rect x="150" y="38" width="22" height="14" rx="1" fill="#1a1c1e"/><circle cx="188" cy="46" r="7" fill="#3b3f42" stroke="#111"/><circle cx="188" cy="46" r="4.5" fill="#d33"/>
${led(86, 46, l, '#ffa31a', 2.6)}${led(86, 60, 1, '#31e05b', 2.2)}
<text x="196" y="72" font-size="16" font-weight="900" fill="#e8fafa" font-family="Arial Black,Arial">NANO</text><text x="40" y="76" font-size="7.5" font-weight="700" fill="#e8fafa" font-family="Arial" letter-spacing="1.5">ARDUINO</text>
${headers(pins, (q) => labelSvg(q))}`;
    };
    return { id: 'nano', name: 'Arduino Nano', short: 'Nano', cpu: 'AVR', vcc: 5, adcBits: 10, adcRef: 5, pwmMax: 255, w: W, h: H, pins,
      ties: [], i2c: { sda: 'A4', scl: 'A5' }, ledPin: 13, ledColor: '#ffa31a', wifi: false,
      consts: { A0: 14, A1: 15, A2: 16, A3: 17, A4: 18, A5: 19, A6: 20, A7: 21, LED_BUILTIN: 13, SDA: 18, SCL: 19, SS: 10, MOSI: 11, MISO: 12, SCK: 13 },
      pwmPins: pwm, art, mem: { flash: 30720, ram: 2048 } };
  }

  /* ---------- Arduino Mega 2560 ---------- */
  function buildMega() {
    const W = 600, H = 260, pins = [];
    const pwm = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 44, 45, 46];
    const top = ['SCL', 'SDA', 'AREF', 'GND1', '13', '12', '11', '10', '9', '8', null, '7', '6', '5', '4', '3', '2', '1', '0', null, '14', '15', '16', '17', '18', '19', '20', '21'];
    let x = 66;
    top.forEach((n) => {
      if (n === null) { x += 10; return; }
      if (/^\d+$/.test(n)) { const num = +n; pins.push(mk('D' + n, x, 16, 'u', { num, label: (pwm.includes(num) ? '~' : '') + n, pwm: pwm.includes(num) })); }
      else pins.push(mk(n, x, 16, 'u', { kind: n.startsWith('GND') ? 'gnd' : 'other', label: n.replace(/\d$/, '') }));
      x += 14;
    });
    const bottom = ['NC', 'IOREF', 'RESET', '3V3', '5V', 'GND2', 'GND3', 'VIN', null];
    for (let i = 0; i < 16; i++) bottom.push('A' + i);
    x = 98;
    bottom.forEach((n) => {
      if (n === null) { x += 12; return; }
      const o = { kind: 'other', label: n };
      if (/^A\d+$/.test(n)) { o.kind = 'io'; o.num = 54 + +n.slice(1); o.adc = true; }
      else if (n === '5V') o.kind = '5v';
      else if (n === '3V3') o.kind = '3v3';
      else if (n === 'VIN') o.kind = 'vin';
      else if (n.startsWith('GND')) { o.kind = 'gnd'; o.label = 'GND'; }
      pins.push(mk(n, x, H - 16, 'd', o));
      x += 14;
    });
    for (let i = 0; i < 16; i++) {
      const a = 22 + i * 2, b = 23 + i * 2;
      pins.push(mk('D' + a, W - 36, 44 + i * 13.5, 'r', { num: a, label: String(a) }));
      pins.push(mk('D' + b, W - 14, 44 + i * 13.5, 'r', { num: b, label: String(b) }));
    }
    // fix numbering of pwm for 44..46
    pins.forEach((p) => { if (p.num && pwm.includes(p.num)) { p.pwm = true; } });
    const art = (p, st) => {
      const l = (st && st.led) || 0;
      const sideLabel = (q) => (q.d === 'r' ? `<text x="${q.x - 9}" y="${q.y + 2.8}" text-anchor="end" font-size="6.6" font-family="Arial" font-weight="600" fill="#f1f6f6">${esc(q.label)}</text>` : labelSvg(q));
      return `
<rect x="0" y="0" width="${W}" height="${H}" rx="10" fill="#0f7f8c" stroke="#0a5560" stroke-width="2"/>
<rect x="4" y="4" width="${W - 8}" height="${H - 8}" rx="8" fill="none" stroke="#27a0ad" stroke-width=".8" opacity=".7"/>
<g><rect x="-14" y="30" width="72" height="70" rx="3" fill="url(#metal)" stroke="#7d8488"/><rect x="-14" y="38" width="62" height="54" rx="2" fill="#aeb6ba" stroke="#6d7578" stroke-width=".6"/><rect x="40" y="46" width="14" height="38" fill="#1b1d1f"/></g>
<g><rect x="-10" y="170" width="60" height="62" rx="3" fill="#202326" stroke="#000"/><rect x="-10" y="182" width="38" height="38" rx="2" fill="#0d0e0f"/><circle cx="12" cy="201" r="9" fill="#000" stroke="#333"/></g>
<rect x="220" y="110" width="76" height="76" rx="2" fill="#17191b" stroke="#000"/><rect x="228" y="118" width="60" height="60" rx="1" fill="#222527"/>
${Array.from({ length: 16 }, (_, i) => `<rect x="${222 + i * 4.6}" y="105" width="2.4" height="5" fill="#b9bfc3"/><rect x="${222 + i * 4.6}" y="186" width="2.4" height="5" fill="#b9bfc3"/><rect x="215" y="${112 + i * 4.6}" width="5" height="2.4" fill="#b9bfc3"/><rect x="296" y="${112 + i * 4.6}" width="5" height="2.4" fill="#b9bfc3"/>`).join('')}
<text x="258" y="150" font-size="7" fill="#d8dcde" text-anchor="middle" font-family="Arial">ATMEGA</text><text x="258" y="160" font-size="7" fill="#d8dcde" text-anchor="middle" font-family="Arial">2560-16AU</text>
<circle cx="100" cy="150" r="9" fill="#3b3f42" stroke="#111"/><circle cx="100" cy="150" r="6" fill="#d33"/>
<rect x="108" y="100" width="30" height="14" rx="3" fill="#cfd5d8" stroke="#6d7578"/>
<rect x="150" y="62" width="30" height="14" rx="2" fill="#1a1c1e"/>
${led(116, 56, l, '#ffa31a', 3)}<text x="108" y="52" font-size="6" fill="#fff" font-family="Arial">L</text>
${led(320, 220, 1, '#31e05b', 3)}<text x="312" y="234" font-size="6" fill="#fff" font-family="Arial">ON</text>
<text x="330" y="150" font-size="34" font-weight="900" fill="#e8fafa" font-family="Arial Black,Arial">MEGA</text>
<text x="334" y="124" font-size="12" font-weight="700" fill="#e8fafa" font-family="Arial" letter-spacing="2">ARDUINO</text>
<text x="334" y="170" font-size="9" fill="#d3eded" font-family="Arial">2560</text>
${headers(pins, sideLabel)}`;
    };
    return { id: 'mega', name: 'Arduino Mega 2560', short: 'Mega', cpu: 'AVR', vcc: 5, adcBits: 10, adcRef: 5, pwmMax: 255, w: W, h: H, pins,
      ties: [['SCL', 'D21'], ['SDA', 'D20']], i2c: { sda: 'D20', scl: 'D21' }, ledPin: 13, ledColor: '#ffa31a', wifi: false,
      consts: Object.assign({ LED_BUILTIN: 13, SDA: 20, SCL: 21 }, Object.fromEntries(Array.from({ length: 16 }, (_, i) => ['A' + i, 54 + i]))),
      pwmPins: pwm, art, mem: { flash: 253952, ram: 8192 } };
  }

  /* ---------- ESP32 DevKit (30 pin) ---------- */
  function buildEsp32() {
    const W = 400, H = 156, pins = [];
    const adc2 = [0, 2, 4, 12, 13, 14, 15, 25, 26, 27];
    const inOnly = [34, 35, 36, 39];
    const topRow = ['VIN', 'GND1', 'D13', 'D12', 'D14', 'D27', 'D26', 'D25', 'D33', 'D32', 'D35', 'D34', 'VN', 'VP', 'EN'];
    const botRow = ['3V3', 'GND2', 'D15', 'D2', 'D4', 'D16', 'D17', 'D5', 'D18', 'D19', 'D21', 'RX0', 'TX0', 'D22', 'D23'];
    const special = { VN: 39, VP: 36, RX0: 3, TX0: 1 };
    function add(names, y, d) {
      names.forEach((n, i) => {
        const x = 52 + i * 22.5;
        const o = { kind: 'other', label: n };
        if (/^D\d+$/.test(n)) { o.kind = 'io'; o.num = +n.slice(1); o.label = 'G' + n.slice(1); }
        else if (special[n] !== undefined) { o.kind = 'io'; o.num = special[n]; o.label = n === 'VP' ? 'VP(36)' : n === 'VN' ? 'VN(39)' : n; }
        else if (n.startsWith('GND')) { o.kind = 'gnd'; o.label = 'GND'; }
        else if (n === 'VIN') o.kind = 'vin';
        else if (n === '3V3') o.kind = '3v3';
        else if (n === 'EN') o.kind = 'rst';
        if (o.num !== undefined) { o.adc = [32, 33, 34, 35, 36, 39].includes(o.num) || adc2.includes(o.num); o.adc2 = adc2.includes(o.num); o.inputOnly = inOnly.includes(o.num); o.pwm = !o.inputOnly; }
        pins.push(mk(n, x, y, d, o));
      });
    }
    add(topRow, 14, 'u'); add(botRow, H - 14, 'd');
    const art = (p, st) => {
      const l = (st && st.led) || 0;
      return `
<rect x="0" y="0" width="${W}" height="${H}" rx="6" fill="#16181b" stroke="#000" stroke-width="2"/>
<rect x="3" y="3" width="${W - 6}" height="${H - 6}" rx="5" fill="none" stroke="#2a2e33" stroke-width="1"/>
<g><rect x="-12" y="52" width="40" height="46" rx="3" fill="url(#metal)" stroke="#6d7578"/><rect x="-12" y="60" width="32" height="30" fill="#2a2d30"/></g>
<rect x="38" y="64" width="22" height="22" rx="2" fill="#0c0d0f" stroke="#33373b"/><text x="49" y="78" font-size="5" fill="#8d949a" text-anchor="middle" font-family="Arial">CP2102</text>
<rect x="66" y="40" width="22" height="14" rx="2" fill="#cfd5d8" stroke="#6d7578"/><rect x="66" y="102" width="22" height="14" rx="2" fill="#cfd5d8" stroke="#6d7578"/>
<text x="77" y="36" font-size="6" fill="#aab2b8" text-anchor="middle" font-family="Arial">EN</text><text x="77" y="128" font-size="6" fill="#aab2b8" text-anchor="middle" font-family="Arial">BOOT</text>
<rect x="150" y="34" width="150" height="88" rx="2" fill="url(#metal)" stroke="#8d9296"/>
<rect x="156" y="40" width="138" height="76" rx="1" fill="#c9cfd2" opacity=".55"/>
<text x="225" y="74" font-size="10.5" font-weight="700" fill="#2d3236" text-anchor="middle" font-family="Arial">ESP-WROOM-32</text>
<text x="225" y="88" font-size="6.5" fill="#4a5258" text-anchor="middle" font-family="Arial">Espressif · 2.4GHz Wi-Fi + BT</text>
<g fill="none" stroke="#d6b04a" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M300 78 H316 V44 H328 V112 H340 V44 H352 V112 H364 V44 H376 V78 H388"/></g>
<rect x="300" y="34" width="96" height="88" fill="none" stroke="#2a2e33" stroke-dasharray="3 3"/>
${led(112, 78, l, '#4aa8ff', 3)}<text x="104" y="68" font-size="5.5" fill="#aab2b8" font-family="Arial">LED2</text>
${led(112, 94, 1, '#ff3b3b', 2.4)}
${headers(pins, (q) => labelSvg(q, '#e7ecef'))}`;
    };
    return { id: 'esp32', name: 'ESP32 DevKit V1', short: 'ESP32', cpu: 'ESP32', vcc: 3.3, adcBits: 12, adcRef: 3.3, pwmMax: 255, w: W, h: H, pins,
      ties: [], i2c: { sda: 'D21', scl: 'D22' }, ledPin: 2, ledColor: '#4aa8ff', wifi: true, adc2, inputOnly: inOnly,
      consts: { LED_BUILTIN: 2, SDA: 21, SCL: 22, TX: 1, RX: 3, A0: 36, A3: 39, A4: 32, A5: 33, A6: 34, A7: 35, A10: 4, A11: 0, A12: 2, A13: 15, A14: 13, A15: 12, A16: 14, A17: 27, A18: 25, A19: 26, T0: 4, T2: 2, T3: 15, T4: 13, T5: 12, T6: 14, T7: 27, T8: 33, T9: 32 },
      art, mem: { flash: 1310720, ram: 327680 } };
  }

  /* ---------- NodeMCU ESP8266 (ESP-12E) ---------- */
  function buildEsp8266() {
    const W = 400, H = 156, pins = [];
    const gp = { D0: 16, D1: 5, D2: 4, D3: 0, D4: 2, D5: 14, D6: 12, D7: 13, D8: 15, RX: 3, TX: 1, A0: 17 };
    const topRow = ['VIN', 'GND1', 'RST', 'EN', '3V3a', 'GND2', 'CLK', 'SD0', 'CMD', 'SD1', 'SD2', 'SD3', 'RSV1', 'RSV2', 'A0'];
    const botRow = ['3V3b', 'GND3', 'TX', 'RX', 'D8', 'D7', 'D6', 'D5', 'GND4', '3V3c', 'D4', 'D3', 'D2', 'D1', 'D0'];
    function add(names, y, d) {
      names.forEach((n, i) => {
        const x = 52 + i * 22.5;
        const o = { kind: 'other', label: n.replace(/[a-c]$/, '').replace(/\d$/, (m) => (n.startsWith('GND') || n.startsWith('RSV') ? (n.startsWith('RSV') ? m : '') : m)) };
        if (n.startsWith('GND')) { o.kind = 'gnd'; o.label = 'GND'; }
        else if (n.startsWith('3V3')) { o.kind = '3v3'; o.label = '3V3'; }
        else if (n === 'VIN') o.kind = 'vin';
        else if (n === 'RST' || n === 'EN') o.kind = 'rst';
        else if (gp[n] !== undefined) {
          o.kind = 'io'; o.num = gp[n]; o.pwm = n !== 'A0'; o.adc = n === 'A0';
          o.label = n === 'A0' ? 'A0' : n + '/' + gp[n];
          if (n === 'RX' || n === 'TX') o.label = n;
        } else if (/^(SD|CMD|CLK)/.test(n)) { o.kind = 'flash'; o.label = n; }
        pins.push(mk(n, x, y, d, o));
      });
    }
    add(topRow, 14, 'u'); add(botRow, H - 14, 'd');
    const art = (p, st) => {
      const l = (st && st.led) || 0;
      return `
<rect x="0" y="0" width="${W}" height="${H}" rx="6" fill="#1d2430" stroke="#0a0d12" stroke-width="2"/>
<rect x="3" y="3" width="${W - 6}" height="${H - 6}" rx="5" fill="none" stroke="#3a4455" stroke-width="1"/>
<g><rect x="-12" y="52" width="40" height="46" rx="3" fill="url(#metal)" stroke="#6d7578"/><rect x="-12" y="60" width="32" height="30" fill="#2a2d30"/></g>
<rect x="38" y="64" width="24" height="22" rx="2" fill="#0c0d0f" stroke="#33373b"/><text x="50" y="78" font-size="5" fill="#8d949a" text-anchor="middle" font-family="Arial">CH340</text>
<rect x="66" y="38" width="22" height="14" rx="2" fill="#cfd5d8" stroke="#6d7578"/><rect x="66" y="104" width="22" height="14" rx="2" fill="#cfd5d8" stroke="#6d7578"/>
<text x="77" y="34" font-size="6" fill="#aab2b8" text-anchor="middle" font-family="Arial">RST</text><text x="77" y="130" font-size="6" fill="#aab2b8" text-anchor="middle" font-family="Arial">FLASH</text>
<rect x="190" y="32" width="150" height="92" rx="2" fill="#16191d" stroke="#000"/>
<rect x="194" y="36" width="82" height="84" rx="1" fill="url(#metal)" stroke="#8d9296"/>
<text x="235" y="76" font-size="9" font-weight="700" fill="#2d3236" text-anchor="middle" font-family="Arial">ESP-12E</text>
<text x="235" y="88" font-size="6" fill="#4a5258" text-anchor="middle" font-family="Arial">ESP8266MOD</text>
<g fill="none" stroke="#d6b04a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M280 44 H296 V110 H304 V44 H312 V110 H320 V44 H328 V80"/></g>
${led(112, 78, l, '#4aa8ff', 3)}<text x="100" y="68" font-size="5.5" fill="#aab2b8" font-family="Arial">LED(D4)</text>
<text x="100" y="140" font-size="8" font-weight="700" fill="#cfd8e6" font-family="Arial" letter-spacing="1">NodeMCU v3 · ESP8266</text>
${headers(pins, (q) => labelSvg(q, '#dfe7f2'))}`;
    };
    return { id: 'esp8266', name: 'NodeMCU ESP8266', short: 'ESP8266', cpu: 'ESP8266', vcc: 3.3, adcBits: 10, adcRef: 3.3, pwmMax: 1023, w: W, h: H, pins,
      ties: [], i2c: { sda: 'D2', scl: 'D1' }, ledPin: 2, ledColor: '#4aa8ff', ledActiveLow: true, wifi: true, inputOnly: [], adc2: [],
      consts: { LED_BUILTIN: 2, A0: 17, D0: 16, D1: 5, D2: 4, D3: 0, D4: 2, D5: 14, D6: 12, D7: 13, D8: 15, SDA: 4, SCL: 5, RX: 3, TX: 1 },
      art, mem: { flash: 1044464, ram: 81920 } };
  }

  WL.BOARDS = { uno: buildUno(), nano: buildNano(), mega: buildMega(), esp32: buildEsp32(), esp8266: buildEsp8266() };
  Object.values(WL.BOARDS).forEach((b) => {
    b.pinByName = {}; b.pinByNum = {};
    b.pins.forEach((p) => { b.pinByName[p.n] = p; if (p.num !== undefined && b.pinByNum[p.num] === undefined) b.pinByNum[p.num] = p; });
    b.isBoard = true;
  });
})();
