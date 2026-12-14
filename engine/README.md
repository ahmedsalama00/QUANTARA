# QUANTARA Optimization Engine (v2.1)

Pure JavaScript. **Zero dependencies.** One file to start: `node server.js`.

The engine replaces the Python + OR-Tools path for everything a QUANTARA deployment needs:
an LP/MILP solver, the QUANTARA core planning model, 30+ operations-research models, what-if
scenario batches, shadow-price bottleneck analysis, and constraint discovery from CSV/XLSX files.

| | Python path (v2.0) | JS engine (v2.1) |
|---|---|---|
| Install | pip, OR-Tools wheel (~100 MB), compilers on some hosts | nothing (`node >= 20`) |
| Container image | ~1 GB | ~60 MB (`node:22-alpine`) |
| Cold start | 2–4 s (uvicorn + ortools import) | **< 100 ms** |
| Core model, sample plant | 30–80 ms | **~2 ms** |
| Core model, 100 products × 12 machines × 10 regions | — | **~120 ms**, optimal |
| 50 what-if scenarios | tens of seconds | **~0.3 s** |
| Runs inside Next.js / serverless | no | yes (`examples/next-route.ts`) |

Measured in `bench/bench.js` on one thread, Node 24 (see the table at the end).

---

## 1. Run it

```bash
cd engine
node server.js                          # http://0.0.0.0:8090
node --test "test/**/*.test.js"         # 26 tests (LP/MILP vs brute force, every model, HTTP handler)
node bench/bench.js                     # timing table
```

Environment: `PORT` (8090), `HOST` (0.0.0.0), `ENGINE_API_KEY` (optional; clients send `X-Api-Key`), `MAX_BODY_MB` (25).

Container: `engine/Dockerfile` (no build step). In `docker-compose.yml` the `engine` service is already
wired and the API uses it through `SOLVER_BACKEND=js`, `ENGINE_URL=http://engine:8090`.

## 2. HTTP API

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | `/health` | – | `{ ok, version, models, uptime_s }` |
| GET | `/catalog` | – | every model: id, family, method, what it decides, data it needs |
| POST | `/solve` | production payload (same JSON contract as optimization-core) | `OptimizationResult` |
| POST | `/solve/{model}` | model input (see catalog) | model result |
| POST | `/discover?name=file.csv` | raw CSV / XLSX bytes, or JSON `{sheets}` / `{csv}` / `{xlsx_base64}` | recognised tables, constraint families, payload |
| POST | `/discover/solve` | same | discovery + solved result in one call |
| POST | `/scenarios/library` | payload | ~50 ready what-if scenarios (AR + EN names and "why") |
| POST | `/scenarios/batch` | `{ payload, scenarios? \| groups?, limit? }` | comparison table vs base, best/worst, infeasible list |
| POST | `/sweep` | `{ payload, key, values }` | what-if curve for one knob (e.g. budget ladder) |
| POST | `/bottlenecks?lang=ar` | payload | ranked shadow prices with a plain sentence each |

Every response carries `X-Engine-Time-Ms` and `_timing_ms`. Errors are `{ error, details }` with 400/404/413/500.

## 3. The core model (what `/solve` optimises)

Decision variables: `x[p,m]` units of product p on machine m, `q[k]` material purchased, `s[p,r]` units shipped to region r
(unmet demand `u = d − s` is derived, not a variable — fewer rows, faster).

Constraints: `capacity[m]`, `material[k]`, `balance[p]`, `transport[r]`, `resource[g]`, `budget`, `0 ≤ q ≤ L`,
`0 ≤ s ≤ d` (or `s = d` for must-fulfil), integrality. Objectives: `maximize_profit_v1`, `minimize_cost_v1`,
`maximize_output_v1`, `meet_demand_v1`. Material cost is counted once (`cost_convention`).

Every result is re-checked arithmetically (`constraint_checks`), binding constraints are listed, LP shadow prices are
attached (`sensitivity`), and infeasible instances come back with a diagnosis: aggregate necessary conditions + an elastic
LP that says *which* limit must move and *by how much* (`diagnostics.elastic`).

Default MIP gap is 0.01 % (`options.gap = 0` for a strict proof). Status: `OPTIMAL | FEASIBLE | TIME_LIMIT | INFEASIBLE | UNBOUNDED | ERROR`.

## 4. Model catalogue (32)

| Family | Model id | Method | Decides |
|---|---|---|---|
| production | `production` | MILP | the QUANTARA plan above |
| production | `production_sensitivity`, `production_diagnose`, `bottlenecks` | LP duals / elastic LP | value of one more hour / kg / unit; what to relax |
| analysis | `scenario_library`, `scenario_batch`, `sweep` | repeated MILP | what-if tables and curves |
| production | `lot_sizing` | MILP | multi-period quantities, inventory, setups, optional backlog |
| production | `blending` | LP | cheapest recipe / alloy / feed mix meeting quality limits |
| production | `cutting_stock` | pattern MILP | cutting patterns with minimum stock (Gilmore–Gomory instance solved to 453 in 2 ms) |
| procurement | `make_or_buy` | LP | make vs buy per item under capacity |
| logistics | `transportation` | LP/MILP | source → (hub) → destination flows, shortage mode |
| logistics | `assignment` | Hungarian O(n³) | worker/machine/vehicle ↔ task |
| network design | `facility_location` | MILP | which plants/warehouses to open, who they serve |
| network | `max_flow`, `min_cost_flow`, `shortest_path` | Edmonds–Karp / SSP / Dijkstra | throughput, cheapest flows, routes |
| logistics | `vrp`, `tsp` | Clarke–Wright + 2-opt, NN + 2-opt | delivery routes, stop order (heuristic, flagged) |
| logistics | `bin_packing` | FFD + exact MILP (small) | fewest containers |
| workforce | `shift_covering` | ILP | staff per shift to cover demand per period |
| scheduling | `scheduling_rules` (SPT, WSPT, EDD, CR, Moore), `johnson` | exact rules | job order, lateness KPIs, 2-machine makespan |
| inventory | `eoq` (EOQ/EPQ + ROP), `newsvendor`, `safety_stock`, `abc` | closed form | order policy, buffer stock, SKU classes |
| finance | `break_even`, `npv` (NPV / IRR / payback), `knapsack` (project selection, exact DP) | closed form / DP | volumes, investment choice |
| risk | `monte_carlo` | seeded simulation | P5/P50/P95 profit, probability of loss, fill rate |
| planning | `forecast` | MA / SES / Holt / seasonal, auto-pick by MAE | next-period demand |

Heuristic methods say so in the result (`method`, `note`); exact methods report `OPTIMAL` only when proven.

## 5. Constraint discovery (`/discover`)

Upload the customer's own sheets — English or Arabic headers — and the engine:

1. parses CSV (auto delimiter, quotes, `1,500`, Arabic digits, `%`) or XLSX (own zip + sheet-XML reader);
2. classifies each sheet (`products`, `machines`, `materials`, `regions`, `production` routes, `bom`, `demand`,
   `resources`, `resource_usage`, `demand_by_period`, `locations`, `lanes`, `jobs`, `parameters`) by column synonyms
   (`Capacity Hours`, `ساعات متاحة`, `سعر الشراء`, ...), with a confidence score and the unmapped columns;
3. reports the **constraint families** the data supports — machine capacity, material balance, supplier limit, demand
   fulfilment, shortage penalty, transport capacity, shipping cost, flow balance, shared resources, budget, integrality,
   multi-period inventory — each with `evidence` and the exact `missing` columns/tables;
4. builds the production payload (`payload`) or a draft plus precise `payload_errors`;
5. suggests other catalogue models the data fits (`other_models`: lot sizing, VRP, transportation, scheduling, risk, EOQ).

## 6. Library use (no HTTP)

```js
import { solveProduction, runScenarios, generateScenarios, run, discover, parseTabular } from '@quantara/engine';
const result = solveProduction(payload);                        // OptimizationResult
const batch  = runScenarios(payload, generateScenarios(payload));
const plan   = run('lot_sizing', { periods, products, demand, capacity, time_per_unit });
const d      = discover(parseTabular('plant.xlsx', bytes));     // d.payload, d.constraints
```

Building your own model (any linear problem):

```js
import { Model } from '@quantara/engine';
const m = new Model('max');
const x = m.int('x', { ub: 40 }), y = m.num('y');
m.add('hours', [[x, 2], [y, 1]], '<=', 100);
m.objective([[x, 30], [y, 20]]);
const r = m.solve();            // r.status, r.objective, r.values(), r.duals(), r.binding(), r.checks()
```

## 7. Solver internals (for the OR engineer)

* `src/lp/simplex.js` — dense two-phase **bounded-variable** primal simplex. Variable bounds are handled by bound
  flips, not extra rows (this is what makes branch-and-bound cheap). Dantzig pricing with Bland fallback after
  degenerate streaks; artificials driven out; duals and reduced costs returned in the original objective sense.
  Verified against a row-based reference implementation on 3,000 random LPs (status, objective, duals identical).
* `src/lp/milp.js` — branch and bound: depth-first dive to a first incumbent, then best-bound; most-fractional
  branching; rounding heuristic at every node; integer-objective bound rounding; time / node / gap limits.
  Verified against brute force on 400 random integer programs.
* Dense tableaux are the right choice up to a few thousand variables (the whole QUANTARA mid-market range).
  For larger instances the roadmap is a revised (sparse LU) simplex behind the same `solveLP` signature.

## 8. Benchmark (node bench/bench.js)

| case | time (ms) | status | size |
|---|---:|---|---|
| process start → engine ready | 49 | | |
| sample plant 3×3×2 | 2.4 | OPTIMAL | 16 vars / 12 rows |
| 25 products × 6 machines × 4 regions | 15.5 | OPTIMAL | 181 vars / 42 rows |
| 40 × 8 × 6 | 51 | OPTIMAL | 370 vars / 65 rows |
| 60 × 10 × 8 | 59 | OPTIMAL | 675 vars / 94 rows |
| 100 × 12 × 10 | 123 | OPTIMAL | 1,325 vars / 148 rows |
| 50 what-if scenarios (sample plant) | 269 | 51 rows | |
| 20 scenarios (40×8×6 plant) | 883 | | |
| transportation 20 × 30 | 15 | OPTIMAL | 600 vars |
| assignment 60 × 60 | 4.4 | OPTIMAL | Hungarian |
| facility location 8 × 30 | 63 | OPTIMAL | 19 nodes |
| VRP 60 customers | 8.8 | FEASIBLE | heuristic |
| cutting stock (Gilmore–Gomory) | 1.6 | OPTIMAL | 453 pieces |
| shift covering 24 × 24 | 6 | OPTIMAL | |
| Monte Carlo 5,000 × 20 lines | 25 | OK | |

## 9. Limits and honest notes

* Dense simplex: fine to ~3,000 variables / ~500 rows per solve; beyond that use the time limit and read `gap`.
* VRP / TSP are heuristics (good routes fast, not proven optimal) and are labelled as such.
* XLSX reader covers normal workbooks (shared strings, inline strings, numbers, booleans); no formulas evaluation,
  no password-protected files.
* Multi-period lot sizing is single-level (no BOM explosion across periods yet).
