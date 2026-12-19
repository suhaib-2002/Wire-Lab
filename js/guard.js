/* WireLab – security guards. A project file can come from someone else, so neither its data nor its sketch is trusted. */
(function () {
  const WL = (globalThis.WL = globalThis.WL || {});

  /* ---- imported project data: strip characters that could break out of HTML / SVG markup ---- */
  const strip = (v) => {
    if (typeof v === 'string') return v.replace(/[<>"`]/g, '');
    if (Array.isArray(v)) return v.map(strip);
    if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) if (k !== '__proto__') o[strip(k)] = strip(v[k]); return o; }
    return v;
  };
  const cleanProject = (p) => {
    const o = Object.assign({}, p);
    if (o.parts) o.parts = strip(o.parts);
    if (o.wires) o.wires = strip(o.wires);
    if (o.bp) o.bp = [].concat(o.bp).map((n) => +n || 0);
    if (o.dash) o.dash = [].concat(o.dash).map((w) => {
      const c = Object.assign({}, w);
      for (const k of ['id', 'x', 'y', 'w', 'h', 'min', 'max', 'pin', 'type', 'source', 'pinName', 'pinMode']) if (k in c) c[k] = strip(c[k]);
      return c;
    });
    return o;
  };

  /* ---- sketches: they see the Arduino scope only, never window / document / localStorage / fetch ---- */
  const SAFE = { Math, String, Number, Boolean, Array, parseInt, parseFloat, isNaN, isFinite, Infinity, NaN, undefined };
  const scope = (rt) => new Proxy(rt, {
    has: () => true,   // every free name in the sketch resolves here, not on the global object
    get(t, k) {
      if (typeof k === 'symbol') return undefined;
      if (Object.prototype.hasOwnProperty.call(t, k)) return t[k];
      if (Object.prototype.hasOwnProperty.call(SAFE, k)) return SAFE[k];
      throw new ReferenceError("'" + k + "' was not declared in this scope");
    },
  });
  const index = (v) => (typeof v === 'string' ? (/^\d+$/.test(v) || v.length !== 1 ? +v : v.charCodeAt(0)) : +(v && v.__f !== undefined ? v.__f : v));

  /* a "/" that does not follow a value would start a JavaScript regex, which is not C++ */
  const regexStart = (before) => {
    const s = before.replace(/\s+$/, '');
    if (/(\+\+|--|\]|\u0002)$/.test(s)) return false;
    const word = /[\w$]+$/.exec(s);
    if (word) return /^(return|case|else|do|in|of|typeof|void|delete|new|throw|yield|await|instanceof)$/.test(word[0]);
    if (!s.endsWith(')')) return true;
    for (let i = s.length - 1, d = 0; i >= 0; i--) {   // if (..) /x/  is a regex too
      if (s[i] === ')') d++;
      else if (s[i] === '(' && --d === 0) return /\b(if|while|for|with)\s*$/.test(s.slice(0, i));
    }
    return true;
  };

  /* checks JavaScript produced from the sketch (string literals are still placeholders); returns an error text or null */
  const check = (code) => {
    const bad = /(?<![\w$])(constructor|prototype|this|import|class)(?![\w$])/.exec(code);
    if (bad) return `'${bad[1]}' is not supported in WireLab sketches`;
    if (/[`\\]|[^\x00-\x7F]|\?\.\s*\[/.test(code)) return 'unsupported character in sketch code';
    if (/[{,]\s*\u0001\d+\u0002\s*:/.test(code)) return 'object keys are not supported in sketches';
    for (let i = code.indexOf('['); i >= 0; i = code.indexOf('[', i + 1)) {
      if (!/[{,]\s*$/.test(code.slice(0, i))) continue;
      for (let j = i, d = 0; j < code.length; j++) {
        if (code[j] === '[') d++;
        else if (code[j] === ']' && --d === 0) { if (/^\]\s*[:(]/.test(code.slice(j))) return 'computed keys are not supported in sketches'; break; }
      }
    }
    return null;
  };
  /* every  x[expr]  becomes  x[__idx(expr)]  so an index can only ever be a number */
  const numericIndexes = (code) => {
    let out = ''; const open = [];
    for (let i = 0; i < code.length; i++) {
      const c = code[i];
      if (c === '[') { const isIndex = /[\w$)\]}\u0002]\s*$/.test(out); open.push(isIndex); out += isIndex ? '[__idx(' : '['; }
      else if (c === ']') out += open.pop() ? ')]' : ']';
      else out += c;
    }
    return out;
  };

  WL.guard = { cleanProject, scope, index, regexStart, check, numericIndexes };
})();
