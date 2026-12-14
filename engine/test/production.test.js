import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { solveProduction, sensitivity, diagnose, validatePayload } from '../src/models/production.js';
import { generateScenarios, runScenarios, applyOverrides, sweep, bottlenecks } from '../src/analysis/scenarios.js';

const sample = JSON.parse(readFileSync(new URL('../examples/sample_input.json', import.meta.url), 'utf8'));

test('sample plant: optimal profit 65,900 and validator clean', () => {
  const r = solveProduction(sample);
  assert.equal(r.status, 'OPTIMAL'); assert.equal(r.objective_value, 65900); assert.equal(r.financials.profit, 65900);
  assert.equal(r.financials.revenue, 80700); assert.equal(r.financials.cash_spent, 11350);
  assert.ok(r.constraint_checks.length > 10); assert.ok(r.constraint_checks.every(c => c.ok)); assert.equal(r.warnings.length, 0);
  assert.ok(r.binding_constraints.includes('transport[CAI]')); assert.ok(r.solve_time_ms < 500);
  assert.ok(r.sensitivity.shadow_prices['transport[CAI]'] > 0);
});
test('all four templates solve and objective labels are right', () => {
  const exp = { maximize_profit_v1: ['profit', 'max'], minimize_cost_v1: ['total_cost', 'min'], maximize_output_v1: ['units_delivered', 'max'], meet_demand_v1: ['total_cost', 'min'] };
  for (const [tpl, [label, sense]] of Object.entries(exp)) { const r = solveProduction({ ...sample, template: tpl }); assert.equal(r.objective_label, label); assert.equal(r.objective_sense, sense); assert.ok(['OPTIMAL', 'INFEASIBLE'].includes(r.status), tpl); }
  const out = solveProduction({ ...sample, template: 'maximize_output_v1' }); assert.equal(out.objective_value, 600); // transport caps 400 + 200
});
test('material cost counted once: includes_materials convention', () => {
  const a = solveProduction(sample), b = solveProduction({ ...sample, cost_convention: 'includes_materials' });
  assert.equal(a.financials.profit, a.financials.revenue - a.financials.production_cost - a.financials.material_purchase_cost - a.financials.transport_cost - a.financials.shortage_penalty);
  assert.equal(b.financials.profit, b.financials.revenue - b.financials.production_cost - b.financials.transport_cost - b.financials.shortage_penalty);
});
test('infeasible must-fulfil plant is diagnosed with amounts', () => {
  const r = solveProduction({ ...sample, template: 'meet_demand_v1' });
  assert.equal(r.status, 'INFEASIBLE'); assert.equal(r.diagnostics.elastic['transport[CAI]'], 220); assert.equal(r.diagnostics.elastic['transport[ALX]'], 80);
  assert.ok(r.diagnostics.summary.length >= 2);
  const d = diagnose({ ...sample, template: 'meet_demand_v1', budget: 5000 }); assert.ok(d.elastic.budget > 0);
});
test('continuous relaxation, shadow prices and payload validation', () => {
  const r = solveProduction({ ...sample, integer_quantities: false }); assert.equal(r.status, 'OPTIMAL');
  const s = sensitivity(sample); assert.equal(s.lp_objective, 65900); assert.equal(s.shadow_prices['transport[CAI]'], 122);
  assert.deepEqual(validatePayload(sample), []);
  assert.ok(validatePayload({ ...sample, demand: [...sample.demand, { product: 'ZZ', region: 'CAI', quantity: 1, price: 1 }] }).some(e => e.includes('unknown product ZZ')));
  assert.equal(solveProduction({ ...sample, budget: -1 }).status, 'ERROR');
});
test('shared resources constrain output and cost money', () => {
  const p = { ...sample, resources: [{ id: 'LAB', name: 'labour', unit: 'h', capacity: 100, cost_per_unit: 10 }], resource_usage: [{ product: 'A', resource: 'LAB', qty_per_unit: 0.5 }, { product: 'B', resource: 'LAB', qty_per_unit: 0.5 }] };
  const r = solveProduction(p); assert.equal(r.status, 'OPTIMAL'); assert.ok(r.resource_use[0].used <= 100 + 1e-6); assert.ok(r.financials.resource_cost > 0); assert.ok(r.objective_value < 65900);
});
test('scenario library, batch comparison, sweep, bottlenecks (ar/en)', () => {
  const lib = generateScenarios(sample); assert.ok(lib.length >= 40); assert.ok(lib.every(s => s.name_ar && s.name_en && s.overrides));
  const down = applyOverrides(sample, { machine_capacity: { M3: 0 } }); assert.equal(down.machines.find(m => m.id === 'M3').capacity_hours, 0);
  const b = runScenarios(sample, lib.slice(0, 12)); assert.equal(b.rows.length, 13); assert.equal(b.rows[0].id, 'base'); assert.equal(b.rows[0].objective, 65900); assert.ok(b.total_time_ms < 3000);
  const sw = sweep(sample, 'budget', [5000, 20000]); assert.ok(sw[0].objective <= sw[1].objective);
  const bt = bottlenecks(sample, 'ar'); assert.ok(bt.bottlenecks[0].text.includes('كل وحدة'));
});
test('scale: 40 products x 8 machines x 6 regions solves in well under a second', () => {
  const P = Array.from({ length: 40 }, (_, i) => ({ id: 'P' + i })), M = Array.from({ length: 8 }, (_, i) => ({ id: 'M' + i, capacity_hours: 400 }));
  const K = Array.from({ length: 10 }, (_, i) => ({ id: 'K' + i, stock: 100, purchase_cost: 5 + i, purchase_limit: 5000 })), R = Array.from({ length: 6 }, (_, i) => ({ id: 'R' + i, transport_capacity: 3000 }));
  const production = [], bom = [], demand = [];
  P.forEach((p, i) => { for (let m = 0; m < 3; m++) production.push({ product: p.id, machine: 'M' + ((i + m) % 8), time_per_unit: 0.2 + 0.05 * m, cost_per_unit: 10 + m }); bom.push({ product: p.id, material: 'K' + (i % 10), qty_per_unit: 1 + (i % 3) * 0.5 }); R.forEach((r, j) => demand.push({ product: p.id, region: r.id, quantity: 50 + ((i * 7 + j * 3) % 40), price: 60 + (i % 9) * 5, ship_cost: 2 + j, shortage_penalty: 5 })); });
  const payload = { products: P, machines: M, materials: K, regions: R, production, bom, demand, budget: 400000, integer_quantities: true };
  const t = performance.now(); const r = solveProduction(payload); const ms = performance.now() - t;
  assert.ok(['OPTIMAL', 'FEASIBLE'].includes(r.status), r.status); assert.ok(r.constraint_checks.every(c => c.ok)); assert.ok(ms < 1000, `took ${ms} ms`);
});
