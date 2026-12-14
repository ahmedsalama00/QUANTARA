"use client";
// Model runner (v2.2): editable example input for any engine model, run it through the API gateway, show figures + raw JSON.
// Used by the Optimization models page and by every suite workspace.
import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import Card, { Btn } from "@/components/Card";
import Icon from "@/components/Icon";
import { ErrorState } from "@/components/States";
import { engineSolve, type EngineModel } from "@/lib/api/client";
import { useLang, tr } from "@/lib/i18n";

export const EXAMPLES: Record<string, unknown> = {
  lot_sizing: { periods: ["W1", "W2", "W3", "W4"], products: [{ id: "A", holding_cost: 1, setup_cost: 50, production_cost: 10 }, { id: "B", holding_cost: 2, setup_cost: 80, production_cost: 12 }], demand: { A: [20, 40, 30, 50], B: [10, 10, 30, 20] }, capacity: [100, 100, 100, 100], time_per_unit: { A: 1, B: 1.5 } },
  transportation: { sources: [{ id: "Plant1", supply: 30 }, { id: "Plant2", supply: 40 }], sinks: [{ id: "Cairo", demand: 20 }, { id: "Alex", demand: 30 }, { id: "Tanta", demand: 15 }], cost: { Plant1: { Cairo: 2, Alex: 4, Tanta: 5 }, Plant2: { Cairo: 3, Alex: 1, Tanta: 6 } } },
  assignment: { workers: ["w1", "w2", "w3"], tasks: ["t1", "t2", "t3"], cost: { w1: { t1: 9, t2: 2, t3: 7 }, w2: { t1: 6, t2: 4, t3: 3 }, w3: { t1: 5, t2: 8, t3: 1 } } },
  facility_location: { sites: [{ id: "WH-Cairo", fixed_cost: 100, capacity: 50 }, { id: "WH-Alex", fixed_cost: 80, capacity: 50 }, { id: "WH-Delta", fixed_cost: 120, capacity: 80 }], customers: [{ id: "c1", demand: 20 }, { id: "c2", demand: 30 }, { id: "c3", demand: 25 }], cost: { "WH-Cairo": { c1: 1, c2: 5, c3: 4 }, "WH-Alex": { c1: 4, c2: 1, c3: 3 }, "WH-Delta": { c1: 2, c2: 2, c3: 1 } } },
  vrp: { depot: { id: "Depot", x: 0, y: 0 }, customers: [{ id: "c1", x: 1, y: 1, demand: 3 }, { id: "c2", x: 2, y: 0, demand: 4 }, { id: "c3", x: -1, y: 2, demand: 2 }, { id: "c4", x: -2, y: -1, demand: 5 }, { id: "c5", x: 1, y: -2, demand: 1 }], vehicle_capacity: 8, cost_per_km: 12 },
  tsp: { points: [{ id: "a", x: 0, y: 0 }, { id: "b", x: 0, y: 1 }, { id: "c", x: 1, y: 1 }, { id: "d", x: 1, y: 0 }, { id: "e", x: 0.5, y: 2 }] },
  bin_packing: { items: [{ id: "i1", size: 4 }, { id: "i2", size: 8 }, { id: "i3", size: 1 }, { id: "i4", size: 4 }, { id: "i5", size: 2 }, { id: "i6", size: 1 }], bin_capacity: 10 },
  blending: { ingredients: [{ id: "corn", cost: 0.3 }, { id: "soy", cost: 0.9 }, { id: "fish", cost: 1.5 }], properties: [{ id: "protein", min: 0.2 }, { id: "fat", max: 0.05 }], content: { corn: { protein: 0.09, fat: 0.04 }, soy: { protein: 0.44, fat: 0.02 }, fish: { protein: 0.6, fat: 0.1 } }, batch_size: 1000 },
  knapsack: { items: [{ id: "project A", value: 60, weight: 10 }, { id: "project B", value: 100, weight: 20 }, { id: "project C", value: 120, weight: 30 }], capacity: 50 },
  cutting_stock: { stock_length: 100, orders: [{ id: "45cm", length: 45, quantity: 97 }, { id: "36cm", length: 36, quantity: 610 }, { id: "31cm", length: 31, quantity: 395 }, { id: "14cm", length: 14, quantity: 211 }] },
  shift_covering: { periods: ["00", "04", "08", "12", "16", "20"], requirement: [4, 8, 10, 7, 12, 4], shifts: [{ id: "S1", covers: [0, 1], cost: 1 }, { id: "S2", covers: [1, 2], cost: 1 }, { id: "S3", covers: [2, 3], cost: 1 }, { id: "S4", covers: [3, 4], cost: 1 }, { id: "S5", covers: [4, 5], cost: 1 }, { id: "S6", covers: [5, 0], cost: 1 }] },
  scheduling_rules: { rule: "EDD", jobs: [{ id: "j1", processing: 4, due: 6 }, { id: "j2", processing: 3, due: 5 }, { id: "j3", processing: 2, due: 7 }, { id: "j4", processing: 5, due: 9 }] },
  johnson: { jobs: [{ id: "a", m1: 3, m2: 6 }, { id: "b", m1: 5, m2: 2 }, { id: "c", m1: 1, m2: 2 }, { id: "d", m1: 6, m2: 6 }] },
  make_or_buy: { items: [{ id: "p1", demand: 100, make_cost: 5, buy_cost: 7, time_per_unit: 1 }, { id: "p2", demand: 50, make_cost: 8, buy_cost: 9, time_per_unit: 2 }], capacity: 120 },
  eoq: { annual_demand: 12000, order_cost: 50, unit_cost: 20, holding_rate: 0.2, lead_time_days: 7, service_level: 0.95, demand_std_daily: 5 },
  newsvendor: { unit_cost: 20, price: 50, salvage: 5, demand_mean: 1000, demand_std: 200 },
  safety_stock: { demand_mean_daily: 40, demand_std_daily: 8, lead_time_days: 5, service_level: 0.98 },
  abc: { items: [{ id: "SKU-1", annual_usage_value: 5000 }, { id: "SKU-2", annual_usage_value: 300 }, { id: "SKU-3", annual_usage_value: 2000 }, { id: "SKU-4", annual_usage_value: 100 }] },
  break_even: { fixed_cost: 50000, price: 120, variable_cost: 70 },
  npv: { rate: 0.1, cashflows: [-1000, 400, 400, 400, 400] },
  monte_carlo: { lines: [{ id: "A", planned: 300, price: 120, unit_cost: 60, demand_mean: 300, demand_std: 60 }, { id: "B", planned: 200, price: 150, unit_cost: 80, demand_mean: 180, demand_std: 40 }], runs: 2000 },
  forecast: { history: [100, 110, 120, 130, 140, 150, 160, 170], horizon: 3 },
  max_flow: { nodes: ["s", "a", "b", "t"], arcs: [{ from: "s", to: "a", capacity: 10 }, { from: "s", to: "b", capacity: 5 }, { from: "a", to: "b", capacity: 15 }, { from: "a", to: "t", capacity: 5 }, { from: "b", to: "t", capacity: 10 }], source: "s", sink: "t" },
  min_cost_flow: { nodes: ["s", "a", "b", "t"], arcs: [{ from: "s", to: "a", capacity: 10, cost: 1 }, { from: "s", to: "b", capacity: 5, cost: 2 }, { from: "a", to: "b", capacity: 15, cost: 1 }, { from: "a", to: "t", capacity: 5, cost: 3 }, { from: "b", to: "t", capacity: 10, cost: 1 }], supplies: { s: 12, t: -12 } },
  shortest_path: { nodes: ["a", "b", "c", "d"], arcs: [{ from: "a", to: "b", cost: 1 }, { from: "b", to: "c", cost: 2 }, { from: "a", to: "c", cost: 5 }, { from: "c", to: "d", cost: 1 }], source: "a", target: "d" },
};

export function Figures({ r }: { r: Record<string, unknown> }) {
  const { lang } = useLang();
  const scalars = Object.entries(r).filter(([k, v]) => (typeof v === "number" || typeof v === "string") && !k.startsWith("_") && k !== "method" && k !== "note");
  if (!scalars.length) return <p className="text-[12.5px] text-ink3">{tr(lang, "التفاصيل في النتيجة الكاملة.", "Details are in the full result.")}</p>;
  return <table className="erp-table w-full text-[12.5px]"><tbody>{scalars.map(([k, v]) => <tr key={k}><td className="w-1/2 text-ink2">{k.replace(/_/g, " ")}</td><td className="num text-end font-medium">{typeof v === "number" ? v.toLocaleString() : String(v)}</td></tr>)}</tbody></table>;
}

export default function ModelRunner({ modelId, model }: { modelId: string; model?: EngineModel }) {
  const { lang } = useLang();
  const [text, setText] = useState<string>(JSON.stringify(EXAMPLES[modelId] ?? {}, null, 2));
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { setText(JSON.stringify(EXAMPLES[modelId] ?? {}, null, 2)); setErr(null); run.reset(); }, [modelId]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = useMutation({ mutationFn: () => { setErr(null); let body: unknown; try { body = JSON.parse(text); } catch { setErr(tr(lang, "صيغة البيانات غير صالحة.", "The input is not valid JSON.")); throw new Error("json"); } return engineSolve(modelId, body, lang); } });
  return (
    <div className="space-y-4">
      {model && <Card title={model.name}>
        <dl className="grid gap-2 text-[13px] sm:grid-cols-3">
          <div><dt className="text-ink3">{tr(lang, "يقرر", "Decides")}</dt><dd className="text-ink">{model.decides}</dd></div>
          <div><dt className="text-ink3">{tr(lang, "الطريقة", "Method")}</dt><dd className="text-ink">{model.method}</dd></div>
          <div><dt className="text-ink3">{tr(lang, "البيانات المطلوبة", "Data needed")}</dt><dd className="text-ink">{model.needs.join(" · ")}</dd></div>
        </dl>
      </Card>}
      <Card title={tr(lang, "المدخلات — عدّل الأرقام وشغّل", "Input — edit the numbers and run")} actions={<Btn onClick={() => run.mutate()} disabled={run.isPending}><Icon name="target" />{run.isPending ? tr(lang, "جارٍ الحل…", "Solving…") : tr(lang, "شغّل", "Run")}</Btn>}>
        <textarea value={text} onChange={e => setText(e.target.value)} spellCheck={false} rows={14} className="w-full rounded border border-line bg-white p-2 font-mono text-[12px] text-ink" dir="ltr" />
        {err && <p className="mt-2 text-[12.5px] text-red-600">{err}</p>}
        {run.isError && !err && <ErrorState error={run.error} />}
      </Card>
      {run.data && <Card title={tr(lang, "النتيجة", "Result")} actions={<span className="text-[12px] text-ink3">{String(run.data.status ?? "")}{typeof run.data._timing_ms === "number" ? ` · ${run.data._timing_ms} ms` : ""}</span>}>
        <div className="grid gap-4 lg:grid-cols-2">
          <Figures r={run.data} />
          <pre className="max-h-[50vh] overflow-auto rounded border border-line bg-canvas p-2 text-[11.5px] text-ink" dir="ltr">{JSON.stringify(run.data, null, 2)}</pre>
        </div>
      </Card>}
    </div>
  );
}
