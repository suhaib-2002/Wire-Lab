/* WireLab – accounts & project storage.
   Everything lives in this browser's localStorage (no server): users, a session, and one project list per user. */
(function () {
  const WL = (globalThis.WL = globalThis.WL || {});
  const K = { users: 'wirelab.users', session: 'wirelab.session', proj: (u) => 'wirelab.proj.' + u };
  const rd = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  const wr = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

  const hex = (buf) => Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  async function hash(pw, salt) {
    const s = salt + '|' + pw;
    try {
      if (globalThis.crypto && crypto.subtle) {
        const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
        return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: new TextEncoder().encode(salt), iterations: 60000, hash: 'SHA-256' }, key, 256));
      }
    } catch (e) { /* fall through */ }
    let h1 = 0x811c9dc5, h2 = 0x1b873593;           // non-crypto fallback for very old browsers
    for (let i = 0; i < s.length; i++) { h1 = Math.imul(h1 ^ s.charCodeAt(i), 16777619); h2 = Math.imul(h2 + s.charCodeAt(i), 2246822519) ^ (h2 >>> 13); }
    return 'f' + (h1 >>> 0).toString(16) + (h2 >>> 0).toString(16);
  }

  const auth = {
    users() { return rd(K.users, []); },
    current() {
      const s = rd(K.session, null); if (!s) return null;
      const u = this.users().find((x) => x.id === s.id); return u ? { id: u.id, name: u.name, email: u.email, created: u.created } : null;
    },
    async register(name, email, pw) {
      name = String(name || '').trim(); email = String(email || '').trim().toLowerCase();
      if (name.length < 2) throw new Error('Please enter your name.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Please enter a valid email address.');
      if (String(pw || '').length < 6) throw new Error('Password must be at least 6 characters.');
      const users = this.users();
      if (users.some((u) => u.email === email)) throw new Error('An account with this email already exists – log in instead.');
      const salt = uid(), u = { id: uid(), name, email, salt, hash: await hash(pw, salt), created: Date.now() };
      users.push(u); if (!wr(K.users, users)) throw new Error('Could not save the account (browser storage is full or blocked).');
      wr(K.session, { id: u.id, at: Date.now() });
      return this.current();
    },
    async login(email, pw) {
      email = String(email || '').trim().toLowerCase();
      const u = this.users().find((x) => x.email === email);
      if (!u || (await hash(pw || '', u.salt)) !== u.hash) throw new Error('Wrong email or password.');
      wr(K.session, { id: u.id, at: Date.now() }); return this.current();
    },
    logout() { try { localStorage.removeItem(K.session); } catch (e) { } },
    guest() {   // used by test hooks only
      let u = this.users().find((x) => x.email === 'guest@wirelab.local');
      if (!u) { u = { id: 'guest', name: 'Guest', email: 'guest@wirelab.local', salt: '', hash: 'x', created: Date.now() }; const us = this.users(); us.push(u); wr(K.users, us); }
      wr(K.session, { id: u.id, at: Date.now() }); return this.current();
    },
    require(redirect) { const u = this.current(); if (!u && redirect) location.replace(redirect); return u; },

    /* ----- projects (per user) ----- */
    list() { const u = this.current(); return u ? rd(K.proj(u.id), []).sort((a, b) => b.updated - a.updated) : []; },
    get(id) { const u = this.current(); return u ? rd(K.proj(u.id), []).find((p) => p.id === id) || null : null; },
    create(name, data) {
      const u = this.current(); if (!u) return null; const all = rd(K.proj(u.id), []);
      const p = { id: uid(), name: name || 'Untitled project', created: Date.now(), updated: Date.now(), data: data || null };
      all.push(p); wr(K.proj(u.id), all); return p;
    },
    save(id, patch) {
      const u = this.current(); if (!u) return false; const all = rd(K.proj(u.id), []), p = all.find((x) => x.id === id); if (!p) return false;
      Object.assign(p, patch, { updated: Date.now() }); return wr(K.proj(u.id), all);
    },
    remove(id) { const u = this.current(); if (!u) return; wr(K.proj(u.id), rd(K.proj(u.id), []).filter((p) => p.id !== id)); },
    duplicate(id) { const p = this.get(id); return p ? this.create(p.name + ' (copy)', JSON.parse(JSON.stringify(p.data))) : null; },
  };
  WL.auth = auth;
})();
