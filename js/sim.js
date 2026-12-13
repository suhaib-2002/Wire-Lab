/* WireLab – hardware model: netlist from wires, electrical solve, pins, sensor lookups */
(function () {
  const WL = (globalThis.WL = globalThis.WL || {});
  const INPUT = 0, OUTPUT = 1, INPUT_PULLUP = 2, INPUT_PULLDOWN = 3;

  class Sim {
    constructor() {
      this.parts = []; this.wires = []; this.boardDef = null;
      this.powered = false; this.pinState = {}; this.servoAngle = {}; this.lcdBuf = {}; this.oledBuf = {}; this.neo = {}; this.links = [];
      this.nodeOf = {}; this.nNodes = 0; this.Vn = new Float64Array(1); this.elems = [];
      this.dirty = true; this.warned = new Set(); this.onWarn = () => {};
      this.boardRt = {};
    }
    load(boardId, parts, wires) {
      this.boardDef = WL.BOARDS[boardId]; this.parts = parts; this.wires = wires;
      this.hasDyn = parts.some((p) => WL.PARTS[p.type] && WL.PARTS[p.type].dynamic);
      this.rebuild();
    }
    defOf(p) { return p.id === 'board' ? this.boardDef : WL.PARTS[p.type]; }
    rebuild() {
      const parent = new Map();
      const find = (x) => { let r = x; while (parent.get(r) !== r) r = parent.get(r); while (parent.get(x) !== r) { const n = parent.get(x); parent.set(x, r); x = n; } return r; };
      const add = (x) => { if (!parent.has(x)) parent.set(x, x); };
      const union = (a, b) => { add(a); add(b); const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); };
      const B = this.boardDef;
      B.pins.forEach((p) => add('board.' + p.n));
      this.parts.forEach((pt) => { const d = WL.PARTS[pt.type]; if (d) d.pins.forEach((p) => add(pt.id + '.' + p.n)); });
      for (const w of this.wires) if (parent.has(w.a) && parent.has(w.b)) union(w.a, w.b);
      for (const w of this.links || []) if (parent.has(w.a) && parent.has(w.b)) union(w.a, w.b);
      B.ties.forEach((g) => { for (let i = 1; i < g.length; i++) union('board.' + g[0], 'board.' + g[i]); });
      const gnds = B.pins.filter((p) => p.kind === 'gnd');
      for (let i = 1; i < gnds.length; i++) union('board.' + gnds[0].n, 'board.' + gnds[i].n);
      this.parts.forEach((pt) => { const d = WL.PARTS[pt.type]; if (d && d.ties) d.ties.forEach((g) => { for (let i = 1; i < g.length; i++) union(pt.id + '.' + g[0], pt.id + '.' + g[i]); }); });
      const gRoot = gnds.length ? find('board.' + gnds[0].n) : null;
      const idx = new Map(); let n = 0;
      this.nodeOf = {};
      for (const k of parent.keys()) {
        const r = find(k);
        if (r === gRoot) { this.nodeOf[k] = 0; continue; }
        if (!idx.has(r)) idx.set(r, ++n);
        this.nodeOf[k] = idx.get(r);
      }
      this.nNodes = n; this.dirty = true;
      // wire-connected pins (for UI)
      this.connected = new Set();
      for (const w of this.wires.concat(this.links || [])) { this.connected.add(w.a); this.connected.add(w.b); }
    }
    resetPower(on) {
      this.powered = on; this.pinState = {}; this.servoAngle = {}; this.lcdBuf = {}; this.oledBuf = {}; this.neo = {}; this.warned = new Set();
      this.parts.forEach((p) => { p.rt = {}; });
      this.boardRt = {};
      this.dirty = true;
      if (!on) this.Vn = new Float64Array(this.nNodes + 1);
    }
    warn(msg) { if (this.warned.has(msg)) return; this.warned.add(msg); this.onWarn(msg); }
    node(ref) { const n = this.nodeOf[ref]; return n === undefined ? 0 : n; }
    V(ref) { return this.Vn[this.node(ref)] || 0; }
    st(num) { return this.pinState[num] || (this.pinState[num] = { mode: INPUT, level: 0, duty: null, pull: false, tone: 0, last: 0 }); }
    bpin(num) { return this.boardDef.pinByNum[num]; }

    /* ---- pin API (used by the sketch runtime) ---- */
    pinMode(num, mode) {
      const s = this.st(num); s.mode = mode; s.pull = mode === INPUT_PULLUP;
      if (mode !== OUTPUT) s.duty = null;
      this.dirty = true;
    }
    digitalWrite(num, v) {
      const s = this.st(num); s.level = v ? 1 : 0; s.duty = null;
      if (s.mode !== OUTPUT && this.boardDef.cpu === 'AVR') s.pull = !!v;
      this.dirty = true;
      if (this.parts.some((p) => p.type === 'stepper')) this.stepperHook(num);
    }
    stepperHook(num) {
      const bp = this.bpin(num); if (!bp) return;
      const nd = this.node('board.' + bp.n); if (nd === 0) return;
      for (const p of this.parts) {
        if (p.type !== 'stepper' || !p.rt) continue;
        const idx = ['IN1', 'IN2', 'IN3', 'IN4'].findIndex((n) => this.node(p.id + '.' + n) === nd);
        if (idx < 0) continue;
        const lv = (p.rt.lv = p.rt.lv || [0, 0, 0, 0]); lv[idx] = this.pinState[num].level;
        const on = lv.map((v, i) => (v ? i : -1)).filter((i) => i >= 0); let pos = -1;
        if (on.length === 1) pos = on[0] * 2; else if (on.length === 2 && (on[1] - on[0] === 1 || (on[0] === 0 && on[1] === 3))) pos = on[0] === 0 && on[1] === 3 ? 7 : on[0] * 2 + 1;
        if (pos < 0 || !p.rt.pw) continue;
        if (p.rt.pos === undefined) { p.rt.pos = pos; continue; }
        let d = (((pos - p.rt.pos) % 8) + 8) % 8; if (d > 4) d -= 8;
        if (Math.abs(d) <= 3) p.rt.angle = ((p.rt.angle || 0) + d * (360 / 4096));
        p.rt.pos = pos;
      }
    }
    analogWrite(num, duty) { const s = this.st(num); s.mode = OUTPUT; s.duty = Math.max(0, Math.min(1, duty)); s.level = s.duty > 0 ? 1 : 0; this.dirty = true; }
    setTone(num, f) { this.st(num).tone = f; this.dirty = true; }
    readDigital(num) {
      this.ensure();
      const bp = this.bpin(num); if (!bp) return 0;
      const s = this.st(num), v = this.V('board.' + bp.n), vcc = this.boardDef.vcc;
      let lvl = s.last;
      if (v >= 0.6 * vcc) lvl = 1; else if (v <= 0.3 * vcc) lvl = 0;
      s.last = lvl; return lvl;
    }
    readAnalog(num) {
      this.ensure();
      const bp = this.bpin(num); if (!bp) return 0;
      const B = this.boardDef, max = (1 << B.adcBits) - 1;
      return Math.max(0, Math.min(max, Math.round((this.V('board.' + bp.n) / B.adcRef) * max)));
    }
    pinVoltage(num) { this.ensure(); const bp = this.bpin(num); return bp ? this.V('board.' + bp.n) : 0; }

    ensure() { if ((this.dirty || this.hasDyn) && this.powered) this.solve(); }

    /* ---- solve ---- */
    solve() {
      this.dirty = false;
      if (!this.powered) return;
      const B = this.boardDef, self = this;
      let again = 0;
      for (let pass = 0; pass < 4; pass++) {
        this.changedFlag = false;
        const elems = (this.elems = []);
        const drivers = new Map(); // node -> duty
        for (const bp of B.pins) {
          const ref = 'board.' + bp.n, nd = this.node(ref);
          if (bp.kind === '5v' || bp.kind === 'vin') elems.push({ t: 'V', a: nd, b: 0, v: 5, r: 0.3, pwr: bp.n });
          else if (bp.kind === '3v3') elems.push({ t: 'V', a: nd, b: 0, v: 3.3, r: 0.5, pwr: bp.n });
          else if (bp.num !== undefined && this.pinState[bp.num]) {
            const s = this.pinState[bp.num];
            if (s.mode === OUTPUT) {
              elems.push({ t: 'V', a: nd, b: 0, v: s.level ? B.vcc : 0, r: s.level ? 25 : 12, gpio: bp.num, name: bp.n });
              drivers.set(nd, s.duty === null ? 1 : s.duty);
            } else if (s.pull && s.mode !== INPUT_PULLDOWN) elems.push({ t: 'V', a: nd, b: 0, v: B.vcc, r: 45000 });
            else if (s.mode === INPUT_PULLDOWN) elems.push({ t: 'R', a: nd, b: 0, r: 45000 });
          }
        }
        this.driverDuty = drivers;
        for (const p of this.parts) {
          const d = WL.PARTS[p.type]; if (!d || !d.elems) continue;
          p.rt = p.rt || {};
          d.elems(p, this.makeE(p, elems));
        }
        this.Vn = WL.solveCircuit(this.nNodes, elems);
        this.driverDuty = drivers;
        for (const e of elems) {
          if (e.cb) e.cb(e.i, this.Vn[e.a], this.Vn[e.b]);
          if (e.gpio !== undefined && Math.abs(e.i) > 0.045) this.warn(`Pin ${e.name} is driving ${(Math.abs(e.i) * 1000).toFixed(0)} mA – GPIO pins are limited to ~40 mA. Add a resistor!`);
          if (e.pwr && Math.abs(e.i) > 1.0) this.warn(`Short circuit! The ${e.pwr} pin is connected straight to GND (${Math.abs(e.i).toFixed(1)} A).`);
        }
        if (!this.changedFlag && pass >= 1) break;
        again++;
      }
      this.refreshRt();
    }
    makeE(p, elems) {
      const self = this, ref = (n) => p.id + '.' + n;
      return {
        R: (a, b, r, cb) => elems.push({ t: 'R', a: self.node(ref(a)), b: self.node(ref(b)), r, cb }),
        V: (a, b, v, r, cb) => elems.push({ t: 'V', a: self.node(ref(a)), b: self.node(ref(b)), v, r, cb }),
        D: (a, b, vf, rd, cb) => elems.push({ t: 'D', a: self.node(ref(a)), b: self.node(ref(b)), vf, rd, cb }),
        vd: (a, b) => self.V(ref(a)) - self.V(ref(b)),
        v: (a) => self.V(ref(a)),
        floating: (a) => { const n = self.node(ref(a)); return !self.elems.some((e) => e.t === 'V' && e.a === n && e.b === 0 && e.r < 1e5); },
        time: () => (self.clock ? self.clock() : 0),
        warn: (m) => self.warn(m),
        changed: () => { self.changedFlag = true; },
        toneAt: (pin) => self.toneAtNode(self.node(ref(pin))),
        dutyAround: (pin) => self.dutyAround(self.node(ref(pin))),
        setDuty: (pin, d) => { if (self.driverDuty) self.driverDuty.set(self.node(ref(pin)), d); },
      };
    }
    toneAtNode(nd) {
      for (const [num, s] of Object.entries(this.pinState)) {
        if (!s.tone) continue;
        const bp = this.bpin(+num);
        if (bp && this.node('board.' + bp.n) === nd) return s.tone;
      }
      return 0;
    }
    dutyAround(start) {
      if (!this.driverDuty || start === 0) return 1;
      const seen = new Set([start]), q = [start];
      while (q.length) {
        const n = q.shift();
        if (this.driverDuty.has(n)) return this.driverDuty.get(n);
        for (const e of this.elems) {
          if (e.t === 'V') continue;
          let o = -1;
          if (e.a === n) o = e.b; else if (e.b === n) o = e.a;
          if (o > 0 && !seen.has(o)) { seen.add(o); q.push(o); }
        }
      }
      return 1;
    }
    refreshRt() {
      const B = this.boardDef;
      // built-in LED
      const s = this.pinState[B.ledPin];
      let br = 0;
      if (s && s.mode === OUTPUT) { const lv = B.ledActiveLow ? 1 - s.level : s.level; br = lv ? (s.duty === null ? 1 : (B.ledActiveLow ? 1 - s.duty : s.duty)) : 0; }
      this.boardRt.led = br;
      for (const p of this.parts) {
        if (p.type === 'servo') {
          p.rt.powered = this.V(p.id + '.V+') - this.V(p.id + '.GND') > 3.2;
          for (const bp of B.pins) {
            if (bp.num !== undefined && this.servoAngle[bp.num] !== undefined && this.node('board.' + bp.n) === this.node(p.id + '.SIG') && this.node(p.id + '.SIG') !== 0) p.rt.angle = this.servoAngle[bp.num];
          }
        } else if (p.type === 'stepper') {
          p.rt.pw = this.V(p.id + '.VCC') - this.V(p.id + '.GND') > 4;
        } else if (p.type === 'oled') {
          const sda = this.node(p.id + '.SDA'), scl = this.node(p.id + '.SCL');
          const ok = sda !== 0 && scl !== 0 && sda === this.node('board.' + B.i2c.sda) && scl === this.node('board.' + B.i2c.scl);
          p.rt.powered = this.V(p.id + '.VCC') - this.V(p.id + '.GND') > 2.7; p.rt.wired = ok;
          const b = this.oledBuf[parseInt(p.props.addr, 16)];
          p.rt.lit = !!(ok && p.rt.powered && b && b.ver > 0);
          if (b && p.rt.ver !== b.ver) p.rt.ver = b.ver;
          Object.defineProperty(p.rt, 'shown', { value: b ? b.shown : null, enumerable: false, writable: true, configurable: true });
        } else if (p.type === 'neopixel') {
          p.rt.powered = this.V(p.id + '.VCC') - this.V(p.id + '.GND') > 3.3 && this.node(p.id + '.GND') === 0;
          const nd = this.node(p.id + '.DIN'); let cols = null;
          if (nd !== 0) for (const bp of B.pins) if (bp.num !== undefined && this.neo[bp.num] && this.node('board.' + bp.n) === nd) cols = this.neo[bp.num];
          p.rt.cols = cols ? cols.slice() : [];
        } else if (p.type === 'lcd') {
          const sda = this.node(p.id + '.SDA'), scl = this.node(p.id + '.SCL');
          const ok = sda !== 0 && scl !== 0 && sda === this.node('board.' + B.i2c.sda) && scl === this.node('board.' + B.i2c.scl);
          const pw = this.V(p.id + '.VCC') - this.V(p.id + '.GND') > 2.7;
          p.rt.wired = ok; p.rt.powered = pw;
          const b = this.lcdBuf[parseInt(p.props.addr, 16)];
          p.rt.lit = !!(ok && pw && b && b._bl);
          p.rt.rows = b ? b.rows() : ['', ''];
        }
      }
    }
    // an I2C slave part wired to the board's SDA/SCL, powered, with the given 7-bit address (undefined = any)
    i2cPart(types, addr) {
      this.ensure(); const B = this.boardDef; if (!B.i2c) return null;
      const sda = this.node('board.' + B.i2c.sda), scl = this.node('board.' + B.i2c.scl);
      return this.parts.find((p) => {
        if (!types.includes(p.type)) return false; const d = WL.PARTS[p.type], v = d.vcc || 'VCC';
        if (addr !== undefined && (d.i2cAddr ? d.i2cAddr(p, this) : parseInt(p.props.addr, 16)) !== addr) return false;
        return sda !== 0 && this.node(p.id + '.SDA') === sda && this.node(p.id + '.SCL') === scl && this.V(p.id + '.' + v) - this.V(p.id + '.GND') > 2.7;
      }) || null;
    }
    oledWired(addr) {
      this.ensure(); const B = this.boardDef;
      return this.parts.some((p) => p.type === 'oled' && parseInt(p.props.addr, 16) === addr && this.node(p.id + '.SDA') !== 0 && this.node(p.id + '.SDA') === this.node('board.' + B.i2c.sda) && this.node(p.id + '.SCL') === this.node('board.' + B.i2c.scl) && this.V(p.id + '.VCC') - this.V(p.id + '.GND') > 2.7);
    }
    partPowered(p, vcc, gnd) {
      this.ensure();
      return this.V(p.id + '.' + (vcc || 'VCC')) - this.V(p.id + '.' + (gnd || 'GND')) > 2.7 && this.node(p.id + '.' + (gnd || 'GND')) === 0;
    }
    partOnPin(types, pinName, num) {
      const bp = this.bpin(num); if (!bp) return null;
      const nd = this.node('board.' + bp.n); if (nd === 0) return null;
      return this.parts.find((p) => types.includes(p.type) && this.node(p.id + '.' + pinName) === nd) || null;
    }
    dhtRead(num, libType) {
      const p = this.partOnPin(['dht22', 'dht11'], 'DATA', num);
      if (!p || !this.partPowered(p)) return null;
      if (WL.PARTS[p.type].dht !== libType) return null;
      return p;
    }
    echoPulse(num) {
      const p = this.partOnPin(['hcsr04'], 'ECHO', num);
      if (!p || !this.partPowered(p)) return 0;
      // the TRIG pin must be connected to a board pin that is an OUTPUT
      const tn = this.node(p.id + '.TRIG'); let trigOk = false;
      for (const bp of this.boardDef.pins) if (bp.num !== undefined && this.node('board.' + bp.n) === tn && tn !== 0 && this.pinState[bp.num] && this.pinState[bp.num].mode === OUTPUT) trigOk = true;
      if (!trigOk) return 0;
      const cm = p.props.dist; if (cm < 2 || cm > 400) return 0;
      return Math.round(cm * 58.2 * (1 + (Math.random() - 0.5) * 0.004));
    }
  }
  WL.Sim = Sim;
  WL.PIN = { INPUT, OUTPUT, INPUT_PULLUP, INPUT_PULLDOWN };
})();
