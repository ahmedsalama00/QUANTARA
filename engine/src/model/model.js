// Small modelling layer: named variables, linear expressions, named constraints, one objective.
// Every optimisation model in src/models builds a Model and calls model.solve().
//
//   const m = new Model('max');
//   const x = m.num('x[A,M1]', { lb: 0 });  const y = m.int('y', { lb: 0, ub: 10 });
//   m.add('capacity[M1]', [[x, 0.5], [y, 1]], '<=', 160);
//   m.objective([[x, 120], [y, 15]]);
//   const r = m.solve({ timeLimitMs: 5000 });   // r.value(x), r.dual('capacity[M1]'), r.status

import { solveLP } from '../lp/simplex.js';
import { solveMILP } from '../lp/milp.js';

export class Model {
  constructor(sense = 'min') {
    this.sense = sense;
    this.vars = []; // {name, lb, ub, integer}
    this.index = new Map();
    this.rows = []; // {name, coefs:[[j,v]], sense, rhs}
    this.rowIndex = new Map();
    this.obj = new Map(); // j -> coefficient
    this.objConst = 0;
  }
  num(name, { lb = 0, ub = Infinity } = {}) { return this._var(name, lb, ub, false); }
  int(name, { lb = 0, ub = Infinity } = {}) { return this._var(name, lb, ub, true); }
  bin(name) { return this._var(name, 0, 1, true); }
  _var(name, lb, ub, integer) {
    if (this.index.has(name)) throw new Error('duplicate variable ' + name);
    const j = this.vars.length;
    this.vars.push({ name, lb, ub, integer });
    this.index.set(name, j);
    return j;
  }
  // terms: [[varIndex, coef], ...]; duplicates are merged, zero coefficients dropped
  add(name, terms, sense, rhs) {
    if (this.rowIndex.has(name)) throw new Error('duplicate constraint ' + name);
    const merged = mergeTerms(terms);
    if (merged.length === 0) {
      const ok = sense === '<=' ? 0 <= rhs + 1e-9 : sense === '>=' ? 0 >= rhs - 1e-9 : Math.abs(rhs) <= 1e-9;
      if (!ok) { this.rows.push({ name, coefs: [], sense, rhs, impossible: true }); this.rowIndex.set(name, this.rows.length - 1); }
      return this.rows.length - 1;
    }
    this.rows.push({ name, coefs: merged, sense, rhs });
    this.rowIndex.set(name, this.rows.length - 1);
    return this.rows.length - 1;
  }
  objective(terms, constant = 0) { this.obj = new Map(mergeTerms(terms)); this.objConst = constant; }

  toProblem() {
    const n = this.vars.length;
    const c = new Array(n).fill(0);
    for (const [j, v] of this.obj) c[j] = v;
    return {
      nVars: n, c, sense: this.sense,
      lb: this.vars.map(v => v.lb), ub: this.vars.map(v => v.ub),
      integer: this.vars.map(v => v.integer),
      rows: this.rows.filter(r => !r.impossible).map(r => ({ coefs: r.coefs, sense: r.sense, rhs: r.rhs })),
    };
  }

  solve(options = {}) {
    const t0 = performance.now();
    if (this.rows.some(r => r.impossible)) {
      return new Result(this, { status: 'infeasible', reason: 'constant constraint cannot hold: ' + this.rows.filter(r => r.impossible).map(r => r.name).join(', ') }, performance.now() - t0);
    }
    const problem = this.toProblem();
    const relax = options.relax === true;
    const raw = (!relax && problem.integer.some(Boolean)) ? solveMILP(problem, options) : solveLP(problem, options);
    return new Result(this, raw, performance.now() - t0);
  }
}

export class Result {
  constructor(model, raw, ms) {
    this.model = model; this.raw = raw; this.ms = ms;
    this.status = raw.status; // optimal | feasible | infeasible | unbounded | time_limit | node_limit | iteration_limit
    this.ok = raw.status === 'optimal' || raw.status === 'feasible';
    this.objective = this.ok ? raw.objective + model.objConst : null;
    this.gap = raw.gap ?? (this.ok ? 0 : null);
    this.nodes = raw.nodes ?? 1;
    this.iterations = raw.iterations ?? 0;
    this.bound = raw.bound != null ? raw.bound + model.objConst : this.objective;
    // dual index: only the rows that were passed to the solver (impossible rows removed, none when infeasible)
    this._rowNames = model.rows.filter(r => !r.impossible).map(r => r.name);
  }
  value(j) { return this.ok ? this.raw.x[j] : null; }
  valueOf(name) { return this.value(this.model.index.get(name)); }
  values() { const o = {}; if (!this.ok) return o; this.model.vars.forEach((v, j) => { o[v.name] = this.raw.x[j]; }); return o; }
  dual(name) {
    if (!this.ok || !this.raw.duals) return null;
    const i = this._rowNames.indexOf(name);
    return i < 0 ? null : this.raw.duals[i];
  }
  duals() { const o = {}; if (!this.ok || !this.raw.duals) return o; this._rowNames.forEach((nm, i) => { o[nm] = this.raw.duals[i]; }); return o; }
  // left-hand side of every constraint at the solution, with slack — the independent re-check
  checks(tol = 1e-6) {
    if (!this.ok) return [];
    const x = this.raw.x;
    return this.model.rows.map(r => {
      let lhs = 0; for (const [j, v] of r.coefs) lhs += v * x[j];
      const ok = r.sense === '<=' ? lhs <= r.rhs + tol : r.sense === '>=' ? lhs >= r.rhs - tol : Math.abs(lhs - r.rhs) <= tol;
      return { name: r.name, lhs: round6(lhs), op: r.sense === '=' ? '==' : r.sense, rhs: round6(r.rhs), ok, slack: round6(r.sense === '>=' ? lhs - r.rhs : r.rhs - lhs) };
    });
  }
  binding(tol = 1e-6) { return this.checks().filter(c => c.ok && c.op !== '==' && Math.abs(c.slack) <= tol && c.rhs !== 0).map(c => c.name); }
  meta() { return { solver_status: this.status, objective: this.objective, bound: this.bound, gap: this.gap, nodes: this.nodes, iterations: this.iterations, solve_time_ms: Math.round(this.ms * 100) / 100, variables: this.model.vars.length, constraints: this.model.rows.length }; }
}

function mergeTerms(terms) {
  const m = new Map();
  for (const [j, v] of terms) { if (v === 0 || v == null) continue; m.set(j, (m.get(j) ?? 0) + v); }
  return [...m].filter(([, v]) => Math.abs(v) > 1e-15);
}
export function round6(v) { return Math.round(v * 1e6) / 1e6; }
export function round2(v) { return Math.round(v * 100) / 100; }
