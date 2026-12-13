/* WireLab – DC circuit solver (modified nodal analysis, all sources are Norton equivalents).
   Node 0 is ground. Elements:
     {t:'R', a, b, r}                resistor
     {t:'V', a, b, v, r}             voltage source v (a is +) with series resistance r
     {t:'D', a, b, vf, rd}           piecewise-linear diode (anode a, cathode b)
   After solving, every element gets e.i = current flowing a -> b through it
   (for 'V': current delivered out of terminal a into the external circuit). */
(function () {
  const WL = (globalThis.WL = globalThis.WL || {});

  WL.solveCircuit = function (n, elems) {
    const N = n;
    const diodes = elems.filter((e) => e.t === 'D');
    diodes.forEach((d) => { if (d.on === undefined) d.on = false; });
    let V = new Float64Array(N + 1);
    for (let iter = 0; iter < 40; iter++) {
      const A = [];
      for (let i = 0; i < N; i++) A.push(new Float64Array(N + 1));
      const stamp = (a, b, g) => {
        if (a > 0) A[a - 1][a - 1] += g;
        if (b > 0) A[b - 1][b - 1] += g;
        if (a > 0 && b > 0) { A[a - 1][b - 1] -= g; A[b - 1][a - 1] -= g; }
      };
      const inj = (a, i) => { if (a > 0) A[a - 1][N] += i; };
      for (let i = 0; i < N; i++) A[i][i] += 1e-9; // gmin keeps floating nets solvable
      for (const e of elems) {
        if (e.t === 'R') stamp(e.a, e.b, 1 / Math.max(e.r, 1e-6));
        else if (e.t === 'V') {
          const g = 1 / Math.max(e.r, 1e-6);
          stamp(e.a, e.b, g); inj(e.a, g * e.v); inj(e.b, -g * e.v);
        } else if (e.t === 'D') {
          if (e.on) { const g = 1 / e.rd; stamp(e.a, e.b, g); inj(e.a, g * e.vf); inj(e.b, -g * e.vf); }
          else stamp(e.a, e.b, 1e-9);
        }
      }
      // gaussian elimination with partial pivoting
      for (let c = 0; c < N; c++) {
        let p = c, best = Math.abs(A[c][c]);
        for (let r = c + 1; r < N; r++) { const v = Math.abs(A[r][c]); if (v > best) { best = v; p = r; } }
        if (best < 1e-30) continue;
        if (p !== c) { const t = A[p]; A[p] = A[c]; A[c] = t; }
        const rc = A[c], piv = rc[c];
        for (let r = c + 1; r < N; r++) {
          const f = A[r][c] / piv;
          if (f === 0) continue;
          const rr = A[r];
          for (let k = c; k <= N; k++) rr[k] -= f * rc[k];
        }
      }
      const x = new Float64Array(N);
      for (let r = N - 1; r >= 0; r--) {
        let s = A[r][N];
        for (let k = r + 1; k < N; k++) s -= A[r][k] * x[k];
        x[r] = Math.abs(A[r][r]) < 1e-30 ? 0 : s / A[r][r];
      }
      V = new Float64Array(N + 1);
      for (let i = 0; i < N; i++) V[i + 1] = x[i];
      // diode state update
      let changed = false, worst = null, worstAmt = 0;
      for (const d of diodes) {
        const vd = V[d.a] - V[d.b];
        if (!d.on && vd > d.vf + 1e-6) { const amt = vd - d.vf; if (amt > worstAmt) { worstAmt = amt; worst = d; } }
        else if (d.on && (vd - d.vf) / d.rd < -1e-9) { const amt = -(vd - d.vf) / d.rd; if (amt > worstAmt) { worstAmt = amt; worst = d; } }
      }
      if (worst) { worst.on = !worst.on; changed = true; }
      if (!changed) break;
    }
    for (const e of elems) {
      const vab = V[e.a] - V[e.b];
      if (e.t === 'R') e.i = vab / Math.max(e.r, 1e-6);
      else if (e.t === 'V') e.i = (e.v - vab) / Math.max(e.r, 1e-6);
      else e.i = e.on ? (vab - e.vf) / e.rd : 0;
    }
    return V;
  };
})();
