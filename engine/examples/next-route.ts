// Example: run the engine INSIDE the Next.js frontend (one Node process, no second service).
// Put this file at  frontend/app/api/solve/route.ts  and add  "@quantara/engine": "file:../engine"  to
// frontend/package.json dependencies (npm install). The same code works on Vercel / any Node host.
//
//   POST /api/solve        body = production payload        -> OptimizationResult JSON
//   POST /api/solve?model=lot_sizing   body = model input    -> model result
import { NextRequest, NextResponse } from 'next/server';
// @ts-ignore — the engine is plain ESM JavaScript (no types shipped yet)
import { solveProduction, run } from '@quantara/engine';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  const t0 = performance.now();
  const body = await req.json();
  const model = req.nextUrl.searchParams.get('model');
  const result = model ? run(model, body) : solveProduction(body);
  return NextResponse.json({ ...result, _timing_ms: Math.round((performance.now() - t0) * 100) / 100 });
}
