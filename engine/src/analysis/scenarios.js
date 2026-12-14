// What-if analysis for the production model: overrides, scenario library, batch solve + comparison,
// budget / capacity sweeps and a quick "value of one more unit" table from LP duals.

import { solveProduction, sensitivity } from '../models/production.js';
import { round2 } from '../model/model.js';

// Same override keys as the Python backend (payload_builder.apply_overrides) plus a few new ones.
export function applyOverrides(payload, overrides) {
  if (!overrides) return payload;
  const p = { ...payload };
  for (const [k, v] of Object.entries(overrides)) {
    if (v == null) continue;
    if (k === 'resource_capacity') p.resources = (p.resources ?? []).map(r => ({ ...r, capacity: Number(v[r.id] ?? r.capacity) }));
    else if (k === 'machine_capacity') p.machines = p.machines.map(m => ({ ...m, capacity_hours: Number(v[m.id] ?? m.capacity_hours) }));
    else if (k === 'machine_capacity_scale') p.machines = p.machines.map(m => ({ ...m, capacity_hours: m.capacity_hours * Number(v) }));
    else if (k === 'shortage_penalty') p.demand = p.demand.map(d => ({ ...d, shortage_penalty: Number(v) }));
    else if (k === 'demand_scale') p.demand = p.demand.map(d => ({ ...d, quantity: d.quantity * Number(v) }));
    else if (k === 'demand_scale_by_product') p.demand = p.demand.map(d => ({ ...d, quantity: d.quantity * Number(v[d.product] ?? 1) }));
    else if (k === 'demand_scale_by_region') p.demand = p.demand.map(d => ({ ...d, quantity: d.quantity * Number(v[d.region] ?? 1) }));
    else if (k === 'price_scale') p.demand = p.demand.map(d => ({ ...d, price: d.price * Number(v) }));
    else if (k === 'price_scale_by_product') p.demand = p.demand.map(d => ({ ...d, price: d.price * Number(v[d.product] ?? 1) }));
    else if (k === 'purchase_limit') p.materials = (p.materials ?? []).map(m => ({ ...m, purchase_limit: Number(v[m.id] ?? m.purchase_limit) }));
    else if (k === 'purchase_cost_scale') p.materials = (p.materials ?? []).map(m => ({ ...m, purchase_cost: m.purchase_cost * Number(v) }));
    else if (k === 'material_stock') p.materials = (p.materials ?? []).map(m => ({ ...m, stock: Number(v[m.id] ?? m.stock) }));
    else if (k === 'transport_capacity') p.regions = p.regions.map(r => ({ ...r, transport_capacity: Number(v[r.id] ?? r.transport_capacity) }));
    else if (k === 'transport_capacity_scale') p.regions = p.regions.map(r => ({ ...r, transport_capacity: r.transport_capacity * Number(v) }));
    else if (k === 'ship_cost_scale') p.demand = p.demand.map(d => ({ ...d, ship_cost: (d.ship_cost ?? 0) * Number(v) }));
    else if (k === 'conversion_cost_scale') p.production = p.production.map(r => ({ ...r, cost_per_unit: r.cost_per_unit * Number(v) }));
    else if (k === 'route_time_scale') p.production = p.production.map(r => ({ ...r, time_per_unit: r.time_per_unit * Number(v) }));
    else if (k === 'drop_product') p.demand = p.demand.map(d => (d.product === v ? { ...d, quantity: 0 } : d));
    else if (k === 'drop_region') p.demand = p.demand.map(d => (d.region === v ? { ...d, quantity: 0 } : d));
    else p[k] = v;
  }
  return p;
}
export const OVERRIDE_KEYS = ['budget', 'template', 'demand_policy', 'cost_convention', 'integer_quantities', 'machine_capacity', 'machine_capacity_scale', 'resource_capacity', 'shortage_penalty', 'demand_scale', 'demand_scale_by_product', 'demand_scale_by_region', 'price_scale', 'price_scale_by_product', 'purchase_limit', 'purchase_cost_scale', 'material_stock', 'transport_capacity', 'transport_capacity_scale', 'ship_cost_scale', 'conversion_cost_scale', 'route_time_scale', 'drop_product', 'drop_region'];

const S = (id, group, ar, en, overrides, whyAr, whyEn) => ({ id, group, name_ar: ar, name_en: en, overrides, why_ar: whyAr, why_en: whyEn });

// Scenario library generated from the payload — superset of the Python version (backend/app/services/scenario_library.py)
export function generateScenarios(payload) {
  const out = []; const B = Number(payload.budget ?? 0); const cur = payload.currency ?? '';
  for (const pct of [-30, -20, -10, 10, 20, 30, 50]) if (B > 0) out.push(S(`budget_${sgn(pct)}`, 'budget', `الميزانية ${sgn(pct)}%`, `Budget ${sgn(pct)}%`, { budget: round2(B * (1 + pct / 100)) }, 'يبين قيمة كل جنيه إضافي أو كام هتخسر لو الكاش قل.', `Shows what each extra ${cur || 'unit of cash'} is worth, or how much is lost when cash is tighter.`));
  for (const m of payload.machines ?? []) {
    const cap = Number(m.capacity_hours ?? 0);
    out.push(S(`machine_down_${m.id}`, 'machines', `ماكينة ${m.id} واقفة`, `${m.id} down`, { machine_capacity: { [m.id]: 0 } }, 'خطة الطوارئ لو الماكينة دي وقعت الأسبوع ده.', 'Contingency plan if this machine fails this period.'));
    out.push(S(`machine_shift_${m.id}`, 'machines', `وردية إضافية على ${m.id} (+50%)`, `Extra shift on ${m.id} (+50%)`, { machine_capacity: { [m.id]: round2(cap * 1.5) } }, 'هل الوردية الزيادة تستاهل؟ قارن الربح بتكلفة الوردية.', 'Is the extra shift worth it? Compare the profit delta with the shift cost.'));
    out.push(S(`machine_half_${m.id}`, 'machines', `${m.id} بنص السعة (صيانة)`, `${m.id} at half capacity (maintenance)`, { machine_capacity: { [m.id]: round2(cap * 0.5) } }, 'تأثير صيانة مجدولة على الخطة.', 'Effect of a planned maintenance window.'));
  }
  out.push(S('overtime_all_+20', 'machines', 'أوفرتايم على كل الماكينات (+20%)', 'Overtime on all machines (+20%)', { machine_capacity_scale: 1.2 }, 'قيمة ساعات الأوفرتايم على مستوى المصنع.', 'Plant-wide value of overtime hours.'));
  for (const r of payload.resources ?? []) { const cap = Number(r.capacity ?? 0); for (const pct of [-20, 20]) out.push(S(`resource_${r.id}_${sgn(pct)}`, 'resources', `${r.id} ${sgn(pct)}%`, `${r.id} ${sgn(pct)}%`, { resource_capacity: { [r.id]: round2(cap * (1 + pct / 100)) } }, 'قيمة الكهرباء/العمالة/الصهر/الخزانات الإضافية أو تأثير نقصها.', 'Value of extra energy / labour / furnace / tank capacity, or the effect of losing some.')); }
  for (const k of payload.materials ?? []) {
    const lim = Number(k.purchase_limit ?? 0);
    out.push(S(`supplier2_${k.id}`, 'materials', `مورد تاني لـ ${k.id} (حد الشراء ×2)`, `Second supplier for ${k.id} (limit ×2)`, { purchase_limit: { [k.id]: round2(lim * 2) } }, 'هل الخامة دي هي اللي بتحدّك؟ لو الربح زاد، المورد التاني يستاهل.', 'Is this material the bottleneck? If profit rises, a second supplier pays off.'));
    out.push(S(`shortage_${k.id}`, 'materials', `نقص توريد ${k.id} (−40%)`, `Supply shortage of ${k.id} (−40%)`, { purchase_limit: { [k.id]: round2(lim * 0.6) } }, 'مرونة الخطة لو المورد قصّر.', 'Resilience of the plan if the supplier under-delivers.'));
  }
  for (const pct of [15, 30]) out.push(S(`material_price_+${pct}`, 'materials', `أسعار الخامات +${pct}%`, `Material prices +${pct}%`, { purchase_cost_scale: 1 + pct / 100 }, 'تأثير غلاء الخامات على المزيج والربح.', 'Effect of material inflation on mix and profit.'));
  for (const pct of [-20, -10, 10, 20, 30]) out.push(S(`demand_${sgn(pct)}`, 'demand', `الطلب ${sgn(pct)}%`, `Demand ${sgn(pct)}%`, { demand_scale: 1 + pct / 100 }, 'موسم أعلى أو أضعف: هل عندنا سعة؟ وهل نشتري أكتر؟', 'Stronger or weaker season: do we have the capacity, and should we buy more?'));
  for (const p of payload.products ?? []) out.push(S(`demand_${p.id}_+30`, 'demand', `طلب ${p.id} +30%`, `Demand for ${p.id} +30%`, { demand_scale_by_product: { [p.id]: 1.3 } }, 'لو منتج واحد بس طلبه زاد.', 'If only this product sells more.'));
  for (const r of payload.regions ?? []) out.push(S(`region_lost_${r.id}`, 'demand', `خسارة سوق ${r.id}`, `Market ${r.id} lost`, { drop_region: r.id }, 'لو المنطقة دي وقفت الشراء.', 'If this region stops buying.'));
  for (const pct of [-10, 10, 15]) out.push(S(`price_${sgn(pct)}`, 'demand', `الأسعار ${sgn(pct)}%`, `Prices ${sgn(pct)}%`, { price_scale: 1 + pct / 100 }, 'حساسية الخطة لتغيير السعر — المزيج بيتغيّر ولا الربح بس؟', 'Price sensitivity — does the product mix change or only the profit?'));
  for (const r of payload.regions ?? []) out.push(S(`transport_${r.id}_+50`, 'logistics', `سعة نقل ${r.id} +50%`, `Transport to ${r.id} +50%`, { transport_capacity: { [r.id]: round2(Number(r.transport_capacity ?? 0) * 1.5) } }, 'هل عربيات زيادة للمنطقة دي تستاهل؟', 'Are extra trucks to this region worth it?'));
  out.push(S('fuel_+25', 'logistics', 'تكلفة الشحن +25%', 'Shipping cost +25%', { ship_cost_scale: 1.25 }, 'أثر ارتفاع الوقود.', 'Effect of a fuel price rise.'));
  const curPolicy = payload.demand_policy ?? 'shortage_allowed'; const other = curPolicy === 'shortage_allowed' ? 'must_fulfil' : 'shortage_allowed';
  out.push(S(`policy_${other}`, 'policy', `سياسة الطلب: ${other}`, `Demand policy: ${other}`, { demand_policy: other }, 'هل نقدر نلبّي كل الطلب؟ وبكام؟', 'Can all demand be met, and at what cost?'));
  for (const pen of [0, 50]) out.push(S(`penalty_${pen}`, 'policy', `غرامة العجز = ${pen}`, `Shortage penalty = ${pen}`, { shortage_penalty: pen }, 'كام الخطة بتتغيّر لما نغلّي أو نرخّص تكلفة خسارة العميل؟', 'How much the plan changes when losing a customer is priced higher or lower.'));
  for (const t of ['maximize_profit_v1', 'minimize_cost_v1', 'maximize_output_v1']) if (t !== payload.template) out.push(S(`objective_${t}`, 'policy', `هدف بديل: ${t}`, `Alternative objective: ${t}`, { template: t }, 'نفس المصنع بهدف مختلف.', 'Same plant, different objective.'));
  const firstM = payload.machines?.[0]?.id;
  out.push(S('stress_recession', 'stress', 'ركود: طلب −20% وأسعار −10%', 'Recession: demand −20%, prices −10%', { demand_scale: 0.8, price_scale: 0.9 }, 'أسوأ سيناريو تجاري.', 'Commercial worst case.'));
  out.push(S('stress_supply', 'stress', 'أزمة توريد: خامات +30% وحد شراء −40%', 'Supply crisis: material +30%, limits −40%', { purchase_cost_scale: 1.3, purchase_limit: Object.fromEntries((payload.materials ?? []).map(k => [k.id, round2(Number(k.purchase_limit ?? 0) * 0.6)])) }, 'أسوأ سيناريو توريد.', 'Supply worst case.'));
  if (firstM) out.push(S('stress_breakdown_boom', 'stress', `${firstM} واقفة والطلب +20%`, `${firstM} down and demand +20%`, { machine_capacity: { [firstM]: 0 }, demand_scale: 1.2 }, 'عطل في موسم عالي.', 'Breakdown during a peak season.'));
  out.push(S('stress_cash', 'stress', 'ميزانية −40% وشحن +25%', 'Budget −40% and shipping +25%', { budget: round2(B * 0.6), ship_cost_scale: 1.25 }, 'ضغط سيولة.', 'Cash squeeze.'));
  return out;
}
const sgn = n => (n > 0 ? '+' + n : String(n));

// Solve a list of scenarios and compare against a base — ready for a comparison table in the UI.
export function runScenarios(payload, scenarios, options = {}) {
  const t0 = performance.now();
  const base = options.baseResult ?? solveProduction(payload, { sensitivity: false });
  const rows = [row('base', 'Base', base, base)];
  for (const sc of scenarios) {
    const p = applyOverrides(payload, sc.overrides ?? sc);
    const r = solveProduction(p, { sensitivity: false, timeLimitMs: options.timeLimitMs ?? 5000 });
    rows.push({ ...row(sc.id ?? sc.name ?? 'scenario', sc.name_en ?? sc.name ?? sc.id, r, base), name_ar: sc.name_ar, group: sc.group, overrides: sc.overrides ?? sc, why_en: sc.why_en, why_ar: sc.why_ar });
  }
  const feasible = rows.filter(r => r.status === 'OPTIMAL' || r.status === 'FEASIBLE');
  const sense = base.objective_sense ?? 'max';
  const best = feasible.slice(1).sort((a, b) => (sense === 'max' ? b.objective - a.objective : a.objective - b.objective))[0] ?? null;
  const worst = feasible.slice(1).sort((a, b) => (sense === 'max' ? a.objective - b.objective : b.objective - a.objective))[0] ?? null;
  return { base_objective: base.objective_value, objective_label: base.objective_label, objective_sense: sense, rows, best_scenario: best?.id ?? null, worst_scenario: worst?.id ?? null, infeasible: rows.filter(r => r.status === 'INFEASIBLE').map(r => r.id), total_time_ms: Math.round(performance.now() - t0) };
}
function row(id, name, r, base) {
  const f = r.financials ?? {};
  const obj = r.objective_value;
  return { id, name, status: r.status, objective: obj, delta_vs_base: obj != null && base.objective_value != null ? round2(obj - base.objective_value) : null, delta_pct: obj != null && base.objective_value ? round2(100 * (obj - base.objective_value) / Math.abs(base.objective_value)) : null, profit: f.profit ?? null, revenue: f.revenue ?? null, cash_spent: f.cash_spent ?? null, shortage_penalty: f.shortage_penalty ?? null, units_delivered: (r.shipments ?? []).reduce((a, s) => a + s.quantity, 0), unmet_units: (r.shipments ?? []).reduce((a, s) => a + (s.unmet ?? 0), 0), binding: (r.binding_constraints ?? []).slice(0, 5), solve_time_ms: r.solve_time_ms };
}

// Sweep one override across values: the what-if curve (e.g. budget 100k..600k)
export function sweep(payload, key, values, options = {}) {
  return values.map(v => { const r = solveProduction(applyOverrides(payload, { [key]: v }), { sensitivity: false, timeLimitMs: options.timeLimitMs ?? 5000 }); return { [key]: v, status: r.status, objective: r.objective_value, profit: r.financials?.profit ?? null, cash_spent: r.financials?.cash_spent ?? null, binding: (r.binding_constraints ?? []).slice(0, 4) }; });
}

// "Where is the money?" — ranked bottlenecks from LP shadow prices with a plain sentence each
export function bottlenecks(payload, lang = 'en') {
  const s = sensitivity(payload); const cur = payload.currency ?? '';
  const items = Object.entries(s.shadow_prices).map(([name, v]) => {
    const kind = name.split('[')[0]; const id = name.includes('[') ? name.slice(name.indexOf('[') + 1, -1) : '';
    const unit = kind === 'capacity' ? 'machine-hour' : kind === 'budget' ? cur || 'unit of cash' : kind === 'resource' ? 'resource unit' : kind === 'transport' ? 'unit of transport capacity' : kind === 'material' || kind === 'purchase' ? 'unit of material' : 'unit';
    const en = `One more ${unit}${id ? ' of ' + id : ''} is worth about ${Math.abs(v).toLocaleString('en-US')} ${cur} per period.`;
    const ar = `كل وحدة إضافية من ${id || kind} تساوي حوالي ${Math.abs(v).toLocaleString('en-US')} ${cur} في الفترة.`;
    return { constraint: name, shadow_price: v, text: lang === 'ar' ? ar : en };
  });
  return { lp_objective: s.lp_objective, bottlenecks: items, note: s.note };
}
