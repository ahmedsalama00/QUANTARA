// Inventory, finance and risk tools — closed-form OR formulas and Monte Carlo (seeded, reproducible).

import { round2 } from '../model/model.js';

// ---------------------------------------------------------------- inventory policies
export function eoq({ annual_demand: D, order_cost: K, unit_cost: c = 0, holding_rate: h, holding_cost, lead_time_days = 0, working_days = 365, production_rate, service_level, demand_std_daily }) {
  const H = holding_cost ?? c * h; // holding cost per unit per year
  if (!(D > 0 && K > 0 && H > 0)) return { status: 'ERROR', error: 'annual_demand, order_cost and holding cost must be > 0' };
  const d = D / working_days;
  let Q, type = 'EOQ';
  if (production_rate) { if (production_rate <= d) return { status: 'ERROR', error: 'production_rate must exceed daily demand' }; Q = Math.sqrt(2 * D * K / (H * (1 - d / production_rate))); type = 'EPQ'; }
  else Q = Math.sqrt(2 * D * K / H);
  const orders = D / Q, cycleDays = working_days / orders;
  const ss = service_level && demand_std_daily ? zScore(service_level) * demand_std_daily * Math.sqrt(lead_time_days) : 0;
  const rop = d * lead_time_days + ss;
  const annualCost = type === 'EPQ' ? (D / Q) * K + (Q / 2) * H * (1 - d / production_rate) : (D / Q) * K + (Q / 2) * H;
  return { status: 'OPTIMAL', policy: type, order_quantity: round2(Q), orders_per_year: round2(orders), cycle_days: round2(cycleDays), reorder_point: round2(rop), safety_stock: round2(ss), annual_ordering_plus_holding_cost: round2(annualCost), annual_purchase_cost: round2(D * c), method: 'closed_form' };
}
export function newsvendor({ unit_cost: c, price: p, salvage: s = 0, shortage_cost: g = 0, demand_mean: mu, demand_std: sigma }) {
  const cu = p - c + g, co = c - s;
  if (!(cu > 0 && co > 0)) return { status: 'ERROR', error: 'need price > unit_cost and unit_cost > salvage' };
  const cr = cu / (cu + co), z = zScore(cr), Q = mu + z * sigma;
  const expShort = sigma * (pdf(z) - z * (1 - cdf(z)));
  const expProfit = (p - c) * mu - co * (Q - mu + expShort) - cu * expShort + co * 0; // standard approximation
  return { status: 'OPTIMAL', order_quantity: round2(Q), critical_ratio: round2(cr), z: round2(z), expected_shortage_units: round2(expShort), expected_profit_approx: round2((p - s) * (mu - expShort) - (c - s) * Q - g * expShort), fill_rate: round2(100 * (1 - expShort / mu)), method: 'closed_form' };
}
export function safetyStock({ demand_mean_daily: d, demand_std_daily: sd, lead_time_days: L, lead_time_std_days: sL = 0, service_level = 0.95 }) {
  const z = zScore(service_level); const ss = z * Math.sqrt(L * sd * sd + d * d * sL * sL);
  return { status: 'OPTIMAL', z: round2(z), safety_stock: round2(ss), reorder_point: round2(d * L + ss), method: 'closed_form' };
}
export function abcClassification(items, { a_cut = 0.8, b_cut = 0.95 } = {}) { // items: [{id, annual_usage_value}]
  const sorted = items.slice().sort((a, b) => b.annual_usage_value - a.annual_usage_value); const total = sorted.reduce((a, i) => a + i.annual_usage_value, 0);
  let cum = 0; const out = sorted.map(i => { cum += i.annual_usage_value; const share = cum / total; return { id: i.id, value: i.annual_usage_value, cumulative_pct: round2(100 * share), class: share <= a_cut + 1e-12 ? 'A' : share <= b_cut + 1e-12 ? 'B' : 'C' }; });
  const counts = { A: out.filter(o => o.class === 'A').length, B: out.filter(o => o.class === 'B').length, C: out.filter(o => o.class === 'C').length };
  return { status: 'OK', items: out, counts, method: 'pareto' };
}

// ---------------------------------------------------------------- finance
export function breakEven({ fixed_cost: F, price: p, variable_cost: v, target_profit = 0 }) {
  const cm = p - v; if (!(cm > 0)) return { status: 'ERROR', error: 'price must exceed variable cost' };
  return { status: 'OK', break_even_units: round2(F / cm), break_even_revenue: round2(p * F / cm), units_for_target_profit: round2((F + target_profit) / cm), contribution_margin: round2(cm), contribution_margin_pct: round2(100 * cm / p) };
}
export function npv({ rate: r, cashflows }) { // cashflows[0] at t=0
  const v = cashflows.reduce((a, cf, t) => a + cf / Math.pow(1 + r, t), 0);
  let lo = -0.99, hi = 10, irr = null; const f = x => cashflows.reduce((a, cf, t) => a + cf / Math.pow(1 + x, t), 0);
  if (f(lo) * f(hi) < 0) { for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (f(lo) * f(mid) <= 0) hi = mid; else lo = mid; } irr = (lo + hi) / 2; }
  let cum = 0, payback = null; for (let t = 0; t < cashflows.length; t++) { const prev = cum; cum += cashflows[t]; if (payback == null && cum >= 0 && t > 0) payback = t - 1 + (-prev / cashflows[t]); }
  return { status: 'OK', npv: round2(v), irr: irr == null ? null : round2(irr * 100), payback_periods: payback == null ? null : round2(payback) };
}

// ---------------------------------------------------------------- Monte Carlo on a plan (demand risk)
// Evaluates a fixed plan (shipments & price/cost per product-region) under random demand.
// input = { lines:[{id, planned, price, unit_cost, salvage?, shortage_penalty?, demand_mean, demand_std}], runs=2000, seed=42 }
export function monteCarloPlan({ lines, runs = 2000, seed = 42 }) {
  const rnd = mulberry32(seed); const profits = new Float64Array(runs);
  const fill = new Float64Array(runs);
  for (let k = 0; k < runs; k++) {
    let pr = 0, dem = 0, served = 0;
    for (const l of lines) { const d = Math.max(0, l.demand_mean + l.demand_std * gauss(rnd)); const sold = Math.min(l.planned, d); pr += l.price * sold - l.unit_cost * l.planned + (l.salvage ?? 0) * (l.planned - sold) - (l.shortage_penalty ?? 0) * Math.max(0, d - l.planned); dem += d; served += sold; }
    profits[k] = pr; fill[k] = dem > 0 ? served / dem : 1;
  }
  const sorted = Array.from(profits).sort((a, b) => a - b); const q = p => sorted[Math.min(runs - 1, Math.floor(p * runs))];
  const mean = sorted.reduce((a, b) => a + b, 0) / runs; const sd = Math.sqrt(sorted.reduce((a, b) => a + (b - mean) ** 2, 0) / runs);
  return { status: 'OK', runs, seed, expected_profit: round2(mean), std_profit: round2(sd), p5: round2(q(0.05)), p50: round2(q(0.5)), p95: round2(q(0.95)), probability_of_loss: round2(100 * sorted.filter(v => v < 0).length / runs), expected_fill_rate: round2(100 * Array.from(fill).reduce((a, b) => a + b, 0) / runs), method: 'monte_carlo' };
}

// ---------------------------------------------------------------- forecasting (simple, explainable)
export function forecast({ history, horizon = 4, method = 'auto', alpha = 0.3, beta = 0.1, season_length }) {
  const y = history.map(Number); const n = y.length;
  if (n < 3) return { status: 'ERROR', error: 'need at least 3 history points' };
  const mae = (fc) => fc.reduce((a, f, i) => a + Math.abs(f - y[i]), 0) / fc.length;
  const ma = (w) => y.map((_, i) => i < w ? null : y.slice(i - w, i).reduce((a, b) => a + b, 0) / w);
  const ses = () => { let l = y[0]; const fc = [l]; for (let i = 1; i < n; i++) { l = alpha * y[i - 1] + (1 - alpha) * l; fc.push(l); } return { fitted: fc, next: () => { const lv = alpha * y[n - 1] + (1 - alpha) * l; return Array(horizon).fill(round2(lv)); } }; };
  const holt = () => { let l = y[0], b = y[1] - y[0]; const fc = [l]; for (let i = 1; i < n; i++) { fc.push(l + b); const nl = alpha * y[i] + (1 - alpha) * (l + b); b = beta * (nl - l) + (1 - beta) * b; l = nl; } return { fitted: fc, next: () => Array.from({ length: horizon }, (_, h) => round2(l + (h + 1) * b)) }; };
  const cands = { moving_average_3: { fitted: ma(3), next: () => Array(horizon).fill(round2(y.slice(-3).reduce((a, b) => a + b, 0) / 3)) }, exp_smoothing: ses(), holt_trend: holt() };
  if (season_length && n >= 2 * season_length) {
    const idx = Array.from({ length: season_length }, (_, s) => { const vals = y.filter((_, i) => i % season_length === s); const level = y.reduce((a, b) => a + b, 0) / n; return vals.reduce((a, b) => a + b, 0) / vals.length / level; });
    const des = y.map((v, i) => v / idx[i % season_length]); const slope = (des[n - 1] - des[0]) / (n - 1); const base = des[n - 1];
    cands.seasonal_trend = { fitted: y.map((_, i) => (des[0] + slope * i) * idx[i % season_length]), next: () => Array.from({ length: horizon }, (_, h) => round2((base + slope * (h + 1)) * idx[(n + h) % season_length])) };
  }
  const scored = Object.entries(cands).map(([k, c]) => { const pairs = c.fitted.map((f, i) => [f, i]).filter(([f]) => f != null); return [k, pairs.reduce((a, [f, i]) => a + Math.abs(f - y[i]), 0) / pairs.length]; }).sort((a, b) => a[1] - b[1]);
  const chosen = method === 'auto' ? scored[0][0] : method;
  if (!cands[chosen]) return { status: 'ERROR', error: 'unknown method ' + method };
  return { status: 'OK', method: chosen, forecast: cands[chosen].next(), in_sample_mae: Object.fromEntries(scored.map(([k, v]) => [k, round2(v)])) };
}

// ---------------------------------------------------------------- helpers
export function zScore(p) { // inverse normal CDF (Acklam)
  if (p <= 0) return -Infinity; if (p >= 1) return Infinity;
  const a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
  const b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01];
  const c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
  const d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
  const pl = 0.02425, ph = 1 - pl; let q, r;
  if (p < pl) { q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p <= ph) { q = p - 0.5; r = q * q; return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1); }
  q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
}
const pdf = z => Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI);
export function cdf(z) { const t = 1 / (1 + 0.2316419 * Math.abs(z)); const d = 0.3989423 * Math.exp(-z * z / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; }
export function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gauss(rnd) { let u = 0, v = 0; while (u === 0) u = rnd(); while (v === 0) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

export const specs = [
  { id: 'eoq', name: 'EOQ / EPQ order quantity + reorder point', family: 'inventory', method: 'closed form', decides: 'how much and when to order', needs: ['annual_demand', 'order_cost', 'holding cost', 'lead_time_days'] },
  { id: 'newsvendor', name: 'Newsvendor (single-period stocking)', family: 'inventory', method: 'closed form', decides: 'stock level under uncertain demand', needs: ['unit_cost', 'price', 'salvage', 'demand_mean', 'demand_std'] },
  { id: 'safety_stock', name: 'Safety stock & reorder point', family: 'inventory', method: 'closed form', decides: 'buffer stock for a service level', needs: ['demand_mean_daily', 'demand_std_daily', 'lead_time_days', 'service_level'] },
  { id: 'abc', name: 'ABC (Pareto) classification', family: 'inventory', method: 'ranking', decides: 'which SKUs deserve tight control', needs: ['items(annual_usage_value)'] },
  { id: 'break_even', name: 'Break-even analysis', family: 'finance', method: 'closed form', decides: 'volume needed to cover fixed cost', needs: ['fixed_cost', 'price', 'variable_cost'] },
  { id: 'npv', name: 'NPV / IRR / payback', family: 'finance', method: 'closed form + bisection', decides: 'whether an investment pays', needs: ['rate', 'cashflows'] },
  { id: 'monte_carlo', name: 'Monte Carlo risk on a plan', family: 'risk', method: 'simulation (seeded)', decides: 'profit distribution, P5/P95, probability of loss', needs: ['lines(planned, price, unit_cost, demand_mean, demand_std)'] },
  { id: 'forecast', name: 'Demand forecast (MA / SES / Holt / seasonal)', family: 'planning', method: 'time series', decides: 'next-period demand with in-sample error', needs: ['history', 'horizon'] },
];
