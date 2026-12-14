"use client";
// What-if scenario library: ready scenarios generated from THIS plant's data (budget ladder, every machine down /
// extra shift, resources ±, second supplier per material, demand & price ±, policy switch, stress combos).
// Tick any number, run them as a batch, read the comparison table (deltas vs base) and open any run for its explanation.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import Card, { Btn } from "@/components/Card";
import Icon from "@/components/Icon";
import StatusBadge from "@/components/StatusBadge";
import { ErrorState, LoadingSkeleton } from "@/components/States";
import { PageHelp } from "@/components/Tour";
import { getScenarioLibrary, runScenarioBatch } from "@/lib/api/client";
import type { BatchResult, Scenario } from "@/lib/api/types";
import { TEMPLATE_META } from "@/lib/api/types";
import { n } from "@/lib/fmt";
import { bi } from "@/lib/useIndustry";
import { useLang, tr } from "@/lib/i18n";

const METRICS: [string, string, string][] = [["profit", "الربح", "Profit"], ["revenue", "الإيراد", "Revenue"], ["total_cost", "إجمالي التكلفة", "Total cost"], ["demand_fulfilled_pct", "تلبية الطلب %", "Fill %"], ["avg_utilization_pct", "متوسط الاستغلال %", "Util %"], ["budget_used_pct", "الميزانية %", "Budget %"]];

export default function ScenarioLibrary() {
  const { id } = useParams<{ id: string }>(); const { lang } = useLang(); const qc = useQueryClient();
  const lib = useQuery({ queryKey: ["scenario-library", id], queryFn: () => getScenarioLibrary(id) });
  const [sel, setSel] = useState<Set<string>>(new Set()); const [tpl, setTpl] = useState("maximize_profit_v1"); const [method, setMethod] = useState<"auto" | "baseline">("auto");
  const [custom, setCustom] = useState({ name: "", budget: "", demand: "", price: "" });
  const [result, setResult] = useState<BatchResult | null>(null);
  const batch = useMutation({
    mutationFn: () => {
      const scenarios = [] as { id: string; name: { en: string; ar: string }; overrides: Record<string, unknown> }[];
      if (custom.name && (custom.budget || custom.demand || custom.price)) {
        const ov: Record<string, unknown> = {};
        if (custom.budget) ov.budget = Number(custom.budget);
        if (custom.demand) ov.demand_scale = 1 + Number(custom.demand) / 100;
        if (custom.price) ov.price_scale = 1 + Number(custom.price) / 100;
        scenarios.push({ id: "custom", name: { en: custom.name, ar: custom.name }, overrides: ov });
      }
      return runScenarioBatch(id, { scenario_ids: [...sel], scenarios, template: tpl, method });
    },
    onSuccess: res => { setResult(res); qc.invalidateQueries({ queryKey: ["runs", id] }); qc.invalidateQueries({ queryKey: ["summary", id] }); },
  });
  const groups = useMemo(() => {
    const g: Record<string, Scenario[]> = {};
    for (const s of lib.data?.scenarios ?? []) (g[s.group] ??= []).push(s);
    return g;
  }, [lib.data]);
  const toggle = (sid: string) => setSel(p => { const s = new Set(p); s.has(sid) ? s.delete(sid) : s.add(sid); return s; });
  const toggleGroup = (gid: string) => setSel(p => { const s = new Set(p); const ids = (groups[gid] ?? []).map(x => x.id); const all = ids.every(i => s.has(i)); ids.forEach(i => all ? s.delete(i) : s.add(i)); return s; });
  const total = sel.size + (custom.name && (custom.budget || custom.demand || custom.price) ? 1 : 0);
  const m = result?.compare.metrics ?? [];
  return <>
    <h1 className="text-2xl font-bold">{tr(lang, "مكتبة السيناريوهات", "Scenario library")}</h1>
    <PageHelp ar="سيناريوهات جاهزة متولّدة من بيانات مصنعك أنت: سلّم الميزانية، كل ماكينة واقفة أو بوردية زيادة أو في صيانة، الموارد المشتركة ±، مورد تاني لكل خامة ونقص توريد، الطلب والأسعار ±، تبديل سياسة الطلب، واختبارات ضغط مركّبة. علّم على اللي عايزه (لحد 40)، اضغط تشغيل، وكل سيناريو بيتحل كخطة كاملة ويتقارن بالخطة الأساسية. افتح أي تشغيل لتقرأ شرح المساعد له."
      en="Ready scenarios generated from your own plant data: a budget ladder, every machine down / on an extra shift / in maintenance, shared resources ±, a second supplier and a supply shortage per material, demand and price ±, demand-policy switch, and combined stress tests. Tick any number (up to 40), press Run: each scenario is solved as a full plan and compared with the base plan. Open any run to read the assistant's explanation of it." />
    {lib.isLoading && <LoadingSkeleton />}
    {lib.isError && <ErrorState error={lib.error} onRetry={() => lib.refetch()} />}
    {lib.data && !lib.data.complete && <p className="rounded border border-amber/40 bg-amberSoft p-3 text-[13.5px] text-amber">{tr(lang, "بيانات المصنع لسه ناقصة — كمّلها الأول من المساعد أو البيانات الرئيسية.", "Plant data is still incomplete — complete it first via the Assistant or Master data.")}</p>}
    {lib.data?.complete && <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-3 lg:col-span-2">
        {Object.entries(lib.data.groups).map(([gid, [ar, en]]) => { const items = groups[gid] ?? []; if (!items.length) return null; const allOn = items.every(x => sel.has(x.id)); return (
          <Card key={gid} title={tr(lang, ar, en)} actions={<button className="text-[12px] font-semibold text-accent hover:underline" onClick={() => toggleGroup(gid)}>{allOn ? tr(lang, "إلغاء الكل", "Clear all") : tr(lang, "اختيار الكل", "Select all")} ({items.length})</button>}>
            <ul className="grid gap-1.5 md:grid-cols-2">{items.map(s => <li key={s.id}><label className={`flex cursor-pointer items-start gap-2 rounded border px-3 py-2 text-[13px] ${sel.has(s.id) ? "border-accent bg-accentSoft" : "border-line hover:border-ink3"}`}><input type="checkbox" className="mt-1" checked={sel.has(s.id)} onChange={() => toggle(s.id)} /><span className="min-w-0"><b className="block font-semibold">{bi(lang, s.name)}</b><span className="block text-[12px] leading-5 text-ink2">{bi(lang, s.why)}</span><span className="block font-mono text-[10.5px] text-ink3">{JSON.stringify(s.overrides)}</span></span></label></li>)}</ul>
          </Card>); })}
      </div>
      <div className="space-y-3">
        <Card title={tr(lang, "تشغيل الدفعة", "Run the batch")}>
          <label className="block text-[12.5px] font-semibold text-ink2">{tr(lang, "نوع القرار", "Decision type")}<select className="mt-1 w-full rounded border border-line px-2 py-1.5 font-normal" value={tpl} onChange={e => setTpl(e.target.value)}>{Object.entries(TEMPLATE_META).map(([k, v]) => <option key={k} value={k}>{tr(lang, v.ar, v.en)}</option>)}</select></label>
          <label className="mt-3 block text-[12.5px] font-semibold text-ink2">{tr(lang, "الطريقة", "Method")}<select className="mt-1 w-full rounded border border-line px-2 py-1.5 font-normal" value={method} onChange={e => setMethod(e.target.value as "auto" | "baseline")}><option value="auto">{tr(lang, "تلقائي (المحرك الدقيق)", "auto (exact engine)")}</option><option value="baseline">{tr(lang, "خط الأساس (تقريبي)", "baseline (greedy)")}</option></select></label>
          <div className="mt-4 border-t border-line pt-3"><div className="text-[12.5px] font-semibold text-ink2">{tr(lang, "سيناريو مخصص (اختياري)", "Custom scenario (optional)")}</div>
            <input className="mt-1 w-full rounded border border-line px-2 py-1.5 text-[13px]" placeholder={tr(lang, "الاسم", "Name")} value={custom.name} onChange={e => setCustom({ ...custom, name: e.target.value })} />
            <div className="mt-2 grid grid-cols-3 gap-2 text-[12px]"><label>{tr(lang, "ميزانية", "Budget")}<input className="num mt-0.5 w-full rounded border border-line px-2 py-1" value={custom.budget} onChange={e => setCustom({ ...custom, budget: e.target.value })} /></label><label>{tr(lang, "الطلب %", "Demand %")}<input className="num mt-0.5 w-full rounded border border-line px-2 py-1" placeholder="+10" value={custom.demand} onChange={e => setCustom({ ...custom, demand: e.target.value })} /></label><label>{tr(lang, "السعر %", "Price %")}<input className="num mt-0.5 w-full rounded border border-line px-2 py-1" placeholder="-5" value={custom.price} onChange={e => setCustom({ ...custom, price: e.target.value })} /></label></div></div>
          <Btn className="mt-4 w-full" disabled={!total || total > 40 || batch.isPending} onClick={() => confirm(tr(lang, `هيتم حل ${total} سيناريو + الخطة الأساسية على بيانات المصنع الحالية. متابعة؟`, `${total} scenario(s) + a base plan will be solved on the current plant data. Continue?`)) && batch.mutate()}>{batch.isPending ? tr(lang, "جارٍ الحل…", "Solving…") : <>{tr(lang, `شغّل ${total} سيناريو`, `Run ${total} scenario(s)`)}<Icon name="arrow" /></>}</Btn>
          {total > 40 && <p className="mt-1 text-[12px] text-red-600">{tr(lang, "الحد 40 سيناريو في الدفعة.", "Limit: 40 scenarios per batch.")}</p>}
          {batch.isError && <div className="mt-2"><ErrorState error={batch.error} /></div>}
        </Card>
      </div>
    </div>}
    {result && <Card title={tr(lang, "نتيجة الدفعة — الفرق عن الخطة الأساسية", "Batch result — delta vs base plan")} actions={<Link href={`/f/${id}/scenarios`} className="text-[12px] font-semibold text-accent hover:underline">{tr(lang, "مقارنة تفصيلية", "Detailed compare")}</Link>}>
      <div className="overflow-x-auto"><table className="erp-table w-full text-[13px]"><thead><tr><th>{tr(lang, "السيناريو", "Scenario")}</th><th>{tr(lang, "الحالة", "Status")}</th>{METRICS.map(([k, a, e]) => <th key={k} className="text-end">{tr(lang, a, e)}</th>)}<th /></tr></thead>
        <tbody>{m.map((x, i) => { const d = i > 0 ? result.compare.deltas.find(y => y.run_id === x.run_id) : null; return <tr key={x.run_id} className={i === 0 ? "bg-canvas font-semibold" : ""}><td>{x.label}</td><td>{x.solver_status ? <StatusBadge status={x.solver_status} /> : "—"}</td>
          {METRICS.map(([k]) => { const v = (x as unknown as Record<string, number | null>)[k]; const dv = d ? (d[k] as number | null) : null; return <td key={k} className="num text-end">{n(v)}{dv != null && <span className={`ms-1 text-[11.5px] ${dv >= 0 ? "text-accent" : "text-red-600"}`}>({dv >= 0 ? "+" : ""}{n(dv)})</span>}</td>; })}
          <td className="text-end"><Link href={`/f/${id}/runs/${x.run_id}`} className="text-accent hover:underline">{tr(lang, "افتح + الشرح", "Open + explanation")}</Link></td></tr>; })}</tbody></table></div>
      {result.compare.warnings.length > 0 && <ul className="mt-2 list-disc ps-5 text-[12px] text-amber">{result.compare.warnings.map(w => <li key={w}>{w}</li>)}</ul>}
    </Card>}
  </>;
}
