// Constraint discovery: look at uploaded tables (CSV / XLSX / JSON rows), recognise which planning
// entities they describe (EN or AR column names), derive the constraint families the data supports,
// list what is missing, and build a ready payload for the production model when possible.
//
//   discover({ sheets }) -> {
//     tables: [{ sheet, entity, confidence, columns: {canonical: original}, rows, unmapped: [...] }],
//     constraints: [{ family, enabled, evidence, missing, text_en, text_ar }],
//     objectives: ['maximize_profit_v1', ...],   // objectives the data can support
//     other_models: [{ id, reason }],             // other engine models this data fits
//     payload: {...} | null, payload_errors: [], warnings: []
//   }

import { validatePayload } from '../models/production.js';

// canonical field -> synonyms (lower-case, spaces/underscores ignored). Arabic included.
const SYN = {
  id: ['id', 'code', 'sku', 'key', 'ref', 'الكود', 'كود', 'رقم', 'المعرف'],
  name: ['name', 'description', 'desc', 'label', 'title', 'الاسم', 'اسم', 'الوصف', 'البيان'],
  unit: ['unit', 'uom', 'measure', 'الوحدة', 'وحدة'],
  product: ['product', 'productid', 'item', 'sku', 'finishedgood', 'fg', 'المنتج', 'الصنف', 'منتج'],
  machine: ['machine', 'machineid', 'line', 'workcenter', 'resource', 'station', 'cell', 'الماكينة', 'الخط', 'ماكينة', 'مركزالعمل'],
  material: ['material', 'materialid', 'rawmaterial', 'component', 'ingredient', 'input', 'الخامة', 'المادة', 'مادةخام', 'خامة'],
  region: ['region', 'market', 'customer', 'destination', 'city', 'zone', 'warehouse', 'area', 'المنطقة', 'السوق', 'العميل', 'المدينة', 'الوجهة'],
  resource: ['resource', 'resourceid', 'utility', 'shared', 'المورد', 'المصدر'],
  capacity_hours: ['capacityhours', 'capacity', 'hours', 'availablehours', 'hoursavailable', 'availablecapacity', 'capacityh', 'السعة', 'الساعات', 'ساعاتمتاحة', 'الطاقة'],
  capacity: ['capacity', 'available', 'limit', 'max', 'السعة', 'المتاح', 'الحد'],
  stock: ['stock', 'onhand', 'inventory', 'opening', 'openingstock', 'initialstock', 'qtyonhand', 'المخزون', 'الرصيد', 'رصيدأول'],
  purchase_cost: ['purchasecost', 'price', 'unitprice', 'cost', 'unitcost', 'buyprice', 'costperunit', 'سعرالشراء', 'التكلفة', 'سعر'],
  purchase_limit: ['purchaselimit', 'supplierlimit', 'maxpurchase', 'availablesupply', 'supply', 'maxqty', 'limit', 'حدالشراء', 'المتاحمنالمورد', 'الحد'],
  transport_capacity: ['transportcapacity', 'shippingcapacity', 'truckcapacity', 'maxshipment', 'capacity', 'سعةالنقل', 'سعةالشحن', 'السعة'],
  time_per_unit: ['timeperunit', 'hoursperunit', 'cycletime', 'processingtime', 'runtime', 'time', 'hours', 'minutesperunit', 'الوقتللوحدة', 'زمنالوحدة', 'الوقت', 'ساعاتللوحدة'],
  cost_per_unit: ['costperunit', 'conversioncost', 'processingcost', 'unitcost', 'cost', 'productioncost', 'variablecost', 'تكلفةالوحدة', 'تكلفةالتشغيل', 'التكلفة'],
  qty_per_unit: ['qtyperunit', 'quantityperunit', 'usage', 'consumption', 'bomqty', 'perunit', 'qty', 'quantity', 'rate', 'الكميةللوحدة', 'الاستهلاك', 'الكمية', 'معدل'],
  quantity: ['quantity', 'qty', 'demand', 'orders', 'forecast', 'units', 'volume', 'الكمية', 'الطلب', 'المطلوب', 'التوقع'],
  price: ['price', 'sellingprice', 'saleprice', 'unitprice', 'revenueperunit', 'السعر', 'سعرالبيع'],
  ship_cost: ['shipcost', 'shippingcost', 'transportcost', 'freight', 'deliverycost', 'costperunitshipped', 'تكلفةالشحن', 'تكلفةالنقل', 'الشحن'],
  shortage_penalty: ['shortagepenalty', 'penalty', 'lostsalecost', 'stockoutcost', 'backordercost', 'غرامة', 'غرامةالعجز', 'تكلفةالنقص'],
  period: ['period', 'week', 'month', 'day', 'date', 'bucket', 't', 'الفترة', 'الأسبوع', 'الشهر', 'التاريخ'],
  holding_cost: ['holdingcost', 'carryingcost', 'storagecost', 'تكلفةالتخزين'],
  setup_cost: ['setupcost', 'changeovercost', 'تكلفةالتجهيز'],
  x: ['x', 'lon', 'lng', 'longitude', 'خطالطول'], y: ['y', 'lat', 'latitude', 'خطالعرض'],
  demand: ['demand', 'quantity', 'qty', 'الطلب'],
  supply: ['supply', 'available', 'capacity', 'العرض', 'المتاح'],
  source: ['source', 'from', 'origin', 'plant', 'المصدر', 'من'], sink: ['sink', 'to', 'destination', 'الوجهة', 'إلى'],
  processing: ['processing', 'processingtime', 'duration', 'زمنالتشغيل', 'المدة'], due: ['due', 'duedate', 'deadline', 'موعدالتسليم'],
  budget: ['budget', 'cash', 'availablecash', 'الميزانية', 'الكاش'],
};
const norm = s => String(s).toLowerCase().replace(/[\s_\-()./:%]+/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ال(?=.)/g, m => m); // keep Arabic article; handled in SYN
const normSyn = Object.fromEntries(Object.entries(SYN).map(([k, v]) => [k, v.map(norm)]));

function matchColumn(header, canon) { const h = norm(header); return normSyn[canon].includes(h) ? 2 : normSyn[canon].some(s => h.includes(s) && s.length >= 3) ? 1 : 0; }

// entity signatures: required canonical columns and optional ones
const ENTITIES = {
  products: { required: ['id'], optional: ['name', 'unit'], hints: ['product', 'منتج', 'items', 'sku'] },
  machines: { required: ['id', 'capacity_hours'], optional: ['name'], hints: ['machine', 'ماكين', 'line', 'workcenter'] },
  materials: { required: ['id', 'purchase_cost'], optional: ['name', 'unit', 'stock', 'purchase_limit'], hints: ['material', 'خام', 'raw', 'component'] },
  regions: { required: ['id', 'transport_capacity'], optional: ['name'], hints: ['region', 'market', 'منطق', 'customer', 'سوق'] },
  production: { required: ['product', 'machine', 'time_per_unit'], optional: ['cost_per_unit'], hints: ['route', 'routing', 'production', 'process', 'تشغيل'] },
  bom: { required: ['product', 'material', 'qty_per_unit'], optional: [], hints: ['bom', 'recipe', 'bill', 'مكونات', 'وصفة'] },
  demand: { required: ['product', 'region', 'quantity', 'price'], optional: ['ship_cost', 'shortage_penalty'], hints: ['demand', 'order', 'sales', 'طلب', 'مبيعات'] },
  resources: { required: ['id', 'capacity'], optional: ['name', 'unit', 'cost_per_unit'], hints: ['resource', 'utility', 'labour', 'labor', 'energy', 'عمال', 'كهرباء'] },
  resource_usage: { required: ['product', 'resource', 'qty_per_unit'], optional: [], hints: ['usage', 'consumption', 'استهلاك'] },
  // other-model tables
  demand_by_period: { required: ['product', 'period', 'quantity'], optional: [], hints: ['forecast', 'weekly', 'monthly', 'توقع'] },
  locations: { required: ['id', 'x', 'y'], optional: ['demand'], hints: ['location', 'stop', 'customer', 'coordinates', 'مواقع'] },
  lanes: { required: ['source', 'sink', 'cost_per_unit'], optional: ['capacity'], hints: ['lane', 'transport', 'shipping', 'نقل'] },
  jobs: { required: ['id', 'processing'], optional: ['due'], hints: ['job', 'order', 'schedule', 'أوامر'] },
  parameters: { required: [], optional: ['budget'], hints: ['param', 'setting', 'config', 'إعداد', 'general'] },
};

export function discover(input, { lang = 'en' } = {}) {
  const sheets = input.sheets ?? input;
  const tables = [], warnings = [];
  for (const [sheet, data] of Object.entries(sheets)) {
    const headers = data.headers ?? Object.keys(data.rows?.[0] ?? {});
    const rows = data.rows ?? [];
    if (!headers.length) continue;
    const best = classify(sheet, headers, rows);
    tables.push({ sheet, entity: best.entity, confidence: best.confidence, columns: best.columns, unmapped: headers.filter(h => !Object.values(best.columns).includes(h)), row_count: rows.length, rows });
  }
  // resolve conflicts: one table per entity (highest confidence wins; others reported)
  const byEntity = {};
  for (const t of tables.sort((a, b) => b.confidence - a.confidence)) { if (!t.entity) continue; if (byEntity[t.entity]) { warnings.push(`sheet "${t.sheet}" also looks like ${t.entity}; "${byEntity[t.entity].sheet}" was used`); continue; } byEntity[t.entity] = t; }
  const get = (entity) => byEntity[entity] ? byEntity[entity].rows.map(r => remap(r, byEntity[entity].columns)) : null;
  // ---- payload for the production model
  const payload = buildProductionPayload(get, byEntity, warnings);
  const payloadErrors = payload ? validatePayload(payload) : ['core tables missing: ' + ['products', 'machines', 'regions', 'production', 'demand'].filter(e => !byEntity[e]).join(', ')];
  // ---- constraint families
  const constraints = constraintFamilies(byEntity, payload, lang);
  const objectives = [];
  if (byEntity.demand && byEntity.production) { objectives.push('maximize_profit_v1', 'minimize_cost_v1', 'maximize_output_v1', 'meet_demand_v1'); }
  // ---- other models this data fits
  const other = [];
  if (byEntity.demand_by_period) other.push({ id: 'lot_sizing', reason: 'demand per period found -> multi-period production/inventory plan' });
  if (byEntity.locations) other.push({ id: 'vrp', reason: 'coordinates found -> vehicle routing' }, { id: 'tsp', reason: 'coordinates found -> visiting order' });
  if (byEntity.lanes) other.push({ id: 'transportation', reason: 'source/destination lanes with cost -> transportation model' }, { id: 'min_cost_flow', reason: 'lanes with capacity -> network flow' });
  if (byEntity.jobs) other.push({ id: 'scheduling_rules', reason: 'jobs with processing time -> sequencing rules' });
  if (byEntity.materials && byEntity.bom) other.push({ id: 'make_or_buy', reason: 'materials with purchase cost and BOM -> make-or-buy' });
  if (byEntity.demand) other.push({ id: 'monte_carlo', reason: 'demand lines -> risk simulation of the plan' }, { id: 'eoq', reason: 'demand + purchase cost -> order policy per material' });
  return { tables: tables.map(({ rows, ...t }) => t), constraints, objectives, other_models: other, payload: payloadErrors.length ? null : payload, payload_draft: payload, payload_errors: payloadErrors, warnings };
}

function classify(sheet, headers, rows) {
  let best = { entity: null, confidence: 0, columns: {} };
  const sheetN = norm(sheet);
  for (const [entity, sig] of Object.entries(ENTITIES)) {
    const columns = {}; let score = 0; const used = new Set();
    const allCanon = [...sig.required, ...sig.optional];
    // greedy: exact matches first, then partial
    for (const pass of [2, 1]) for (const canon of allCanon) { if (columns[canon]) continue; for (const h of headers) { if (used.has(h)) continue; if (matchColumn(h, canon) === pass) { columns[canon] = h; used.add(h); break; } } }
    // master tables often name the id column after the entity itself ("Machine", "Product", "الماكينة")
    if (sig.required.includes('id') && !columns.id) { const alias = { products: 'product', machines: 'machine', materials: 'material', regions: 'region', resources: 'resource', locations: 'region', jobs: 'product' }[entity]; if (alias) for (const h of headers) { if (!used.has(h) && matchColumn(h, alias) === 2) { columns.id = h; used.add(h); break; } } if (!columns.id && headers.length && !used.has(headers[0]) && rows.every(r => typeof r[headers[0]] === 'string' || r[headers[0]] == null)) { columns.id = headers[0]; used.add(headers[0]); } }
    const reqHit = sig.required.filter(c => columns[c]).length;
    if (sig.required.length && reqHit < sig.required.length) continue;
    score = (sig.required.length ? reqHit / sig.required.length : 0.3) * 0.6 + (sig.optional.length ? sig.optional.filter(c => columns[c]).length / sig.optional.length : 0) * 0.2;
    if (sig.hints.some(h => sheetN.includes(norm(h)))) score += 0.3;
    // numeric sanity: required numeric columns must be numeric in most rows
    const numeric = ['capacity_hours', 'purchase_cost', 'transport_capacity', 'time_per_unit', 'qty_per_unit', 'quantity', 'price', 'capacity', 'x', 'y', 'processing', 'cost_per_unit'];
    for (const c of sig.required) if (numeric.includes(c) && rows.length) { const ok = rows.filter(r => typeof r[columns[c]] === 'number').length / rows.length; if (ok < 0.6) score -= 0.5; }
    if (score > best.confidence) best = { entity, confidence: Math.round(Math.min(1, score) * 100) / 100, columns };
  }
  if (best.confidence < 0.3) best.entity = null;
  return best;
}
const remap = (row, columns) => Object.fromEntries(Object.entries(columns).map(([canon, orig]) => [canon, row[orig]]));

function buildProductionPayload(get, byEntity, warnings) {
  const products = get('products'), machines = get('machines'), materials = get('materials') ?? [], regions = get('regions'), production = get('production'), bom = get('bom') ?? [], demand = get('demand'), resources = get('resources') ?? [], usage = get('resource_usage') ?? [];
  const params = get('parameters');
  const budget = params?.find(r => r.budget != null)?.budget;
  const str = v => (v == null ? '' : String(v).trim());
  const num = (v, d = 0) => (typeof v === 'number' ? v : d);
  const p = {
    template: 'maximize_profit_v1', currency: 'EGP', horizon_label: 'week', demand_policy: 'shortage_allowed', cost_convention: 'conversion_only', integer_quantities: true, time_limit_seconds: 30,
    products: (products ?? inferIds(production, demand, 'product')).map(r => ({ id: str(r.id), name: str(r.name) || str(r.id), unit: str(r.unit) || 'unit' })),
    machines: (machines ?? []).map(r => ({ id: str(r.id), name: str(r.name) || str(r.id), capacity_hours: num(r.capacity_hours) })),
    materials: materials.map(r => ({ id: str(r.id), name: str(r.name) || str(r.id), unit: str(r.unit) || 'kg', stock: num(r.stock), purchase_cost: num(r.purchase_cost), purchase_limit: num(r.purchase_limit) })),
    regions: (regions ?? []).map(r => ({ id: str(r.id), name: str(r.name) || str(r.id), transport_capacity: num(r.transport_capacity) })),
    production: (production ?? []).map(r => ({ product: str(r.product), machine: str(r.machine), time_per_unit: num(r.time_per_unit), cost_per_unit: num(r.cost_per_unit) })),
    bom: bom.map(r => ({ product: str(r.product), material: str(r.material), qty_per_unit: num(r.qty_per_unit) })),
    demand: (demand ?? []).map(r => ({ product: str(r.product), region: str(r.region), quantity: num(r.quantity), price: num(r.price), ship_cost: num(r.ship_cost), shortage_penalty: num(r.shortage_penalty) })),
    resources: resources.map(r => ({ id: str(r.id), name: str(r.name) || str(r.id), unit: str(r.unit) || 'h', capacity: num(r.capacity), cost_per_unit: num(r.cost_per_unit) })),
    resource_usage: usage.map(r => ({ product: str(r.product), resource: str(r.resource), qty_per_unit: num(r.qty_per_unit) })),
    budget: typeof budget === 'number' ? budget : 0,
  };
  if (!byEntity.products && p.products.length) warnings.push('products table not found; product ids inferred from routes/demand');
  if (!byEntity.regions && demand) { p.regions = inferIds(demand, null, 'region').map(r => ({ id: str(r.id), name: str(r.id), transport_capacity: 1e9 })); warnings.push('regions table not found; transport capacity assumed unlimited — confirm'); }
  if (typeof budget !== 'number') warnings.push('budget not found in any table; set payload.budget before solving');
  if (!production || !demand || !machines) return p; // draft only
  return p;
}
function inferIds(a, b, field) { const s = new Set(); for (const r of a ?? []) if (r[field] != null) s.add(String(r[field])); for (const r of b ?? []) if (r[field] != null) s.add(String(r[field])); return [...s].map(id => ({ id })); }

function constraintFamilies(by, p, lang) {
  const T = (en, ar) => (lang === 'ar' ? ar : en);
  const fam = [];
  const add = (family, enabled, evidence, missing, en, ar) => fam.push({ family, enabled, evidence, missing, text_en: en, text_ar: ar });
  add('machine_capacity', !!by.machines && !!by.production, by.machines ? [`${by.machines.row_count} machines with hours`, by.production ? `${by.production.row_count} routes with time per unit` : null].filter(Boolean) : [], [!by.machines && 'machines table (id, capacity_hours)', !by.production && 'routes table (product, machine, time_per_unit)'].filter(Boolean), 'Hours used on each machine cannot exceed its available hours.', 'الساعات المستخدمة على كل ماكينة لا تتجاوز الساعات المتاحة.');
  add('material_balance', !!by.materials && !!by.bom, by.bom ? [`${by.bom.row_count} BOM lines`, by.materials ? 'materials with stock/purchase cost' : null].filter(Boolean) : [], [!by.materials && 'materials table (id, purchase_cost, stock, purchase_limit)', !by.bom && 'BOM table (product, material, qty_per_unit)'].filter(Boolean), 'Material consumed = stock + purchases; purchases limited by the supplier.', 'الخامة المستهلكة = المخزون + المشتريات؛ والمشتريات محدودة بحد المورد.');
  add('supplier_limit', !!by.materials && by.materials.columns.purchase_limit != null, by.materials?.columns.purchase_limit ? ['purchase_limit column'] : [], by.materials && !by.materials.columns.purchase_limit ? ['purchase_limit column (else purchases are unlimited)'] : [], 'Purchases of each material cannot exceed the supplier limit.', 'مشتريات كل خامة لا تتجاوز حد المورد.');
  add('demand_fulfilment', !!by.demand, by.demand ? [`${by.demand.row_count} product-region demand lines with price`] : [], by.demand ? [] : ['demand table (product, region, quantity, price)'], 'Shipped + unmet = demand (shortage allowed) or shipped = demand (must fulfil).', 'المشحون + العجز = الطلب (مع السماح بالعجز) أو المشحون = الطلب (إلزامي).');
  add('shortage_penalty', !!by.demand?.columns.shortage_penalty, by.demand?.columns.shortage_penalty ? ['shortage_penalty column'] : [], by.demand && !by.demand.columns.shortage_penalty ? ['shortage_penalty column (cost of a lost unit)'] : [], 'Each unmet unit costs a penalty (lost customer value).', 'كل وحدة عجز لها غرامة (قيمة العميل المفقود).');
  add('transport_capacity', !!by.regions, by.regions ? ['transport_capacity per region'] : [], by.regions ? [] : ['regions table (id, transport_capacity)'], 'Units shipped into a region cannot exceed its transport capacity.', 'الوحدات المشحونة لكل منطقة لا تتجاوز سعة النقل.');
  add('shipping_cost', !!by.demand?.columns.ship_cost, by.demand?.columns.ship_cost ? ['ship_cost column'] : [], by.demand && !by.demand.columns.ship_cost ? ['ship_cost column (else shipping is free)'] : [], 'Shipping cost per unit is charged in the budget and objective.', 'تكلفة الشحن للوحدة تُحسب في الميزانية والهدف.');
  add('flow_balance', !!by.production && !!by.demand, by.production && by.demand ? ['routes + demand present'] : [], [], 'Cannot ship more of a product than is produced.', 'لا يمكن شحن أكثر مما تم إنتاجه.');
  add('shared_resources', !!by.resources && !!by.resource_usage, by.resources ? [`${by.resources.row_count} shared resources (labour, energy, furnace...)`] : [], [!by.resources && 'resources table (id, capacity, cost_per_unit)', !by.resource_usage && 'resource_usage table (product, resource, qty_per_unit)'].filter(Boolean), 'Shared resources (labour hours, energy, furnace heats) limit total output.', 'الموارد المشتركة (عمالة، كهرباء، صهر) تحد الإنتاج الكلي.');
  add('budget', typeof p?.budget === 'number' && p.budget > 0, p?.budget > 0 ? [`budget ${p.budget}`] : [], p?.budget > 0 ? [] : ['budget value (parameters table or payload.budget)'], 'Cash spent on conversion, purchases and shipping cannot exceed the budget.', 'الكاش المصروف على التشغيل والشراء والشحن لا يتجاوز الميزانية.');
  add('integrality', true, ['default: whole units'], [], 'Quantities are whole units (switch off for continuous products like liquids).', 'الكميات أعداد صحيحة (يمكن إيقافها للمنتجات السائلة).');
  add('multi_period_inventory', !!by.demand_by_period, by.demand_by_period ? ['demand per period'] : [], by.demand_by_period ? ['holding_cost / setup_cost per product'] : ['demand per period table (product, period, quantity)'], 'Inventory carried between periods, with holding and setup costs (lot sizing model).', 'مخزون يُرحّل بين الفترات مع تكاليف تخزين وتجهيز (نموذج تحديد الدفعات).');
  return fam;
}

// quick summary sentence for the UI
export function summarize(d, lang = 'en') {
  const en = `Recognised ${d.tables.filter(t => t.entity).length}/${d.tables.length} tables; ${d.constraints.filter(c => c.enabled).length} constraint families active; ${d.payload ? 'payload ready to solve' : 'payload incomplete: ' + d.payload_errors.slice(0, 3).join('; ')}.`;
  const ar = `تم التعرف على ${d.tables.filter(t => t.entity).length} من ${d.tables.length} جداول؛ ${d.constraints.filter(c => c.enabled).length} عائلات قيود مفعّلة؛ ${d.payload ? 'البيانات جاهزة للحل' : 'البيانات ناقصة: ' + d.payload_errors.slice(0, 3).join('؛ ')}.`;
  return lang === 'ar' ? ar : en;
}
