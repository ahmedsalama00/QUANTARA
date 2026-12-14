// Operations models: blending, knapsack / product-mix under one resource, cutting stock,
// workforce shift covering, machine scheduling rules, make-or-buy.

import { Model, round2 } from '../model/model.js';

// ---------------------------------------------------------------- blending / diet / alloy mix
// input = { ingredients:[{id, cost, min_share?, max_share?, available?}], properties:[{id, min?, max?}],
//           content:{[ingredient]:{[property]: value}}, batch_size }
export function solveBlending(inp) {
  const m = new Model('min');
  const x = {}; const Q = inp.batch_size ?? 1;
  for (const ing of inp.ingredients) x[ing.id] = m.num(`x[${ing.id}]`, { lb: (ing.min_share ?? 0) * Q, ub: Math.min(ing.available ?? Infinity, (ing.max_share ?? 1) * Q) });
  m.add('batch', inp.ingredients.map(i => [x[i.id], 1]), '=', Q);
  for (const pr of inp.properties ?? []) {
    const terms = inp.ingredients.map(i => [x[i.id], inp.content?.[i.id]?.[pr.id] ?? 0]);
    if (pr.min != null) m.add(`min[${pr.id}]`, terms, '>=', pr.min * Q);
    if (pr.max != null) m.add(`max[${pr.id}]`, terms, '<=', pr.max * Q);
  }
  m.objective(inp.ingredients.map(i => [x[i.id], i.cost ?? 0]));
  const r = m.solve();
  if (!r.ok) return { status: r.status.toUpperCase(), reason: 'property limits cannot be met with these ingredients', ...r.meta() };
  const mix = inp.ingredients.map(i => ({ ingredient: i.id, quantity: round2(r.value(x[i.id])), share_pct: round2(100 * r.value(x[i.id]) / Q) }));
  const props = (inp.properties ?? []).map(pr => ({ property: pr.id, value: round2(inp.ingredients.reduce((a, i) => a + (inp.content?.[i.id]?.[pr.id] ?? 0) * r.value(x[i.id]), 0) / Q), min: pr.min ?? null, max: pr.max ?? null }));
  return { status: 'OPTIMAL', total_cost: round2(r.objective), cost_per_unit: round2(r.objective / Q), mix, properties: props, shadow_prices: Object.fromEntries(Object.entries(r.duals()).filter(([, v]) => Math.abs(v) > 1e-9).map(([k, v]) => [k, round2(v)])), binding_constraints: r.binding(), ...r.meta() };
}

// ---------------------------------------------------------------- knapsack (0/1 or bounded) — exact DP
// input = { items:[{id, value, weight, max_qty?=1}], capacity } ; weights scaled to integers when fractional
export function solveKnapsack(inp) {
  const t0 = performance.now();
  const scale = inp.items.every(i => Number.isInteger(i.weight)) && Number.isInteger(inp.capacity) ? 1 : 100;
  const W = Math.floor(inp.capacity * scale);
  const items = [];
  for (const it of inp.items) { const q = it.max_qty ?? 1; let k = 1, left = q; while (left > 0) { const take = Math.min(k, left); items.push({ id: it.id, value: it.value * take, weight: Math.round(it.weight * scale * take), count: take }); left -= take; k *= 2; } }
  const dp = new Float64Array(W + 1), choice = items.map(() => new Uint8Array(W + 1));
  items.forEach((it, i) => { for (let w = W; w >= it.weight; w--) if (dp[w - it.weight] + it.value > dp[w]) { dp[w] = dp[w - it.weight] + it.value; choice[i][w] = 1; } });
  let w = W; const picked = {};
  for (let i = items.length - 1; i >= 0; i--) if (choice[i][w]) { picked[items[i].id] = (picked[items[i].id] ?? 0) + items[i].count; w -= items[i].weight; }
  const sel = inp.items.filter(i => picked[i.id]).map(i => ({ id: i.id, qty: picked[i.id], value: round2(i.value * picked[i.id]), weight: round2(i.weight * picked[i.id]) }));
  return { status: 'OPTIMAL', total_value: round2(dp[W]), total_weight: round2(sel.reduce((a, s) => a + s.weight, 0)), capacity: inp.capacity, selected: sel, method: 'dynamic_programming', solve_time_ms: Math.round((performance.now() - t0) * 100) / 100 };
}

// ---------------------------------------------------------------- cutting stock (pattern enumeration + MILP)
// input = { stock_length, orders:[{id, length, quantity}], max_patterns?=400 }
export function solveCuttingStock(inp, options = {}) {
  const L = inp.stock_length; const orders = inp.orders;
  if (orders.some(o => o.length > L)) return { status: 'INFEASIBLE', reason: 'an order is longer than the stock length' };
  const patterns = [];
  const maxP = inp.max_patterns ?? 400;
  (function gen(i, rem, cur) {
    if (patterns.length >= maxP) return;
    if (i === orders.length) { if (cur.some(c => c > 0)) patterns.push(cur.slice()); return; }
    const maxK = Math.min(Math.floor(rem / orders[i].length), orders[i].quantity);
    for (let k = maxK; k >= 0; k--) { cur[i] = k; gen(i + 1, rem - k * orders[i].length, cur); if (patterns.length >= maxP) return; }
    cur[i] = 0;
  })(0, L, new Array(orders.length).fill(0));
  const m = new Model('min');
  const y = patterns.map((_, j) => m.int(`pattern[${j}]`));
  orders.forEach((o, i) => m.add(`order[${o.id}]`, patterns.map((p, j) => [y[j], p[i]]), '>=', o.quantity));
  m.objective(y.map(v => [v, 1]));
  const r = m.solve({ timeLimitMs: options.timeLimitMs ?? 5000 });
  if (!r.ok) return { status: r.status.toUpperCase(), ...r.meta() };
  const used = patterns.map((p, j) => ({ pattern: j, cuts: Object.fromEntries(orders.map((o, i) => [o.id, p[i]]).filter(([, c]) => c > 0)), waste: round2(L - p.reduce((a, c, i) => a + c * orders[i].length, 0)), count: Math.round(r.value(y[j])) })).filter(p => p.count > 0);
  const totalWaste = used.reduce((a, p) => a + p.waste * p.count, 0);
  const lb = Math.ceil(orders.reduce((a, o) => a + o.length * o.quantity, 0) / L - 1e-9);
  return { status: r.status.toUpperCase(), stock_pieces: Math.round(r.objective), lower_bound: lb, patterns: used, total_waste: round2(totalWaste), waste_pct: round2(100 * totalWaste / (r.objective * L)), patterns_enumerated: patterns.length, ...r.meta() };
}

// ---------------------------------------------------------------- workforce shift covering
// input = { periods:[id], requirement:number[] (staff needed per period), shifts:[{id, covers:[periodIndex...], cost, max?}], integer=true }
export function solveShiftCovering(inp, options = {}) {
  const m = new Model('min');
  const n = inp.shifts.map(s => m.int(`staff[${s.id}]`, { ub: s.max ?? Infinity }));
  inp.periods.forEach((p, t) => m.add(`cover[${p}]`, inp.shifts.map((s, j) => [n[j], s.covers.includes(t) ? 1 : 0]), '>=', inp.requirement[t] ?? 0));
  m.objective(inp.shifts.map((s, j) => [n[j], s.cost ?? 1]));
  const r = m.solve({ timeLimitMs: options.timeLimitMs ?? 5000 });
  if (!r.ok) return { status: r.status.toUpperCase(), reason: 'some period cannot be covered by any allowed shift', ...r.meta() };
  const staffing = inp.shifts.map((s, j) => ({ shift: s.id, staff: Math.round(r.value(n[j])), cost: round2((s.cost ?? 1) * r.value(n[j])) }));
  const coverage = inp.periods.map((p, t) => ({ period: p, required: inp.requirement[t] ?? 0, staffed: inp.shifts.reduce((a, s, j) => a + (s.covers.includes(t) ? Math.round(r.value(n[j])) : 0), 0) }));
  return { status: r.status.toUpperCase(), total_cost: round2(r.objective), total_staff: staffing.reduce((a, s) => a + s.staff, 0), staffing, coverage, ...r.meta() };
}

// ---------------------------------------------------------------- scheduling rules (single machine + 2-machine flow shop)
// jobs: [{id, processing, due?, weight?, release?}]
export function scheduleJobs(inp) {
  const rule = inp.rule ?? 'EDD';
  const jobs = inp.jobs.map(j => ({ weight: 1, due: Infinity, release: 0, ...j }));
  let order;
  if (rule === 'SPT') order = jobs.slice().sort((a, b) => a.processing - b.processing);
  else if (rule === 'WSPT') order = jobs.slice().sort((a, b) => b.weight / b.processing - a.weight / a.processing);
  else if (rule === 'EDD') order = jobs.slice().sort((a, b) => a.due - b.due);
  else if (rule === 'MOORE') order = mooreHodgson(jobs);
  else if (rule === 'CR') { // critical ratio, dynamic
    order = []; let t = 0; const rem = jobs.slice();
    while (rem.length) { rem.sort((a, b) => ((a.due - t) / a.processing) - ((b.due - t) / b.processing)); const j = rem.shift(); order.push(j); t += j.processing; }
  } else return { status: 'ERROR', error: 'unknown rule ' + rule + ' (SPT, WSPT, EDD, CR, MOORE)' };
  let t = 0; const seq = [];
  for (const j of order) { t = Math.max(t, j.release) + j.processing; seq.push({ job: j.id, start: round2(t - j.processing), end: round2(t), due: Number.isFinite(j.due) ? j.due : null, lateness: Number.isFinite(j.due) ? round2(t - j.due) : null, tardy: Number.isFinite(j.due) && t > j.due + 1e-9 }); }
  const kpis = { makespan: round2(t), mean_flow_time: round2(seq.reduce((a, s) => a + s.end, 0) / seq.length), max_lateness: round2(Math.max(0, ...seq.map(s => s.lateness ?? -Infinity))), tardy_jobs: seq.filter(s => s.tardy).length, total_tardiness: round2(seq.reduce((a, s) => a + Math.max(0, s.lateness ?? 0), 0)), weighted_completion: round2(order.reduce((a, j, i) => a + j.weight * seq[i].end, 0)) };
  const optimalFor = { SPT: 'mean flow time (single machine)', WSPT: 'weighted completion time', EDD: 'maximum lateness', MOORE: 'number of tardy jobs', CR: 'heuristic for tardiness' }[rule];
  return { status: 'OPTIMAL_FOR_RULE', rule, optimal_for: optimalFor, sequence: seq, kpis, method: 'dispatching_rule' };
}
function mooreHodgson(jobs) {
  const edd = jobs.slice().sort((a, b) => a.due - b.due); const onTime = []; const late = []; let t = 0;
  for (const j of edd) { onTime.push(j); t += j.processing; if (t > j.due + 1e-9) { let k = 0; for (let i = 1; i < onTime.length; i++) if (onTime[i].processing > onTime[k].processing) k = i; t -= onTime[k].processing; late.push(onTime.splice(k, 1)[0]); } }
  return [...onTime, ...late];
}
export function johnsonFlowShop(inp) { // two machines in series, minimise makespan (exact)
  const jobs = inp.jobs; const A = jobs.filter(j => j.m1 <= j.m2).sort((a, b) => a.m1 - b.m1), B = jobs.filter(j => j.m1 > j.m2).sort((a, b) => b.m2 - a.m2);
  const seq = [...A, ...B]; let t1 = 0, t2 = 0; const gantt = [];
  for (const j of seq) { t1 += j.m1; t2 = Math.max(t2, t1) + j.m2; gantt.push({ job: j.id, m1_end: round2(t1), m2_end: round2(t2) }); }
  return { status: 'OPTIMAL', sequence: seq.map(j => j.id), makespan: round2(t2), gantt, method: 'johnson_rule' };
}

// ---------------------------------------------------------------- make or buy with capacity
// input = { items:[{id, demand, make_cost, buy_cost, time_per_unit, min_make?}], capacity }
export function solveMakeOrBuy(inp) {
  const m = new Model('min'); const mk = {}, by = {};
  for (const it of inp.items) { mk[it.id] = m.num(`make[${it.id}]`, { lb: it.min_make ?? 0, ub: it.demand }); by[it.id] = m.num(`buy[${it.id}]`, { ub: it.demand }); m.add(`demand[${it.id}]`, [[mk[it.id], 1], [by[it.id], 1]], '=', it.demand); }
  m.add('capacity', inp.items.map(it => [mk[it.id], it.time_per_unit]), '<=', inp.capacity);
  m.objective(inp.items.flatMap(it => [[mk[it.id], it.make_cost], [by[it.id], it.buy_cost]]));
  const r = m.solve();
  if (!r.ok) return { status: r.status.toUpperCase(), ...r.meta() };
  return { status: 'OPTIMAL', total_cost: round2(r.objective), decisions: inp.items.map(it => ({ item: it.id, make: round2(r.value(mk[it.id])), buy: round2(r.value(by[it.id])) })), capacity_shadow_price: round2(r.dual('capacity') ?? 0), ...r.meta() };
}

export const specs = [
  { id: 'blending', name: 'Blending / recipe / alloy mix', family: 'production', method: 'LP', decides: 'cheapest recipe meeting quality limits', needs: ['ingredients(cost)', 'properties(min/max)', 'content matrix', 'batch_size'] },
  { id: 'knapsack', name: 'Knapsack / project selection', family: 'finance', method: 'exact DP', decides: 'best subset under one capacity (budget, weight, hours)', needs: ['items(value, weight)', 'capacity'] },
  { id: 'cutting_stock', name: 'Cutting stock / trim loss', family: 'production', method: 'pattern MILP', decides: 'cutting patterns minimising stock used', needs: ['stock_length', 'orders(length, quantity)'] },
  { id: 'shift_covering', name: 'Workforce shift covering', family: 'workforce', method: 'ILP', decides: 'staff per shift to cover demand per period', needs: ['periods', 'requirement', 'shifts(covers, cost)'] },
  { id: 'scheduling_rules', name: 'Single-machine sequencing (SPT/EDD/WSPT/CR/Moore)', family: 'scheduling', method: 'exact rules', decides: 'job order and lateness KPIs', needs: ['jobs(processing, due, weight)'] },
  { id: 'johnson', name: 'Two-machine flow shop (Johnson)', family: 'scheduling', method: 'exact', decides: 'job order minimising makespan', needs: ['jobs(m1, m2)'] },
  { id: 'make_or_buy', name: 'Make-or-buy under capacity', family: 'procurement', method: 'LP', decides: 'how much of each item to make vs purchase', needs: ['items(demand, make_cost, buy_cost, time_per_unit)', 'capacity'] },
];
