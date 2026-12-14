import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCSV, parseXLSX, parseTabular } from '../src/io/tabular.js';
import { discover, summarize } from '../src/discovery/discover.js';
import { request } from './helpers.js';

const sample = JSON.parse(readFileSync(new URL('../examples/sample_input.json', import.meta.url), 'utf8'));

const CSVS = {
  products: 'id,name\nA,Bracket\nB,Frame',
  machines: 'Machine;Capacity Hours\nM1;160\nM2;120',
  materials: 'code,purchase cost,stock,purchase limit\nK1,20,"1,500",1000',
  regions: 'id,transport capacity\nCAI,400',
  routing: 'product,machine,time per unit,cost per unit\nA,M1,0.5,30\nB,M2,0.7,36',
  bom: 'product,material,qty per unit\nA,K1,1.2\nB,K1,0.3',
  demand: 'المنتج,المنطقة,الكمية,السعر,تكلفة الشحن\nA,CAI,300,120,5\nB,CAI,200,150,5',
  params: 'budget\n50000',
};

test('CSV parser: delimiter detection, quotes, thousands separators, BOM', () => {
  const s = parseCSV('\uFEFFa,b\n"x, y","1,000"\n').sheets.csv; assert.deepEqual(s.headers, ['a', 'b']); assert.equal(s.rows[0].a, 'x, y'); assert.equal(s.rows[0].b, 1000);
  assert.equal(parseCSV(CSVS.machines).sheets.csv.rows[1]['Capacity Hours'], 120);
  assert.equal(parseCSV(CSVS.materials).sheets.csv.rows[0].stock, 1500);
});
test('discovery recognises EN + AR tables and builds a solvable payload', async () => {
  const sheets = {}; for (const [k, v] of Object.entries(CSVS)) sheets[k] = parseCSV(v).sheets.csv;
  const d = discover({ sheets });
  assert.equal(d.tables.filter(t => t.entity).length, 8); assert.deepEqual(d.payload_errors, []); assert.ok(d.payload);
  assert.equal(d.payload.budget, 50000); assert.equal(d.payload.demand[0].ship_cost, 5); assert.equal(d.payload.materials[0].stock, 1500);
  assert.ok(d.constraints.find(c => c.family === 'machine_capacity').enabled); assert.ok(!d.constraints.find(c => c.family === 'shared_resources').enabled);
  assert.ok(d.constraints.find(c => c.family === 'shared_resources').missing.length === 2);
  assert.ok(summarize(d, 'ar').includes('جاهزة'));
  const partial = discover({ sheets: { demand: sheets.demand } }); assert.equal(partial.payload, null); assert.ok(partial.payload_errors.length); assert.ok(partial.other_models.some(m => m.id === 'monte_carlo'));
});
test('XLSX reader (zip + sheet xml) via a generated workbook', () => {
  const xlsx = readFileSync(new URL('./fixtures/plant.xlsx', import.meta.url));
  const wb = parseXLSX(xlsx);
  assert.ok(wb.sheets.machines); assert.equal(wb.sheets.machines.rows[0].capacity_hours, 160); assert.equal(wb.sheets.products.rows[1].name, 'Frame');
  const d = discover(parseTabular('plant.xlsx', xlsx)); assert.ok(d.tables.find(t => t.sheet === 'machines').entity === 'machines');
});
test('HTTP handler: health, catalog, solve, solve/:model, scenarios, discover, errors, timing header', async () => {
  const h = await request('GET', '/health'); assert.equal(h.status, 200); assert.equal(h.json.ok, true); assert.equal(h.json.models, 32);
  const c = await request('GET', '/catalog'); assert.equal(c.json.models.length, 32);
  const s = await request('POST', '/solve', sample); assert.equal(s.status, 200); assert.equal(s.json.objective_value, 65900); assert.ok(Number(s.headers['X-Engine-Time-Ms']) < 500); assert.ok(s.json._timing_ms >= 0);
  const k = await request('POST', '/solve/knapsack', { items: [{ id: 'a', value: 60, weight: 10 }, { id: 'b', value: 100, weight: 20 }], capacity: 25 }); assert.equal(k.json.total_value, 100);
  const lib = await request('POST', '/scenarios/library', sample); assert.ok(lib.json.scenarios.length >= 40);
  const batch = await request('POST', '/scenarios/batch', { payload: sample, groups: ['budget'], limit: 5 }); assert.equal(batch.json.rows.length, 6);
  const bt = await request('POST', '/bottlenecks?lang=ar', sample); assert.ok(bt.json.bottlenecks.length);
  const disc = await request('POST', '/discover?name=demand.csv', Buffer.from('product,region,quantity,price\nA,CAI,100,50'), { 'content-type': 'text/csv' }); assert.equal(disc.json.tables[0].entity, 'demand');
  const discJson = await request('POST', '/discover/solve', { sheets: Object.fromEntries(Object.entries(CSVS).map(([k, v]) => [k, parseCSV(v).sheets.csv])) }); assert.equal(discJson.json.result.status, 'OPTIMAL');
  assert.equal((await request('POST', '/solve/nope', {})).status, 404);
  assert.equal((await request('POST', '/solve', 'not json', { 'content-type': 'application/json' })).status, 400);
  assert.equal((await request('GET', '/missing')).status, 404);
  const bad = await request('POST', '/solve', { ...sample, products: [] }); assert.equal(bad.json.status, 'ERROR');
});
