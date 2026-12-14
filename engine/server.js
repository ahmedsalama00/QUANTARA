// QUANTARA Optimization Engine — HTTP server. Zero dependencies: `node server.js` and it is up.
//
//   GET  /health                      -> { ok, version, models, uptime_s }
//   GET  /catalog                     -> list of models with what they decide and what data they need
//   POST /solve                       -> body = production payload            (QUANTARA core model)
//   POST /solve/:model                -> body = model input (see /catalog); ?lang=ar|en
//   POST /discover                    -> body = { sheets } | { csv, name } | { xlsx_base64, name } | raw CSV text
//   POST /discover/solve              -> discover + solve the payload in one call
//   POST /scenarios/library           -> body = payload  -> ready what-if list
//   POST /scenarios/batch             -> body = { payload, scenarios? | groups?, limit? }
//   POST /sweep                       -> body = { payload, key, values }
//   POST /bottlenecks?lang=           -> body = payload
//
// Every response carries X-Engine-Time-Ms (total server time) and JSON { ..., _timing_ms }.
// Env: PORT (default 8090), HOST (default 0.0.0.0), ENGINE_API_KEY (optional; header X-Api-Key), MAX_BODY_MB (default 25).

import { createServer } from 'node:http';
import { CATALOG, run } from './src/catalog.js';
import { solveProduction } from './src/models/production.js';
import { generateScenarios, runScenarios, sweep, bottlenecks } from './src/analysis/scenarios.js';
import { parseTabular, parseCSV } from './src/io/tabular.js';
import { discover, summarize } from './src/discovery/discover.js';
import { ENGINE_VERSION } from './src/index.js';

const PORT = Number(process.env.PORT ?? 8090), HOST = process.env.HOST ?? '0.0.0.0';
const API_KEY = process.env.ENGINE_API_KEY || null;
const MAX_BODY = Number(process.env.MAX_BODY_MB ?? 25) * 1024 * 1024;
const started = Date.now();

const json = (res, code, body, t0) => {
  const ms = Math.round((performance.now() - t0) * 100) / 100;
  const payload = JSON.stringify(typeof body === 'object' && body && !Array.isArray(body) ? { ...body, _timing_ms: ms } : body);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'X-Engine-Time-Ms': String(ms), 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, X-Api-Key', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' });
  res.end(payload);
};

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', c => { size += c.length; if (size > MAX_BODY) { reject(Object.assign(new Error('body too large'), { code: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
const parseJSON = (buf) => { if (!buf.length) return {}; try { return JSON.parse(buf.toString('utf8')); } catch { throw Object.assign(new Error('invalid JSON body'), { code: 400 }); } };

export function handle(req, res) {
  const t0 = performance.now();
  const url = new URL(req.url, 'http://x');
  const lang = url.searchParams.get('lang') ?? 'en';
  if (req.method === 'OPTIONS') return json(res, 204, {}, t0);
  if (API_KEY && req.headers['x-api-key'] !== API_KEY && url.pathname !== '/health') return json(res, 401, { error: 'invalid or missing X-Api-Key' }, t0);
  if (req.method === 'GET' && url.pathname === '/health') return json(res, 200, { ok: true, engine: 'quantara-engine', version: ENGINE_VERSION, models: CATALOG.length, uptime_s: Math.round((Date.now() - started) / 1000), node: process.version }, t0);
  if (req.method === 'GET' && url.pathname === '/catalog') return json(res, 200, { models: CATALOG }, t0);
  if (req.method !== 'POST') return json(res, 404, { error: 'not found' }, t0);
  readBody(req).then(buf => {
    const ct = req.headers['content-type'] ?? '';
    const p = url.pathname;
    if (p === '/solve') return json(res, 200, solveProduction(parseJSON(buf), { lang }), t0);
    if (p.startsWith('/solve/')) { const id = p.slice(7); const out = run(id, parseJSON(buf), { lang }); return json(res, 200, out, t0); }
    if (p === '/discover' || p === '/discover/solve') {
      let sheets;
      const name = url.searchParams.get('name') ?? 'upload.csv';
      if (ct.includes('application/json')) {
        const b = parseJSON(buf);
        if (b.sheets) sheets = b.sheets; else if (b.csv) sheets = parseCSV(b.csv, { sheetName: b.name ?? 'csv' }).sheets; else if (b.xlsx_base64) sheets = parseTabular(b.name ?? 'upload.xlsx', Buffer.from(b.xlsx_base64, 'base64')).sheets; else throw Object.assign(new Error('provide sheets, csv or xlsx_base64'), { code: 400 });
      } else sheets = parseTabular(name, buf).sheets;
      const d = discover({ sheets }, { lang }); d.summary = summarize(d, lang);
      if (p === '/discover/solve') d.result = d.payload ? solveProduction(d.payload) : { status: 'ERROR', error: 'payload incomplete', details: d.payload_errors };
      return json(res, 200, d, t0);
    }
    if (p === '/scenarios/library') return json(res, 200, { scenarios: generateScenarios(parseJSON(buf)) }, t0);
    if (p === '/scenarios/batch') { const b = parseJSON(buf); const list = b.scenarios ?? generateScenarios(b.payload).filter(s => !b.groups || b.groups.includes(s.group)).slice(0, Math.min(b.limit ?? 40, 80)); return json(res, 200, runScenarios(b.payload, list, { timeLimitMs: b.time_limit_ms ?? 5000 }), t0); }
    if (p === '/sweep') { const b = parseJSON(buf); return json(res, 200, { rows: sweep(b.payload, b.key, b.values) }, t0); }
    if (p === '/bottlenecks') return json(res, 200, bottlenecks(parseJSON(buf), lang), t0);
    return json(res, 404, { error: 'not found' }, t0);
  }).catch(err => json(res, err.code && err.code >= 400 && err.code < 600 ? err.code : 500, { error: err.message, details: err.details ?? null }, t0));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const server = createServer(handle);
  server.listen(PORT, HOST, () => console.log(`quantara-engine ${ENGINE_VERSION} listening on http://${HOST}:${PORT} (${CATALOG.length} models, startup ${Math.round(performance.now())} ms)`));
  const stop = () => server.close(() => process.exit(0));
  process.on('SIGTERM', stop); process.on('SIGINT', stop);
}
