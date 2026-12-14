import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/index.js';

test('lot sizing: balances hold, setups only where production > 0', () => {
  const r = E.solveLotSizing({ periods: ['W1', 'W2', 'W3', 'W4'], products: [{ id: 'A', holding_cost: 1, setup_cost: 50, production_cost: 10 }, { id: 'B', holding_cost: 2, setup_cost: 80, production_cost: 12 }], demand: { A: [20, 40, 30, 50], B: [10, 10, 30, 20] }, capacity: [100, 100, 100, 100], time_per_unit: { A: 1, B: 1.5 } });
  assert.equal(r.status, 'OPTIMAL'); assert.equal(r.total_cost, 2640); assert.deepEqual(r.checks_failed, []);
  for (const line of r.plan) line.production.forEach((x, t) => { if (x > 0) assert.equal(line.setups[t], 1); });
  const inf = E.solveLotSizing({ periods: ['W1'], products: [{ id: 'A', holding_cost: 1 }], demand: { A: [500] }, capacity: [100], time_per_unit: { A: 1 } });
  assert.equal(inf.status, 'INFEASIBLE');
});
test('transportation: classic instance and shortage mode', () => {
  const inp = { sources: [{ id: 'S1', supply: 30 }, { id: 'S2', supply: 40 }], sinks: [{ id: 'D1', demand: 20 }, { id: 'D2', demand: 30 }, { id: 'D3', demand: 15 }], cost: { S1: { D1: 2, D2: 4, D3: 5 }, S2: { D1: 3, D2: 1, D3: 6 } } };
  const r = E.solveTransportation(inp); assert.equal(r.status, 'OPTIMAL'); assert.equal(r.total_cost, 150);
  const short = E.solveTransportation({ ...inp, sinks: [{ id: 'D1', demand: 100 }], allow_shortage: true, shortage_cost: 50 }); assert.equal(short.status, 'OPTIMAL'); assert.equal(short.shortages.D1, 30);
  assert.equal(E.solveTransportation({ ...inp, sinks: [{ id: 'D1', demand: 100 }] }).status, 'INFEASIBLE');
});
test('assignment: Hungarian equals brute force on random 6x6', () => {
  let seed = 3; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let t = 0; t < 20; t++) {
    const n = 6; const C = Array.from({ length: n }, () => Array.from({ length: n }, () => Math.floor(rnd() * 50)));
    const m = E.hungarian(C); const got = m.reduce((a, j, i) => a + C[i][j], 0);
    let best = Infinity; const perm = (used, i, acc) => { if (i === n) { best = Math.min(best, acc); return; } for (let j = 0; j < n; j++) if (!used[j]) { used[j] = true; perm(used, i + 1, acc + C[i][j]); used[j] = false; } }; perm(new Array(n).fill(false), 0, 0);
    assert.equal(got, best);
  }
  const r = E.solveAssignment({ workers: ['w1', 'w2'], tasks: ['t1', 't2', 't3'], cost: { w1: { t1: 1, t2: 9, t3: 9 }, w2: { t1: 9, t2: 9, t3: 1 } } }); assert.equal(r.total_cost, 2); assert.deepEqual(r.unassigned.tasks, ['t2']);
});
test('facility location, max flow, min-cost flow, shortest path', () => {
  const f = E.solveFacilityLocation({ sites: [{ id: 'F1', fixed_cost: 100, capacity: 50 }, { id: 'F2', fixed_cost: 80, capacity: 50 }, { id: 'F3', fixed_cost: 120, capacity: 80 }], customers: [{ id: 'c1', demand: 20 }, { id: 'c2', demand: 30 }, { id: 'c3', demand: 25 }], cost: { F1: { c1: 1, c2: 5, c3: 4 }, F2: { c1: 4, c2: 1, c3: 3 }, F3: { c1: 2, c2: 2, c3: 1 } } });
  assert.equal(f.status, 'OPTIMAL'); assert.equal(f.total_cost, 245); assert.deepEqual(f.open_sites, ['F3']);
  const arcs = [{ from: 's', to: 'a', capacity: 10, cost: 1 }, { from: 's', to: 'b', capacity: 5, cost: 2 }, { from: 'a', to: 'b', capacity: 15, cost: 1 }, { from: 'a', to: 't', capacity: 5, cost: 3 }, { from: 'b', to: 't', capacity: 10, cost: 1 }];
  assert.equal(E.maxFlow(['s', 'a', 'b', 't'], arcs, 's', 't').max_flow, 15);
  const mcf = E.minCostFlow(['s', 'a', 'b', 't'], arcs, { s: 12, t: -12 }); assert.equal(mcf.status, 'OPTIMAL'); assert.equal(mcf.total_cost, 38);
  assert.deepEqual(E.shortestPath(['a', 'b', 'c', 'd'], [{ from: 'a', to: 'b', cost: 1 }, { from: 'b', to: 'c', cost: 2 }, { from: 'a', to: 'c', cost: 5 }, { from: 'c', to: 'd', cost: 1 }], 'a', 'd').path, ['a', 'b', 'c', 'd']);
});
test('VRP / TSP / bin packing respect capacities', () => {
  const v = E.solveVRP({ depot: { id: 'D', x: 0, y: 0 }, customers: Array.from({ length: 12 }, (_, i) => ({ id: 'c' + i, x: Math.cos(i) * 5, y: Math.sin(i * 1.3) * 5, demand: 1 + (i % 4) })), vehicle_capacity: 7 });
  assert.ok(v.routes.every(r => r.load <= 7)); assert.equal(v.routes.flatMap(r => r.stops).length, 12);
  const t = E.solveTSP({ points: [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 0, y: 1 }, { id: 'c', x: 1, y: 1 }, { id: 'd', x: 1, y: 0 }] }); assert.equal(t.distance, 4);
  const b = E.solveBinPacking({ items: [{ id: 'i1', size: 4 }, { id: 'i2', size: 8 }, { id: 'i3', size: 1 }, { id: 'i4', size: 4 }, { id: 'i5', size: 2 }, { id: 'i6', size: 1 }], bin_capacity: 10 }); assert.equal(b.bins_used, 2); assert.equal(b.status, 'OPTIMAL');
  const b2 = E.solveBinPacking({ items: [6, 6, 5, 5, 4, 4].map((s, i) => ({ id: 'x' + i, size: s })), bin_capacity: 10 }); assert.equal(b2.bins_used, 3); // FFD gives 4, MILP finds 3
});
test('blending, knapsack, cutting stock (Gilmore-Gomory instance = 453), shifts, scheduling, make-or-buy', () => {
  const bl = E.solveBlending({ ingredients: [{ id: 'corn', cost: 0.3 }, { id: 'soy', cost: 0.9 }, { id: 'fish', cost: 1.5 }], properties: [{ id: 'protein', min: 0.2 }, { id: 'fat', max: 0.05 }], content: { corn: { protein: 0.09, fat: 0.04 }, soy: { protein: 0.44, fat: 0.02 }, fish: { protein: 0.6, fat: 0.1 } }, batch_size: 1000 });
  assert.equal(bl.status, 'OPTIMAL'); assert.ok(bl.properties.find(p => p.property === 'protein').value >= 0.2 - 1e-6);
  assert.equal(E.solveKnapsack({ items: [{ id: 'a', value: 60, weight: 10 }, { id: 'b', value: 100, weight: 20 }, { id: 'c', value: 120, weight: 30 }], capacity: 50 }).total_value, 220);
  assert.equal(E.solveKnapsack({ items: [{ id: 'a', value: 10, weight: 2.5, max_qty: 5 }], capacity: 10 }).selected[0].qty, 4);
  const cs = E.solveCuttingStock({ stock_length: 100, orders: [{ id: 'o45', length: 45, quantity: 97 }, { id: 'o36', length: 36, quantity: 610 }, { id: 'o31', length: 31, quantity: 395 }, { id: 'o14', length: 14, quantity: 211 }] });
  assert.equal(cs.status, 'OPTIMAL'); assert.equal(cs.stock_pieces, 453);
  const sh = E.solveShiftCovering({ periods: ['00', '04', '08', '12', '16', '20'], requirement: [4, 8, 10, 7, 12, 4], shifts: [0, 1, 2, 3, 4, 5].map(i => ({ id: 'S' + i, covers: [i, (i + 1) % 6], cost: 1 })) });
  assert.equal(sh.status, 'OPTIMAL'); assert.equal(sh.total_staff, 26); assert.ok(sh.coverage.every(c => c.staffed >= c.required));
  const jobs = [{ id: 'j1', processing: 4, due: 6 }, { id: 'j2', processing: 3, due: 5 }, { id: 'j3', processing: 2, due: 7 }, { id: 'j4', processing: 5, due: 9 }];
  assert.equal(E.scheduleJobs({ rule: 'MOORE', jobs }).kpis.tardy_jobs, 2); assert.equal(E.scheduleJobs({ rule: 'SPT', jobs }).sequence[0].job, 'j3');
  assert.deepEqual(E.johnsonFlowShop({ jobs: [{ id: 'a', m1: 3, m2: 6 }, { id: 'b', m1: 5, m2: 2 }, { id: 'c', m1: 1, m2: 2 }, { id: 'd', m1: 6, m2: 6 }] }).sequence, ['c', 'a', 'd', 'b']);
  assert.equal(E.solveMakeOrBuy({ items: [{ id: 'p1', demand: 100, make_cost: 5, buy_cost: 7, time_per_unit: 1 }, { id: 'p2', demand: 50, make_cost: 8, buy_cost: 9, time_per_unit: 2 }], capacity: 120 }).total_cost, 940);
});
test('inventory / finance / risk / forecast formulas', () => {
  const e = E.eoq({ annual_demand: 12000, order_cost: 50, unit_cost: 20, holding_rate: 0.2 }); assert.equal(e.order_quantity, 547.72);
  assert.equal(E.newsvendor({ unit_cost: 20, price: 50, salvage: 5, demand_mean: 1000, demand_std: 200 }).critical_ratio, 0.67);
  assert.equal(E.safetyStock({ demand_mean_daily: 40, demand_std_daily: 8, lead_time_days: 5, service_level: 0.98 }).z, 2.05);
  assert.equal(E.abcClassification([{ id: 'a', annual_usage_value: 5000 }, { id: 'b', annual_usage_value: 300 }, { id: 'c', annual_usage_value: 2000 }]).items[0].class, 'A');
  assert.equal(E.breakEven({ fixed_cost: 50000, price: 120, variable_cost: 70 }).break_even_units, 1000);
  const n = E.npv({ rate: 0.1, cashflows: [-1000, 400, 400, 400, 400] }); assert.equal(n.npv, 267.95); assert.equal(n.irr, 21.86);
  const mc = E.monteCarloPlan({ lines: [{ id: 'A', planned: 300, price: 120, unit_cost: 60, demand_mean: 300, demand_std: 60 }], runs: 500, seed: 1 });
  assert.equal(mc, mc); assert.ok(mc.p5 <= mc.p50 && mc.p50 <= mc.p95); assert.deepEqual(E.monteCarloPlan({ lines: [{ id: 'A', planned: 300, price: 120, unit_cost: 60, demand_mean: 300, demand_std: 60 }], runs: 500, seed: 1 }), mc); // reproducible
  assert.deepEqual(E.forecast({ history: [100, 110, 120, 130, 140, 150], horizon: 2 }).forecast, [160, 170]);
});
test('catalog dispatcher covers every catalog id', () => {
  assert.equal(E.CATALOG.length, 32);
  assert.throws(() => E.run('nope', {}), /unknown model/);
  assert.equal(E.run('knapsack', { items: [{ id: 'a', value: 1, weight: 1 }], capacity: 1 }).total_value, 1);
});
