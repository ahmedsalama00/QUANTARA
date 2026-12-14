import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solveLP } from '../src/lp/simplex.js';
import { solveMILP } from '../src/lp/milp.js';
import { Model } from '../src/model/model.js';

test('LP textbook maximisation with duals', () => {
  const r = solveLP({ nVars: 2, c: [3, 5], sense: 'max', rows: [{ coefs: [[0, 1]], sense: '<=', rhs: 4 }, { coefs: [[1, 2]], sense: '<=', rhs: 12 }, { coefs: [[0, 3], [1, 2]], sense: '<=', rhs: 18 }] });
  assert.equal(r.status, 'optimal'); assert.equal(r.objective, 36); assert.deepEqual(r.x, [2, 6]); assert.deepEqual(r.duals, [0, 1.5, 1]);
});
test('LP with >= and = rows, minimisation', () => {
  const r = solveLP({ nVars: 2, c: [2, 3], sense: 'min', rows: [{ coefs: [[0, 1], [1, 1]], sense: '>=', rhs: 4 }, { coefs: [[0, 1], [1, -1]], sense: '=', rhs: 0 }] });
  assert.equal(r.status, 'optimal'); assert.equal(r.objective, 10); assert.deepEqual(r.x, [2, 2]); assert.deepEqual(r.duals, [2.5, -0.5]);
});
test('LP infeasible / unbounded / free variables / fixed bounds', () => {
  assert.equal(solveLP({ nVars: 1, c: [1], sense: 'min', rows: [{ coefs: [[0, 1]], sense: '>=', rhs: 5 }, { coefs: [[0, 1]], sense: '<=', rhs: 3 }] }).status, 'infeasible');
  assert.equal(solveLP({ nVars: 1, c: [1], sense: 'max', rows: [{ coefs: [[0, 1]], sense: '>=', rhs: 5 }] }).status, 'unbounded');
  const free = solveLP({ nVars: 1, c: [1], sense: 'min', lb: [-Infinity], ub: [Infinity], rows: [{ coefs: [[0, 1]], sense: '>=', rhs: -3 }] });
  assert.equal(free.x[0], -3);
  const fixed = solveLP({ nVars: 3, c: [12, 5, -4], sense: 'max', lb: [2, 5, 0], ub: [2, 5, 0], rows: [{ coefs: [[0, 0], [1, 1], [2, 6]], sense: '<=', rhs: 34 }] });
  assert.equal(fixed.status, 'optimal'); assert.equal(fixed.objective, 49);
});
test('MILP matches brute force on 400 random instances', () => {
  let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let t = 0; t < 400; t++) {
    const n = 3, m = 3, c = [], A = [], b = [];
    for (let j = 0; j < n; j++) c.push(Math.floor(rnd() * 20) - 5);
    for (let i = 0; i < m; i++) { const row = []; for (let j = 0; j < n; j++) row.push(Math.floor(rnd() * 10)); A.push(row); b.push(Math.floor(rnd() * 30) + 5); }
    const rows = A.map((row, i) => ({ coefs: row.map((v, j) => [j, v]), sense: '<=', rhs: b[i] }));
    const r = solveMILP({ nVars: n, c, sense: 'max', integer: [true, true, true], ub: [8, 8, 8], rows });
    let best = -Infinity;
    for (let x = 0; x <= 8; x++) for (let y = 0; y <= 8; y++) for (let z = 0; z <= 8; z++) { let ok = true; for (let i = 0; i < m; i++) if (A[i][0] * x + A[i][1] * y + A[i][2] * z > b[i]) ok = false; if (ok) best = Math.max(best, c[0] * x + c[1] * y + c[2] * z); }
    assert.equal(r.status, 'optimal'); assert.ok(Math.abs(r.objective - best) < 1e-6, `instance ${t}: got ${r.objective} expected ${best}`);
  }
});
test('MILP mixed integer/continuous and infeasible detection', () => {
  const r = solveMILP({ nVars: 2, c: [1, 1], sense: 'max', integer: [true, false], rows: [{ coefs: [[0, 1], [1, 1]], sense: '<=', rhs: 3.5 }, { coefs: [[0, 1]], sense: '<=', rhs: 2.5 }] });
  assert.equal(r.status, 'optimal'); assert.equal(r.objective, 3.5); assert.equal(r.x[0], 2);
  const inf = solveMILP({ nVars: 1, c: [1], sense: 'max', integer: [true], rows: [{ coefs: [[0, 2]], sense: '>=', rhs: 1 }, { coefs: [[0, 2]], sense: '<=', rhs: 1.5 }] });
  assert.equal(inf.status, 'infeasible');
});
test('Model layer: names, duals, checks, binding, impossible constant row', () => {
  const M = new Model('max'); const x = M.num('x'), y = M.num('y');
  M.add('c1', [[x, 1]], '<=', 4); M.add('c2', [[y, 2]], '<=', 12); M.add('c3', [[x, 3], [y, 2]], '<=', 18); M.objective([[x, 3], [y, 5]]);
  const R = M.solve();
  assert.equal(R.objective, 36); assert.deepEqual(R.values(), { x: 2, y: 6 }); assert.equal(R.dual('c2'), 1.5); assert.deepEqual(R.binding(), ['c2', 'c3']); assert.ok(R.checks().every(c => c.ok));
  const M2 = new Model('min'); M2.num('z'); M2.add('impossible', [], '>=', 5);
  assert.equal(M2.solve().status, 'infeasible');
});
