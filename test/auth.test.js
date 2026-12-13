// Accounts + per-user projects: node test/auth.test.js
const store = {}; globalThis.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => (store[k] = String(v)), removeItem: (k) => delete store[k] };
globalThis.window = globalThis; require('../js/auth.js'); const A = globalThis.WL.auth;
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
const rej = async (p, re, m) => { try { await p; ok(false, m + ' (no error)'); } catch (e) { ok(re.test(e.message), m + ' → ' + e.message); } };
(async () => {
  await rej(A.register('A', 'x@y.com', 'secret1'), /name/i, 'short name rejected');
  await rej(A.register('Ada', 'nope', 'secret1'), /email/i, 'bad email rejected');
  await rej(A.register('Ada', 'ada@x.com', '123'), /6 characters/, 'short password rejected');
  const u = await A.register('Ada Lovelace', 'Ada@X.com', 'secret1'); ok(u && u.email === 'ada@x.com' && A.current().name === 'Ada Lovelace', 'register logs you in');
  ok(!JSON.stringify(store).includes('secret1'), 'password is not stored in plain text');
  await rej(A.register('Ada Two', 'ada@x.com', 'secret2'), /already exists/, 'duplicate email rejected');
  const p = A.create('Blink', { board: 'uno' }); ok(A.list().length === 1 && A.get(p.id).data.board === 'uno', 'create + get project');
  A.save(p.id, { name: 'Blink v2', data: { board: 'esp32' } }); ok(A.get(p.id).name === 'Blink v2' && A.get(p.id).data.board === 'esp32', 'save project');
  const d = A.duplicate(p.id); ok(A.list().length === 2 && d.name === 'Blink v2 (copy)', 'duplicate project');
  A.logout(); ok(A.current() === null && A.list().length === 0, 'logout hides projects');
  await rej(A.login('ada@x.com', 'wrong'), /Wrong email or password/, 'wrong password rejected');
  await rej(A.login('nobody@x.com', 'secret1'), /Wrong email or password/, 'unknown user rejected');
  await A.login(' ADA@x.com ', 'secret1'); ok(A.current() && A.list().length === 2, 'login restores projects (email case-insensitive)');
  A.logout(); await A.register('Bob', 'bob@x.com', 'hunter22'); ok(A.list().length === 0, 'other users cannot see Ada\'s projects');
  A.remove(A.create('tmp', {}).id); ok(A.list().length === 0, 'delete project');
  console.log(bad ? 'FAILURES: ' + bad : 'ALL PASSED'); process.exit(bad ? 1 : 0);
})();
