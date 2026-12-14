// QUANTARA Optimization Engine — public API (pure JavaScript, zero dependencies).
export { solveLP } from './lp/simplex.js';
export { solveMILP } from './lp/milp.js';
export { Model } from './model/model.js';
export { solveProduction, sensitivity, diagnose, validatePayload, problemData, TEMPLATES, MODEL_VERSION } from './models/production.js';
export { solveLotSizing } from './models/lotsizing.js';
export { solveTransportation, solveAssignment, hungarian, solveFacilityLocation, maxFlow, minCostFlow, shortestPath, solveVRP, solveTSP, solveBinPacking } from './models/logistics.js';
export { solveBlending, solveKnapsack, solveCuttingStock, solveShiftCovering, scheduleJobs, johnsonFlowShop, solveMakeOrBuy } from './models/operations.js';
export { eoq, newsvendor, safetyStock, abcClassification, breakEven, npv, monteCarloPlan, forecast } from './models/inventory.js';
export { applyOverrides, generateScenarios, runScenarios, sweep, bottlenecks, OVERRIDE_KEYS } from './analysis/scenarios.js';
export { parseCSV, parseXLSX, parseTabular } from './io/tabular.js';
export { discover, summarize } from './discovery/discover.js';
export { CATALOG, run } from './catalog.js';
export const ENGINE_VERSION = '2.1.0';
