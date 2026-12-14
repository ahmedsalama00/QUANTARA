// Multi-period capacitated lot sizing (CLSP) — "how much of each product to make in each week/month".
//
// input = {
//   periods: ['W1','W2',...],
//   products: [{ id, holding_cost, setup_cost?, production_cost?, initial_inventory?, min_lot?, backlog_cost? }],
//   demand: { [product]: number[] }                  (one value per period)
//   capacity: number[] | { [period]: number }        (capacity units per period, e.g. hours)
//   time_per_unit: { [product]: number },             (capacity units per product unit)
//   setup_time?: { [product]: number },
//   allow_backlog?: false, integer?: false, safety_stock?: { [product]: number }
// }
// Variables: X[p,t] produced, I[p,t] inventory at end of t, Y[p,t] setup binary (when setup_cost or setup_time > 0),
//            Bk[p,t] backlog (when allow_backlog). Objective: min production + holding + setup + backlog cost.

import { Model, round2 } from '../model/model.js';

export function solveLotSizing(inp, options = {}) {
  const T = inp.periods.length;
  const cap = Array.isArray(inp.capacity) ? inp.capacity : inp.periods.map(t => inp.capacity[t]);
  const m = new Model('min');
  const X = {}, I = {}, Y = {}, B = {};
  const obj = [];
  for (const p of inp.products) {
    const dem = inp.demand[p.id] ?? new Array(T).fill(0);
    const setup = (p.setup_cost ?? 0) > 0 || (inp.setup_time?.[p.id] ?? 0) > 0;
    const bigM = dem.reduce((a, b) => a + b, 0) + (inp.safety_stock?.[p.id] ?? 0);
    for (let t = 0; t < T; t++) {
      X[p.id + t] = inp.integer ? m.int(`X[${p.id},${inp.periods[t]}]`) : m.num(`X[${p.id},${inp.periods[t]}]`);
      I[p.id + t] = m.num(`I[${p.id},${inp.periods[t]}]`, { lb: inp.safety_stock?.[p.id] ?? 0 });
      obj.push([X[p.id + t], p.production_cost ?? 0], [I[p.id + t], p.holding_cost ?? 0]);
      if (setup) { Y[p.id + t] = m.bin(`Y[${p.id},${inp.periods[t]}]`); obj.push([Y[p.id + t], p.setup_cost ?? 0]); m.add(`link[${p.id},${inp.periods[t]}]`, [[X[p.id + t], 1], [Y[p.id + t], -bigM]], '<=', 0); if (p.min_lot) m.add(`minlot[${p.id},${inp.periods[t]}]`, [[X[p.id + t], 1], [Y[p.id + t], -p.min_lot]], '>=', 0); }
      if (inp.allow_backlog) { B[p.id + t] = m.num(`Bk[${p.id},${inp.periods[t]}]`); obj.push([B[p.id + t], p.backlog_cost ?? 0]); }
      // inventory balance: I[t-1] + X[t] - I[t] (+ Bk[t] - Bk[t-1]) = d[t]
      const terms = [[X[p.id + t], 1], [I[p.id + t], -1]];
      if (t > 0) terms.push([I[p.id + (t - 1)], 1]);
      if (inp.allow_backlog) { terms.push([B[p.id + t], 1]); if (t > 0) terms.push([B[p.id + (t - 1)], -1]); }
      m.add(`balance[${p.id},${inp.periods[t]}]`, terms, '=', dem[t] - (t === 0 ? (p.initial_inventory ?? 0) : 0));
    }
    if (inp.allow_backlog) m.add(`nobacklog_end[${p.id}]`, [[B[p.id + (T - 1)], 1]], '<=', 0);
  }
  for (let t = 0; t < T; t++) {
    const terms = inp.products.map(p => [X[p.id + t], inp.time_per_unit[p.id] ?? 0]);
    for (const p of inp.products) if (Y[p.id + t] && inp.setup_time?.[p.id]) terms.push([Y[p.id + t], inp.setup_time[p.id]]);
    m.add(`capacity[${inp.periods[t]}]`, terms, '<=', cap[t]);
  }
  m.objective(obj);
  const r = m.solve({ timeLimitMs: options.timeLimitMs ?? 10000 });
  if (!r.ok) return { status: r.status.toUpperCase(), error: r.raw.reason ?? null, ...r.meta() };
  const plan = inp.products.map(p => ({ product: p.id, production: inp.periods.map((_, t) => round2(r.value(X[p.id + t]))), inventory: inp.periods.map((_, t) => round2(r.value(I[p.id + t]))), setups: Y[p.id + 0] != null ? inp.periods.map((_, t) => Math.round(r.value(Y[p.id + t]))) : null, backlog: inp.allow_backlog ? inp.periods.map((_, t) => round2(r.value(B[p.id + t]))) : null }));
  const util = inp.periods.map((per, t) => { const used = inp.products.reduce((a, p) => a + (inp.time_per_unit[p.id] ?? 0) * r.value(X[p.id + t]) + ((Y[p.id + t] != null ? inp.setup_time?.[p.id] ?? 0 : 0) * (Y[p.id + t] != null ? r.value(Y[p.id + t]) : 0)), 0); return { period: per, used: round2(used), capacity: cap[t], pct: cap[t] > 0 ? round2(100 * used / cap[t]) : 0 }; });
  return { status: r.status.toUpperCase(), total_cost: round2(r.objective), plan, capacity_utilization: util, binding_constraints: r.binding(), checks_failed: r.checks().filter(c => !c.ok).map(c => c.name), ...r.meta() };
}

export const spec = { id: 'lot_sizing', name: 'Multi-period lot sizing (CLSP)', family: 'production', method: 'MILP', decides: 'production quantity, inventory and setups per product per period', needs: ['periods', 'products(holding_cost, setup_cost)', 'demand per period', 'capacity per period', 'time_per_unit'] };
