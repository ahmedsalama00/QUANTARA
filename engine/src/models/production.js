// QUANTARA core model — production / procurement / distribution planning (single period).
// Same JSON contract as optimization-core (Python): solveProduction(payload) -> OptimizationResult.
//
//   x[p,m]  units of product p made on machine m          q[k]  units of material k purchased
//   s[p,r]  units of product p shipped to region r        u[p,r] unmet demand (shortage_allowed)
//
//   capacity[m]   Σ_p t_pm x_pm ≤ cap_m                   material[k]  Σ_p b_pk Σ_m x_pm ≤ S_k + q_k
//   balance[p]    Σ_r s_pr ≤ Σ_m x_pm                     demand[p,r]  s_pr (+ u_pr) = d_pr
//   transport[r]  Σ_p s_pr ≤ T_r                          resource[g]  Σ_p g_pg Σ_m x_pm ≤ G_g
//   budget        Σ c x + Σ w q + Σ h s + resource cost ≤ B          0 ≤ q_k ≤ L_k
//
// Templates: maximize_profit_v1 | minimize_cost_v1 | meet_demand_v1 | maximize_output_v1
// Material cost is counted once: in the objective only under cost_convention = conversion_only
// (the route cost c_pm already includes material when cost_convention = includes_materials).

import { Model, round2, round6 } from '../model/model.js';

export const TEMPLATES = ['maximize_profit_v1', 'minimize_cost_v1', 'maximize_output_v1', 'meet_demand_v1'];
export const MODEL_VERSION = '2.1.0';

// ------------------------------------------------------------------ 1. payload -> ProblemData
export function problemData(inp) {
  const err = validatePayload(inp);
  if (err.length) { const e = new Error('invalid payload: ' + err.join('; ')); e.details = err; throw e; }
  const pd = {
    template: inp.template ?? 'maximize_profit_v1',
    P: inp.products.map(p => p.id), M: inp.machines.map(m => m.id), K: (inp.materials ?? []).map(k => k.id), R: inp.regions.map(r => r.id),
    A: inp.production.map(r => [r.product, r.machine]), D: inp.demand.map(d => [d.product, d.region]),
    cap: {}, t: {}, c: {}, b: {}, S: {}, w: {}, L: {}, d: {}, pi: {}, h: {}, rho: {}, T: {}, G: {}, g: {}, gc: {}, gu: {},
    B: inp.budget, shortageAllowed: (inp.demand_policy ?? 'shortage_allowed') === 'shortage_allowed',
    conversionOnly: (inp.cost_convention ?? 'conversion_only') === 'conversion_only',
    integer: inp.integer_quantities !== false, timeLimit: inp.time_limit_seconds ?? 30,
    routesOf: {}, pairsOf: {}, names: {},
  };
  if (pd.template === 'meet_demand_v1') pd.shortageAllowed = false;
  for (const m of inp.machines) { pd.cap[m.id] = m.capacity_hours; pd.names[m.id] = m.name || m.id; }
  for (const p of inp.products) pd.names[p.id] = p.name || p.id;
  for (const r of inp.production) { pd.t[key(r.product, r.machine)] = r.time_per_unit; pd.c[key(r.product, r.machine)] = r.cost_per_unit; (pd.routesOf[r.product] ??= []).push(r.machine); }
  for (const l of inp.bom ?? []) pd.b[key(l.product, l.material)] = (pd.b[key(l.product, l.material)] ?? 0) + l.qty_per_unit;
  for (const k of inp.materials ?? []) { pd.S[k.id] = k.stock ?? 0; pd.w[k.id] = k.purchase_cost; pd.L[k.id] = k.purchase_limit ?? 0; pd.names[k.id] = k.name || k.id; }
  for (const d of inp.demand) { const kk = key(d.product, d.region); pd.d[kk] = d.quantity; pd.pi[kk] = d.price; pd.h[kk] = d.ship_cost ?? 0; pd.rho[kk] = d.shortage_penalty ?? 0; (pd.pairsOf[d.product] ??= []).push(d.region); }
  for (const r of inp.regions) { pd.T[r.id] = r.transport_capacity; pd.names[r.id] = r.name || r.id; }
  for (const g of inp.resources ?? []) { pd.G[g.id] = g.capacity; pd.gc[g.id] = g.cost_per_unit ?? 0; pd.gu[g.id] = g.unit ?? 'h'; pd.names[g.id] = g.name || g.id; }
  for (const u of inp.resource_usage ?? []) pd.g[key(u.product, u.resource)] = (pd.g[key(u.product, u.resource)] ?? 0) + u.qty_per_unit;
  pd.Q = Object.keys(pd.G);
  pd.objectiveLabel = pd.template === 'maximize_profit_v1' ? 'profit' : pd.template === 'maximize_output_v1' ? 'units_delivered' : 'total_cost';
  pd.objectiveSense = pd.template.startsWith('minimize') || pd.template === 'meet_demand_v1' ? 'min' : 'max';
  return pd;
}
export const key = (a, b) => a + '\u0001' + b;
const split = k => k.split('\u0001');

export function validatePayload(inp) {
  const e = [];
  if (!inp || typeof inp !== 'object') return ['payload must be an object'];
  for (const f of ['products', 'machines', 'regions', 'production', 'demand']) if (!Array.isArray(inp[f]) || inp[f].length === 0) e.push(`${f} must be a non-empty list`);
  if (e.length) return e;
  if (inp.template && !TEMPLATES.includes(inp.template)) e.push('unknown template ' + inp.template);
  if (typeof inp.budget !== 'number' || inp.budget < 0) e.push('budget must be a number >= 0');
  const ids = (list, label) => { const s = new Set(); for (const o of list) { if (!o.id) e.push(`${label}: missing id`); else if (s.has(o.id)) e.push(`${label}: duplicate id ${o.id}`); s.add(o.id); } return s; };
  const P = ids(inp.products, 'products'), M = ids(inp.machines, 'machines'), K = ids(inp.materials ?? [], 'materials'), R = ids(inp.regions, 'regions'), G = ids(inp.resources ?? [], 'resources');
  for (const m of inp.machines) if (!(m.capacity_hours >= 0)) e.push(`machine ${m.id}: capacity_hours must be >= 0`);
  for (const k of inp.materials ?? []) { if (!(k.purchase_cost >= 0)) e.push(`material ${k.id}: purchase_cost must be >= 0`); if (k.stock != null && !(k.stock >= 0)) e.push(`material ${k.id}: stock must be >= 0`); }
  for (const r of inp.regions) if (!(r.transport_capacity >= 0)) e.push(`region ${r.id}: transport_capacity must be >= 0`);
  const seenRoute = new Set();
  for (const r of inp.production) {
    if (!P.has(r.product)) e.push(`production: unknown product ${r.product}`); if (!M.has(r.machine)) e.push(`production: unknown machine ${r.machine}`);
    if (!(r.time_per_unit > 0)) e.push(`production ${r.product}/${r.machine}: time_per_unit must be > 0`); if (!(r.cost_per_unit >= 0)) e.push(`production ${r.product}/${r.machine}: cost_per_unit must be >= 0`);
    const kk = r.product + '|' + r.machine; if (seenRoute.has(kk)) e.push(`production: duplicate route ${kk}`); seenRoute.add(kk);
  }
  for (const l of inp.bom ?? []) { if (!P.has(l.product)) e.push(`bom: unknown product ${l.product}`); if (!K.has(l.material)) e.push(`bom: unknown material ${l.material}`); if (!(l.qty_per_unit >= 0)) e.push(`bom ${l.product}/${l.material}: qty_per_unit must be >= 0`); }
  const seenD = new Set();
  for (const d of inp.demand) {
    if (!P.has(d.product)) e.push(`demand: unknown product ${d.product}`); if (!R.has(d.region)) e.push(`demand: unknown region ${d.region}`);
    if (!(d.quantity >= 0)) e.push(`demand ${d.product}/${d.region}: quantity must be >= 0`); if (!(d.price >= 0)) e.push(`demand ${d.product}/${d.region}: price must be >= 0`);
    const kk = d.product + '|' + d.region; if (seenD.has(kk)) e.push(`demand: duplicate pair ${kk}`); seenD.add(kk);
  }
  for (const u of inp.resource_usage ?? []) { if (!P.has(u.product)) e.push(`resource_usage: unknown product ${u.product}`); if (!G.has(u.resource)) e.push(`resource_usage: unknown resource ${u.resource}`); }
  return e;
}

// ------------------------------------------------------------------ 2. model
export function buildModel(pd, { relax = false } = {}) {
  const m = new Model(pd.objectiveSense);
  const mk = (name, ub = Infinity) => (pd.integer && !relax ? m.int(name, { ub }) : m.num(name, { ub }));
  const x = {}, s = {}, q = {}, u = {};
  for (const [p, mm] of pd.A) x[key(p, mm)] = mk(`x[${p},${mm}]`);
  // demand[p,r] is enforced through bounds, not rows:  shortage_allowed -> 0 <= s <= d (u = d - s)
  //                                                     must_fulfil      -> s = d  (fixed)
  for (const [p, r] of pd.D) { const dem = pd.d[key(p, r)]; const name = `s[${p},${r}]`; s[key(p, r)] = pd.shortageAllowed ? (pd.integer && !relax ? m.int(name, { ub: dem }) : m.num(name, { ub: dem })) : m.num(name, { lb: dem, ub: dem }); }
  for (const k of pd.K) q[k] = m.num(`q[${k}]`, { ub: pd.L[k] });
  let penaltyConst = 0;
  if (pd.shortageAllowed) for (const [p, r] of pd.D) penaltyConst += pd.rho[key(p, r)] * pd.d[key(p, r)];
  const made = p => (pd.routesOf[p] ?? []).map(mm => [x[key(p, mm)], 1]);
  for (const mm of pd.M) m.add(`capacity[${mm}]`, pd.A.filter(([, m2]) => m2 === mm).map(([p]) => [x[key(p, mm)], pd.t[key(p, mm)]]), '<=', pd.cap[mm]);
  for (const k of pd.K) {
    const terms = [];
    for (const p of pd.P) { const bk = pd.b[key(p, k)]; if (bk) for (const mm of pd.routesOf[p] ?? []) terms.push([x[key(p, mm)], bk]); }
    if (terms.length) m.add(`material[${k}]`, [...terms, [q[k], -1]], '<=', pd.S[k]);
  }
  for (const p of pd.P) {
    const shipped = (pd.pairsOf[p] ?? []).map(r => [s[key(p, r)], 1]);
    if (shipped.length) m.add(`balance[${p}]`, [...shipped, ...made(p).map(([v]) => [v, -1])], '<=', 0);
  }
  for (const r of pd.R) m.add(`transport[${r}]`, pd.D.filter(([, rr]) => rr === r).map(([p]) => [s[key(p, r)], 1]), '<=', pd.T[r]);
  for (const g of pd.Q) {
    const terms = [];
    for (const p of pd.P) { const gq = pd.g[key(p, g)]; if (gq) for (const mm of pd.routesOf[p] ?? []) terms.push([x[key(p, mm)], gq]); }
    if (terms.length) m.add(`resource[${g}]`, terms, '<=', pd.G[g]);
  }
  // cost pieces
  const resUnitCost = p => pd.Q.reduce((acc, g) => acc + (pd.g[key(p, g)] ?? 0) * pd.gc[g], 0);
  const conv = pd.A.map(([p, mm]) => [x[key(p, mm)], pd.c[key(p, mm)] + resUnitCost(p)]);
  const purch = pd.K.map(k => [q[k], pd.w[k]]);
  const ship = pd.D.map(([p, r]) => [s[key(p, r)], pd.h[key(p, r)]]);
  const revenue = pd.D.map(([p, r]) => [s[key(p, r)], pd.pi[key(p, r)]]);
  // penalty Σ rho (d - s) = penaltyConst - Σ rho s
  const pen = pd.shortageAllowed ? pd.D.map(([p, r]) => [s[key(p, r)], -pd.rho[key(p, r)]]) : [];
  m.add('budget', [...conv, ...purch, ...ship], '<=', pd.B);
  const neg = terms => terms.map(([v, c]) => [v, -c]);
  if (pd.template === 'minimize_cost_v1' || pd.template === 'meet_demand_v1') m.objective([...conv, ...purch, ...ship, ...pen], penaltyConst);
  else if (pd.template === 'maximize_output_v1') m.objective([...pd.D.map(([p, r]) => [s[key(p, r)], 1]), ...neg([...conv, ...purch, ...ship]).map(([v, c]) => [v, c * 1e-6])]);
  else m.objective([...revenue, ...neg(conv), ...neg(ship), ...neg(pen), ...(pd.conversionOnly ? neg(purch) : [])], -penaltyConst);
  return { m, x, s, q, u };
}

// ------------------------------------------------------------------ 3. plan arithmetic (independent of the solver)
export function planFigures(pd, sol) {
  const produced = p => (pd.routesOf[p] ?? []).reduce((a, mm) => a + (sol.x[key(p, mm)] ?? 0), 0);
  const hours = mm => pd.A.filter(([, m2]) => m2 === mm).reduce((a, [p]) => a + pd.t[key(p, mm)] * (sol.x[key(p, mm)] ?? 0), 0);
  const consumed = k => pd.P.reduce((a, p) => a + (pd.b[key(p, k)] ?? 0) * produced(p), 0);
  const shippedTo = r => pd.D.filter(([, rr]) => rr === r).reduce((a, [p]) => a + (sol.s[key(p, r)] ?? 0), 0);
  const resUsed = g => pd.P.reduce((a, p) => a + (pd.g[key(p, g)] ?? 0) * produced(p), 0);
  const revenue = pd.D.reduce((a, [p, r]) => a + pd.pi[key(p, r)] * (sol.s[key(p, r)] ?? 0), 0);
  const conv = pd.A.reduce((a, [p, mm]) => a + pd.c[key(p, mm)] * (sol.x[key(p, mm)] ?? 0), 0);
  const purchase = pd.K.reduce((a, k) => a + pd.w[k] * (sol.q[k] ?? 0), 0);
  const shipCost = pd.D.reduce((a, [p, r]) => a + pd.h[key(p, r)] * (sol.s[key(p, r)] ?? 0), 0);
  const resCost = pd.Q.reduce((a, g) => a + pd.gc[g] * resUsed(g), 0);
  const penalty = pd.shortageAllowed ? pd.D.reduce((a, [p, r]) => a + pd.rho[key(p, r)] * (sol.u[key(p, r)] ?? 0), 0) : 0;
  const cash = conv + purchase + shipCost + resCost;
  const profit = revenue - conv - shipCost - resCost - penalty - (pd.conversionOnly ? purchase : 0);
  const units = pd.D.reduce((a, [p, r]) => a + (sol.s[key(p, r)] ?? 0), 0);
  const objective = pd.objectiveLabel === 'profit' ? profit : pd.objectiveLabel === 'total_cost' ? cash + penalty : units;
  return { produced, hours, consumed, shippedTo, resUsed, revenue, conv, purchase, shipCost, resCost, penalty, cash, profit, units, objective };
}

export function validateSolution(pd, sol) {
  const f = planFigures(pd, sol);
  const rows = [];
  const row = (name, lhs, op, rhs) => rows.push({ name, lhs: round6(lhs), op, rhs: round6(rhs), ok: op === '<=' ? lhs <= rhs + 1e-6 : Math.abs(lhs - rhs) <= 1e-4, slack: round6(rhs - lhs) });
  for (const mm of pd.M) row(`capacity[${mm}]`, f.hours(mm), '<=', pd.cap[mm]);
  for (const k of pd.K) { row(`material[${k}]`, f.consumed(k), '<=', pd.S[k] + (sol.q[k] ?? 0)); row(`purchase[${k}]`, sol.q[k] ?? 0, '<=', pd.L[k]); }
  for (const p of pd.P) row(`balance[${p}]`, (pd.pairsOf[p] ?? []).reduce((a, r) => a + (sol.s[key(p, r)] ?? 0), 0), '<=', f.produced(p));
  for (const [p, r] of pd.D) row(`demand[${p},${r}]`, (sol.s[key(p, r)] ?? 0) + (pd.shortageAllowed ? (sol.u[key(p, r)] ?? 0) : 0), '==', pd.d[key(p, r)]);
  for (const r of pd.R) row(`transport[${r}]`, f.shippedTo(r), '<=', pd.T[r]);
  for (const g of pd.Q) row(`resource[${g}]`, f.resUsed(g), '<=', pd.G[g]);
  row('budget', f.cash, '<=', pd.B);
  for (const [k, v] of [...Object.entries(sol.x), ...Object.entries(sol.s), ...Object.entries(sol.q), ...Object.entries(sol.u)]) if (v < -1e-6) rows.push({ name: `nonneg[${k}]`, lhs: v, op: '>=', rhs: 0, ok: false, slack: v });
  if (pd.integer) for (const [k, v] of [...Object.entries(sol.x), ...Object.entries(sol.s)]) if (Math.abs(v - Math.round(v)) > 1e-6) rows.push({ name: `integer[${k}]`, lhs: v, op: 'int', rhs: Math.round(v), ok: false, slack: 0 });
  return rows;
}

function toResult(pd, sol, status, meta) {
  const f = planFigures(pd, sol);
  const res = {
    status, template: pd.template, model_version: MODEL_VERSION, method: 'quantara_js_milp', solver_backend: 'quantara-engine simplex+bnb',
    objective_value: round2(f.objective), objective_label: pd.objectiveLabel, objective_sense: pd.objectiveSense,
    production_plan: pd.A.map(([p, mm]) => ({ product: p, machine: mm, quantity: round6(sol.x[key(p, mm)] ?? 0) })),
    material_usage: pd.K.map(k => ({ material: k, consumed: round6(f.consumed(k)), from_stock: round6(Math.min(f.consumed(k), pd.S[k])), purchased: round6(sol.q[k] ?? 0), purchase_limit: pd.L[k] })),
    shipments: pd.D.map(([p, r]) => ({ product: p, region: r, quantity: round6(sol.s[key(p, r)] ?? 0), demand: pd.d[key(p, r)], unmet: round6(sol.u[key(p, r)] ?? Math.max(0, pd.d[key(p, r)] - (sol.s[key(p, r)] ?? 0))) })),
    financials: { revenue: round2(f.revenue), production_cost: round2(f.conv), material_purchase_cost: round2(f.purchase), transport_cost: round2(f.shipCost), resource_cost: round2(f.resCost), shortage_penalty: round2(f.penalty), profit: round2(f.profit), cash_spent: round2(f.cash), budget: pd.B, budget_used_pct: pd.B > 0 ? round2(100 * f.cash / pd.B) : 0 },
    utilization: pd.M.map(mm => ({ machine: mm, used_hours: round6(f.hours(mm)), capacity_hours: pd.cap[mm], pct: pd.cap[mm] > 0 ? round2(100 * f.hours(mm) / pd.cap[mm]) : 0 })),
    resource_use: pd.Q.map(g => ({ resource: g, unit: pd.gu[g], used: round6(f.resUsed(g)), capacity: pd.G[g], pct: pd.G[g] > 0 ? round2(100 * f.resUsed(g) / pd.G[g]) : 0, cost: round2(pd.gc[g] * f.resUsed(g)) })),
    constraint_checks: [], binding_constraints: [], warnings: [], diagnostics: {}, solve_time_ms: 0, error: null, ...meta,
  };
  const checks = validateSolution(pd, sol);
  res.constraint_checks = checks;
  res.binding_constraints = checks.filter(c => c.op === '<=' && c.ok && Math.abs(c.slack) <= 1e-6 && c.rhs > 0).map(c => c.name);
  const failed = checks.filter(c => !c.ok).map(c => c.name);
  if (failed.length) res.warnings.push('VALIDATOR: violated constraints — ' + failed.join(', '));
  return res;
}

// ------------------------------------------------------------------ 4. public entry points
export function solveProduction(payload, options = {}) {
  const t0 = performance.now();
  let pd;
  try { pd = problemData(payload); } catch (e) { return { status: 'ERROR', method: 'quantara_js_milp', model_version: MODEL_VERSION, error: e.message, details: e.details ?? [], warnings: [], diagnostics: {}, solve_time_ms: 0 }; }
  const { m, x, s, q, u } = buildModel(pd);
  // gap 1e-4 (0.01%) is the practical optimality tolerance; set options.gap = 0 for a strict proof
  const r = m.solve({ timeLimitMs: options.timeLimitMs ?? pd.timeLimit * 1000, nodeLimit: options.nodeLimit ?? 50000, gap: options.gap ?? 1e-4 });
  const ms = Math.round(performance.now() - t0);
  if (!r.ok) {
    const status = r.status === 'infeasible' ? 'INFEASIBLE' : r.status === 'unbounded' ? 'UNBOUNDED' : r.status === 'time_limit' ? 'TIME_LIMIT' : 'ERROR';
    const res = { status, template: pd.template, model_version: MODEL_VERSION, method: 'quantara_js_milp', solver_backend: 'quantara-engine simplex+bnb', objective_value: null, objective_label: pd.objectiveLabel, objective_sense: pd.objectiveSense, production_plan: [], material_usage: [], shipments: [], financials: {}, utilization: [], resource_use: [], constraint_checks: [], binding_constraints: [], warnings: [], diagnostics: {}, solve_time_ms: ms, error: status === 'ERROR' ? ('solver status ' + r.status) : null };
    if (status === 'INFEASIBLE') res.diagnostics = diagnose(pd);
    return res;
  }
  const pick = obj => Object.fromEntries(Object.entries(obj).map(([k, j]) => [k, r.value(j)]));
  const sol = { x: pick(x), s: pick(s), q: pick(q), u: {} };
  if (pd.shortageAllowed) for (const [p, r] of pd.D) sol.u[key(p, r)] = Math.max(0, pd.d[key(p, r)] - sol.s[key(p, r)]);
  const status = r.status === 'optimal' ? 'OPTIMAL' : (r.raw.termination === 'time_limit' ? 'TIME_LIMIT' : 'FEASIBLE');
  const res = toResult(pd, sol, status, { solve_time_ms: ms, diagnostics: { nodes: r.nodes, iterations: r.iterations, variables: m.vars.length, constraints: m.rows.length } });
  if (status !== 'OPTIMAL') { res.diagnostics.best_bound = round2(r.bound); res.diagnostics.relative_gap = round6(r.gap); res.warnings.push(`Optimality not proven (${status}); relative gap ${(100 * r.gap).toFixed(2)}%. Increase time_limit_seconds for a proof.`); }
  if (options.sensitivity !== false) res.sensitivity = sensitivity(pd);
  return res;
}

// LP-relaxation shadow prices — "what is one more unit of each limit worth?"
export function sensitivity(pdOrPayload) {
  const pd = pdOrPayload.P ? pdOrPayload : problemData(pdOrPayload);
  const { m, q } = buildModel(pd, { relax: true });
  const r = m.solve({ relax: true });
  if (!r.ok) return { lp_objective: null, shadow_prices: {}, note: 'LP relaxation not optimal (' + r.status + ')' };
  const prices = {};
  for (const [name, v] of Object.entries(r.duals())) if (!name.startsWith('demand') && Math.abs(v) > 1e-6) prices[name] = Math.round(v * 1e4) / 1e4;
  for (const k of pd.K) { const j = q[k]; if (Math.abs(r.value(j) - pd.L[k]) < 1e-6 && Math.abs(r.raw.reducedCosts?.[j] ?? 0) > 1e-6) prices[`purchase[${k}]`] = Math.round(-r.raw.reducedCosts[j] * 1e4) / 1e4; }
  const sorted = Object.fromEntries(Object.entries(prices).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])));
  return { lp_objective: round2(r.objective), shadow_prices: sorted, note: 'Dual values of the LP relaxation. Approximate for the integer model; use to rank bottlenecks.' };
}

// Infeasibility diagnosis: aggregate necessary conditions + elastic LP (how much each limit must move)
export function diagnose(pdOrPayload) {
  const pd = pdOrPayload.P ? pdOrPayload : problemData(pdOrPayload);
  const agg = [];
  const demP = Object.fromEntries(pd.P.map(p => [p, pd.D.filter(([pp]) => pp === p).reduce((a, [p2, r]) => a + pd.d[key(p2, r)], 0)]));
  if (!pd.shortageAllowed) {
    for (const r of pd.R) { const need = pd.D.filter(([, rr]) => rr === r).reduce((a, [p]) => a + pd.d[key(p, r)], 0); if (need > pd.T[r] + 1e-9) agg.push(`transport[${r}]: demand ${fmt(need)} units > transport capacity ${fmt(pd.T[r])}`); }
    let hoursLb = 0;
    for (const p of pd.P) { const routes = pd.routesOf[p] ?? []; if (!routes.length && demP[p] > 0) agg.push(`product ${p}: demand ${fmt(demP[p])} but no production route`); else if (routes.length) hoursLb += demP[p] * Math.min(...routes.map(mm => pd.t[key(p, mm)])); }
    const capSum = Object.values(pd.cap).reduce((a, b) => a + b, 0);
    if (hoursLb > capSum + 1e-9) agg.push(`machine hours: at least ${hoursLb.toFixed(1)} h needed > ${capSum.toFixed(1)} h available`);
    for (const k of pd.K) { const need = pd.P.reduce((a, p) => a + (pd.b[key(p, k)] ?? 0) * demP[p], 0); if (need > pd.S[k] + pd.L[k] + 1e-9) agg.push(`material[${k}]: ${need.toFixed(1)} needed > stock ${fmt(pd.S[k])} + purchase limit ${fmt(pd.L[k])}`); }
    for (const g of pd.Q) { const need = pd.P.reduce((a, p) => a + (pd.g[key(p, g)] ?? 0) * demP[p], 0); if (need > pd.G[g] + 1e-9) agg.push(`resource[${g}]: ${need.toFixed(1)} ${pd.gu[g]} needed > ${fmt(pd.G[g])} available`); }
    let cashLb = 0;
    for (const p of pd.P) { const routes = pd.routesOf[p] ?? []; if (!routes.length) continue; const mat = pd.K.reduce((a, k) => a + (pd.b[key(p, k)] ?? 0) * pd.w[k], 0); const rc = pd.Q.reduce((a, g) => a + (pd.g[key(p, g)] ?? 0) * pd.gc[g], 0); cashLb += demP[p] * (Math.min(...routes.map(mm => pd.c[key(p, mm)])) + mat + rc); }
    if (cashLb > pd.B + 1e-9) agg.push(`budget: fulfilling demand costs at least ${fmt(Math.round(cashLb))} > budget ${fmt(pd.B)}`);
  }
  if (pd.B <= 0) agg.push('budget is zero');
  // elastic LP
  const { m } = buildModel(pd, { relax: true });
  const weight = n => n.startsWith('capacity') ? 1000 : n.startsWith('material') ? 100 : n.startsWith('transport') ? 100 : n.startsWith('resource') ? 500 : 1;
  const slackVars = [];
  for (const row of m.rows) { if (row.name.startsWith('demand') || row.name.startsWith('balance')) continue; const e = m.num(`e[${row.name}]`); row.coefs.push([e, -1]); slackVars.push([row.name, e]); }
  m.sense = 'min'; m.objective(slackVars.map(([n, e]) => [e, weight(n)]));
  const r = m.solve({ relax: true });
  const elastic = {};
  if (r.ok) for (const [n, e] of slackVars) { const v = r.value(e); if (v > 1e-6) elastic[n] = Math.round(v * 1000) / 1000; }
  const summary = [...agg];
  for (const [n, amt] of Object.entries(elastic).sort((a, b) => b[1] - a[1])) { const unit = n.startsWith('capacity') ? 'h' : n === 'budget' ? 'currency' : n.startsWith('resource') ? (pd.gu[n.slice(9, -1)] ?? 'units') : 'units'; summary.push(`${n}: relax by +${fmt(amt)} ${unit}`); }
  if (!summary.length) summary.push('No single aggregate limit explains infeasibility; the conflict is a combination of constraints.');
  const hint = !pd.shortageAllowed ? 'Options: switch demand_policy to shortage_allowed, raise the limits listed above, or reduce demand.' : 'Check for zero budget / zero capacities / broken routes.';
  return { aggregate: agg, elastic, summary, hint };
}

const fmt = v => Number(v).toLocaleString('en-US', { maximumFractionDigits: 1 });
