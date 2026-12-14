// Dense two-phase bounded-variable primal simplex — zero dependencies.
//
// solveLP(problem) -> { status, x, objective, duals, reducedCosts, iterations }
//
// problem = {
//   nVars, c: number[], sense: 'min' | 'max',
//   lb: number[] (default 0), ub: number[] (default +Infinity),
//   rows: [{ coefs: [[varIndex, value], ...], sense: '<=' | '>=' | '=', rhs }]
// }
// Variable bounds are handled natively (no extra rows): a non-basic variable sits at its lower or its
// upper bound and "bound flips" are free moves. That is what makes branch-and-bound cheap.
// duals[i] is the shadow price of row i in the ORIGINAL objective sense (d objective / d rhs_i).

export function solveLP(problem, options = {}) {
  const tol = options.tol ?? 1e-9;
  const maxIter = options.maxIter ?? 100000;
  const n0 = problem.nVars;
  const lb = problem.lb ?? new Array(n0).fill(0);
  const ub = problem.ub ?? new Array(n0).fill(Infinity);
  const sign = problem.sense === 'max' ? -1 : 1;

  // ---- 1. variable transformation to 0 <= x' <= u' --------------------------------------
  const cols = [];      // internal column -> { j, mult }
  const varMap = [];    // j -> { shift, parts: [[col, mult]] }
  const colUb = [];     // internal upper bound
  for (let j = 0; j < n0; j++) {
    const l = lb[j], u = ub[j];
    if (Number.isFinite(l)) {
      if (Number.isFinite(u) && u < l - 1e-12) return { status: 'infeasible', reason: 'variable bounds crossed at index ' + j, iterations: 0 };
      const col = cols.length; cols.push({ j, mult: 1 }); colUb.push(Number.isFinite(u) ? Math.max(0, u - l) : Infinity);
      varMap.push({ shift: l, parts: [[col, 1]] });
    } else if (Number.isFinite(u)) {
      const col = cols.length; cols.push({ j, mult: -1 }); colUb.push(Infinity);
      varMap.push({ shift: u, parts: [[col, -1]] });
    } else {
      const c1 = cols.length; cols.push({ j, mult: 1 }); colUb.push(Infinity);
      const c2 = cols.length; cols.push({ j, mult: -1 }); colUb.push(Infinity);
      varMap.push({ shift: 0, parts: [[c1, 1], [c2, -1]] });
    }
  }
  const n = cols.length;
  const rows = problem.rows;
  const m = rows.length;
  const cInt = new Float64Array(n);
  let objConst = 0;
  for (let j = 0; j < n0; j++) {
    const cj = sign * (problem.c[j] ?? 0);
    objConst += cj * varMap[j].shift;
    for (const [col, mult] of varMap[j].parts) cInt[col] += cj * mult;
  }

  // ---- 2. tableau: n structural + m slack/surplus + nArt artificial + rhs -----------------
  const slackCol = new Int32Array(m).fill(-1), artCol = new Int32Array(m).fill(-1);
  const rowFlip = new Int8Array(m), rowSense = new Array(m);
  const rhs0 = new Float64Array(m);
  let nSlack = 0, nArt = 0;
  for (let i = 0; i < m; i++) {
    let r = rows[i].rhs;
    for (const [j, v] of rows[i].coefs) r -= v * varMap[j].shift;
    let s = rows[i].sense;
    if (r < 0) { rowFlip[i] = 1; r = -r; if (s === '<=') s = '>='; else if (s === '>=') s = '<='; }
    rowSense[i] = s; rhs0[i] = Math.abs(r) < 1e-12 ? 0 : r;
    if (s !== '=') slackCol[i] = n + nSlack++;
  }
  for (let i = 0; i < m; i++) if (rowSense[i] !== '<=') artCol[i] = n + nSlack + nArt++;
  const artStart = n + nSlack, artEnd = artStart + nArt;
  const width = artEnd + 1, RHS = artEnd;
  const U = new Float64Array(artEnd).fill(Infinity);
  for (let k = 0; k < n; k++) U[k] = colUb[k];
  const flipped = new Uint8Array(artEnd); // non-basic column currently at its upper bound (column negated)
  const T = new Array(m);
  const basis = new Int32Array(m);
  for (let i = 0; i < m; i++) {
    const r = new Float64Array(width);
    const f = rowFlip[i] ? -1 : 1;
    for (const [j, v] of rows[i].coefs) for (const [col, mult] of varMap[j].parts) r[col] += f * v * mult;
    r[RHS] = rhs0[i];
    if (rowSense[i] === '<=') { r[slackCol[i]] = 1; basis[i] = slackCol[i]; }
    else if (rowSense[i] === '>=') { r[slackCol[i]] = -1; r[artCol[i]] = 1; basis[i] = artCol[i]; }
    else { r[artCol[i]] = 1; basis[i] = artCol[i]; }
    T[i] = r;
  }
  const st = { T, basis, m, width, RHS, U, flipped, tol, lastLeft: -1 };
  let iterations = 0;

  // ---- 3. phase 1 -------------------------------------------------------------------------
  const z = new Float64Array(width);
  if (nArt > 0) {
    for (let i = 0; i < m; i++) if (basis[i] >= artStart) for (let k = 0; k < width; k++) z[k] -= T[i][k];
    for (let k = artStart; k < artEnd; k++) z[k] = 0;
    const r1 = iterate(st, z, artEnd, maxIter, null);
    iterations += r1.iterations;
    if (r1.status === 'iteration_limit') return { status: 'iteration_limit', iterations };
    if (-z[RHS] > 1e-7 * Math.max(1, scale(T, RHS))) return { status: 'infeasible', reason: 'phase 1 objective ' + (-z[RHS]), iterations };
    for (let i = 0; i < m; i++) if (basis[i] >= artStart) { // drive artificials out
      let piv = -1; for (let k = 0; k < artStart; k++) if (Math.abs(T[i][k]) > 1e-7) { piv = k; break; }
      if (piv >= 0) pivot(st, z, i, piv);
    }
  }

  // ---- 4. phase 2 -------------------------------------------------------------------------
  z.fill(0);
  for (let k = 0; k < n; k++) z[k] = flipped[k] ? -cInt[k] : cInt[k];
  for (let i = 0; i < m; i++) { const b = basis[i]; const cb = b < n ? (flipped[b] ? -cInt[b] : cInt[b]) : 0; if (cb !== 0) for (let k = 0; k < width; k++) z[k] -= cb * T[i][k]; }
  const r2 = iterate(st, z, RHS, maxIter, nArt > 0 ? [artStart, artEnd] : null);
  iterations += r2.iterations;
  if (r2.status === 'iteration_limit') return { status: 'iteration_limit', iterations };
  if (r2.status === 'unbounded') return { status: 'unbounded', iterations };

  // ---- 5. read solution -------------------------------------------------------------------
  const xi = new Float64Array(artEnd);
  for (let k = 0; k < artEnd; k++) if (flipped[k]) xi[k] = U[k];
  for (let i = 0; i < m; i++) { const b = basis[i]; xi[b] = flipped[b] ? U[b] - T[i][RHS] : T[i][RHS]; }
  const x = new Array(n0).fill(0);
  for (let j = 0; j < n0; j++) { let v = varMap[j].shift; for (const [col, mult] of varMap[j].parts) v += mult * xi[col]; x[j] = clean(v); }
  let obj = objConst; for (let k = 0; k < n; k++) obj += cInt[k] * xi[k]; obj *= sign;
  const duals = new Array(m).fill(0);
  for (let i = 0; i < m; i++) {
    let y;
    if (rowSense[i] === '<=') y = -zOf(z, flipped, slackCol[i]);
    else if (rowSense[i] === '>=') y = zOf(z, flipped, slackCol[i]);
    else y = -z[artCol[i]];
    if (rowFlip[i]) y = -y;
    duals[i] = clean(sign * y);
  }
  const reducedCosts = new Array(n0).fill(0);
  for (let j = 0; j < n0; j++) { const [col, mult] = varMap[j].parts[0]; reducedCosts[j] = clean(sign * mult * zOf(z, flipped, col)); }
  return { status: 'optimal', x, objective: clean(obj), duals, reducedCosts, iterations };
}

// reduced cost of a column in its original orientation (undo the negation of flipped columns)
const zOf = (z, flipped, k) => (flipped[k] ? -z[k] : z[k]);

function iterate(st, z, nCols, maxIter, blocked) {
  const { T, basis, m, RHS, U, flipped, tol } = st;
  let it = 0, degenerate = 0;
  while (it < maxIter) {
    // entering column: most negative reduced cost (Dantzig); Bland (first negative) after degenerate streaks
    let enter = -1, best = -tol;
    for (let k = 0; k < nCols; k++) {
      if (blocked && k >= blocked[0] && k < blocked[1]) continue;
      const v = z[k];
      if (v < best) { best = v; enter = k; if (degenerate > 20) break; }
    }
    if (enter < 0) return { status: 'optimal', iterations: it };
    // ratio test with bounds: entering increases from 0 by theta; x_B -= alpha * theta
    let leave = -1, theta = U[enter], leaveToUpper = false;
    for (let i = 0; i < m; i++) {
      const a = T[i][enter];
      if (a > tol) { const r = T[i][RHS] / a; if (r < theta - 1e-12 || (Math.abs(r - theta) <= 1e-12 && leave >= 0 && basis[i] < basis[leave])) { theta = r; leave = i; leaveToUpper = false; } }
      else if (a < -tol) { const ubB = U[basis[i]]; if (ubB !== Infinity) { const r = (ubB - T[i][RHS]) / -a; if (r < theta - 1e-12 || (Math.abs(r - theta) <= 1e-12 && leave >= 0 && basis[i] < basis[leave])) { theta = r; leave = i; leaveToUpper = true; } } }
    }
    if (theta === Infinity) return { status: 'unbounded', iterations: it };
    if (theta < 1e-12) degenerate++; else degenerate = 0;
    if (leave < 0) { flipColumn(st, z, enter, theta); it++; continue; } // bound flip, no basis change
    pivot(st, z, leave, enter);
    if (leaveToUpper) flipColumn(st, z, st.lastLeft, U[st.lastLeft]);
    it++;
  }
  return { status: 'iteration_limit', iterations: it };
}

// move non-basic column k to its other bound: x_B -= alpha_k * u, then negate the column (x_k' = u - x_k)
function flipColumn(st, z, k, u) {
  const { T, m, RHS, flipped } = st;
  for (let i = 0; i < m; i++) { const a = T[i][k]; if (a !== 0) { T[i][RHS] -= a * u; T[i][k] = -a; } }
  z[RHS] -= z[k] * u; z[k] = -z[k];
  flipped[k] ^= 1;
}

function pivot(st, z, r, c) {
  const { T, basis, m, width } = st;
  const row = T[r]; const p = row[c];
  if (p !== 1) for (let k = 0; k < width; k++) row[k] /= p;
  row[c] = 1;
  for (let i = 0; i < m; i++) { if (i === r) continue; const f = T[i][c]; if (f !== 0) { const ti = T[i]; for (let k = 0; k < width; k++) ti[k] -= f * row[k]; ti[c] = 0; } }
  const fz = z[c]; if (fz !== 0) { for (let k = 0; k < width; k++) z[k] -= fz * row[k]; z[c] = 0; }
  st.lastLeft = basis[r];
  basis[r] = c;
}

function scale(T, RHS) { let mx = 0; for (const r of T) mx = Math.max(mx, Math.abs(r[RHS])); return mx; }
function clean(v) { return Math.abs(v) < 1e-10 ? 0 : v; }
