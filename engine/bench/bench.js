// Benchmark: cold start, core-model solve time by plant size, scenario batch, other models.
// Run: node bench/bench.js   (prints a markdown table; no dependencies)
import { readFileSync } from 'node:fs';
import { solveProduction } from '../src/models/production.js';
import { generateScenarios, runScenarios } from '../src/analysis/scenarios.js';
import { run } from '../src/catalog.js';

const sample = JSON.parse(readFileSync(new URL('../examples/sample_input.json', import.meta.url), 'utf8'));

export function syntheticPlant(nP, nM, nR, nK = Math.max(3, Math.floor(nP / 4)), routesPer = 3) {
  const P = Array.from({ length: nP }, (_, i) => ({ id: 'P' + i })), M = Array.from({ length: nM }, (_, i) => ({ id: 'M' + i, capacity_hours: 400 }));
  const K = Array.from({ length: nK }, (_, i) => ({ id: 'K' + i, stock: 100, purchase_cost: 5 + (i % 7), purchase_limit: 5000 })), R = Array.from({ length: nR }, (_, i) => ({ id: 'R' + i, transport_capacity: 60 * nP }));
  const production = [], bom = [], demand = [];
  P.forEach((p, i) => {
    for (let m = 0; m < Math.min(routesPer, nM); m++) production.push({ product: p.id, machine: 'M' + ((i + m) % nM), time_per_unit: 0.2 + 0.05 * m, cost_per_unit: 10 + m });
    bom.push({ product: p.id, material: 'K' + (i % nK), qty_per_unit: 1 + (i % 3) * 0.5 });
    R.forEach((r, j) => demand.push({ product: p.id, region: r.id, quantity: 50 + ((i * 7 + j * 3) % 40), price: 60 + (i % 9) * 5, ship_cost: 2 + j, shortage_penalty: 5 }));
  });
  return { products: P, machines: M, materials: K, regions: R, production, bom, demand, budget: 10000 * nP, integer_quantities: true };
}

const time = (fn, reps = 1) => { const t = performance.now(); let out; for (let i = 0; i < reps; i++) out = fn(); return [Math.round((performance.now() - t) / reps * 100) / 100, out]; };

if (import.meta.url === `file://${process.argv[1]}`) {
  const rows = [];
  rows.push(['process start -> engine ready (ms)', Math.round(performance.now()), '-', '-', '-']);
  const [ms0, r0] = time(() => solveProduction(sample), 20);
  rows.push(['sample plant 3x3x2 (22 vars)', ms0, r0.status, r0.diagnostics.variables + ' vars / ' + r0.diagnostics.constraints + ' rows', r0.diagnostics.nodes + ' nodes']);
  for (const [p, m, r] of [[10, 4, 3], [25, 6, 4], [40, 8, 6], [60, 10, 8], [100, 12, 10]]) {
    const plant = syntheticPlant(p, m, r);
    const [ms, res] = time(() => solveProduction(plant));
    rows.push([`synthetic ${p} products x ${m} machines x ${r} regions`, ms, res.status, (res.diagnostics?.variables ?? '-') + ' vars / ' + (res.diagnostics?.constraints ?? '-') + ' rows', (res.diagnostics?.nodes ?? '-') + ' nodes, gap ' + (res.diagnostics?.relative_gap ?? 0)]);
  }
  const lib = generateScenarios(sample);
  const [msB, b] = time(() => runScenarios(sample, lib));
  rows.push([`scenario batch: ${lib.length} what-if scenarios (sample plant)`, msB, `${b.rows.length} rows`, '-', '-']);
  const plant40 = syntheticPlant(40, 8, 6); const lib40 = generateScenarios(plant40).slice(0, 20);
  const [msB2] = time(() => runScenarios(plant40, lib40));
  rows.push([`scenario batch: 20 scenarios (40x8x6 plant)`, msB2, '-', '-', '-']);
  const others = [
    ['lot_sizing 12 periods x 6 products', 'lot_sizing', { periods: Array.from({ length: 12 }, (_, t) => 'M' + (t + 1)), products: Array.from({ length: 6 }, (_, i) => ({ id: 'P' + i, holding_cost: 1 + i * 0.2, setup_cost: 100 + 20 * i, production_cost: 10 })), demand: Object.fromEntries(Array.from({ length: 6 }, (_, i) => ['P' + i, Array.from({ length: 12 }, (_, t) => 20 + ((i * 5 + t * 7) % 30))])), capacity: Array(12).fill(420), time_per_unit: Object.fromEntries(Array.from({ length: 6 }, (_, i) => ['P' + i, 1 + i * 0.1])) }],
    ['transportation 20 x 30', 'transportation', { sources: Array.from({ length: 20 }, (_, i) => ({ id: 'S' + i, supply: 100 })), sinks: Array.from({ length: 30 }, (_, j) => ({ id: 'D' + j, demand: 60 })), cost: Object.fromEntries(Array.from({ length: 20 }, (_, i) => ['S' + i, Object.fromEntries(Array.from({ length: 30 }, (_, j) => ['D' + j, 1 + ((i * 13 + j * 7) % 20)]))])) }],
    ['assignment 60 x 60 (Hungarian)', 'assignment', { workers: Array.from({ length: 60 }, (_, i) => 'w' + i), tasks: Array.from({ length: 60 }, (_, j) => 't' + j), cost: Object.fromEntries(Array.from({ length: 60 }, (_, i) => ['w' + i, Object.fromEntries(Array.from({ length: 60 }, (_, j) => ['t' + j, 1 + ((i * 31 + j * 17) % 97)]))])) }],
    ['facility location 8 sites x 30 customers', 'facility_location', { sites: Array.from({ length: 8 }, (_, i) => ({ id: 'F' + i, fixed_cost: 500 + 50 * i, capacity: 400 })), customers: Array.from({ length: 30 }, (_, j) => ({ id: 'c' + j, demand: 30 + (j % 20) })), cost: Object.fromEntries(Array.from({ length: 8 }, (_, i) => ['F' + i, Object.fromEntries(Array.from({ length: 30 }, (_, j) => ['c' + j, 1 + ((i * 7 + j * 3) % 15)]))])) }],
    ['VRP 60 customers', 'vrp', { depot: { id: 'D', x: 0, y: 0 }, customers: Array.from({ length: 60 }, (_, i) => ({ id: 'c' + i, x: Math.cos(i * 0.7) * (5 + i % 7), y: Math.sin(i * 1.1) * (5 + i % 5), demand: 1 + (i % 5) })), vehicle_capacity: 15 }],
    ['cutting stock (Gilmore-Gomory 4 orders)', 'cutting_stock', { stock_length: 100, orders: [{ id: 'o45', length: 45, quantity: 97 }, { id: 'o36', length: 36, quantity: 610 }, { id: 'o31', length: 31, quantity: 395 }, { id: 'o14', length: 14, quantity: 211 }] }],
    ['shift covering 24 periods x 24 shifts', 'shift_covering', { periods: Array.from({ length: 24 }, (_, t) => String(t)), requirement: Array.from({ length: 24 }, (_, t) => 5 + ((t * 7) % 12)), shifts: Array.from({ length: 24 }, (_, s) => ({ id: 'S' + s, covers: Array.from({ length: 8 }, (_, k) => (s + k) % 24), cost: 1 })) }],
    ['monte carlo 5000 runs x 20 lines', 'monte_carlo', { lines: Array.from({ length: 20 }, (_, i) => ({ id: 'L' + i, planned: 100, price: 50, unit_cost: 30, demand_mean: 100, demand_std: 20 })), runs: 5000 }],
  ];
  for (const [label, id, input] of others) { const [ms, res] = time(() => run(id, input)); rows.push([label, ms, res.status, (res.variables ?? '-') + (res.variables ? ' vars' : ''), (res.nodes != null ? res.nodes + ' nodes' : '-')]); }
  console.log('| case | time (ms) | status | size | search |');
  console.log('|---|---:|---|---|---|');
  for (const r of rows) console.log('| ' + r.join(' | ') + ' |');
  console.log(`\nnode ${process.version}, single thread, no native code.`);
}
