"use client";
// Instant what-if (v2.1): the whole generated scenario library solved on the JS engine in one call, nothing persisted.
// Use it to explore; when a scenario matters, run it in the Scenario library so it is kept as a run with its explanation.
import { useMutation } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { useState } from "react";
import Card, { Btn } from "@/components/Card";
import Icon from "@/components/Icon";
import { ErrorState } from "@/components/States";
import { enginePlantScenarios, type EngineBatchRow } from "@/lib/api/client";
import { TEMPLATE_META } from "@/lib/api/types";
import { useLang, tr } from "@/lib/i18n";

const GROUPS: [string, string, string][] = [["budget", "الميزانية", "Budget"], ["machines", "الماكينات", "Machines"], ["resources", "الموارد", "Resources"], ["materials", "الخامات", "Materials"], ["demand", "الطلب والأسعار", "Demand & prices"], ["logistics", "اللوجستيات", "Logistics"], ["policy", "السياسات", "Policy"], ["stress", "اختبارات الضغط", "Stress tests"]];
const fmt = (v: number | null) => (v == null ? "—" : v.toLocaleString(undefined, { maximumFractionDigits: 0 }));

export default function InstantScenarios() {
  const { id } = useParams<{ id: string }>(); const { lang } = useLang();
  const [groups, setGroups] = useState<Set<string>>(new Set(GROUPS.map(g => g[0])));
  const [tpl, setTpl] = useState("maximize_profit_v1");
  const m = useMutation({ mutationFn: () => enginePlantScenarios(id, { groups: [...groups], template: tpl, limit: 80 }) });
  const toggle = (g: string) => setGroups(s => { const n = new Set(s); if (n.has(g)) n.delete(g); else n.add(g); return n; });
  const rows: EngineBatchRow[] = m.data?.rows ?? [];
  const sense = m.data?.objective_sense ?? "max";
  const cls = (r: EngineBatchRow) => r.status === "INFEASIBLE" ? "text-red-700" : r.delta_vs_base == null ? "" : (sense === "max" ? r.delta_vs_base > 0 : r.delta_vs_base < 0) ? "text-accent" : r.delta_vs_base === 0 ? "text-ink3" : "text-red-700";
  return (
    <div className="space-y-4">
      <div><h1 className="text-[18px] font-semibold text-ink">{tr(lang, "What-if فوري", "Instant what-if")}</h1>
        <p className="text-[13px] text-ink2">{tr(lang, "كل سيناريوهات المصنع تُحل دفعة واحدة على محرك JavaScript خلال ثوانٍ. لا يُحفظ شيء — عندما يهمك سيناريو، شغّله من مكتبة السيناريوهات ليُحفظ مع شرحه.", "Every scenario of this plant solved in one batch on the JavaScript engine, in seconds. Nothing is saved — when a scenario matters, run it from the Scenario library so it is kept with its explanation.")}</p></div>
      <Card title={tr(lang, "ماذا نجرّب؟", "What to try")} actions={<Btn onClick={() => m.mutate()} disabled={m.isPending || groups.size === 0}><Icon name="bulb" />{m.isPending ? tr(lang, "جارٍ الحل…", "Solving…") : tr(lang, "حلّ الكل", "Solve all")}</Btn>}>
        <div className="flex flex-wrap items-center gap-3 text-[13px]">
          <select value={tpl} onChange={e => setTpl(e.target.value)} className="rounded border border-line bg-white px-2 py-1">{Object.entries(TEMPLATE_META).map(([k, v]) => <option key={k} value={k}>{lang === "ar" ? v.ar : v.en}</option>)}</select>
          {GROUPS.map(([g, ar, en]) => <label key={g} className="flex items-center gap-1.5 text-ink2"><input type="checkbox" checked={groups.has(g)} onChange={() => toggle(g)} />{tr(lang, ar, en)}</label>)}
        </div>
        {m.isError && <ErrorState error={m.error} />}
      </Card>
      {m.data && <Card title={tr(lang, `${rows.length - 1} سيناريو مقابل الأساس`, `${rows.length - 1} scenarios vs base`)} actions={<span className="text-[12px] text-ink3">{m.data.total_time_ms} ms · {m.data.objective_label}</span>}>
        <div className="mb-2 flex flex-wrap gap-4 text-[12.5px] text-ink2">
          {m.data.best_scenario && <span>{tr(lang, "الأفضل: ", "Best: ")}<b className="text-ink">{rows.find(r => r.id === m.data!.best_scenario)?.name}</b></span>}
          {m.data.worst_scenario && <span>{tr(lang, "الأسوأ: ", "Worst: ")}<b className="text-ink">{rows.find(r => r.id === m.data!.worst_scenario)?.name}</b></span>}
          {m.data.infeasible.length > 0 && <span className="text-red-700">{tr(lang, `غير ممكن: ${m.data.infeasible.length}`, `Infeasible: ${m.data.infeasible.length}`)}</span>}
        </div>
        <div className="overflow-auto"><table className="erp-table w-full text-[12.5px]"><thead><tr><th>{tr(lang, "السيناريو", "Scenario")}</th><th>{tr(lang, "المجموعة", "Group")}</th><th>{tr(lang, "الحالة", "Status")}</th><th className="text-end">{tr(lang, "الهدف", "Objective")}</th><th className="text-end">Δ</th><th className="text-end">Δ %</th><th className="text-end">{tr(lang, "الربح", "Profit")}</th><th className="text-end">{tr(lang, "الكاش", "Cash")}</th><th className="text-end">{tr(lang, "عجز", "Unmet")}</th><th>{tr(lang, "القيود المقيِّدة", "Binding")}</th></tr></thead>
          <tbody>{rows.map(r => <tr key={r.id} className={r.id === "base" ? "bg-canvas font-medium" : ""}>
            <td>{lang === "ar" && r.name_ar ? r.name_ar : r.name}</td><td className="text-ink3">{r.group ?? "—"}</td><td>{r.status}</td>
            <td className="num text-end">{fmt(r.objective)}</td><td className={`num text-end ${cls(r)}`}>{r.delta_vs_base == null ? "—" : (r.delta_vs_base > 0 ? "+" : "") + fmt(r.delta_vs_base)}</td><td className={`num text-end ${cls(r)}`}>{r.delta_pct == null ? "—" : (r.delta_pct > 0 ? "+" : "") + r.delta_pct.toFixed(1)}</td>
            <td className="num text-end">{fmt(r.profit)}</td><td className="num text-end">{fmt(r.cash_spent)}</td><td className="num text-end">{fmt(r.unmet_units)}</td><td className="font-mono text-[11.5px] text-ink3">{r.binding.slice(0, 3).join(", ")}</td></tr>)}</tbody></table></div>
      </Card>}
    </div>
  );
}
