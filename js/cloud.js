/* WireLab – virtual network: Wi-Fi access points, internet, MQTT broker, Blynk server, HTTP */
(function () {
  const WL = (globalThis.WL = globalThis.WL || {});

  const defaults = () => ({
    aps: [
      { ssid: 'WireLab-WiFi', pass: 'wirelab123', rssi: -52, enabled: true, open: false },
      { ssid: 'Wokwi-GUEST', pass: '', rssi: -58, enabled: true, open: true },
      { ssid: 'CoffeeShop-Free', pass: '', rssi: -67, enabled: true, open: true },
      { ssid: 'Neighbor_5G', pass: 'secret99', rssi: -81, enabled: true, open: false },
    ],
    internet: true, brokerUp: true, blynkUp: true, latency: 80, loss: 0,
    brokers: ['io.adafruit.com', 'test.mosquitto.org', 'broker.hivemq.com', 'broker.emqx.io', 'mqtt.eclipseprojects.io', 'localhost', '192.168.1.50'],
    blynkToken: '', brokerUser: '', brokerPass: '', aioUser: 'wirelab_user', aioKey: 'aio_demoKey123',
  });

  function topicMatch(filter, topic) {
    const f = filter.split('/'), t = topic.split('/');
    for (let i = 0; i < f.length; i++) {
      if (f[i] === '#') return true;
      if (i >= t.length) return false;
      if (f[i] !== '+' && f[i] !== t[i]) return false;
    }
    return f.length === t.length;
  }

  const net = {
    cfg: defaults(), running: false, now: 0, queue: [], traffic: [], retained: {}, clients: {}, listeners: [], uiListeners: [],
    wifi: null, blynk: { connected: false, values: {}, pending: [], token: '' }, httpCount: 0,
    topicMatch,
    reset() {
      this.running = false; this.now = 0; this.queue = []; this.clients = {}; this.wifi = null; this.httpCount = 0;
      this.blynk = { connected: false, values: this.blynk.values || {}, pending: [], token: '' };
    },
    start() { this.running = true; this.now = 0; this.queue = []; },
    stop() { this.running = false; this.queue = []; this.clients = {}; this.wifi = null; this.blynk.connected = false; this.emit('state'); },
    setCfg(c) { this.cfg = Object.assign(defaults(), c || {}); this.emit('cfg'); },
    emit(type, data) { this.uiListeners.forEach((f) => f(type, data)); },
    on(fn) { this.uiListeners.push(fn); },
    log(kind, text, dir) {
      const e = { t: this.now, kind, text, dir: dir || '' };
      this.traffic.push(e); if (this.traffic.length > 600) this.traffic.shift();
      this.emit('log', e);
    },
    after(ms, fn) {
      if (!this.running) return fn();
      this.queue.push({ due: this.now + ms, fn }); this.queue.sort((a, b) => a.due - b.due);
    },
    tick(now) {
      this.now = now;
      while (this.queue.length && this.queue[0].due <= now) this.queue.shift().fn();
      // detect infrastructure going down while sessions are open
      if (!this.cfg.internet || !this.cfg.brokerUp) {
        for (const id of Object.keys(this.clients)) if (this.clients[id].alive) { this.clients[id].alive = false; this.log('MQTT', `${id}: connection lost (${!this.cfg.internet ? 'no internet' : 'broker down'})`); }
      }
      if (!this.cfg.internet || !this.cfg.blynkUp) { if (this.blynk.connected) { this.blynk.connected = false; this.log('BLYNK', 'connection lost'); this.emit('state'); } }
    },

    /* ---------- Wi-Fi ---------- */
    wifiBegin(ssid, pass) {
      const ap = this.cfg.aps.find((a) => a.ssid === ssid);
      let result, delay;
      if (!ap || !ap.enabled) { result = 1; delay = 3500; }
      else if (!ap.open && ap.pass !== pass) { result = 4; delay = 2500; }
      else if (ap.rssi < -88) { result = 4; delay = 6000; }
      else { result = 3; delay = 1200 + Math.max(0, -ap.rssi - 40) * 25 + Math.random() * 400; }
      this.wifi = { ssid, ap, t0: this.now, due: this.now + delay, result, state: 'connecting', ip: '192.168.1.' + (100 + Math.floor(Math.random() * 100)) };
      this.log('WIFI', `connecting to "${ssid}"…`);
    },
    wifiDisconnect() { if (this.wifi) this.log('WIFI', 'disconnected'); this.wifi = null; },
    wifiStatus() {
      const w = this.wifi; if (!w) return 6;
      const ap = this.cfg.aps.find((a) => a.ssid === w.ssid);
      if (w.state === 'connecting' && this.now >= w.due) {
        w.state = w.result === 3 ? 'connected' : 'failed';
        this.log('WIFI', w.result === 3 ? `connected to "${w.ssid}"  IP ${w.ip}  RSSI ${w.ap.rssi} dBm` : w.result === 1 ? `"${w.ssid}" not found (WL_NO_SSID_AVAIL)` : `connection to "${w.ssid}" failed – wrong password or weak signal (WL_CONNECT_FAILED)`);
        this.emit('state');
      }
      if (w.state === 'connected' && ap && !ap.enabled) { w.state = 'lost'; w.lostAt = this.now; this.log('WIFI', `lost connection to "${w.ssid}"`); this.emit('state'); }
      if (w.state === 'lost' && ap && ap.enabled && this.now - w.lostAt > 3000) { w.state = 'connected'; this.log('WIFI', `re-connected to "${w.ssid}"`); this.emit('state'); }
      if (w.state === 'connecting') return 6;
      if (w.state === 'connected') return 3;
      if (w.state === 'lost') return 5;
      return w.result;
    },
    wifiUp() { return this.wifiStatus() === 3; },
    rssi() { const w = this.wifi; return w && w.ap ? w.ap.rssi + Math.round((Math.random() - 0.5) * 4) : 0; },
    ip() { return this.wifi && this.wifiUp() ? this.wifi.ip : '0.0.0.0'; },

    /* ---------- MQTT ---------- */
    mqttConnect(id, host, port, user, pass) {
      if (!this.wifiUp() || !this.cfg.internet) { this.log('MQTT', `${id}: connect to ${host}:${port} failed – no network`); return -2; }
      const h = String(host).toLowerCase();
      if (!this.cfg.brokers.some((b) => b.toLowerCase() === h)) { this.log('MQTT', `${id}: DNS lookup for "${host}" failed`); return -2; }
      if (!this.cfg.brokerUp) { this.log('MQTT', `${id}: ${host}:${port} refused the connection (broker down)`); return -2; }
      if (![1883, 8883, 1884, 8884].includes(+port)) { this.log('MQTT', `${id}: nothing is listening on port ${port}`); return -2; }
      if (h === 'io.adafruit.com') {
        if (!user) { this.log('MQTT', `${id}: Adafruit IO rejected the connection (no username)`); return 5; }
        if ((this.cfg.aioUser && user !== this.cfg.aioUser) || (this.cfg.aioKey && pass !== this.cfg.aioKey) || !pass) { this.log('MQTT', `${id}: Adafruit IO: not authorized – check IO username / AIO key`); return 5; }
      } else if (this.cfg.brokerUser && (user !== this.cfg.brokerUser || pass !== this.cfg.brokerPass)) { this.log('MQTT', `${id}: bad username/password`); return 4; }
      if (!id) { this.log('MQTT', 'empty client id rejected'); return 2; }
      if (this.clients[id] && this.clients[id].alive) { this.clients[id].alive = false; this.log('MQTT', `${id}: an older session with the same client id was kicked out (duplicate client id!)`); }
      this.clients[id] = { id, host, user, alive: true, filters: [], inbox: [] };
      this.log('MQTT', `${id}: connected to ${host}:${port}`, '↔'); this.emit('state');
      return 0;
    },
    mqttAlive(id) { const c = this.clients[id]; return !!(c && c.alive && this.cfg.internet && this.cfg.brokerUp && this.wifiUp()); },
    mqttDisconnect(id) { const c = this.clients[id]; if (c && c.alive) { c.alive = false; this.log('MQTT', `${id}: disconnected`); this.emit('state'); } },
    mqttSubscribe(id, filter) {
      const c = this.clients[id]; if (!c || !c.alive) return false;
      if (!c.filters.includes(filter)) c.filters.push(filter);
      this.log('MQTT', `${id} subscribed to ${filter}`, '↓');
      for (const [t, p] of Object.entries(this.retained)) if (topicMatch(filter, t)) c.inbox.push({ topic: t, payload: p });
      return true;
    },
    mqttPublish(id, topic, payload, retain) {
      if (!this.mqttAlive(id)) return false;
      payload = String(payload);
      const cl = this.clients[id];
      if (cl && String(cl.host).toLowerCase() === 'io.adafruit.com') {
        const m = /^([^/]+)\/(feeds|groups)\/[\w.\-\/]+$/.exec(topic);
        if (!m || m[1] !== cl.user) { this.log('MQTT', `${topic}: Adafruit IO ignored the message – topics must look like ${cl.user}/feeds/<feed-key>`); return true; }
      }
      if (this.cfg.loss > 0 && Math.random() * 100 < this.cfg.loss) { this.log('MQTT', `${topic} = ${payload}   (packet lost)`, '✕'); return true; }
      this.log('MQTT', `${topic} = ${payload}${retain ? '  [retained]' : ''}`, '↑');
      this.after(this.cfg.latency, () => this.route(topic, payload, retain));
      return true;
    },
    route(topic, payload, retain) {
      if (retain) { if (payload === '') delete this.retained[topic]; else this.retained[topic] = payload; }
      for (const c of Object.values(this.clients)) {
        if (!c.alive) continue;
        if (c.filters.some((f) => topicMatch(f, topic))) c.inbox.push({ topic, payload });
      }
      for (const l of this.listeners) if (topicMatch(l.filter, topic)) l.fn(topic, payload);
    },
    dashPublish(topic, payload, retain) {
      this.log('MQTT', `[dashboard] ${topic} = ${payload}`, '↓');
      this.route(topic, String(payload), retain);
    },
    addListener(filter, fn) { const l = { filter, fn }; this.listeners.push(l); for (const [t, p] of Object.entries(this.retained)) if (topicMatch(filter, t)) fn(t, p); return l; },
    clearListeners() { this.listeners = []; },

    /* ---------- Blynk ---------- */
    blynkConnect(token) {
      if (!this.wifiUp() || !this.cfg.internet) { this.log('BLYNK', 'cannot reach blynk.cloud – no internet'); return false; }
      if (!this.cfg.blynkUp) { this.log('BLYNK', 'blynk.cloud is not responding'); return false; }
      if (!token || (this.cfg.blynkToken && token !== this.cfg.blynkToken)) { this.log('BLYNK', 'Invalid auth token'); return false; }
      this.blynk.connected = true; this.blynk.token = token;
      this.log('BLYNK', 'connected to blynk.cloud', '↔'); this.emit('state');
      return true;
    },
    blynkDeviceWrite(pin, val) {
      if (!this.blynk.connected) return;
      this.blynk.values[pin] = val;
      this.log('BLYNK', `V${pin} = ${val}`, '↑');
      this.after(this.cfg.latency, () => this.emit('blynk', { pin, val }));
    },
    blynkAppWrite(pin, val) {
      this.blynk.values[pin] = val;
      this.log('BLYNK', `[app] V${pin} = ${val}`, '↓');
      if (this.blynk.connected) this.after(this.cfg.latency, () => this.blynk.pending.push({ pin, val }));
      this.emit('blynk', { pin, val, fromApp: true });
    },
    blynkSync(pin) { if (this.blynk.values[pin] !== undefined) this.blynk.pending.push({ pin, val: this.blynk.values[pin] }); },

    /* ---------- HTTP ---------- */
    http(method, url, body) {
      if (!this.wifiUp() || !this.cfg.internet) { this.log('HTTP', `${method} ${url} → connection refused`); return { code: -1, body: '' }; }
      this.httpCount++;
      let code = 200, out = '{"ok":true}';
      if (/thingspeak/i.test(url)) out = String(this.httpCount);
      else if (/openweathermap/i.test(url)) out = '{"weather":[{"main":"Clear"}],"main":{"temp":24.6,"humidity":41},"name":"Simulated City"}';
      else if (/worldtimeapi/i.test(url)) out = '{"datetime":"' + new Date().toISOString() + '","timezone":"UTC"}';
      else if (/example\.com|httpbin/i.test(url)) out = '<html><body><h1>Example Domain</h1></body></html>';
      this.log('HTTP', `${method} ${url} → ${code}`, '↔');
      return { code, body: out };
    },
  };
  WL.net = net;
})();
