/* WireLab – advanced sensor libraries: BME680 / BME280, ADS1115 / ADS1015, SoftwareSerial + hardware UART ports, RS-485 Modbus (NPK soil sensor) */
(function () {
  const WL = (globalThis.WL = globalThis.WL || {});

  // shared waveform generators used by the dynamic (time-varying) parts
  const g = (x, c, w) => Math.exp(-((x - c) * (x - c)) / (2 * w * w));
  WL.signals = {
    ecg(t, bpm) {                       // t in ms → roughly -0.25 … 1.0
      const T = 60000 / (bpm || 72), x = (t % T) / T;
      return 0.12 * g(x, 0.18, 0.025) - 0.15 * g(x, 0.355, 0.008) + 1.0 * g(x, 0.385, 0.011) - 0.25 * g(x, 0.415, 0.011) + 0.3 * g(x, 0.65, 0.045);
    },
    ppg(t, bpm) {                       // photoplethysmogram: systolic peak + dicrotic notch → 0 … 1
      const T = 60000 / (bpm || 72), x = (t % T) / T;
      return Math.min(1, g(x, 0.16, 0.055) + 0.35 * g(x, 0.42, 0.07));
    },
  };
  WL.crc16 = (bytes) => { let c = 0xFFFF; for (const b of bytes) { c ^= b & 255; for (let i = 0; i < 8; i++) c = c & 1 ? (c >> 1) ^ 0xA001 : c >> 1; } return c; };

  WL.makeLibs3 = function (R, rt, U) {
    const sim = R.sim, L = {}, warnOnce = U.warnOnce;

    /* ---- BME680 / BME280 ---- */
    const bmeFind = (types, addr, name, tag) => {
      const p = sim.i2cPart(types, addr);
      if (!p) warnOnce(tag + addr, `${name} not found at I2C address 0x${(addr >>> 0).toString(16).toUpperCase()} – check VCC/GND, SDA/SCL wiring and the address (0x76 / 0x77) in the inspector.`);
      return p;
    };
    const alt = (hPa, sea) => 44330 * (1 - Math.pow(hPa / (sea || 1013.25), 0.1903));
    L.Adafruit_BME680 = class {
      constructor() { this.p = null; this.temperature = 0; this.pressure = 0; this.humidity = 0; this.gas_resistance = 0; this.addr = 0x77; }
      begin(addr) { this.addr = typeof addr === 'number' && addr > 0 && addr < 128 ? addr : 0x77; this.p = bmeFind(['bme680'], this.addr, 'BME680', 'bme680'); return !!this.p; }
      setTemperatureOversampling() {} setHumidityOversampling() {} setPressureOversampling() {} setIIRFilterSize() {} setGasHeater() {}
      _read() {
        const p = sim.i2cPart(['bme680'], this.addr); if (!p) return false;
        this.temperature = +p.props.temp; this.humidity = +p.props.hum; this.pressure = +p.props.pres * 100; this.gas_resistance = +p.props.gas * 1000; return true;
      }
      *performReading() { if (!this.p) { warnOnce('bme680nb', 'BME680: performReading() called but begin() did not find the sensor.'); return false; } yield* R.delayGen(120); return this._read(); }
      beginReading() { return Date.now(); } endReading() { return this._read(); }
      readTemperature() { this._read(); return this.temperature; } readPressure() { this._read(); return this.pressure; }
      readHumidity() { this._read(); return this.humidity; } readGas() { this._read(); return this.gas_resistance; }
      readAltitude(sea) { this._read(); return alt(this.pressure / 100, sea); }
    };
    Object.assign(L, { BME680_OS_NONE: 0, BME680_OS_1X: 1, BME680_OS_2X: 2, BME680_OS_4X: 3, BME680_OS_8X: 4, BME680_OS_16X: 5, BME680_FILTER_SIZE_0: 0, BME680_FILTER_SIZE_1: 1, BME680_FILTER_SIZE_3: 2, BME680_FILTER_SIZE_7: 4, BME680_FILTER_SIZE_15: 8 });
    L.Adafruit_BME280 = class {
      constructor() { this.addr = 0x77; }
      begin(addr) { this.addr = typeof addr === 'number' && addr > 0 && addr < 128 ? addr : 0x77; this.p = bmeFind(['bme280'], this.addr, 'BME280', 'bme280'); return !!this.p; }
      _p() { return sim.i2cPart(['bme280'], this.addr); }
      readTemperature() { const p = this._p(); return p ? +p.props.temp : NaN; }
      readHumidity() { const p = this._p(); return p ? +p.props.hum : NaN; }
      readPressure() { const p = this._p(); return p ? +p.props.pres * 100 : NaN; }
      readAltitude(sea) { const p = this._p(); return p ? alt(+p.props.pres, sea) : NaN; }
      seaLevelForAltitude(a, hPa) { return hPa / Math.pow(1 - a / 44330, 5.255); }
      sensorID() { return this._p() ? 0x60 : 0xFF; } setSampling() {} takeForcedMeasurement() { return true; }
    };
    Object.assign(L, { MODE_NORMAL: 3, MODE_FORCED: 1, MODE_SLEEP: 0, SAMPLING_X1: 1, SAMPLING_X2: 2, SAMPLING_X4: 3, SAMPLING_X8: 4, SAMPLING_X16: 5, SAMPLING_NONE: 0, FILTER_OFF: 0, FILTER_X2: 1, FILTER_X4: 2, FILTER_X8: 3, FILTER_X16: 4, STANDBY_MS_0_5: 0, STANDBY_MS_1000: 5 });

    /* ---- ADS1115 / ADS1015 ---- */
    const GAIN = { 0x0000: 6.144, 0x0200: 4.096, 0x0400: 2.048, 0x0600: 1.024, 0x0800: 0.512, 0x0A00: 0.256 };
    Object.assign(L, { GAIN_TWOTHIRDS: 0x0000, GAIN_ONE: 0x0200, GAIN_TWO: 0x0400, GAIN_FOUR: 0x0600, GAIN_EIGHT: 0x0800, GAIN_SIXTEEN: 0x0A00,
      RATE_ADS1115_8SPS: 0, RATE_ADS1115_128SPS: 0x80, RATE_ADS1115_860SPS: 0xE0 });
    const mkAds = (bits, model) => class {
      constructor(addr) { this.addr = typeof addr === 'number' ? addr : 0x48; this.gain = 0; this.p = null; }
      begin(addr) { if (typeof addr === 'number' && addr > 0 && addr < 128) this.addr = addr; this.p = sim.i2cPart(['ads1115'], this.addr); if (!this.p) warnOnce('ads' + this.addr, `${model} not found at I2C address 0x${this.addr.toString(16).toUpperCase()} – check VDD/GND, SDA/SCL and the ADDR pin (GND=0x48, VDD=0x49, SDA=0x4A, SCL=0x4B).`); return !!this.p; }
      setGain(gn) { this.gain = gn; } getGain() { return this.gain; } setDataRate() {} getDataRate() { return 0x80; }
      _fs() { return GAIN[this.gain] || 6.144; }
      _cnt(v) { const fs = this._fs(), max = (1 << (bits - 1)) - 1; return Math.max(-max - 1, Math.min(max, Math.round((v / fs) * (max + 1)))); }
      _v(pin) { const p = sim.i2cPart(['ads1115'], this.addr); if (!p) return null; return sim.V(p.id + '.' + pin); }
      *readADC_SingleEnded(ch) {
        yield* R.delayGen(bits === 16 ? 9 : 2); const v = this._v('A' + ch), g = sim.i2cPart(['ads1115'], this.addr);
        if (v === null) return 0; return Math.max(0, this._cnt(v - sim.V(g.id + '.GND')));
      }
      *readADC_Differential_0_1() { yield* R.delayGen(9); const a = this._v('A0'), b = this._v('A1'); return a === null ? 0 : this._cnt(a - b); }
      *readADC_Differential_2_3() { yield* R.delayGen(9); const a = this._v('A2'), b = this._v('A3'); return a === null ? 0 : this._cnt(a - b); }
      computeVolts(c) { return (c * this._fs()) / (1 << (bits - 1)); }
      startComparator_SingleEnded() {} readADC_SingleEnded_nb() { return 0; }
    };
    L.Adafruit_ADS1115 = mkAds(16, 'ADS1115'); L.Adafruit_ADS1015 = mkAds(12, 'ADS1015');

    /* ---- UART ports: SoftwareSerial, Serial1/2/3 – talk to RS-485 devices through a MAX485 module ---- */
    class UartPort {
      constructor(rx, tx) { this.rx = rx; this.tx = tx; this.q = []; this.ready = 0; this.txb = []; this.begun = false; }
      begin(baud, cfg, rx, tx) { this.begun = true; if (typeof rx === 'number' && rx >= 0) this.rx = rx; if (typeof tx === 'number' && tx >= 0) this.tx = tx; }
      end() {} listen() { return true; } isListening() { return true; } setTimeout() {} flush() {} overflow() { return false; }
      available() { if (R.t < this.ready || !this.q.length) return 0; return this.rxEnabled() ? this.q.length : 0; }
      read() { return this.available() ? this.q.shift() : -1; } peek() { return this.available() ? this.q[0] : -1; }
      readBytes(buf, n) { let i = 0; while (i < n && this.available()) buf[i++] = this.q.shift(); return i; }
      write(x, n) {
        if (Array.isArray(x) || (x && x.length !== undefined && typeof x !== 'string')) { const len = n === undefined ? x.length : n; for (let i = 0; i < len; i++) this._byte(x[i] & 255); return len; }
        if (typeof x === 'string') { for (const c of x) this._byte(c.charCodeAt(0) & 255); return x.length; }
        this._byte(x & 255); return 1;
      }
      print(x) { return this.write(typeof x === 'number' ? String(x) : U.toStr(x)); } println(x) { return this.write((x === undefined ? '' : U.toStr(x)) + '\r\n'); }
      _byte(b) { this.txb.push(b); this._tryModbus(); }
      /* receiver: RE pin of the MAX485 must be LOW */
      _max() { return this.tx === undefined ? null : sim.partOnPin(['max485'], 'DI', this.tx); }
      rxEnabled() { const m = this._max(); if (!m) return true; const vcc = sim.V(m.id + '.VCC'); return sim.V(m.id + '.RE') < 0.4 * vcc; }
      _tryModbus() {
        const m = this._max(); if (!m || this.txb.length < 8) return;
        const f = this.txb.splice(0, this.txb.length), vcc = sim.V(m.id + '.VCC');
        if (!sim.partPowered(m)) return;
        if (sim.V(m.id + '.DE') < 0.6 * vcc) { warnOnce('485de', 'MAX485: DE is LOW – the RS-485 driver is disabled, so nothing was sent to the sensor. Set DE (and RE) HIGH before writing, then LOW before reading.'); return; }
        const an = sim.node(m.id + '.A'), bn = sim.node(m.id + '.B'); if (an === 0 || an === bn) return;
        const probe = sim.parts.find((q) => q.type === 'npk' && sim.node(q.id + '.A') === an && sim.node(q.id + '.B') === bn);
        if (!probe) { warnOnce('485nobus', 'RS-485: no device answers – connect the sensor\'s A and B wires to the MAX485 A and B terminals (A→A, B→B).'); return; }
        if (sim.V(probe.id + '.VCC') - sim.V(probe.id + '.GND') < 9) { warnOnce('485pwr', 'NPK sensor is not powered – it needs 9–24 V on its brown wire (use a DC supply, share GND with the board).'); return; }
        if (f[0] !== (+probe.props.slave || 1) || f[1] !== 3) return;
        const crc = WL.crc16(f.slice(0, 6)); if ((f[6] | (f[7] << 8)) !== crc) { warnOnce('485crc', 'RS-485: request CRC is wrong – the sensor ignored the frame.'); return; }
        const start = (f[2] << 8) | f[3], cnt = (f[4] << 8) | f[5], regs = { 0x1E: +probe.props.n, 0x1F: +probe.props.p, 0x20: +probe.props.k };
        if (cnt < 1 || cnt > 3 || !(start in regs) || start + cnt - 1 > 0x20) return;
        const out = [f[0], 3, cnt * 2]; for (let i = 0; i < cnt; i++) { const v = Math.max(0, Math.min(65535, Math.round(regs[start + i]))); out.push(v >> 8, v & 255); }
        const c = WL.crc16(out); out.push(c & 255, c >> 8);
        const rx = sim.partOnPin(['max485'], 'RO', this.rx);
        if (!rx) { warnOnce('485ro', `RS-485: MAX485 RO is not connected to the board's RX pin (${this.rx}) – the reply cannot reach the program.`); return; }
        this.q.push(...out); this.ready = R.t + 40;
      }
    }
    L.SoftwareSerial = class extends UartPort { constructor(rx, tx) { super(rx, tx); } };
    const B = R.board;
    const ports = B.id === 'esp32' ? { Serial1: [9, 10], Serial2: [16, 17] } : B.id === 'mega' ? { Serial1: [19, 18], Serial2: [17, 16], Serial3: [15, 14] } : {};
    for (const [k, [rx, tx]] of Object.entries(ports)) L[k] = new UartPort(rx, tx);
    L.SERIAL_8N1 = 0x800001c; L.SERIAL_8E1 = 0x800001e; L.SERIAL_8N2 = 0x800003c;
    return L;
  };
})();
