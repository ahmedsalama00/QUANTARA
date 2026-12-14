// Logistics models: transportation, transshipment, assignment (Hungarian), facility location,
// max flow, min-cost flow, shortest path, vehicle routing (Clarke-Wright + 2-opt), TSP, bin packing.

import { Model, round2 } from '../model/model.js';

// ---------------------------------------------------------------- transportation / transshipment
// input = { sources:[{id, supply}], sinks:[{id, demand}], cost:{ [src]: { [sink]: c } }, hubs?:[{id, capacity?}],
//           hub_cost?: { [src]: { [hub]: c } }, hub_out_cost?: { [hub]: { [sink]: c } }, integer?: false, allow_shortage?: false, shortage_cost?: number }
export function solveTransportation(inp, options = {}) {
  const m = new Model('min');
  const f = {}, obj = [];
  const nv = (n) => (inp.integer ? m.int(n) : m.num(n));
  for (const s of inp.sources) for (const d of inp.sinks) { const c = inp.cost?.[s.id]?.[d.id]; if (c == null) continue; f[s.id + '>' + d.id] = nv(`f[${s.id},${d.id}]`); obj.push([f[s.id + '>' + d.id], c]); }
  const hubs = inp.hubs ?? [];
  const g = {}, h = {};
  for (const s of inp.sources) for (const hb of hubs) { const c = inp.hub_cost?.[s.id]?.[hb.id]; if (c == null) continue; g[s.id + '>' + hb.id] = nv(`g[${s.id},${hb.id}]`); obj.push([g[s.id + '>' + hb.id], c]); }
  for (const hb of hubs) for (const d of inp.sinks) { const c = inp.hub_out_cost?.[hb.id]?.[d.id]; if (c == null) continue; h[hb.id + '>' + d.id] = nv(`h[${hb.id},${d.id}]`); obj.push([h[hb.id + '>' + d.id], c]); }
  const short = {};
  for (const s of inp.sources) m.add(`supply[${s.id}]`, [...inp.sinks.filter(d => f[s.id + '>' + d.id] != null).map(d => [f[s.id + '>' + d.id], 1]), ...hubs.filter(hb => g[s.id + '>' + hb.id] != null).map(hb => [g[s.id + '>' + hb.id], 1])], '<=', s.supply);
  for (const hb of hubs) {
    const inn = inp.sources.filter(s => g[s.id + '>' + hb.id] != null).map(s => [g[s.id + '>' + hb.id], 1]);
    const out = inp.sinks.filter(d => h[hb.id + '>' + d.id] != null).map(d => [h[hb.id + '>' + d.id], 1]);
    m.add(`hub_balance[${hb.id}]`, [...inn, ...out.map(([v]) => [v, -1])], '=', 0);
    if (hb.capacity != null) m.add(`hub_capacity[${hb.id}]`, inn, '<=', hb.capacity);
  }
  for (const d of inp.sinks) {
    const terms = [...inp.sources.filter(s => f[s.id + '>' + d.id] != null).map(s => [f[s.id + '>' + d.id], 1]), ...hubs.filter(hb => h[hb.id + '>' + d.id] != null).map(hb => [h[hb.id + '>' + d.id], 1])];
    if (inp.allow_shortage) { short[d.id] = m.num(`short[${d.id}]`, { ub: d.demand }); terms.push([short[d.id], 1]); obj.push([short[d.id], inp.shortage_cost ?? 1e6]); }
    m.add(`demand[${d.id}]`, terms, '=', d.demand);
  }
  m.objective(obj);
  const r = m.solve(options);
  if (!r.ok) {
    const totalSupply = inp.sources.reduce((a, s) => a + s.supply, 0), totalDemand = inp.sinks.reduce((a, d) => a + d.demand, 0);
    return { status: r.status.toUpperCase(), reason: totalSupply < totalDemand ? `total supply ${totalSupply} < total demand ${totalDemand} (set allow_shortage)` : 'no feasible routing with the given arcs', ...r.meta() };
  }
  const flows = Object.entries({ ...f, ...g, ...h }).map(([k, j]) => ({ from: k.split('>')[0], to: k.split('>')[1], quantity: round2(r.value(j)) })).filter(x => x.quantity > 0);
  const duals = r.duals();
  return { status: r.status.toUpperCase(), total_cost: round2(r.objective), flows, shortages: Object.fromEntries(Object.entries(short).map(([k, j]) => [k, round2(r.value(j))]).filter(([, v]) => v > 0)), shadow_prices: Object.fromEntries(Object.entries(duals).filter(([, v]) => Math.abs(v) > 1e-9).map(([k, v]) => [k, round2(v)])), binding_constraints: r.binding(), ...r.meta() };
}

// ---------------------------------------------------------------- assignment (Hungarian, O(n^3))
// input = { workers:[id], tasks:[id], cost:{[worker]:{[task]: c}}, sense?: 'min'|'max' }  — rectangular allowed (padded)
export function solveAssignment(inp) {
  const t0 = performance.now();
  const W = inp.workers, Tk = inp.tasks;
  const n = Math.max(W.length, Tk.length);
  const big = 1e9;
  const sgn = inp.sense === 'max' ? -1 : 1;
  const C = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => { if (i >= W.length || j >= Tk.length) return 0; const c = inp.cost?.[W[i]]?.[Tk[j]]; return c == null ? big : sgn * c; }));
  const match = hungarian(C);
  const pairs = [];
  let total = 0;
  for (let i = 0; i < W.length; i++) { const j = match[i]; if (j < Tk.length && C[i][j] < big) { pairs.push({ worker: W[i], task: Tk[j], cost: sgn * C[i][j] }); total += sgn * C[i][j]; } }
  const unassigned = { workers: W.filter((_, i) => !(match[i] < Tk.length && C[i][match[i]] < big)), tasks: Tk.filter((_, j) => !match.some((mj, i) => mj === j && i < W.length && C[i][j] < big)) };
  return { status: 'OPTIMAL', total_cost: round2(total), assignment: pairs, unassigned, solve_time_ms: Math.round((performance.now() - t0) * 100) / 100, method: 'hungarian' };
}
export function hungarian(a) { // minimisation, square matrix; returns row -> col
  const n = a.length; const INF = Number.MAX_VALUE;
  const u = new Array(n + 1).fill(0), v = new Array(n + 1).fill(0), p = new Array(n + 1).fill(0), way = new Array(n + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    p[0] = i; let j0 = 0; const minv = new Array(n + 1).fill(INF), used = new Array(n + 1).fill(false);
    do {
      used[j0] = true; const i0 = p[j0]; let delta = INF, j1 = 0;
      for (let j = 1; j <= n; j++) if (!used[j]) { const cur = a[i0 - 1][j - 1] - u[i0] - v[j]; if (cur < minv[j]) { minv[j] = cur; way[j] = j0; } if (minv[j] < delta) { delta = minv[j]; j1 = j; } }
      for (let j = 0; j <= n; j++) if (used[j]) { u[p[j]] += delta; v[j] -= delta; } else minv[j] -= delta;
      j0 = j1;
    } while (p[j0] !== 0);
    do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }
  const ans = new Array(n); for (let j = 1; j <= n; j++) ans[p[j] - 1] = j - 1; return ans;
}

// ---------------------------------------------------------------- capacitated facility location
// input = { sites:[{id, fixed_cost, capacity}], customers:[{id, demand}], cost:{[site]:{[customer]: unit_cost}}, max_open?, single_source?: false }
export function solveFacilityLocation(inp, options = {}) {
  const m = new Model('min');
  const y = {}, x = {}, obj = [];
  for (const s of inp.sites) { y[s.id] = m.bin(`open[${s.id}]`); obj.push([y[s.id], s.fixed_cost ?? 0]); }
  for (const s of inp.sites) for (const c of inp.customers) { const uc = inp.cost?.[s.id]?.[c.id]; if (uc == null) continue; x[s.id + '>' + c.id] = inp.single_source ? m.bin(`serve[${s.id},${c.id}]`) : m.num(`ship[${s.id},${c.id}]`, { ub: c.demand }); obj.push([x[s.id + '>' + c.id], uc * (inp.single_source ? c.demand : 1)]); }
  for (const c of inp.customers) m.add(`demand[${c.id}]`, inp.sites.filter(s => x[s.id + '>' + c.id] != null).map(s => [x[s.id + '>' + c.id], 1]), '=', inp.single_source ? 1 : c.demand);
  for (const s of inp.sites) { const terms = inp.customers.filter(c => x[s.id + '>' + c.id] != null).map(c => [x[s.id + '>' + c.id], inp.single_source ? c.demand : 1]); m.add(`capacity[${s.id}]`, [...terms, [y[s.id], -(s.capacity ?? inp.customers.reduce((a, c) => a + c.demand, 0))]], '<=', 0); }
  if (inp.max_open != null) m.add('max_open', inp.sites.map(s => [y[s.id], 1]), '<=', inp.max_open);
  m.objective(obj);
  const r = m.solve({ timeLimitMs: options.timeLimitMs ?? 10000 });
  if (!r.ok) return { status: r.status.toUpperCase(), ...r.meta() };
  return { status: r.status.toUpperCase(), total_cost: round2(r.objective), open_sites: inp.sites.filter(s => r.value(y[s.id]) > 0.5).map(s => s.id), assignments: Object.entries(x).map(([k, j]) => ({ site: k.split('>')[0], customer: k.split('>')[1], quantity: round2(r.value(j) * (inp.single_source ? inp.customers.find(c => c.id === k.split('>')[1]).demand : 1)) })).filter(a => a.quantity > 0), ...r.meta() };
}

// ---------------------------------------------------------------- graph algorithms
// arcs: [{from, to, capacity?, cost?}]
export function maxFlow(nodes, arcs, source, sink) {
  const idx = new Map(nodes.map((n, i) => [n, i])); const N = nodes.length;
  const cap = Array.from({ length: N }, () => new Float64Array(N));
  for (const a of arcs) cap[idx.get(a.from)][idx.get(a.to)] += a.capacity ?? Infinity;
  const flow = Array.from({ length: N }, () => new Float64Array(N));
  let total = 0; const s = idx.get(source), t = idx.get(sink);
  for (;;) { // Edmonds-Karp
    const parent = new Int32Array(N).fill(-1); parent[s] = s; const q = [s];
    while (q.length && parent[t] < 0) { const u = q.shift(); for (let v = 0; v < N; v++) if (parent[v] < 0 && cap[u][v] - flow[u][v] > 1e-9) { parent[v] = u; q.push(v); } }
    if (parent[t] < 0) break;
    let aug = Infinity; for (let v = t; v !== s; v = parent[v]) aug = Math.min(aug, cap[parent[v]][v] - flow[parent[v]][v]);
    if (!Number.isFinite(aug)) return { status: 'UNBOUNDED', max_flow: Infinity };
    for (let v = t; v !== s; v = parent[v]) { flow[parent[v]][v] += aug; flow[v][parent[v]] -= aug; }
    total += aug;
  }
  // min cut = nodes reachable in residual graph
  const seen = new Array(N).fill(false); const st = [s]; seen[s] = true;
  while (st.length) { const u = st.pop(); for (let v = 0; v < N; v++) if (!seen[v] && cap[u][v] - flow[u][v] > 1e-9) { seen[v] = true; st.push(v); } }
  const cut = []; for (let u = 0; u < N; u++) if (seen[u]) for (let v = 0; v < N; v++) if (!seen[v] && cap[u][v] > 0) cut.push({ from: nodes[u], to: nodes[v], capacity: cap[u][v] });
  return { status: 'OPTIMAL', max_flow: total, flows: arcs.map(a => ({ ...a, flow: round2(Math.max(0, flow[idx.get(a.from)][idx.get(a.to)])) })).filter(a => a.flow > 0), min_cut: cut, method: 'edmonds_karp' };
}

export function minCostFlow(nodes, arcs, supplies) { // successive shortest paths with Bellman-Ford (handles negative costs)
  const idx = new Map(nodes.map((n, i) => [n, i])); const N = nodes.length + 2, S = N - 2, T = N - 1;
  const edges = []; // {to, cap, cost, rev}
  const adj = Array.from({ length: N }, () => []);
  const addEdge = (u, v, c, w) => { adj[u].push(edges.length); edges.push({ from: u, to: v, cap: c, cost: w }); adj[v].push(edges.length); edges.push({ from: v, to: u, cap: 0, cost: -w }); };
  for (const a of arcs) addEdge(idx.get(a.from), idx.get(a.to), a.capacity ?? 1e15, a.cost ?? 0);
  let need = 0;
  for (const [n, b] of Object.entries(supplies)) { if (b > 0) { addEdge(S, idx.get(n), b, 0); need += b; } else if (b < 0) addEdge(idx.get(n), T, -b, 0); }
  let flow = 0, cost = 0;
  while (flow < need - 1e-9) {
    const dist = new Array(N).fill(Infinity), inq = new Array(N).fill(false), prev = new Array(N).fill(-1); dist[S] = 0; const q = [S];
    while (q.length) { const u = q.shift(); inq[u] = false; for (const ei of adj[u]) { const e = edges[ei]; if (e.cap > 1e-9 && dist[u] + e.cost < dist[e.to] - 1e-12) { dist[e.to] = dist[u] + e.cost; prev[e.to] = ei; if (!inq[e.to]) { inq[e.to] = true; q.push(e.to); } } } }
    if (dist[T] === Infinity) break;
    let aug = need - flow; for (let v = T; v !== S; v = edges[prev[v]].from) aug = Math.min(aug, edges[prev[v]].cap);
    for (let v = T; v !== S; v = edges[prev[v]].from) { edges[prev[v]].cap -= aug; edges[prev[v] ^ 1].cap += aug; }
    flow += aug; cost += aug * dist[T];
  }
  const flows = arcs.map((a, i) => ({ ...a, flow: round2(edges[2 * i + 1].cap) })).filter(a => a.flow > 0);
  return { status: flow >= need - 1e-9 ? 'OPTIMAL' : 'INFEASIBLE', total_cost: round2(cost), flow_sent: round2(flow), flow_required: need, flows, method: 'successive_shortest_path' };
}

export function shortestPath(nodes, arcs, source, target, { undirected = false } = {}) {
  const adj = new Map(nodes.map(n => [n, []]));
  for (const a of arcs) { adj.get(a.from).push([a.to, a.cost ?? a.distance ?? 1]); if (undirected) adj.get(a.to).push([a.from, a.cost ?? a.distance ?? 1]); }
  const dist = new Map(nodes.map(n => [n, Infinity])), prev = new Map(); dist.set(source, 0);
  const done = new Set();
  while (done.size < nodes.length) { // Dijkstra (simple O(n^2) selection — fine for planning-scale graphs)
    let u = null, best = Infinity; for (const [n, d] of dist) if (!done.has(n) && d < best) { best = d; u = n; }
    if (u == null) break; done.add(u); if (u === target) break;
    for (const [v, w] of adj.get(u)) if (best + w < dist.get(v)) { dist.set(v, best + w); prev.set(v, u); }
  }
  if (dist.get(target) === Infinity) return { status: 'INFEASIBLE', reason: 'no path' };
  const path = [target]; while (path[0] !== source) path.unshift(prev.get(path[0]));
  return { status: 'OPTIMAL', distance: dist.get(target), path, method: 'dijkstra' };
}

// ---------------------------------------------------------------- vehicle routing (Clarke-Wright savings + 2-opt)
// input = { depot:{id,x,y}, customers:[{id,x,y,demand}], vehicle_capacity, max_vehicles?, distance?: {[a]:{[b]:d}}, cost_per_km?: 1, fixed_cost_per_vehicle?: 0 }
export function solveVRP(inp) {
  const t0 = performance.now();
  const pts = [inp.depot, ...inp.customers];
  const D = (a, b) => inp.distance ? inp.distance[a.id][b.id] : Math.hypot(a.x - b.x, a.y - b.y);
  const n = inp.customers.length;
  let routes = inp.customers.map((c, i) => ({ seq: [i + 1], load: c.demand ?? 0 }));
  const savings = [];
  for (let i = 1; i <= n; i++) for (let j = i + 1; j <= n; j++) savings.push([D(pts[0], pts[i]) + D(pts[0], pts[j]) - D(pts[i], pts[j]), i, j]);
  savings.sort((a, b) => b[0] - a[0]);
  const routeOf = i => routes.find(r => r.seq.includes(i));
  for (const [, i, j] of savings) {
    const ri = routeOf(i), rj = routeOf(j);
    if (!ri || !rj || ri === rj) continue;
    if (ri.load + rj.load > inp.vehicle_capacity + 1e-9) continue;
    const iEnd = ri.seq[ri.seq.length - 1] === i, iStart = ri.seq[0] === i, jEnd = rj.seq[rj.seq.length - 1] === j, jStart = rj.seq[0] === j;
    let merged = null;
    if (iEnd && jStart) merged = [...ri.seq, ...rj.seq]; else if (jEnd && iStart) merged = [...rj.seq, ...ri.seq];
    else if (iEnd && jEnd) merged = [...ri.seq, ...rj.seq.slice().reverse()]; else if (iStart && jStart) merged = [...ri.seq.slice().reverse(), ...rj.seq];
    if (!merged) continue;
    routes = routes.filter(r => r !== ri && r !== rj); routes.push({ seq: merged, load: ri.load + rj.load });
  }
  const routeLen = seq => { let d = D(pts[0], pts[seq[0]]); for (let k = 0; k + 1 < seq.length; k++) d += D(pts[seq[k]], pts[seq[k + 1]]); return d + D(pts[seq[seq.length - 1]], pts[0]); };
  for (const r of routes) r.seq = twoOpt(r.seq, routeLen);
  const perKm = inp.cost_per_km ?? 1, fixed = inp.fixed_cost_per_vehicle ?? 0;
  const out = routes.map((r, k) => ({ vehicle: k + 1, stops: r.seq.map(i => pts[i].id), load: round2(r.load), distance: round2(routeLen(r.seq)) }));
  const totalDist = out.reduce((a, r) => a + r.distance, 0);
  const warnings = [];
  if (inp.max_vehicles != null && out.length > inp.max_vehicles) warnings.push(`needs ${out.length} vehicles > max_vehicles ${inp.max_vehicles}`);
  if (inp.customers.some(c => (c.demand ?? 0) > inp.vehicle_capacity)) warnings.push('a customer demand exceeds vehicle capacity (split delivery needed)');
  return { status: warnings.length ? 'FEASIBLE_WITH_WARNINGS' : 'FEASIBLE', routes: out, vehicles_used: out.length, total_distance: round2(totalDist), total_cost: round2(totalDist * perKm + fixed * out.length), warnings, method: 'clarke_wright+2opt', note: 'heuristic — good routes fast, optimality not proven', solve_time_ms: Math.round((performance.now() - t0) * 100) / 100 };
}
function twoOpt(seq, len) {
  let best = seq.slice(), bestLen = len(best), improved = true;
  while (improved) { improved = false; for (let i = 0; i < best.length - 1; i++) for (let j = i + 1; j < best.length; j++) { const cand = [...best.slice(0, i), ...best.slice(i, j + 1).reverse(), ...best.slice(j + 1)]; const l = len(cand); if (l < bestLen - 1e-9) { best = cand; bestLen = l; improved = true; } } }
  return best;
}
export function solveTSP(inp) { // nearest neighbour + 2-opt; input = { points:[{id,x,y}] | distance matrix }
  const t0 = performance.now();
  const pts = inp.points; const n = pts.length;
  const D = (a, b) => inp.distance ? inp.distance[a.id][b.id] : Math.hypot(a.x - b.x, a.y - b.y);
  const visited = new Array(n).fill(false); let cur = 0; visited[0] = true; const tour = [0];
  for (let k = 1; k < n; k++) { let bj = -1, bd = Infinity; for (let j = 0; j < n; j++) if (!visited[j] && D(pts[cur], pts[j]) < bd) { bd = D(pts[cur], pts[j]); bj = j; } visited[bj] = true; tour.push(bj); cur = bj; }
  const len = s => { let d = 0; for (let k = 0; k < s.length; k++) d += D(pts[s[k]], pts[s[(k + 1) % s.length]]); return d; };
  const best = twoOpt(tour, len);
  return { status: 'FEASIBLE', tour: best.map(i => pts[i].id), distance: round2(len(best)), method: 'nearest_neighbour+2opt', solve_time_ms: Math.round((performance.now() - t0) * 100) / 100 };
}

// ---------------------------------------------------------------- bin packing (FFD + lower bound; exact MILP for small n)
export function solveBinPacking(inp, options = {}) {
  const t0 = performance.now();
  const items = inp.items.map((it, i) => ({ id: it.id ?? String(i), size: it.size }));
  const cap = inp.bin_capacity;
  if (items.some(it => it.size > cap)) return { status: 'INFEASIBLE', reason: 'an item is larger than the bin capacity' };
  const sorted = items.slice().sort((a, b) => b.size - a.size);
  const bins = [];
  for (const it of sorted) { let b = bins.find(bn => bn.used + it.size <= cap + 1e-9); if (!b) { b = { items: [], used: 0 }; bins.push(b); } b.items.push(it.id); b.used += it.size; }
  const lb = Math.ceil(items.reduce((a, it) => a + it.size, 0) / cap - 1e-9);
  let result = { status: bins.length === lb ? 'OPTIMAL' : 'FEASIBLE', bins: bins.map((b, i) => ({ bin: i + 1, items: b.items, used: round2(b.used), capacity: cap })), bins_used: bins.length, lower_bound: lb, method: 'first_fit_decreasing' };
  if (result.status !== 'OPTIMAL' && items.length <= (options.exactMaxItems ?? 12)) { // exact MILP when small
    const m = new Model('min'); const B = bins.length; const y = [], x = [];
    for (let b = 0; b < B; b++) y.push(m.bin(`y[${b}]`));
    items.forEach((it, i) => { x.push([]); for (let b = 0; b < B; b++) x[i].push(m.bin(`x[${i},${b}]`)); m.add(`assign[${it.id}]`, x[i].map(v => [v, 1]), '=', 1); });
    for (let b = 0; b < B; b++) m.add(`cap[${b}]`, [...items.map((it, i) => [x[i][b], it.size]), [y[b], -cap]], '<=', 0);
    for (let b = 0; b + 1 < B; b++) m.add(`sym[${b}]`, [[y[b], 1], [y[b + 1], -1]], '>=', 0);
    m.objective(y.map(v => [v, 1]));
    const r = m.solve({ timeLimitMs: options.timeLimitMs ?? 3000 });
    if (r.ok && r.objective < bins.length - 0.5) {
      const nb = []; for (let b = 0; b < B; b++) if (r.value(y[b]) > 0.5) nb.push({ bin: nb.length + 1, items: items.filter((_, i) => r.value(x[i][b]) > 0.5).map(it => it.id), used: round2(items.reduce((a, it, i) => a + (r.value(x[i][b]) > 0.5 ? it.size : 0), 0)), capacity: cap });
      result = { status: r.status === 'optimal' ? 'OPTIMAL' : 'FEASIBLE', bins: nb, bins_used: nb.length, lower_bound: lb, method: 'milp' };
    } else if (r.ok && r.status === 'optimal') result.status = 'OPTIMAL';
  }
  result.solve_time_ms = Math.round((performance.now() - t0) * 100) / 100;
  return result;
}

export const specs = [
  { id: 'transportation', name: 'Transportation / transshipment', family: 'logistics', method: 'LP/MILP', decides: 'how much to ship from each source (or via hubs) to each destination', needs: ['sources(supply)', 'sinks(demand)', 'unit cost matrix', 'optional hubs'] },
  { id: 'assignment', name: 'Assignment (Hungarian)', family: 'logistics', method: 'exact O(n^3)', decides: 'which worker/machine/vehicle takes which task', needs: ['workers', 'tasks', 'cost matrix'] },
  { id: 'facility_location', name: 'Capacitated facility location', family: 'network design', method: 'MILP', decides: 'which warehouses/plants to open and who they serve', needs: ['sites(fixed_cost, capacity)', 'customers(demand)', 'unit cost matrix'] },
  { id: 'max_flow', name: 'Maximum flow / minimum cut', family: 'network', method: 'Edmonds-Karp', decides: 'throughput limit of a network and its bottleneck arcs', needs: ['nodes', 'arcs(capacity)', 'source', 'sink'] },
  { id: 'min_cost_flow', name: 'Minimum-cost flow', family: 'network', method: 'successive shortest paths', decides: 'cheapest way to move supplies through a network', needs: ['nodes', 'arcs(capacity,cost)', 'supplies'] },
  { id: 'shortest_path', name: 'Shortest path', family: 'network', method: 'Dijkstra', decides: 'cheapest route between two nodes', needs: ['nodes', 'arcs(cost)', 'source', 'target'] },
  { id: 'vrp', name: 'Capacitated vehicle routing', family: 'logistics', method: 'Clarke-Wright + 2-opt (heuristic)', decides: 'delivery routes per vehicle', needs: ['depot', 'customers(x,y,demand)', 'vehicle_capacity'] },
  { id: 'tsp', name: 'Travelling salesman tour', family: 'logistics', method: 'nearest neighbour + 2-opt (heuristic)', decides: 'visiting order of stops', needs: ['points'] },
  { id: 'bin_packing', name: 'Bin / container / truck packing', family: 'logistics', method: 'FFD + MILP (small)', decides: 'how to pack items into the fewest containers', needs: ['items(size)', 'bin_capacity'] },
];
