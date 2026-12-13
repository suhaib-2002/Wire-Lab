/* WireLab – extra Arduino libraries: Adafruit_SSD1306/GFX, Stepper, Adafruit_NeoPixel */
(function () {
  const WL = (globalThis.WL = globalThis.WL || {});
  // classic 5x7 font (ASCII 32..126), 5 column bytes per glyph, bit0 = top row
  const FONT = '0000000000 00005F0000 0007000700 147F147F14 242A7F2A12 2313086462 3649562050 0008070300 001C224100 0041221C00 2A1C7F1C2A 08083E0808 0080703000 0808080808 0000606000 2010080402 3E5149453E 00427F4000 7249494946 2141494D33 1814127F10 2745454539 3C4A494931 4121110907 3649494936 464949291E 0000140000 0040340000 0008142241 1414141414 0041221408 0201590906 3E415D594E 7C1211127C 7F49494936 3E41414122 7F4141413E 7F49494941 7F09090901 3E41415173 7F0808087F 00417F4100 2040413F01 7F08142241 7F40404040 7F021C027F 7F0408107F 3E4141413E 7F09090906 3E4151215E 7F09192946 2649494932 03017F0103 3F4040403F 1F2040201F 3F4038403F 6314081463 0304780403 6159494D43 007F414141 0204081020 4141417F00 0402010204 4040404040 0003070800 2054547840 7F28444438 3844444428 384444287F 3854545418 00087E0902 18A4A49C78 7F08040478 00447D4000 2040403D00 7F10284400 00417F4000 7C04780478 7C08040478 3844444438 FC18242418 18242418FC 7C08040408 4854545424 04043F4424 3C4040207C 1C2040201C 3C4030403C 4428102844 4C9090907C 4464544C44 0008364100 0000770000 0041360800 0201020402'.split(' ');
  const GLYPH = [];
  for (let i = 0; i < 95; i++) { const h = FONT[i] || ''; const bytes = []; for (let k = 0; k < 5; k++) bytes.push(parseInt(h.substr(k * 2, 2) || '00', 16) || 0); GLYPH.push(bytes); }
  WL.GLYPHS = GLYPH;

  WL.makeLibs2 = function (R, rt, U) {
    const sim = R.sim, { toStr } = U, L = {};
    L.Adafruit_SSD1306 = class {
      constructor(w, h) { this.W = w || 128; this.H = h || 64; this.fb = new Uint8Array(this.W * this.H); this.shown = new Uint8Array(this.W * this.H); this.ver = 0; this.cx = 0; this.cy = 0; this.ts = 1; this.fg = 1; this.bg = 0; this.wrap = true; this.addr = 0x3C; }
      begin(vcc, addr) { if (typeof vcc === 'number' && addr === undefined && vcc > 8) addr = vcc; this.addr = addr || 0x3C; sim.oledBuf[this.addr] = this; const ok = sim.oledWired(this.addr); if (!ok) U.warnOnce('oled', `SSD1306 not found at address 0x${this.addr.toString(16).toUpperCase()}: check VCC/GND, SDA/SCL wiring and the I2C address (0x3C vs 0x3D).`); return ok; }
      clearDisplay() { this.fb.fill(0); this.cx = 0; this.cy = 0; }
      display() { this.shown = this.fb.slice(); this.ver++; sim.dirty = true; }
      width() { return this.W; } height() { return this.H; }
      setTextSize(s) { this.ts = s || 1; } setTextColor(c, bg) { this.fg = c; if (bg !== undefined) this.bg = bg; } setCursor(x, y) { this.cx = x; this.cy = y; }
      getCursorX() { return this.cx; } getCursorY() { return this.cy; } setTextWrap(w) { this.wrap = !!w; } setRotation() { } dim() { } invertDisplay(i) { this.inv = !!i; }
      drawPixel(x, y, c) { x = Math.trunc(x); y = Math.trunc(y); if (x < 0 || y < 0 || x >= this.W || y >= this.H) return; this.fb[y * this.W + x] = c === 2 ? 1 - this.fb[y * this.W + x] : (c ? 1 : 0); }
      drawLine(x0, y0, x1, y1, c) { x0 = Math.trunc(x0); y0 = Math.trunc(y0); x1 = Math.trunc(x1); y1 = Math.trunc(y1); const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let err = dx + dy; for (let n = 0; n < 5000; n++) { this.drawPixel(x0, y0, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; x0 += sx; } if (e2 <= dx) { err += dx; y0 += sy; } } }
      drawFastHLine(x, y, w, c) { for (let i = 0; i < w; i++) this.drawPixel(x + i, y, c); } drawFastVLine(x, y, h, c) { for (let i = 0; i < h; i++) this.drawPixel(x, y + i, c); }
      drawRect(x, y, w, h, c) { this.drawFastHLine(x, y, w, c); this.drawFastHLine(x, y + h - 1, w, c); this.drawFastVLine(x, y, h, c); this.drawFastVLine(x + w - 1, y, h, c); }
      fillRect(x, y, w, h, c) { for (let j = 0; j < h; j++) this.drawFastHLine(x, y + j, w, c); }
      fillScreen(c) { this.fb.fill(c ? 1 : 0); }
      drawRoundRect(x, y, w, h, r, c) { this.drawRect(x, y, w, h, c); } fillRoundRect(x, y, w, h, r, c) { this.fillRect(x, y, w, h, c); }
      drawCircle(x0, y0, r, c) { for (let a = 0; a < 360; a += 1) this.drawPixel(Math.round(x0 + r * Math.cos((a * Math.PI) / 180)), Math.round(y0 + r * Math.sin((a * Math.PI) / 180)), c); }
      fillCircle(x0, y0, r, c) { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) this.drawPixel(x0 + x, y0 + y, c); }
      drawTriangle(a, b, c2, d, e, f, c) { this.drawLine(a, b, c2, d, c); this.drawLine(c2, d, e, f, c); this.drawLine(e, f, a, b, c); }
      fillTriangle(x0, y0, x1, y1, x2, y2, c) { const minY = Math.min(y0, y1, y2), maxY = Math.max(y0, y1, y2); for (let y = minY; y <= maxY; y++) { const xs = []; [[x0, y0, x1, y1], [x1, y1, x2, y2], [x2, y2, x0, y0]].forEach(([ax, ay, bx, by]) => { if ((y >= ay && y <= by) || (y >= by && y <= ay)) { if (ay !== by) xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay)); } }); if (xs.length >= 2) this.drawFastHLine(Math.round(Math.min(...xs)), y, Math.round(Math.max(...xs) - Math.min(...xs)) + 1, c); } }
      drawBitmap(x, y, bm, w, h, c) { const bpr = Math.ceil(w / 8); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (((bm[j * bpr + (i >> 3)] || 0) >> (7 - (i & 7))) & 1) this.drawPixel(x + i, y + j, c === undefined ? 1 : c); }
      write(ch) {
        if (typeof ch === 'number') ch = String.fromCharCode(ch);
        const ts = this.ts;
        if (ch === '\n') { this.cx = 0; this.cy += 8 * ts; return; } if (ch === '\r') return;
        if (this.wrap && this.cx + 6 * ts > this.W) { this.cx = 0; this.cy += 8 * ts; }
        const code = ch.charCodeAt(0), g = WL.GLYPHS[code - 32] || WL.GLYPHS[31];
        for (let i = 0; i < 5; i++) for (let j = 0; j < 7; j++) { const on = (g[i] >> j) & 1; if (on) this.fillRect(this.cx + i * ts, this.cy + j * ts, ts, ts, this.fg); else if (this.bg !== this.fg && this.bgSet) this.fillRect(this.cx + i * ts, this.cy + j * ts, ts, ts, this.bg); }
        this.cx += 6 * ts;
      }
      print(x, f) { for (const ch of toStr(x, f)) this.write(ch); }
      println(x, f) { if (x !== undefined) this.print(x, f); this.write('\n'); }
    };
    const oledSetColor = L.Adafruit_SSD1306.prototype.setTextColor;
    L.Adafruit_SSD1306.prototype.setTextColor = function (c, bg) { this.fg = c; if (bg !== undefined) { this.bg = bg; this.bgSet = true; } else this.bgSet = false; };

    L.Stepper = class {
      constructor(spr, a, b, c, d) { this.spr = spr; this.pins = [a, b, c, d].filter((x) => x !== undefined); this.rpm = 10; this.phase = 0; this.pins.forEach((p) => rt.pinMode(p, 1)); }
      setSpeed(r) { this.rpm = Math.max(1, r); }
      *step(n) {
        n = Math.trunc(n); const dir = Math.sign(n), cnt = Math.abs(n), per = 60000 / (this.spr * this.rpm);
        const seq = this.pins.length === 4 ? [[1, 0, 1, 0], [0, 1, 1, 0], [0, 1, 0, 1], [1, 0, 0, 1]] : [[1, 0], [0, 1], [0, 1], [1, 0]];
        for (let i = 0; i < cnt; i++) { this.phase = (this.phase + dir + 4) % 4; const s = seq[this.phase]; this.pins.forEach((p, k) => rt.digitalWrite(p, s[k])); yield* R.delayGen(per); }
      }
    };

    L.Adafruit_NeoPixel = class {
      constructor(n, pin) { this.n = n; this.pin = pin; this.cols = Array.from({ length: n }, () => '#000000'); this.bri = 255; }
      begin() { rt.pinMode(this.pin, 1); } setBrightness(b) { this.bri = b; } clear() { this.cols.fill('#000000'); } numPixels() { return this.n; }
      static Color(r, g, b) { return ((r & 255) << 16) | ((g & 255) << 8) | (b & 255); }
      Color(r, g, b) { return ((r & 255) << 16) | ((g & 255) << 8) | (b & 255); }
      setPixelColor(i, r, g, b) { if (i < 0 || i >= this.n) return; let c = r; if (g !== undefined) c = ((r & 255) << 16) | ((g & 255) << 8) | (b & 255); const k = this.bri / 255; this.cols[i] = '#' + [(c >> 16) & 255, (c >> 8) & 255, c & 255].map((v) => Math.round(v * k).toString(16).padStart(2, '0')).join(''); }
      fill(c) { for (let i = 0; i < this.n; i++) this.setPixelColor(i, c); }
      show() { sim.neo[this.pin] = this.cols.slice(); sim.dirty = true; }
      ColorHSV(h) { const s = (h / 65536) * 6, i = Math.floor(s) % 6, f = s - Math.floor(s), q = Math.round(255 * (1 - f)), t = Math.round(255 * f); const c = [[255, t, 0], [q, 255, 0], [0, 255, t], [0, q, 255], [t, 0, 255], [255, 0, q]][i]; return (c[0] << 16) | (c[1] << 8) | c[2]; }
    };
    Object.assign(L, { SSD1306_SWITCHCAPVCC: 2, SSD1306_EXTERNALVCC: 1, SSD1306_WHITE: 1, SSD1306_BLACK: 0, SSD1306_INVERSE: 2, WHITE: 1, BLACK: 0, INVERSE: 2, NEO_GRB: 82, NEO_RGB: 6, NEO_KHZ800: 0, NEO_KHZ400: 256 });

    /* ---- Adafruit MQTT (Adafruit IO) ---- */
    const aioErr = { 0: 'Connection successful', 1: 'The Server does not support the requested version of MQTT', 2: 'The Client identifier is correct UTF-8 but not allowed by the Server', 3: 'The MQTT service is unavailable', 4: 'The data in the user name or password is malformed', 5: 'Not authorized to connect', [-1]: 'Connection failed – check Wi-Fi, server name and port' };
    let aioN = 0;
    L.Adafruit_MQTT_Client = class {
      constructor(cl, server, port, a, b, c) {
        this.host = toStr(server); this.port = port;
        if (c !== undefined) { this.cid = toStr(a); this.user = toStr(b); this.key = toStr(c); } else { this.cid = ''; this.user = a === undefined ? '' : toStr(a); this.key = b === undefined ? '' : toStr(b); }
        this.subs = []; this.id = ''; this.st = -1;
      }
      *connect() {
        this.id = this.cid || 'aio-' + (++aioN);
        yield* R.delayGen(200 + WL.net.cfg.latency * 2);
        const r = WL.net.mqttConnect(this.id, this.host, this.port, this.user, this.key);
        this.st = r === 0 ? 0 : r > 0 ? r : -1;
        if (r === 0) for (const s of this.subs) WL.net.mqttSubscribe(this.id, s.topic);
        return this.st;
      }
      connected() { return WL.net.mqttAlive(this.id); }
      ping() { return this.connected(); }
      disconnect() { WL.net.mqttDisconnect(this.id); return true; }
      subscribe(s) { if (!s) return false; if (!this.subs.includes(s)) this.subs.push(s); if (this.connected()) WL.net.mqttSubscribe(this.id, s.topic); return true; }
      unsubscribe(s) { this.subs = this.subs.filter((x) => x !== s); return true; }
      connectErrorString(c) { return aioErr[c] || 'Unknown error ' + c; }
      *readSubscription(timeout) {
        const end = R.t + (timeout || 0);
        for (;;) {
          const c = WL.net.clients[this.id];
          if (c && c.alive) while (c.inbox.length) {
            const m = c.inbox.shift(), s = this.subs.find((x) => x.topic === m.topic || WL.net.topicMatch(x.topic, m.topic));
            if (s) { s.lastread = m.payload; s.datalen = m.payload.length; if (s.cb) { const g = s.cb(m.payload); if (g && g.next) yield* g; } return s; }
          }
          if (R.t >= end) return null;
          yield* R.delayGen(5);
        }
      }
    };
    L.Adafruit_MQTT_Publish = class {
      constructor(mq, topic) { this.mq = mq; this.topic = toStr(topic); }
      publish(v) {
        const mq = this.mq; if (!mq.connected()) return false;
        const p = typeof v === 'number' && !Number.isInteger(v) ? v.toFixed(2) : toStr(v);
        return WL.net.mqttPublish(mq.id, this.topic, p, false);
      }
    };
    L.Adafruit_MQTT_Subscribe = class { constructor(mq, topic) { this.mq = mq; this.topic = toStr(topic); this.lastread = ''; this.datalen = 0; this.cb = null; } setCallback(f) { this.cb = f; } };
    L.MQTT_CONN_KEEPALIVE = 300; L.MQTT_ERR = 0;

    /* ---- OneWire + DallasTemperature (DS18B20) ---- */
    L.OneWire = class { constructor(pin) { this.pin = rt.__int(pin); } };
    L.DeviceAddress = class { constructor() { this.found = false; this.pin = -1; } };
    const dsWarn = new Set();
    L.DallasTemperature = class {
      constructor(ow) { this.ow = ow; this.res = 12; this.n = 0; this.t = null; }
      _p() {
        const p = sim.partOnPin(['ds18b20'], 'DQ', this.ow.pin); if (!p) return null;
        if (!sim.partPowered(p, 'VDD', 'GND')) return null;
        if (sim.V(p.id + '.DQ') < 0.6 * sim.V(p.id + '.VDD')) { if (!dsWarn.has(p.id)) { dsWarn.add(p.id); R.io.log('⚠ DS18B20: the DATA line is not pulled up – connect a 4.7 kΩ resistor between DQ and VDD (3.3 V/5 V). The sensor will not be found.'); } return null; }
        return p;
      }
      begin() { this.n = this._p() ? 1 : 0; }
      getDeviceCount() { this.n = this._p() ? 1 : 0; return this.n; } getDS18Count() { return this.getDeviceCount(); }
      setResolution(a, b) { if (typeof a === 'number') this.res = a; else if (b !== undefined) this.res = b; } getResolution() { return this.res; }
      setWaitForConversion() {} setCheckForConversion() {}
      *requestTemperatures() { yield* R.delayGen(750 / (1 << (12 - this.res))); const p = this._p(); this.t = p ? +p.props.temp : null; return true; }
      _c(i) { const p = this._p(); if (!p || this.t === null) return -127; const q = 0.0625 * (1 << (12 - this.res)); return Math.round(this.t / q) * q; }
      getTempCByIndex(i) { return i > 0 ? -127 : this._c(); } getTempC() { return this._c(); }
      getTempFByIndex(i) { const c = this.getTempCByIndex(i); return c === -127 ? -196.6 : c * 1.8 + 32; } getTempF() { const c = this._c(); return c === -127 ? -196.6 : c * 1.8 + 32; }
      getAddress(addr, i) { const p = i === 0 ? this._p() : null; if (p && addr) { addr.found = true; addr[0] = 0x28; } return !!p; }
      isConnected() { return !!this._p(); }
    };
    L.DEVICE_DISCONNECTED_C = -127; L.DEVICE_DISCONNECTED_F = -196.6; L.DEVICE_DISCONNECTED_RAW = -7040;
    return L;
  };
})();
