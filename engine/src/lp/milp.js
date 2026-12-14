// Branch and bound for mixed-integer linear programs on top of simplex.js.
//
// solveMILP(problem, options) where problem adds `integer: boolean[]` to the LP problem.
// options: { timeLimitMs = 10000, nodeLimit = 20000, gap = 1e-6, tol = 1e-6 }
// returns { status: 'optimal' | 'feasible' | 'infeasible' | 'unbounded' | 'time_limit' | 'node_limit',
//           x, objective, bound, gap, nodes, iterations, duals (of the final LP at the incumbent node) }
//
// Strategy: depth-first dive to find an incumbent fast, then best-bound node selection;
// branching on the most fractional variable; a rounding heuristic on every LP solution.

import { solveLP } from './simplex.js';

export function solveMILP(problem, options = {}) {
  const t0 = Date.now();
  const timeLimitMs = options.timeLimitMs ?? 10000;
  const nodeLimit = options.nodeLimit ?? 20000;
  const relGap = options.gap ?? 1e-6;
  const intTol = options.tol ?? 1e-6;
  const integer = problem.integer ?? [];
  const isMax = problem.sense === 'max';
  const better = (a, b) => (isMax ? a > b + 1e-9 : a < b - 1e-9);
  // when the objective can only take integer values (integer vars with integer coefficients), bounds can be rounded
  const intObjective = problem.c.every((cj, j) => cj === 0 || (integer[j] && Number.isInteger(cj)));
  const tighten = (b) => (intObjective ? (isMax ? Math.floor(b + 1e-7) : Math.ceil(b - 1e-7)) : b);
  const n = problem.nVars;
  const anyInt = integer.some(Boolean);

  const root = solveLP(problem);
  if (root.status !== 'optimal') return { ...root, nodes: 1, bound: null, gap: null };
  if (!anyInt || isIntegral(root.x, integer, intTol)) {
    return { status: 'optimal', x: root.x, objective: root.objective, bound: root.objective, gap: 0, nodes: 1, iterations: root.iterations, duals: root.duals, reducedCosts: root.reducedCosts };
  }

  let incumbent = null, incObj = isMax ? -Infinity : Infinity, incDuals = null;
  let nodes = 1, iterations = root.iterations;
  const tryIncumbent = (x, obj, duals) => { if (better(obj, incObj)) { incumbent = x.slice(); incObj = obj; incDuals = duals; } };

  // rounding heuristic: fix integers to nearest and re-solve the continuous part
  const roundingHeuristic = (x) => {
    const lb = (problem.lb ?? new Array(n).fill(0)).slice();
    const ub = (problem.ub ?? new Array(n).fill(Infinity)).slice();
    for (let j = 0; j < n; j++) if (integer[j]) { const v = Math.round(x[j]); lb[j] = Math.max(lb[j], v); ub[j] = Math.min(ub[j], v); if (lb[j] > ub[j]) return; }
    const r = solveLP({ ...problem, lb, ub });
    if (r.status === 'optimal') tryIncumbent(r.x, r.objective, r.duals);
  };
  roundingHeuristic(root.x);

  // node = { lb, ub, bound }
  const open = [{ lb: problem.lb ?? new Array(n).fill(0), ub: problem.ub ?? new Array(n).fill(Infinity), bound: tighten(root.objective), x: root.x }];
  let status = 'optimal';
  const pruned = (bound) => incumbent && !better(bound, incObj);
  const gapOf = (bound) => (incumbent ? Math.abs(bound - incObj) / Math.max(1, Math.abs(incObj)) : Infinity);

  while (open.length) {
    if (Date.now() - t0 > timeLimitMs) { status = 'time_limit'; break; }
    if (nodes >= nodeLimit) { status = 'node_limit'; break; }
    // selection: dive (last pushed) until an incumbent exists, then best bound
    let idx = open.length - 1;
    if (incumbent) {
      let bestB = open[0].bound; idx = 0;
      for (let i = 1; i < open.length; i++) if (better(open[i].bound, bestB)) { bestB = open[i].bound; idx = i; }
    }
    const node = open.splice(idx, 1)[0];
    if (pruned(node.bound)) continue;
    // global gap check
    if (incumbent) {
      let bestOpen = node.bound;
      for (const o of open) if (better(o.bound, bestOpen)) bestOpen = o.bound;
      if (gapOf(bestOpen) <= relGap) break;
    }
    const x = node.x;
    // most fractional variable
    let bj = -1, bf = 0;
    for (let j = 0; j < n; j++) if (integer[j]) { const f = Math.abs(x[j] - Math.round(x[j])); if (f > intTol && f > bf) { bf = f; bj = j; } }
    if (bj < 0) { tryIncumbent(x, node.bound, node.duals); continue; }
    const fl = Math.floor(x[bj]), ce = fl + 1;
    const children = [
      { lb: node.lb, ub: setAt(node.ub, bj, Math.min(node.ub[bj], fl)) },
      { lb: setAt(node.lb, bj, Math.max(node.lb[bj], ce)), ub: node.ub },
    ];
    // explore the branch closer to the LP value first (for diving)
    if (x[bj] - fl > 0.5) children.reverse();
    const solved = [];
    for (const ch of children) {
      if (ch.lb[bj] > ch.ub[bj]) continue;
      const r = solveLP({ ...problem, lb: ch.lb, ub: ch.ub });
      nodes++; iterations += r.iterations;
      if (r.status !== 'optimal') continue; // infeasible / unbounded subproblem is dropped
      if (pruned(tighten(r.objective))) continue;
      if (isIntegral(r.x, integer, intTol)) { tryIncumbent(r.x, r.objective, r.duals); continue; }
      roundingHeuristic(r.x);
      solved.push({ lb: ch.lb, ub: ch.ub, bound: tighten(r.objective), x: r.x, duals: r.duals });
    }
    // push so that the preferred child is popped first when diving
    for (let i = solved.length - 1; i >= 0; i--) open.push(solved[i]);
  }
  let bound = incObj;
  if (open.length) { bound = open[0].bound; for (const o of open) if (better(o.bound, bound)) bound = o.bound; }
  if (!incumbent) {
    if (status === 'optimal') return { status: 'infeasible', nodes, iterations, bound: null, gap: null };
    return { status, nodes, iterations, bound, gap: null, x: null, objective: null };
  }
  const gap = status === 'optimal' ? 0 : Math.min(gapOf(bound), 1);
  return { status: status === 'optimal' ? 'optimal' : 'feasible', termination: status, x: incumbent, objective: incObj, bound: status === 'optimal' ? incObj : bound, gap, nodes, iterations, duals: incDuals };
}

function isIntegral(x, integer, tol) { for (let j = 0; j < x.length; j++) if (integer[j] && Math.abs(x[j] - Math.round(x[j])) > tol) return false; return true; }
function setAt(arr, j, v) { const a = arr.slice(); a[j] = v; return a; }
