// Catalog of every model the engine exposes + one dispatcher: run(modelId, input, options).
import { solveProduction, sensitivity, diagnose } from './models/production.js';
import { solveLotSizing, spec as lotSpec } from './models/lotsizing.js';
import * as L from './models/logistics.js';
import * as O from './models/operations.js';
import * as I from './models/inventory.js';
import { generateScenarios, runScenarios, sweep, bottlenecks } from './analysis/scenarios.js';

const productionSpec = { id: 'production', name: 'Production / procurement / distribution plan (QUANTARA core)', family: 'production', method: 'MILP', decides: 'units per product per machine, material purchases, shipments per region', needs: ['products', 'machines', 'materials', 'regions', 'routes', 'bom', 'demand', 'budget'] };

export const CATALOG = [
  productionSpec,
  { id: 'production_sensitivity', name: 'Shadow prices of the core model', family: 'production', method: 'LP duals', decides: 'value of one more hour / kg / unit of transport / currency', needs: ['same payload as production'] },
  { id: 'production_diagnose', name: 'Infeasibility diagnosis', family: 'production', method: 'aggregate checks + elastic LP', decides: 'which limits must move, and by how much', needs: ['same payload as production'] },
  { id: 'scenario_library', name: 'What-if scenario library', family: 'analysis', method: 'generated overrides', decides: 'list of ready scenarios for this plant', needs: ['payload'] },
  { id: 'scenario_batch', name: 'Run many scenarios and compare', family: 'analysis', method: 'repeated MILP', decides: 'comparison table vs base', needs: ['payload', 'scenarios'] },
  { id: 'sweep', name: 'One-parameter sweep (what-if curve)', family: 'analysis', method: 'repeated MILP', decides: 'objective as a function of budget / demand / capacity', needs: ['payload', 'key', 'values'] },
  { id: 'bottlenecks', name: 'Ranked bottlenecks in plain language', family: 'analysis', method: 'LP duals', decides: 'where one more unit of capacity pays most', needs: ['payload'] },
  lotSpec, ...L.specs, ...O.specs, ...I.specs,
];

export function run(modelId, input, options = {}) {
  switch (modelId) {
    case 'production': return solveProduction(input, options);
    case 'production_sensitivity': return sensitivity(input);
    case 'production_diagnose': return diagnose(input);
    case 'scenario_library': return { scenarios: generateScenarios(input.payload ?? input) };
    case 'scenario_batch': return runScenarios(input.payload, input.scenarios ?? generateScenarios(input.payload).filter(s => !input.groups || input.groups.includes(s.group)).slice(0, input.limit ?? 40), options);
    case 'sweep': return { rows: sweep(input.payload, input.key, input.values, options) };
    case 'bottlenecks': return bottlenecks(input.payload ?? input, input.lang ?? options.lang ?? 'en');
    case 'lot_sizing': return solveLotSizing(input, options);
    case 'transportation': return L.solveTransportation(input, options);
    case 'assignment': return L.solveAssignment(input);
    case 'facility_location': return L.solveFacilityLocation(input, options);
    case 'max_flow': return L.maxFlow(input.nodes, input.arcs, input.source, input.sink);
    case 'min_cost_flow': return L.minCostFlow(input.nodes, input.arcs, input.supplies);
    case 'shortest_path': return L.shortestPath(input.nodes, input.arcs, input.source, input.target, input);
    case 'vrp': return L.solveVRP(input);
    case 'tsp': return L.solveTSP(input);
    case 'bin_packing': return L.solveBinPacking(input, options);
    case 'blending': return O.solveBlending(input);
    case 'knapsack': return O.solveKnapsack(input);
    case 'cutting_stock': return O.solveCuttingStock(input, options);
    case 'shift_covering': return O.solveShiftCovering(input, options);
    case 'scheduling_rules': return O.scheduleJobs(input);
    case 'johnson': return O.johnsonFlowShop(input);
    case 'make_or_buy': return O.solveMakeOrBuy(input);
    case 'eoq': return I.eoq(input);
    case 'newsvendor': return I.newsvendor(input);
    case 'safety_stock': return I.safetyStock(input);
    case 'abc': return I.abcClassification(input.items, input);
    case 'break_even': return I.breakEven(input);
    case 'npv': return I.npv(input);
    case 'monte_carlo': return I.monteCarloPlan(input);
    case 'forecast': return I.forecast(input);
    default: { const e = new Error('unknown model ' + modelId); e.code = 404; throw e; }
  }
}
