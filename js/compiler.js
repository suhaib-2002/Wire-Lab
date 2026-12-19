/* WireLab – Arduino C++ (sketch subset) -> JavaScript generator code.
   - every user function becomes a generator, delay() etc. become `yield*`
   - each statement line gets a debugger hook (breakpoints / stepping / locals)
   - loops get a budget yield so an endless `while(1);` can never freeze the page            */
(function () {
  const WL = (globalThis.WL = globalThis.WL || {});

  const MOD = '(?:(?:const|static|volatile|unsigned|signed|inline|extern)\\s+)*';
  const BASE = '(?:long\\s+long|long\\s+int|int|long|short|float|double|char|byte|bool|boolean|String|void|uint8_t|uint16_t|uint32_t|uint64_t|int8_t|int16_t|int32_t|int64_t|size_t|word|auto|IPAddress)\\b';
  const TYPE = MOD + BASE + '(?:\\s*[*&]+)?';
  const CLASSES = ['Servo', 'DHT', 'WiFiClient', 'WiFiClientSecure', 'PubSubClient', 'LiquidCrystal_I2C', 'HTTPClient', 'BlynkTimer', 'SimpleTimer', 'WiFiServer', 'Adafruit_SSD1306', 'Stepper', 'Adafruit_NeoPixel', 'Adafruit_MQTT_Client', 'Adafruit_MQTT_Publish', 'Adafruit_MQTT_Subscribe', 'OneWire', 'DallasTemperature', 'DeviceAddress', 'Adafruit_BME680', 'Adafruit_BME280', 'Adafruit_ADS1115', 'Adafruit_ADS1015', 'SoftwareSerial'];
  const GEN_METHODS = ['run', 'loop', 'connect', 'GET', 'POST', 'PUT', 'sendRequest', 'waitForConnectResult', 'step', 'readSubscription', 'requestTemperatures', 'performReading', 'readADC_SingleEnded', 'readADC_Differential_0_1', 'readADC_Differential_2_3'];

  const HEADERS = {
    'Arduino.h': 'all', 'Wire.h': 'all', 'SPI.h': 'all', 'Servo.h': ['uno', 'nano', 'mega', 'esp8266'], 'ESP32Servo.h': ['esp32'],
    'DHT.h': 'all', 'DHT_U.h': 'all', 'Adafruit_Sensor.h': 'all', 'LiquidCrystal_I2C.h': 'all', 'PubSubClient.h': ['esp32', 'esp8266'],
    'WiFi.h': ['esp32'], 'WiFiClient.h': ['esp32', 'esp8266'], 'WiFiClientSecure.h': ['esp32', 'esp8266'], 'HTTPClient.h': ['esp32'],
    'ESP8266WiFi.h': ['esp8266'], 'ESP8266HTTPClient.h': ['esp8266'], 'BlynkSimpleEsp32.h': ['esp32'], 'BlynkSimpleEsp8266.h': ['esp8266'],
    'SimpleTimer.h': 'all', 'Adafruit_SSD1306.h': 'all', 'Adafruit_GFX.h': 'all', 'Stepper.h': 'all', 'OneWire.h': 'all', 'Adafruit_BME680.h': 'all', 'Adafruit_BME280.h': 'all', 'Adafruit_ADS1X15.h': 'all', 'Adafruit_ADS1015.h': 'all', 'SoftwareSerial.h': 'all', 'DallasTemperature.h': 'all', 'Adafruit_MQTT.h': ['esp32', 'esp8266'], 'Adafruit_MQTT_Client.h': ['esp32', 'esp8266'], 'Adafruit_NeoPixel.h': 'all', 'U8g2lib.h': [], 'EEPROM.h': 'all', 'math.h': 'all', 'stdio.h': 'all', 'string.h': 'all', 'stdlib.h': 'all', 'WiFiUdp.h': ['esp32', 'esp8266'],
  };

  function findClose(s, i) {
    let d = 0;
    for (let j = i; j < s.length; j++) {
      const c = s[j];
      if (c === '(' || c === '[' || c === '{') d++;
      else if (c === ')' || c === ']' || c === '}') { d--; if (d === 0) return j; }
    }
    return -1;
  }
  function splitTop(s) {
    const out = []; let d = 0, cur = '';
    for (const c of s) {
      if (c === '(' || c === '[' || c === '{') d++;
      else if (c === ')' || c === ']' || c === '}') d--;
      if (c === ',' && d === 0) { out.push(cur); cur = ''; } else cur += c;
    }
    out.push(cur); return out;
  }
  function operandEnd(s, i) {
    while (s[i] === ' ') i++;
    if ('-!~+'.includes(s[i])) i++;
    if (s[i] === '(') { const e = findClose(s, i); i = e < 0 ? s.length : e + 1; }
    else if (s[i] === '\u0001') { while (i < s.length && s[i] !== '\u0002') i++; return i + 1; }
    else while (i < s.length && /[\w.]/.test(s[i])) i++;
    for (;;) {
      if (s[i] === '(' || s[i] === '[') { const e = findClose(s, i); i = e < 0 ? s.length : e + 1; }
      else if (s[i] === '.' && /\w/.test(s[i + 1] || '')) { i++; while (i < s.length && /\w/.test(s[i])) i++; }
      else break;
    }
    return i;
  }

  /* strip comments, protect string/char literals as \u0001N\u0002 placeholders */
  function lexClean(src) {
    let out = '', i = 0; const n = src.length, strs = [];
    while (i < n) {
      const c = src[i], d = src[i + 1];
      if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') i++; continue; }
      if (c === '/' && d === '*') { i += 2; while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { if (src[i] === '\n') out += '\n'; i++; } i += 2; continue; }
      if (c === '"') {
        let j = i + 1, s = '"';
        while (j < n && src[j] !== '"' && src[j] !== '\n') { if (src[j] === '\\') { s += src[j] + (src[j + 1] || ''); j += 2; } else { s += src[j]; j++; } }
        strs.push(s + '"'); out += '\u0001' + (strs.length - 1) + '\u0002'; i = j + 1; continue;
      }
      if (c === "'") {
        let j = i + 1, s = '';
        while (j < n && src[j] !== "'" && src[j] !== '\n') { if (src[j] === '\\') { s += src[j] + (src[j + 1] || ''); j += 2; } else { s += src[j]; j++; } }
        strs.push('"' + s.replace(/\\.|"/g, (m) => (m === '"' ? '\\"' : m)) + '"'); out += '\u0001' + (strs.length - 1) + '\u0002'; i = j + 1; continue;
      }
      if (c === '/' && WL.guard.regexStart(out)) strs.bad = 'regular expressions are not supported in sketches';
      out += c; i++;
    }
    return { code: out, strs };
  }

  const CASTS = {
    int: '__int', long: '__int', short: '__int', 'long long': '__int', int16_t: '__int', int32_t: '__int', int64_t: '__int', size_t: '__u32', 'unsigned int': '__u32', 'unsigned long': '__u32', uint32_t: '__u32',
    uint16_t: '__u16', word: '__u16', 'unsigned short': '__u16', byte: '__u8', uint8_t: '__u8', int8_t: '__i8', float: '__flt', double: '__flt', char: '__chr', bool: '__bool', boolean: '__bool', 'unsigned char': '__u8',
  };

  const lineOf0 = (s, i) => s.slice(0, i).split('\n').length;

  function compile(src, boardId) {
    const errors = [], warnings = [];
    src = src.replace(/[\r\u0001\u0002]/g, '');
    const lc = lexClean(src);
    let code = lc.code; const strs = lc.strs;
    if (strs.bad) errors.push({ line: 0, msg: strs.bad });
    const reserved = /(?<![\w$])__\w*/.exec(code);
    if (reserved) errors.push({ line: lineOf0(code, reserved.index), msg: `'${reserved[0]}' is a reserved name` });
    const funcs = new Set(), intVars = new Set(), floatVars = new Set(), globals = [], blynk = {};
    const lineOf = (idx) => code.slice(0, idx).split('\n').length;

    /* ---- preprocessor ---- */
    const includes = [];
    code = code.split('\n').map((line, ln) => {
      const m = /^\s*#\s*(\w+)\s*(.*)$/.exec(line);
      if (!m) return line;
      const dir = m[1], rest = m[2].trim();
      if (dir === 'include') {
        const h = /[<"]\s*([^>"]+?)\s*[>"]/.exec(rest) || /\u0001(\d+)\u0002/.exec(rest);
        let name = h ? h[1] : rest;
        if (/^\d+$/.test(name) && /\u0001/.test(rest)) name = strs[+name].replace(/"/g, '');
        includes.push({ name, line: ln + 1 });
        return '';
      }
      if (dir === 'define') {
        const f = /^(\w+)\(([^)]*)\)\s+(.*)$/.exec(rest);
        if (f) return `const ${f[1]} = (${f[2]}) => (${f[3]});`;
        const d = /^(\w+)\s*(.*)$/.exec(rest);
        if (d) return `const ${d[1]} = ${d[2] === '' ? '1' : d[2]};`;
      }
      return '';
    }).join('\n');
    // adjacent string literals / macro + literal  ("a" "b",  AIO_USER "/feeds/x")
    for (let k = 0; k < 4; k++) code = code.replace(/(\u0001\d+\u0002)[ \t]+(\u0001\d+\u0002)/g, (m, a, b) => { strs.push(strs[+/\d+/.exec(a)[0]].slice(0, -1) + strs[+/\d+/.exec(b)[0]].slice(1)); return '\u0001' + (strs.length - 1) + '\u0002'; });
    code = code.replace(/\b([A-Z][A-Z0-9_]{2,})[ \t]+(\u0001\d+\u0002)/g, '$1 + $2').replace(/(\u0001\d+\u0002)[ \t]+([A-Z][A-Z0-9_]{2,})\b/g, '$1 + $2');

    for (const inc of includes) {
      const ok = HEADERS[inc.name];
      if (ok === undefined) errors.push({ line: inc.line, msg: `fatal error: ${inc.name}: No such file or directory (library not available in WireLab)` });
      else if (ok !== 'all' && !ok.includes(boardId)) {
        let hint = '';
        if (inc.name === 'WiFi.h' && boardId === 'esp8266') hint = ' – on ESP8266 use <ESP8266WiFi.h>';
        else if (/WiFi|PubSub|HTTP|Blynk/.test(inc.name) && (boardId === 'uno' || boardId === 'nano' || boardId === 'mega')) hint = ' – this board has no Wi-Fi. Choose an ESP32 or ESP8266 board';
        else if (inc.name === 'Servo.h' && boardId === 'esp32') hint = ' – on ESP32 use <ESP32Servo.h>';
        errors.push({ line: inc.line, msg: `fatal error: ${inc.name}: No such file or directory${hint}` });
      }
    }

    /* ---- misc rewrites ---- */
    code = code.replace(/\b(IRAM_ATTR|ICACHE_RAM_ATTR|ARDUINO_ISR_ATTR|PROGMEM)\b/g, '');
    code = code.replace(/\bF\(\s*(\u0001\d+\u0002)\s*\)/g, '$1').replace(/\bPSTR\(\s*(\u0001\d+\u0002)\s*\)/g, '$1');
    code = code.replace(/\byield\s*\(\s*\)/g, 'delay(0)');
    code = code.replace(/\b(\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)(?:[uU]?[lL]{1,2}|[uU]|[fF])\b/g, '$1').replace(/\b(0[xX][0-9a-fA-F]+)[uUlL]+\b/g, '$1');
    code = code.replace(/\bNULL\b|\bnullptr\b/g, 'null');
    code = code.replace(/\.length\s*\(\s*\)/g, '.length');
    code = code.replace(/\bsizeof\s*\(\s*(\w+)\s*\)\s*\/\s*sizeof\s*\(\s*\1\s*\[\s*0\s*\]\s*\)/g, '$1.length');

    /* ---- casts ---- */
    const castRe = new RegExp('(?<![\\w\\]\\)])\\(\\s*(unsigned\\s+long|unsigned\\s+int|unsigned\\s+short|unsigned\\s+char|long\\s+long|int|long|short|float|double|byte|char|uint8_t|uint16_t|uint32_t|int8_t|int16_t|int32_t|int64_t|bool|boolean|size_t|word)\\s*(\\*?)\\s*\\)\\s*(?=[\\w(!~\\u0001])', 'g');
    for (let guard = 0; guard < 500; guard++) {
      castRe.lastIndex = 0;
      const m = castRe.exec(code); if (!m) break;
      const t = m[1].replace(/\s+/g, ' ');
      const start = m.index, opStart = start + m[0].length, end = operandEnd(code, opStart);
      const fn = m[2] ? '__cstr' : CASTS[t] || '__int';
      code = code.slice(0, start) + fn + '(' + code.slice(opStart, end) + ')' + code.slice(end);
    }

    /* ---- Blynk macros ---- */
    code = code.replace(/\bBLYNK_WRITE\s*\(\s*V(\d+)\s*\)\s*\{/g, (m, n) => { blynk[n] = 'BLYNK_WRITE_V' + n; funcs.add('BLYNK_WRITE_V' + n); return `function* BLYNK_WRITE_V${n}(param) {`; });
    code = code.replace(/\bBLYNK_CONNECTED\s*\(\s*\)\s*\{/g, () => { blynk.connected = 'BLYNK_CONNECTED'; funcs.add('BLYNK_CONNECTED'); return 'function* BLYNK_CONNECTED() {'; });

    /* ---- C string helpers that write into a buffer ---- */
    code = code.replace(/\bsn?printf\s*\(\s*(\w+)\s*,\s*(?:(?:[^,()]|\([^()]*\))+,\s*(?=\u0001))?/g, (m, v) => `${v} = __printf(`);
    code = code.replace(/\bstrcpy\s*\(\s*(\w+)\s*,/g, '$1 = __strcpy(').replace(/\bstrcat\s*\(\s*(\w+)\s*,/g, '$1 = __strcat($1,');
    code = code.replace(/\bdtostrf\s*\(([^,]+),([^,]+),([^,]+),\s*(\w+)\s*\)/g, '$4 = __dtostrf($1,$2,$3)');

    /* ---- function definitions ---- */
    const LB = '(?<=(?:^|[;{}])[ \\t]*)';
    const fnRe = new RegExp(LB + '(' + TYPE + ')\\s+(\\w+)\\s*\\(([^()]*)\\)(\\s*)\\{', 'gm');
    code = code.replace(fnRe, (m, type, name, params, ws) => {
      const ind = '';
      const ps = splitTop(params).map((p) => {
        p = p.trim(); if (!p || p === 'void') return '';
        let def = ''; const eq = p.indexOf('=');
        if (eq >= 0) { def = ' ' + p.slice(eq); p = p.slice(0, eq); }
        const mm = /(\w+)\s*(?:\[\s*\d*\s*\]\s*)*$/.exec(p);
        const nm = mm ? mm[1] : p;
        if (/\b(int|long|byte|short|uint\w*|int\w*)\b/.test(p) && !/[*\[]/.test(p)) intVars.add(nm);
        if (/\b(float|double)\b/.test(p) && !/[*\[]/.test(p)) floatVars.add(nm);
        return nm + def;
      }).filter(Boolean).join(', ');
      funcs.add(name);
      return `${ind}function* ${name}(${ps})${ws}{`;
    });
    // prototypes
    code = code.replace(new RegExp(LB + TYPE + '\\s+\\w+\\s*\\([^()]*\\)\\s*;', 'gm'), (m) => m.replace(/[^\n]/g, ''));

    /* ---- object declarations ---- */
    const objRe = new RegExp(LB + '(?:static\\s+|const\\s+)?(' + CLASSES.join('|') + ')(?:<[^>]*>)?\\s+(\\w+)\\s*(?:\\(([^;]*)\\))?\\s*;', 'gm');
    // track depth for globals
    const depthAt = (idx) => { let d = 0; for (let k = 0; k < idx; k++) { if (code[k] === '{') d++; else if (code[k] === '}') d--; } return d; };
    code = code.replace(objRe, (m, cls, name, args, off) => {
      const ind = '';
      if (depthAt(off) === 0) globals.push(name);
      return `${ind}let ${name} = new ${cls}(${(args || '').replace(/&(\w+)/g, '$1')});`;
    });
    code = code.replace(new RegExp(LB + '(' + CLASSES.join('|') + ')\\s+(\\w+)\\s*=\\s*\\1\\(([^;]*)\\)\\s*;', 'gm'), (m, cls, name, args, off) => {
      if (depthAt(off) === 0) globals.push(name);
      return `let ${name} = new ${cls}(${args.replace(/&(\w+)/g, '$1')});`;
    });

    code = code.replace(new RegExp(LB + '(?:Adafruit_MQTT_Subscribe|Adafruit_MQTT_Publish|Adafruit_MQTT_Client)\\s*\\*\\s*(\\w+)\\s*(?:=\\s*([^;]*))?;', 'gm'), (m, name, init, off) => {
      if (depthAt(off) === 0) globals.push(name);
      return `let ${name} = ${init ? init.replace(/&(?=\\w)/g, '') : 'null'};`;
    });
    {
      const objNames = []; code.replace(/let (\w+) = new (?:Adafruit_MQTT_\w+|WiFiClient\w*|PubSubClient)\(/g, (m, n) => objNames.push(n));
      if (objNames.length) code = code.replace(new RegExp('(?<![&\\w)\\]])&(' + objNames.join('|') + ')\\b', 'g'), '$1');
    }

    /* ---- variable declarations ---- */
    {
      const declRe = new RegExp('(?<![\\w.])(' + TYPE + ')\\s+(?=\\w+\\s*(?:\\[[^\\]]*\\]\\s*)*(?:=|;|,))', 'g');
      let out = '', pos = 0, depth = 0, dpos = 0, m;
      while ((m = declRe.exec(code))) {
        const start = m.index, bodyStart = start + m[0].length;
        // find end of declaration at depth 0 (';' or unmatched ')')
        let d = 0, e = bodyStart;
        for (; e < code.length; e++) {
          const c = code[e];
          if (c === '(' || c === '[' || c === '{') d++;
          else if (c === ')' || c === ']' || c === '}') { d--; if (d < 0) break; }
          else if (c === ';' && d === 0) break;
        }
        for (; dpos < start; dpos++) { if (code[dpos] === '{') depth++; else if (code[dpos] === '}') depth--; }
        const typeStr = m[1];
        const isFloat = /\b(float|double)\b/.test(typeStr), isInt = /\b(int|long|short|byte|uint\w*|int\w*|size_t|word)\b/.test(typeStr) && !isFloat;
        const isStr = /\b(String)\b/.test(typeStr) || /\bchar\b/.test(typeStr) || /IPAddress/.test(typeStr);
        const isBool = /\b(bool|boolean)\b/.test(typeStr);
        const ptr = /[*]/.test(typeStr);
        const decls = splitTop(code.slice(bodyStart, e)).map((dd) => {
          const mm = /^(\s*)(\w+)\s*((?:\[[^\]]*\]\s*)*)\s*(?:=\s*([\s\S]*))?$/.exec(dd);
          if (!mm) return dd;
          const [, ws, name, dims, init] = mm;
          if (depth === 0) globals.push(name);
          const hasDims = dims.trim() !== '';
          if (!hasDims && !ptr) { if (isFloat) floatVars.add(name); else if (isInt) intVars.add(name); }
          let val;
          if (init !== undefined) {
            val = init.trim();
            if (val.startsWith('{')) val = val.replace(/\{/g, '[').replace(/\}/g, ']');
            else if (isInt && !hasDims && !ptr && !/^-?\d+$/.test(val) && !/^\u0001/.test(val) && splitTop(val).length === 1) val = `__int(${val})`;
          } else if (hasDims) {
            const ds = [...dims.matchAll(/\[\s*([^\]]*?)\s*\]/g)].map((x) => x[1]).filter(Boolean);
            val = isStr && /\bchar\b/.test(typeStr) && ds.length <= 1 ? '""' : ds.length ? `__arr(${ds.join(',')})` : '[]';
          } else val = isStr ? '""' : isBool ? 'false' : '0';
          if (isInt && !hasDims && !ptr && init !== undefined && /^\[/.test(val)) val = val;
          return `${ws}${name} = ${val}`;
        });
        out += code.slice(pos, start) + 'let ' + decls.join(',').replace(/^\s+/, '');
        pos = e; declRe.lastIndex = e;
      }
      code = out + code.slice(pos);
    }

    // millis()/1000 is integer division in C++ (unsigned long / int)
    code = code.replace(/(?<![\w.$*\/%+-])\s*\b(millis|micros)\(\)\s*\/\s*(\d+)(?![\d.])/g, (mm, f, n) => ` __int(${f}() / ${n})`);
    /* ---- int-typed assignments truncate (integer division) ---- */
    if (intVars.size) {
      const names = [...intVars].filter((n) => !floatVars.has(n));
      if (names.length) {
        const re = new RegExp('(?<![\\w.$])(' + names.join('|') + ')\\s*(=|\\+=|-=|\\*=|\\/=|%=)(?!=)([^;{}]*);', 'g');
        code = code.replace(re, (m, n, op, rest) => {
          const r = rest.trim();
          if (!r || r.startsWith('__int(') || /^-?\d+$/.test(r) || splitTop(r).length > 1) return m;
          if (/^(true|false)$/.test(r)) return m;
          return op === '=' ? `${n} = __int(${r});` : `${n} = __int(${n} ${op[0]} (${r}));`;
        });
      }
    }
    if (floatVars.size) {
      const names = [...floatVars].filter((n) => !intVars.has(n));
      if (names.length) {
        const re = new RegExp('\\b(Serial\\d?\\.(?:print|println)|String)\\(\\s*(' + names.join('|') + ')\\s*(\\)|,)', 'g');
        code = code.replace(re, (m, fn, n, end) => `${fn}(__F(${n})${end === ',' ? ',' : ')'}`);
      }
    }

    /* ---- yield* wrapping of blocking calls ---- */
    const genNames = [...funcs, 'delay', 'delayMicroseconds'];
    function wrapCalls(s, re, wrapStart) {
      let out = '', pos = 0, m;
      re.lastIndex = 0;
      while ((m = re.exec(s))) {
        const openIdx = m.index + m[0].length - 1;
        const close = findClose(s, openIdx);
        if (close < 0) break;
        const inner = wrapCalls(s.slice(openIdx + 1, close), new RegExp(re.source, re.flags), wrapStart);
        out += s.slice(pos, m.index) + '(yield* ' + s.slice(m.index, openIdx + 1) + inner + '))';
        pos = close + 1; re.lastIndex = pos;
      }
      return out + s.slice(pos);
    }
    code = wrapCalls(code, new RegExp('(?<![\\w.$])(?<!function\\*\\s+)(?:' + genNames.join('|') + ')\\s*\\(', 'g'));
    code = wrapCalls(code, new RegExp('(?<![\\w.$])[A-Za-z_]\\w*(?:\\.\\w+)*\\.(?:' + GEN_METHODS.join('|') + ')\\s*\\(', 'g'));
    code = wrapCalls(code, /(?<![\w.$])Blynk\.begin\s*\(/g);

    /* ---- loop budget ---- */
    const BUD = 'if(++__n>30000){__n=0;yield 0;}';
    code = code.replace(/\bdo\s*\{/g, (m) => m + BUD);
    {
      const re = /(?<![\w$])(?:while|for)\s*\(/g; let out = '', pos = 0, m;
      while ((m = re.exec(code))) {
        const op = m.index + m[0].length - 1, cl = findClose(code, op); if (cl < 0) break;
        let k = cl + 1; while (/\s/.test(code[k] || '')) k++;
        if (code[k] === '{') { out += code.slice(pos, k + 1) + BUD; pos = k + 1; re.lastIndex = pos; }
      }
      code = out + code.slice(pos);
    }

    /* ---- per-line debugger hooks ---- */
    {
      const lines = code.split('\n'); let depth = 0, paren = 0, lastCh = ';', locals = [];
      for (let i = 0; i < lines.length; i++) {
        const t = lines[i].trim(); if (!t) continue;
        const fh = /^function\*\s+\w+\s*\(([^)]*)\)/.exec(t);
        if (depth === 0 && fh) locals = fh[1].split(',').map((x) => x.trim().replace(/\s*=.*$/, '')).filter(Boolean);
        const can = depth >= 1 && paren === 0 && /[;{}:]/.test(lastCh) && !/^(\}|else\b|case\b|default\b|catch\b|function\*)/.test(t);
        if (can) {
          const loc = locals.map((n) => `${n}:__v(()=>${n})`).join(',');
          lines[i] = lines[i].replace(/^(\s*)/, `$1if(__d.chk(${i + 1}))yield* __d.brk(${i + 1},()=>({${loc}}));`);
        }
        if (depth >= 1) for (const mm of lines[i].matchAll(/\blet\s+(\w+)/g)) if (!locals.includes(mm[1])) locals.push(mm[1]);
        for (const c of t) { if (c === '{') depth++; else if (c === '}') depth--; else if (c === '(') paren++; else if (c === ')') paren--; }
        lastCh = t[t.length - 1];
      }
      code = lines.join('\n');
    }

    /* ---- sandbox checks ---- */
    const unsafe = WL.guard.check(code);
    if (unsafe) errors.push({ line: 0, msg: unsafe });
    code = WL.guard.numericIndexes(code);

    /* ---- restore strings ---- */
    code = code.replace(/\u0001(\d+)\u0002/g, (m, n) => strs[+n]);

    if (!funcs.has('setup')) errors.push({ line: 1, msg: "undefined reference to `setup'" });
    if (!funcs.has('loop')) errors.push({ line: 1, msg: "undefined reference to `loop'" });

    const uniqGlobals = [...new Set(globals)].filter((g) => g !== '');
    const js = `with(__scope){let __n=0;${code}\nreturn {setup:typeof setup==='function'?setup:null,loop:typeof loop==='function'?loop:null,vars:()=>({${uniqGlobals.map((g) => `${g}:__v(()=>${g})`).join(',')}}),blynk:{${Object.keys(blynk).filter((k) => k !== 'connected').map((k) => `${k}:BLYNK_WRITE_V${k}`).join(',')}},connected:${blynk.connected ? 'BLYNK_CONNECTED' : 'null'}};}`;
    let fn = null;
    if (!errors.length) {
      try { const run = new Function('__scope', js); fn = (rt) => { rt.__idx = WL.guard.index; return run(WL.guard.scope(rt)); }; } catch (e) { errors.push({ line: 0, msg: 'syntax error: ' + e.message }); }
    }
    return { ok: errors.length === 0, errors, js, fn, globals: uniqGlobals, includes: includes.map((i) => i.name) };
  }
  WL.compile = compile;
})();
