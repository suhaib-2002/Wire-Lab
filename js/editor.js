/* WireLab – small code editor: line numbers, syntax highlighting, breakpoints, current-line marker */
(function () {
  const WL = (globalThis.WL = globalThis.WL || {});
  const KW = new Set('if else for while do switch case break continue return default goto const static volatile unsigned signed extern inline struct class enum typedef new delete true false sizeof'.split(' '));
  const TY = new Set('void int long short float double char byte bool boolean String word size_t uint8_t uint16_t uint32_t uint64_t int8_t int16_t int32_t int64_t auto IPAddress'.split(' '));
  const BI = new Set('pinMode digitalWrite digitalRead analogRead analogWrite delay delayMicroseconds millis micros tone noTone pulseIn map constrain min max abs pow sqrt random randomSeed attachInterrupt detachInterrupt digitalPinToInterrupt setup loop Serial Serial1 Serial2 WiFi Blynk Wire ESP ledcSetup ledcAttachPin ledcWrite sin cos tan'.split(' '));
  const CL = new Set('Servo DHT WiFiClient WiFiClientSecure PubSubClient LiquidCrystal_I2C HTTPClient BlynkTimer SimpleTimer'.split(' '));
  const CO = new Set('HIGH LOW INPUT OUTPUT INPUT_PULLUP LED_BUILTIN WL_CONNECTED WL_DISCONNECTED WL_NO_SSID_AVAIL WL_CONNECT_FAILED RISING FALLING CHANGE PI A0 A1 A2 A3 A4 A5 DHT11 DHT22 WIFI_STA'.split(' '));
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

  function highlight(src) {
    const re = /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|("(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)|(^[ \t]*#[^\n]*)|\b(0[xX][0-9a-fA-F]+|\d+\.?\d*(?:[eE][+-]?\d+)?[uUlLfF]*)\b|\b([A-Za-z_]\w*)\b/gm;
    let out = '', pos = 0, m;
    while ((m = re.exec(src))) {
      out += esc(src.slice(pos, m.index)); pos = m.index + m[0].length;
      const t = esc(m[0]);
      if (m[1]) out += `<i class="c">${t}</i>`;
      else if (m[2]) out += `<i class="s">${t}</i>`;
      else if (m[3]) out += `<i class="p">${t}</i>`;
      else if (m[4]) out += `<i class="n">${t}</i>`;
      else {
        const w = m[5];
        if (KW.has(w)) out += `<i class="k">${t}</i>`;
        else if (TY.has(w) || CL.has(w)) out += `<i class="t">${t}</i>`;
        else if (CO.has(w) || /^V\d+$/.test(w) || /^[A-Z][A-Z0-9_]{2,}$/.test(w)) out += `<i class="x">${t}</i>`;
        else if (BI.has(w)) out += `<i class="b">${t}</i>`;
        else out += t;
      }
    }
    return out + esc(src.slice(pos));
  }

  class Editor {
    constructor(root, opts) {
      this.root = root; this.opts = opts || {}; this.lh = 20; this.bps = new Set(); this.errors = new Map(); this.cur = 0;
      root.classList.add('ed');
      root.innerHTML = `<div class="ed-gutter"><div class="ed-gin"></div></div><div class="ed-scroll"><div class="ed-box"><div class="ed-cur"></div><pre class="ed-hl"></pre><textarea class="ed-ta" spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off"></textarea></div></div>`;
      this.gutter = root.querySelector('.ed-gin'); this.scroll = root.querySelector('.ed-scroll'); this.box = root.querySelector('.ed-box');
      this.hl = root.querySelector('.ed-hl'); this.ta = root.querySelector('.ed-ta'); this.curEl = root.querySelector('.ed-cur');
      const c = document.createElement('canvas').getContext('2d'); c.font = '13px Consolas, "Courier New", monospace';
      this.cw = c.measureText('M').width || 7.8;
      this.ta.addEventListener('input', () => { this.render(); this.opts.onChange && this.opts.onChange(this.ta.value); });
      this.ta.addEventListener('keydown', (e) => this.key(e));
      this.scroll.addEventListener('scroll', () => { this.gutter.style.transform = `translateY(${-this.scroll.scrollTop}px)`; });
      root.querySelector('.ed-gutter').addEventListener('mousedown', (e) => {
        const y = e.clientY - root.querySelector('.ed-gutter').getBoundingClientRect().top + this.scroll.scrollTop;
        const line = Math.floor(y / this.lh) + 1; this.toggleBp(line);
      });
      this.ta.addEventListener('click', () => this.opts.onCursor && this.opts.onCursor());
    }
    getValue() { return this.ta.value; }
    setValue(v) { this.ta.value = v; this.render(); }
    lineCount() { return this.ta.value.split('\n').length; }
    render() {
      const v = this.ta.value, lines = v.split('\n'), n = lines.length;
      this.hl.innerHTML = highlight(v) + '\n';
      const maxLen = lines.reduce((a, l) => Math.max(a, l.replace(/\t/g, '  ').length), 0);
      this.box.style.height = Math.max(n * this.lh + 40, this.scroll.clientHeight) + 'px';
      this.box.style.width = Math.max(maxLen * this.cw + 60, this.scroll.clientWidth) + 'px';
      let g = '';
      for (let i = 1; i <= n; i++) g += `<div class="ln${this.bps.has(i) ? ' bp' : ''}${this.errors.has(i) ? ' er' : ''}${this.cur === i ? ' cu' : ''}" style="height:${this.lh}px"><span>${i}</span></div>`;
      this.gutter.innerHTML = g;
      this.hl.innerHTML = highlight(v).split('\n').map((l, i) => (this.errors.has(i + 1) ? `<u class="eu">${l || ' '}</u>` : l)).join('\n') + '\n';
    }
    toggleBp(line) {
      if (this.bps.has(line)) this.bps.delete(line); else this.bps.add(line);
      this.render(); this.opts.onBreakpoints && this.opts.onBreakpoints(this.bps);
    }
    clearBps() { this.bps.clear(); this.render(); this.opts.onBreakpoints && this.opts.onBreakpoints(this.bps); }
    setErrors(list) { this.errors = new Map(list.filter((e) => e.line > 0).map((e) => [e.line, e.msg])); this.render(); }
    setCurrent(line) {
      this.cur = line;
      this.curEl.style.display = line ? 'block' : 'none';
      if (line) {
        this.curEl.style.top = (line - 1) * this.lh + 'px'; this.curEl.style.height = this.lh + 'px';
        const top = (line - 1) * this.lh, st = this.scroll.scrollTop, h = this.scroll.clientHeight;
        if (top < st + 20 || top > st + h - 40) this.scroll.scrollTop = Math.max(0, top - h / 2);
      }
      this.render();
    }
    gotoLine(line) { this.ta.focus(); const lines = this.ta.value.split('\n'); let p = 0; for (let i = 0; i < line - 1 && i < lines.length; i++) p += lines[i].length + 1; this.ta.setSelectionRange(p, p + (lines[line - 1] || '').length); this.scroll.scrollTop = Math.max(0, (line - 4) * this.lh); }
    key(e) {
      const ta = this.ta, s = ta.selectionStart, en = ta.selectionEnd, v = ta.value;
      const edit = (from, to, text, selStart, selEnd) => {
        ta.focus(); ta.setSelectionRange(from, to);
        if (!document.execCommand('insertText', false, text)) { ta.value = v.slice(0, from) + text + v.slice(to); }
        ta.setSelectionRange(selStart, selEnd === undefined ? selStart : selEnd);
        this.render(); this.opts.onChange && this.opts.onChange(ta.value);
      };
      if (e.key === 'Tab') {
        e.preventDefault();
        if (s !== en && v.slice(s, en).includes('\n')) {
          const ls = v.lastIndexOf('\n', s - 1) + 1, block = v.slice(ls, en);
          const nb = e.shiftKey ? block.replace(/^( {1,2}|\t)/gm, '') : block.replace(/^/gm, '  ');
          edit(ls, en, nb, ls, ls + nb.length);
        } else if (e.shiftKey) { const ls = v.lastIndexOf('\n', s - 1) + 1; if (v.slice(ls, ls + 2) === '  ') edit(ls, ls + 2, '', Math.max(ls, s - 2)); }
        else edit(s, en, '  ', s + 2);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const ls = v.lastIndexOf('\n', s - 1) + 1, ind = /^[ \t]*/.exec(v.slice(ls, s))[0], before = v.slice(ls, s).trimEnd();
        const extra = before.endsWith('{') ? '  ' : '';
        if (before.endsWith('{') && v[en] === '}') edit(s, en, '\n' + ind + extra + '\n' + ind, s + 1 + ind.length + extra.length);
        else edit(s, en, '\n' + ind + extra, s + 1 + ind.length + extra.length);
      } else if (e.key === '/' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        const ls = v.lastIndexOf('\n', s - 1) + 1; let le = v.indexOf('\n', en); if (le < 0) le = v.length;
        const block = v.slice(ls, le), all = block.split('\n').every((l) => /^\s*\/\//.test(l) || !l.trim());
        const nb = block.split('\n').map((l) => (all ? l.replace(/^(\s*)\/\/ ?/, '$1') : l.replace(/^(\s*)/, '$1// '))).join('\n');
        edit(ls, le, nb, ls, ls + nb.length);
      } else if (e.key === '}' ) {
        const ls = v.lastIndexOf('\n', s - 1) + 1, line = v.slice(ls, s);
        if (/^\s+$/.test(line) && line.length >= 2) { e.preventDefault(); edit(s - 2, en, '}', s - 1); }
      } else if (e.key === '{' && s === en) {
        // no auto-close: keep it predictable
      }
    }
  }
  WL.Editor = Editor; WL.highlight = highlight;
})();
