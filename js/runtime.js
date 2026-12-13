/* WireLab – Arduino runtime: executes the compiled sketch against the Sim + virtual network */
(function () {
  const WL = (globalThis.WL = globalThis.WL || {});
  const net = () => WL.net;

  /* ---------- helpers exposed to sketches ---------- */
  function fixed(v, d) { return Number.isFinite(v) ? v.toFixed(d) : v !== v ? 'nan' : v > 0 ? 'inf' : '-inf'; }
  function cformat(fmt, args) {
    let k = 0;
    return String(fmt).replace(/%([-+ 0#]*)(\d+)?(?:\.(\d+))?(l{0,2}|h{0,2}|z)([diuxXofFeEgGcsp%])/g, (m, flags, w, prec, len, c) => {
      if (c === '%') return '%';
      let v = args[k++], s;
      if (v && v.__f !== undefined) v = v.__f;
      switch (c) {
        case 'd': case 'i': s = String(Math.trunc(+v || 0)); break;
        case 'u': s = String(Math.trunc(+v || 0) >>> 0); break;
        case 'x': s = (Math.trunc(+v || 0) >>> 0).toString(16); break;
        case 'X': s = (Math.trunc(+v || 0) >>> 0).toString(16).toUpperCase(); break;
        case 'o': s = (Math.trunc(+v || 0) >>> 0).toString(8); break;
        case 'c': s = typeof v === 'number' ? String.fromCharCode(v) : String(v); break;
        case 's': s = Array.isArray(v) ? v.join('') : String(v); if (prec !== undefined) s = s.slice(0, +prec); break;
        case 'p': s = '0x3ffb0000'; break;
        case 'e': case 'E': s = (+v).toExponential(prec === undefined ? 6 : +prec); break;
        case 'g': case 'G': s = String(+(+v).toPrecision(prec === undefined ? 6 : +prec || 1)); break;
        default: s = fixed(+v, prec === undefined ? 6 : +prec);
      }
      if (flags.includes('+') && /^\d/.test(s) && 'dif'.includes(c)) s = '+' + s;
      if (w) {
        const wd = +w;
        if (flags.includes('-')) s = s.padEnd(wd);
        else if (flags.includes('0') && c !== 's') { const neg = s[0] === '-' || s[0] === '+'; s = (neg ? s[0] : '') + s.slice(neg ? 1 : 0).padStart(wd - (neg ? 1 : 0), '0'); }
        else s = s.padStart(wd);
      }
      return s;
    });
  }
  function toStr(x, d) {
    if (x && x.__f !== undefined) return fixed(x.__f, d === undefined ? 2 : d);
    if (typeof x === 'number') {
      if (Number.isInteger(x)) { if (d === 2 || d === 8 || d === 16) return x.toString(d).toUpperCase(); return String(x); }
      return fixed(x, d === undefined || [2, 8, 16].includes(d) ? 2 : d);
    }
    if (typeof x === 'boolean') return x ? '1' : '0';
    if (Array.isArray(x)) return x.map((c) => (typeof c === 'number' ? String.fromCharCode(c) : c)).join('');
    if (x === null || x === undefined) return '';
    return String(x);
  }
  class IPAddr { constructor(s) { this.s = s; } toString() { return this.s; } }

  function installStringProto() {
    const P = String.prototype, def = (n, f) => { if (!P[n]) Object.defineProperty(P, n, { value: f, writable: true, configurable: true }); };
    def('toInt', function () { const v = parseInt(this, 10); return Number.isNaN(v) ? 0 : v; });
    def('toFloat', function () { const v = parseFloat(this); return Number.isNaN(v) ? 0 : v; });
    def('equals', function (o) { return String(this) === String(o); });
    def('equalsIgnoreCase', function (o) { return String(this).toLowerCase() === String(o).toLowerCase(); });
    def('concat', function (o) { return String(this) + toStr(o); });
    def('c_str', function () { return String(this); });
    def('isEmpty', function () { return this.length === 0; });
    def('toDouble', function () { return parseFloat(this) || 0; });
  }
  installStringProto();

  class RestartSignal { constructor(r) { this.reason = r || 'restart'; } }
  class SleepSignal { }

  /* ==================================================================== */
  class Runtime {
    constructor(sim, io) {
      this.sim = sim; this.io = io; this.board = sim.boardDef;
      this.state = 'stopped'; this.speed = 1; this.bps = new Set();
      this.stepMode = false; this.line = 0; this.t = 0; this.target = 0; this.locals = null;
      this.rx = []; this.baud = 0; this.timerSeq = 1;
    }
    log(m) { this.io.log && this.io.log(m); }

    /* ---- program lifecycle ---- */
    load(compiled) {
      this.compiled = compiled; this.sim.resetPower(true); this.sim.clock = () => this.t;
      net().start();
      this.t = 0; this.target = 0; this.rx = []; this.baud = 0; this.isr = {}; this.isrPrev = {}; this.pendingIsr = [];
      this.pwmRes = {}; this.ledc = {}; this.analogRange = this.board.pwmMax; this.stepMode = false;
      this.bootWifi = null;
      const rt = this.makeScope();
      this.rt = rt;
      const prog = compiled.fn(rt);
      this.prog = prog;
      this.gen = this.main(prog);
      this.state = 'running'; this.io.state('running');
    }
    *main(prog) {
      if (prog.setup) { yield* prog.setup(); }
      for (;;) {
        yield* prog.loop();
        this.t += 0.02; // a loop pass is never free
        yield 0.25;
      }
    }
    stop() {
      if (this.state === 'stopped') return;
      this.state = 'stopped'; this.gen = null; net().stop(); this.sim.resetPower(false);
      this.io.state('stopped');
    }
    pause() { if (this.state === 'running') this.stepMode = true; }
    resume(step) {
      if (this.state !== 'paused') return;
      this.stepMode = !!step; this.state = 'running'; this.io.state('running'); this.io.line(0);
    }
    fault(e) {
      if (e instanceof RestartSignal) { this.io.log('--- ' + e.reason + ' ---'); this.io.serialWrite('\n(restarting…)\n'); this.restart(); return; }
      if (e instanceof SleepSignal) { this.io.serialWrite('\n(entered deep sleep – simulation halted)\n'); this.io.log('Device entered deep sleep.'); this.stop(); return; }
      let msg = e && e.message ? e.message : String(e);
      const m = /(\w+) is not defined/.exec(msg);
      if (m) msg = `'${m[1]}' was not declared in this scope`;
      else if (/is not a function/.test(msg)) msg = msg.replace(/^.*?(\w[\w.]*) is not a function.*$/, "call to '$1' – no such function or method");
      this.io.error(`Runtime error near line ${this.line || '?'}: ${msg}`, this.line);
      this.state = 'faulted'; this.io.state('faulted'); this.gen = null;
    }
    restart() {
      const c = this.compiled, io = this.io;
      this.sim.resetPower(true); net().reset(); net().start();
      this.t = 0; this.rx = []; this.isr = {}; this.pendingIsr = []; this.isrPrev = {};
      this.rt = this.makeScope(); this.prog = c.fn(this.rt); this.gen = this.main(this.prog); this.state = 'running';
    }

    /* ---- scheduling ---- */
    tick(dt) {
      if (this.state !== 'running') return;
      this.target += dt * this.speed;
      net().tick(this.t > this.target ? this.t : this.target);
      this.pollIsr();
      const t0 = performance.now();
      let guard = 0;
      while (this.state === 'running' && this.t <= this.target) {
        let r;
        try { r = this.gen.next(); } catch (e) { this.fault(e); return; }
        if (r.done) { this.state = 'stopped'; this.io.state('stopped'); return; }
        if (r.value === 0) this.t += 12; // budget yield = pretend some CPU time passed
        if (this.state === 'paused') return;
        if (((++guard) & 63) === 0 && performance.now() - t0 > 12) { break; }
      }
      if (this.t > this.target + 1000) this.target = this.t - 1000; // don't build up unbounded debt
      if (this.state === 'running' && this.t < this.target - 500) this.target = this.t + 500; // can't keep up – drop time
    }
    *delayGen(ms) { ms = +ms || 0; this.t += Math.max(ms, 0); if (this.t > this.target) yield { delay: ms }; else yield 0.5; }
    pollIsr() {
      for (const [pin, h] of Object.entries(this.isr)) {
        const lvl = this.sim.readDigital(+pin), prev = this.isrPrev[pin] === undefined ? lvl : this.isrPrev[pin];
        this.isrPrev[pin] = lvl;
        if (lvl === prev) continue;
        const rising = lvl > prev;
        if (h.mode === 1 || (h.mode === 3 && rising) || (h.mode === 2 && !rising) || h.mode === 4 /*CHANGE alt*/) this.runSync(h.fn);
      }
    }
    runSync(fn) {
      try { const g = fn(); if (g && g.next) { let n = 0, r; while (!(r = g.next()).done && n++ < 20000); } } catch (e) { this.fault(e); }
    }

    /* ---- debugger ---- */
    dbg() {
      const self = this;
      return {
        chk(n) { self.line = n; return self.stepMode || self.bps.has(n); },
        *brk(n, loc) {
          self.state = 'paused'; self.stepMode = false; self.locals = loc;
          self.io.state('paused'); self.io.line(n);
          yield { brk: n };
        },
      };
    }
    globalsSnapshot() {
      try { return this.prog && this.prog.vars ? this.prog.vars() : {}; } catch (e) { return {}; }
    }

    /* ---- the scope the sketch runs in ---- */
    makeScope() {
      const self = this, sim = this.sim, B = this.board, io = this.io;
      const I = WL.PIN;
      const warnOnce = (k, m) => { if (!self._w) self._w = new Set(); if (self._w.has(k)) return; self._w.add(k); io.log('⚠ ' + m); };
      const rt = {
        __d: this.dbg(), __v: (f) => { try { return f(); } catch (e) { return undefined; } },
        __int: (v) => { if (typeof v === 'string') return v.length === 1 && !/\d/.test(v) ? v.charCodeAt(0) : parseInt(v, 10) || 0; if (v && v.__f !== undefined) v = v.__f; const n = Math.trunc(+v); return Number.isFinite(n) ? n : 0; },
        __u8: (v) => (rt.__int(v) & 255), __i8: (v) => (rt.__int(v) << 24) >> 24, __u16: (v) => (rt.__int(v) & 65535), __u32: (v) => rt.__int(v) >>> 0,
        __flt: (v) => (typeof v === 'string' ? parseFloat(v) || 0 : +v), __bool: (v) => !!v,
        __chr: (v) => (typeof v === 'number' ? String.fromCharCode(v & 255) : v), __cstr: (v) => toStr(v),
        __F: (v) => ({ __f: +v }),
        __arr: (...d) => { const mk = (i) => (i === d.length - 1 ? new Array(d[i]).fill(0) : Array.from({ length: d[i] }, () => mk(i + 1))); return mk(0); },
        __printf: (fmt, ...a) => cformat(fmt, a),
        __strcpy: (a, b) => toStr(b), __strcat: (a, b) => toStr(a) + toStr(b),
        __dtostrf: (v, w, p) => fixed(+v, +p).padStart(+w),
        HIGH: 1, LOW: 0, INPUT: 0, OUTPUT: 1, INPUT_PULLUP: 2, INPUT_PULLDOWN: 3, LED_BUILTIN: B.ledPin, true: true, false: false,
        PI: Math.PI, HALF_PI: Math.PI / 2, TWO_PI: Math.PI * 2, DEG_TO_RAD: Math.PI / 180, RAD_TO_DEG: 180 / Math.PI, EULER: Math.E,
        DEC: 10, HEX: 16, OCT: 8, BIN: 2, RISING: 3, FALLING: 2, CHANGE: 1, LSBFIRST: 0, MSBFIRST: 1,
        WL_IDLE_STATUS: 0, WL_NO_SSID_AVAIL: 1, WL_SCAN_COMPLETED: 2, WL_CONNECTED: 3, WL_CONNECT_FAILED: 4, WL_CONNECTION_LOST: 5, WL_DISCONNECTED: 6,
        WIFI_STA: 1, WIFI_AP: 2, WIFI_AP_STA: 3, WIFI_OFF: 0, DHT11: 11, DHT22: 22, DHT21: 21, AM2302: 22,
        String: (v, d) => toStr(v, d),
        // math
        abs: Math.abs, min: (a, b) => Math.min(a, b), max: (a, b) => Math.max(a, b), sq: (x) => x * x, sqrt: Math.sqrt, pow: Math.pow,
        sin: Math.sin, cos: Math.cos, tan: Math.tan, atan2: Math.atan2, atan: Math.atan, asin: Math.asin, acos: Math.acos, log: Math.log, log10: Math.log10, exp: Math.exp,
        floor: Math.floor, ceil: Math.ceil, round: (x) => Math.sign(x) * Math.round(Math.abs(x)), fabs: Math.abs, fmod: (a, b) => a % b, hypot: Math.hypot, isnan: (x) => Number.isNaN(x), isinf: (x) => x === Infinity || x === -Infinity,
        constrain: (x, a, b) => (x < a ? a : x > b ? b : x),
        radians: (d) => d * Math.PI / 180, degrees: (r) => r * 180 / Math.PI,
        map: (x, a, b, c, d) => { x = Math.trunc(x); a = Math.trunc(a); b = Math.trunc(b); c = Math.trunc(c); d = Math.trunc(d); return b === a ? c : Math.trunc(((x - a) * (d - c)) / (b - a)) + c; },
        random: (a, b) => (b === undefined ? Math.floor(Math.random() * a) : a + Math.floor(Math.random() * (b - a))),
        randomSeed: () => {}, esp_random: () => Math.floor(Math.random() * 4294967296),
        bitRead: (v, b) => (v >> b) & 1, bitWrite: (v, b, x) => (x ? v | (1 << b) : v & ~(1 << b)), bitSet: (v, b) => v | (1 << b), bitClear: (v, b) => v & ~(1 << b), bit: (b) => 1 << b,
        lowByte: (v) => v & 255, highByte: (v) => (v >> 8) & 255,
        sizeof: (x) => (Array.isArray(x) ? x.length * 2 : typeof x === 'string' ? Math.max(16, x.length + 1) : 4),
        strlen: (s) => toStr(s).length, strcmp: (a, b) => { a = toStr(a); b = toStr(b); return a < b ? -1 : a > b ? 1 : 0; }, atoi: (s) => parseInt(s, 10) || 0, atof: (s) => parseFloat(s) || 0,
        isDigit: (c) => /\d/.test(c), isAlpha: (c) => /[a-z]/i.test(c), isSpace: (c) => /\s/.test(c), isUpperCase: (c) => /[A-Z]/.test(c), isLowerCase: (c) => /[a-z]/.test(c), isAlphaNumeric: (c) => /[a-z\d]/i.test(c),
        toupper: (c) => String(c).toUpperCase(), tolower: (c) => String(c).toLowerCase(),
        // time
        millis: () => Math.floor(self.t), micros: () => Math.floor(self.t * 1000),
        delay: (ms) => self.delayGen(ms), delayMicroseconds: (us) => self.delayGen(us / 1000),
        // pins
        pinMode(pin, mode) { pin = rt.__int(pin); if (!B.pinByNum[pin]) { warnOnce('pm' + pin, `pinMode(${pin}): pin ${pin} does not exist on ${B.short}`); return; } if (B.inputOnly && B.inputOnly.includes(pin) && mode === 1) warnOnce('io' + pin, `GPIO${pin} is input-only on the ESP32 – it cannot be an OUTPUT`); sim.pinMode(pin, mode); },
        digitalWrite(pin, v) { pin = rt.__int(pin); if (!B.pinByNum[pin]) { warnOnce('dw' + pin, `digitalWrite(${pin}): pin ${pin} does not exist on ${B.short}`); return; } const s = sim.st(pin); if (s.mode !== 1 && B.cpu !== 'AVR') warnOnce('dwm' + pin, `digitalWrite on pin ${pin} which is not an OUTPUT – did you forget pinMode(${pin}, OUTPUT)?`); if (B.inputOnly && B.inputOnly.includes(pin)) return; sim.digitalWrite(pin, v); },
        digitalRead(pin) { pin = rt.__int(pin); if (!B.pinByNum[pin]) { warnOnce('dr' + pin, `digitalRead(${pin}): pin ${pin} does not exist on ${B.short}`); return 0; } return sim.readDigital(pin); },
        analogRead(pin) {
          pin = rt.__int(pin);
          if (B.cpu === 'AVR' && pin < 16 && !(pin >= 14)) pin += B.id === 'mega' ? 54 : 14;
          const bp = B.pinByNum[pin];
          if (!bp || !bp.adc) { warnOnce('ar' + pin, `analogRead(${pin}): pin ${pin} has no ADC on ${B.short}`); return 0; }
          if (B.cpu === 'ESP32' && B.adc2.includes(pin) && net().wifiUp()) { warnOnce('adc2', `analogRead(${pin}) returns 0: ADC2 pins cannot be used while Wi-Fi is active. Use ADC1 pins (32-39).`); return 0; }
          return sim.readAnalog(pin);
        },
        analogWrite(pin, v) { pin = rt.__int(pin); if (!B.pinByNum[pin]) { warnOnce('aw' + pin, `analogWrite(${pin}): no such pin`); return; } const bp = B.pinByNum[pin]; if (B.pwmPins && !B.pwmPins.includes(pin)) { sim.pinMode(pin, 1); sim.digitalWrite(pin, v >= 128); warnOnce('pwm' + pin, `Pin ${pin} is not a PWM pin on ${B.short} – analogWrite acts like digitalWrite. Use a ~ pin.`); return; } sim.analogWrite(pin, Math.max(0, Math.min(1, v / self.analogRange))); },
        analogReadResolution: () => {}, analogWriteResolution: () => {}, analogReference: () => {}, analogSetAttenuation: () => {}, analogWriteRange: (r) => { self.analogRange = r; }, analogWriteFreq: () => {},
        ledcSetup: (ch, f, res) => { self.pwmRes[ch] = (1 << res) - 1; return f; },
        ledcAttachPin: (pin, ch) => { self.ledc[ch] = pin; sim.pinMode(pin, 1); }, ledcAttach: (pin, f, res) => { self.ledc[pin] = pin; self.pwmRes[pin] = (1 << res) - 1; sim.pinMode(pin, 1); return true; },
        ledcWrite: (ch, duty) => { const pin = self.ledc[ch]; if (pin === undefined) return; sim.analogWrite(pin, Math.max(0, Math.min(1, duty / (self.pwmRes[ch] || 255)))); },
        dacWrite: () => {}, touchRead: () => 60,
        tone(pin, f, dur) { sim.setTone(pin, f); if (dur) net().after(dur, () => sim.setTone(pin, 0)); }, noTone(pin) { sim.setTone(pin, 0); },
        pulseIn(pin, level, timeout) { const us = sim.echoPulse(pin); self.t += us / 1000; if (timeout && us > timeout) return 0; return us; },
        shiftOut: () => {}, shiftIn: () => 0, digitalPinToInterrupt: (p) => p,
        attachInterrupt(pin, fn, mode) { self.isr[pin] = { fn, mode }; self.isrPrev[pin] = sim.readDigital(pin); },
        detachInterrupt(pin) { delete self.isr[pin]; }, noInterrupts: () => {}, interrupts: () => {},
        // system
        ESP: {
          restart() { throw new RestartSignal('ESP.restart()'); }, getFreeHeap: () => 238000 - Math.floor(self.t / 40) % 4000, getChipId: () => 0xA1B2C3, getEfuseMac: () => 0x24A1B2C3D4E5,
          getChipModel: () => (B.cpu === 'ESP32' ? 'ESP32-D0WDQ6' : 'ESP8266EX'), getCpuFreqMHz: () => (B.cpu === 'ESP32' ? 240 : 80), getSdkVersion: () => 'v5.1-WireLab',
          deepSleep() { throw new SleepSignal(); }, getFlashChipSize: () => 4194304,
        },
        esp_deep_sleep_start() { throw new SleepSignal(); }, esp_sleep_enable_timer_wakeup: () => {},
        configTime: () => {}, setup: undefined,
        Wire: { begin() {}, setClock() {}, beginTransmission() {}, endTransmission: () => 0, write() {}, requestFrom: () => 0, available: () => 0, read: () => 0 },
        SPI: { begin() {}, transfer: () => 0 },
      };
      Object.assign(rt, B.consts);
      for (let i = 0; i < 128; i++) rt['V' + i] = i;
      delete rt.setup; delete rt.true; delete rt.false;
      const U = { toStr, cformat, fixed, IPAddr, warnOnce, RestartSignal };
      Object.assign(rt, WL.makeLibs(self, rt, U), WL.makeLibs2(self, rt, U), WL.makeLibs3 ? WL.makeLibs3(self, rt, U) : {});
      return rt;
    }
  }

  /* ==================================================================== */
  WL.makeLibs = function (R, rt, U) {
    const sim = R.sim, B = R.board, io = R.io, { toStr, cformat, fixed, IPAddr, warnOnce } = U;
    const L = {};

    /* ---- Serial ---- */
    function mkSerial(index) {
      const S = {
        begin(b) { if (index === 0) { R.baud = b || 9600; io.serialBaud(R.baud); } return; },
        end() {}, setTimeout() {}, flush() {}, setRxBufferSize() {}, availableForWrite: () => 63,
        print(x, f) { if (index === 0) io.serialWrite(toStr(x, f)); },
        println(x, f) { if (index === 0) io.serialWrite((x === undefined ? '' : toStr(x, f)) + '\n'); },
        printf(fmt, ...a) { if (index === 0) io.serialWrite(cformat(fmt, a)); },
        write(x) { if (index === 0) io.serialWrite(typeof x === 'number' ? String.fromCharCode(x) : toStr(x)); },
        available: () => (index === 0 ? R.rx.length : 0),
        read() { return index === 0 && R.rx.length ? R.rx.shift() : -1; }, peek() { return R.rx.length ? R.rx[0] : -1; },
        readString() { const s = R.rx.join(''); R.rx.length = 0; return s; },
        readStringUntil(ch) { let s = ''; while (R.rx.length) { const c = R.rx.shift(); if (c === ch) break; s += c; } return s; },
        parseInt() { while (R.rx.length && !/[-\d]/.test(R.rx[0])) R.rx.shift(); let s = ''; while (R.rx.length && /[-\d]/.test(R.rx[0])) s += R.rx.shift(); return parseInt(s, 10) || 0; },
        parseFloat() { while (R.rx.length && !/[-\d.]/.test(R.rx[0])) R.rx.shift(); let s = ''; while (R.rx.length && /[-\d.]/.test(R.rx[0])) s += R.rx.shift(); return parseFloat(s) || 0; },
        find(t) { const s = R.rx.join(''); const i = s.indexOf(t); if (i < 0) return false; R.rx.splice(0, i + t.length); return true; },
        valueOf: () => 1,
      };
      return S;
    }
    L.Serial = mkSerial(0); L.Serial1 = mkSerial(1); L.Serial2 = mkSerial(2);

    /* ---- Servo ---- */
    L.Servo = class {
      attach(pin) { if (!B.pinByNum[pin]) warnOnce('sv' + pin, `Servo.attach(${pin}): no such pin`); this.pin = pin; this.angle = 90; sim.pinMode(pin, 1); sim.servoAngle[pin] = 90; sim.dirty = true; return 1; }
      write(a) { this.angle = Math.max(0, Math.min(180, Math.round(a))); if (this.pin !== undefined) { sim.servoAngle[this.pin] = this.angle; sim.dirty = true; } else warnOnce('svn', 'Servo.write() called before attach()'); }
      writeMicroseconds(us) { this.write(((us - 544) / (2400 - 544)) * 180); }
      read() { return this.angle; } attached() { return this.pin !== undefined; } detach() { if (this.pin !== undefined) delete sim.servoAngle[this.pin]; this.pin = undefined; }
    };

    /* ---- DHT ---- */
    L.DHT = class {
      constructor(pin, type) { this.pin = pin; this.type = type; this.cache = null; this.at = -1e9; }
      begin() {}
      _read() {
        if (R.t - this.at < 2000 && this.cache) return this.cache;
        const p = sim.dhtRead(this.pin, this.type);
        this.at = R.t;
        if (!p) { this.cache = null; return null; }
        const prec = this.type === 11 ? 0 : 1;
        this.cache = { t: +(+p.props.temp + (Math.random() - 0.5) * 0.2).toFixed(prec), h: +(+p.props.hum + (Math.random() - 0.5) * 0.4).toFixed(prec) };
        return this.cache;
      }
      readTemperature(f) { const r = this._read(); if (!r) return NaN; return f ? r.t * 1.8 + 32 : r.t; }
      readHumidity() { const r = this._read(); return r ? r.h : NaN; }
      computeHeatIndex(t, h, f) { const T = f ? t : t * 1.8 + 32; let hi = -42.379 + 2.04901523 * T + 10.14333127 * h - 0.22475541 * T * h - 0.00683783 * T * T - 0.05481717 * h * h + 0.00122874 * T * T * h + 0.00085282 * T * h * h - 0.00000199 * T * T * h * h; return f ? hi : (hi - 32) / 1.8; }
      convertCtoF(c) { return c * 1.8 + 32; }
    };

    /* ---- LCD ---- */
    L.LiquidCrystal_I2C = class {
      constructor(addr, cols, rows) { this.addr = addr; this.cols = cols || 16; this.nrows = rows || 2; this.grid = Array.from({ length: this.nrows }, () => ' '.repeat(this.cols)); this.cx = 0; this.cy = 0; this._bl = true; sim.lcdBuf[addr] = this; sim.dirty = true; }
      rows() { return this.grid.slice(0, 2); }
      init() { sim.lcdBuf[this.addr] = this; } begin() { this.init(); }
      backlight() { this._bl = true; sim.dirty = true; } noBacklight() { this._bl = false; sim.dirty = true; }
      clear() { this.grid = this.grid.map(() => ' '.repeat(this.cols)); this.cx = 0; this.cy = 0; sim.dirty = true; }
      home() { this.cx = 0; this.cy = 0; } setCursor(c, r) { this.cx = c; this.cy = Math.min(r, this.nrows - 1); }
      print(x, f) { const s = toStr(x, f); for (const ch of s) this.write(ch); }
      println(x) { this.print(x); } display() {} noDisplay() {} cursor() {} noCursor() {} blink() {} noBlink() {} createChar() {} autoscroll() {}
      write(ch) { if (typeof ch === 'number') ch = String.fromCharCode(ch); if (this.cx >= this.cols) return; const row = this.grid[this.cy]; this.grid[this.cy] = row.slice(0, this.cx) + ch + row.slice(this.cx + 1); this.cx++; sim.dirty = true; }
    };

    /* ---- WiFi ---- */
    const N = () => WL.net;
    function needWifi(name) { if (!B.wifi) throw new Error(`'${name}' was not declared in this scope (this board has no Wi-Fi)`); }
    L.WiFi = {
      mode() {}, setHostname() {}, setAutoReconnect() {}, persistent() {}, setSleep() {}, config() { return true; },
      begin(ssid, pass) { N().wifiBegin(toStr(ssid), pass === undefined ? '' : toStr(pass)); return N().wifiStatus(); },
      status: () => N().wifiStatus(), localIP: () => new IPAddr(N().ip()), gatewayIP: () => new IPAddr('192.168.1.1'), subnetMask: () => new IPAddr('255.255.255.0'),
      RSSI: (i) => (i === undefined ? N().rssi() : (N().cfg.aps[i] || {}).rssi || 0), SSID: (i) => (i === undefined ? (N().wifi ? N().wifi.ssid : '') : (N().cfg.aps[i] || {}).ssid || ''), macAddress: () => 'A4:CF:12:9B:7E:01', BSSIDstr: () => '3C:84:6A:11:22:33',
      disconnect() { N().wifiDisconnect(); return true; }, reconnect() { const w = N().wifi; if (w) N().wifiBegin(w.ssid, w.ap && !w.ap.open ? w.ap.pass : ''); return true; },
      isConnected: () => N().wifiUp(), waitForConnectResult: function* () { while (N().wifiStatus() === 6 && N().wifi) yield* R.delayGen(100); return N().wifiStatus(); },
      scanNetworks() { return N().cfg.aps.filter((a) => a.enabled).length; }, scanDelete() {}, encryptionType: (i) => (N().cfg.aps[i].open ? 0 : 3),
      softAP: () => true, softAPIP: () => new IPAddr('192.168.4.1'), onEvent() {},
    };
    L.WIFI_STA = 1;
    class WiFiClient {
      constructor() { this.ok = false; this.rxbuf = []; }
      *connect(host, port) { yield* R.delayGen(120); this.ok = N().wifiUp() && N().cfg.internet; N().log('TCP', `connect ${host}:${port} → ${this.ok ? 'ok' : 'failed'}`); return this.ok; }
      connected() { return this.ok && N().wifiUp(); } stop() { this.ok = false; } flush() {} setInsecure() {} setCACert() {} setTimeout() {}
      print(x) { N().log('TCP', 'tx ' + toStr(x).replace(/\r?\n/g, '⏎')); return toStr(x).length; } println(x) { return this.print(x === undefined ? '\n' : toStr(x) + '\n'); } write(x) { return this.print(x); }
      available() { return this.rxbuf.length; } read() { return this.rxbuf.length ? this.rxbuf.shift() : -1; }
    }
    L.WiFiClient = WiFiClient; L.WiFiClientSecure = WiFiClient;
    L.WiFiServer = class { constructor() {} begin() {} available() { return null; } };

    /* ---- HTTPClient ---- */
    L.HTTPClient = class {
      constructor() { this.url = ''; this.resp = { code: 0, body: '' }; }
      begin(a, b) { this.url = toStr(typeof a === 'object' && b !== undefined ? b : a); return true; }
      addHeader() {} setTimeout() {} setReuse() {} setUserAgent() {}
      *GET() { yield* R.delayGen(N().cfg.latency * 2); this.resp = N().http('GET', this.url); return this.resp.code; }
      *POST(body) { yield* R.delayGen(N().cfg.latency * 2); this.resp = N().http('POST', this.url, body); return this.resp.code; }
      *PUT(body) { yield* R.delayGen(N().cfg.latency * 2); this.resp = N().http('PUT', this.url, body); return this.resp.code; }
      getString() { return this.resp.body; } getSize() { return this.resp.body.length; } end() {}
      errorToString(c) { return c === -1 ? 'connection refused' : String(c); }
    };

    /* ---- PubSubClient (MQTT) ---- */
    let anon = 0;
    L.PubSubClient = class {
      constructor() { this.host = ''; this.port = 1883; this.cb = null; this.id = ''; this.st = -1; this.buf = 256; this.subs = []; }
      setServer(h, p) { this.host = toStr(h); this.port = p === undefined ? 1883 : p; return this; }
      setCallback(f) { this.cb = f; return this; } setBufferSize(n) { this.buf = n; return true; } setKeepAlive() { return this; } setSocketTimeout() { return this; }
      *connect(id, user, pass) {
        this.id = toStr(id) || 'anon' + ++anon;
        yield* R.delayGen(150 + N().cfg.latency * 2);
        this.st = N().mqttConnect(this.id, this.host, this.port, user === undefined || user === null ? '' : toStr(user), pass === undefined || pass === null ? '' : toStr(pass));
        return this.st === 0;
      }
      connected() { const a = N().mqttAlive(this.id); if (!a && this.st === 0) this.st = -3; return a; }
      state() { return this.st; } disconnect() { N().mqttDisconnect(this.id); this.st = -1; }
      publish(topic, payload, retain) {
        topic = toStr(topic); payload = toStr(payload);
        if (typeof retain !== 'boolean' && typeof retain === 'number' && retain > 1) retain = false;
        if (5 + topic.length + payload.length > this.buf) { WL.net.log('MQTT', `publish to ${topic} rejected: ${payload.length} bytes exceed PubSubClient buffer (${this.buf}). Call client.setBufferSize(...)`); warnOnce('mqbuf', `MQTT message too large for the buffer (${this.buf} bytes) – publish() returned false. Use client.setBufferSize(512)`); return false; }
        return N().mqttPublish(this.id, topic, payload, !!retain);
      }
      subscribe(t) { t = toStr(t); this.subs.push(t); return N().mqttSubscribe(this.id, t); } unsubscribe() { return true; }
      *loop() {
        const c = N().clients[this.id];
        if (!c || !this.connected()) return false;
        while (c.inbox.length) {
          const m = c.inbox.shift();
          if (this.cb) { const chars = m.payload.split(''); const g = this.cb(m.topic, chars, chars.length); if (g && g.next) yield* g; }
        }
        return true;
      }
    };

    /* ---- Blynk ---- */
    class Param {
      constructor(v) { this.v = v; this[0] = v; }
      asInt() { return parseInt(this.v, 10) || 0; } asFloat() { return parseFloat(this.v) || 0; } asDouble() { return parseFloat(this.v) || 0; }
      asString() { return String(this.v); } asStr() { return String(this.v); } getInt() { return this.asInt(); } getDouble() { return this.asFloat(); } getString() { return this.v; } isEmpty() { return this.v === ''; }
      toString() { return String(this.v); }
    }
    L.Blynk = {
      token: '', ssid: '', pass: '',
      config(a) { this.token = toStr(a); },
      *begin(auth, ssid, pass) {
        this.token = toStr(auth);
        if (ssid !== undefined) { N().wifiBegin(toStr(ssid), pass === undefined ? '' : toStr(pass)); }
        let w = 0; while (N().wifiStatus() !== 3 && w < 20000 && N().wifi) { yield* R.delayGen(100); w += 100; if (N().wifiStatus() === 4 || N().wifiStatus() === 1) break; }
        if (N().wifiUp()) { yield* R.delayGen(300); if (N().blynkConnect(this.token)) yield* this._onConnect(); }
      },
      *connect() { yield* R.delayGen(300); if (N().blynkConnect(this.token)) { yield* this._onConnect(); return true; } return false; },
      *_onConnect() { if (R.prog && R.prog.connected) { const g = R.prog.connected(); if (g && g.next) yield* g; } },
      connected: () => N().blynk.connected,
      *run() {
        const b = N().blynk;
        if (!b.connected) {
          if (N().wifiUp() && N().cfg.internet && N().cfg.blynkUp && R.t - (this._last || -1e9) > 5000) { this._last = R.t; if (N().blynkConnect(this.token)) yield* this._onConnect(); }
          return;
        }
        while (b.pending.length) {
          const m = b.pending.shift(), h = R.prog && R.prog.blynk && R.prog.blynk[m.pin];
          if (h) { const g = h(new Param(m.val)); if (g && g.next) yield* g; }
        }
      },
      virtualWrite(pin, ...v) { N().blynkDeviceWrite(pin, v.map((x) => (typeof x === 'number' && !Number.isInteger(x) ? +x.toFixed(2) : toStr(x))).join(',')); },
      syncVirtual(...pins) { pins.forEach((p) => N().blynkSync(p)); }, syncAll() { Object.keys(N().blynk.values).forEach((p) => N().blynkSync(+p)); },
      setProperty() {}, logEvent(n) { N().log('BLYNK', 'event: ' + n); }, notify() {}, disconnect() { N().blynk.connected = false; },
    };
    class BlynkTimer {
      constructor() { this.timers = []; }
      setInterval(ms, fn) { const t = { ms, fn, next: R.t + ms, rep: true, id: this.timers.length + 1 }; this.timers.push(t); return t.id; }
      setTimeout(ms, fn) { const t = { ms, fn, next: R.t + ms, rep: false, id: this.timers.length + 1 }; this.timers.push(t); return t.id; }
      deleteTimer(id) { this.timers = this.timers.filter((t) => t.id !== id); } disable() {} enable() {}
      *run() {
        for (const t of this.timers.slice()) {
          if (R.t >= t.next) {
            t.next = t.rep ? Math.max(t.next + t.ms, R.t - t.ms) + (R.t - t.next > t.ms ? 0 : 0) : Infinity;
            if (t.rep && R.t >= t.next) t.next = R.t + t.ms;
            const g = t.fn(); if (g && g.next) yield* g;
            if (!t.rep) this.deleteTimer(t.id);
          }
        }
      }
    }
    L.BlynkTimer = BlynkTimer; L.SimpleTimer = BlynkTimer;
    return L;
  };

  WL.Runtime = Runtime; WL.toStr = toStr;
})();
