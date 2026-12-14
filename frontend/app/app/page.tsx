"use client";
// Account home after sign-in: the organisation's plan and enabled services, its plants (workspaces), connectors,
// and the "open a new workspace" flow (industry first). ERP-like: a top bar, a list/detail layout, dense tables.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Card, { Btn } from "@/components/Card";
import Icon, { INDUSTRY_ICON } from "@/components/Icon";
import LangToggle from "@/components/LangToggle";
import ThemeToggle from "@/components/ThemeToggle";
import { Wordmark } from "@/components/site/SiteChrome";
import { ErrorState, Q } from "@/components/States";
import { accountOverview, createFactory, listIndustries, setToken } from "@/lib/api/client";
import type { IndustryCard } from "@/lib/api/types";
import { bi } from "@/lib/useIndustry";
import { useLang, tr } from "@/lib/i18n";

const SERVICE_LABEL: Record<string, [string, string]> = {
  planning: ["محرك الخطة الأسبوعية", "Weekly plan engine"], import: ["استيراد Excel / CSV", "Excel / CSV import"], assistant: ["المساعد (بناء المصنع من الكلام)", "Assistant (plant from conversation)"],
  scenarios: ["سيناريوهات what-if", "What-if scenarios"], scenario_library: ["مكتبة السيناريوهات (دفعات)", "Scenario library (batches)"], explanations: ["شرح النتائج بالذكاء الاصطناعي", "AI explanation of results"],
  api: ["وصول API", "API access"], integrations: ["موصّلات ERP / CRM", "ERP / CRM connectors"], audit: ["سجل التدقيق", "Audit trail"], sso: ["SSO", "SSO"],
};

export default function AccountHome() {
  const { lang } = useLang(); const r = useRouter(); const qc = useQueryClient();
  const ov = useQuery({ queryKey: ["account"], queryFn: accountOverview });
  const inds = useQuery({ queryKey: ["industries"], queryFn: listIndustries });
  const [pick, setPick] = useState<IndustryCard | null>(null); const [name, setName] = useState("");
  const create = useMutation({ mutationFn: () => createFactory(name.trim() || bi(lang, pick!.name), pick?.currency ?? "EGP", pick!.id), onSuccess: f => { qc.invalidateQueries({ queryKey: ["account"] }); r.push(`/f/${f.factory_id}`); } });
  const o = ov.data;
  return (
    <div className="min-h-screen">
      <header className="flex h-12 items-center gap-4 bg-navy px-5 text-white">
        <Link href="/app"><Wordmark dark size="sm" /></Link>
        <span className="text-[12px] text-white/50">|</span>
        <span className="text-[13px] text-white/80">{o?.organisation ?? "…"}</span>
        <span className="ms-auto flex items-center gap-3 text-[12.5px]">
          {o && <span className="rounded border border-white/25 px-2 py-0.5 text-white/85">{o.plan.name}</span>}
          <ThemeToggle className="!border-white/30 !bg-transparent !text-white/90" /><LangToggle dark />
          <button className="text-white/70 hover:text-white" onClick={() => { setToken(""); r.push("/"); }}>{tr(lang, "خروج", "Sign out")}</button>
        </span>
      </header>
      <main className="mx-auto max-w-7xl space-y-5 px-6 py-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><h1 className="text-[22px] font-bold">{tr(lang, "الرئيسية", "Home")}</h1><p className="text-[13.5px] text-ink2">{tr(lang, "خدمات حسابك، مصانعك، والموصّلات.", "Your account services, plants and connectors.")}</p></div>
          <Link href="/" className="text-[13px] text-ink2 hover:text-ink">{tr(lang, "الموقع العام", "Public site")}</Link>
        </div>
        {ov.isError && <ErrorState error={ov.error} onRetry={() => ov.refetch()} />}
        <div className="grid gap-4 lg:grid-cols-3">
          <Card title={tr(lang, "الخدمات المفعّلة", "Enabled services")} className="lg:col-span-2">
            {o ? <div className="grid gap-2 sm:grid-cols-2">{o.plan.services.map(s => <div key={s} className="flex items-center gap-2 rounded border border-line px-3 py-2 text-[13px]"><Icon name="check" size={14} className="text-accent" />{tr(lang, ...(SERVICE_LABEL[s] ?? [s, s]))}</div>)}</div> : "…"}
            {o && <p className="mt-3 text-[12px] text-ink3">{tr(lang, `الخطة: ${o.plan.name} · موصّلات متاحة: ${o.plan.connectors.join("، ")} · المحرك: ${o.engine.ortools_available ? "QUANTARA" : "تقريبي"} v${o.engine.model_version} · AI: ${o.ai.mode}`, `Plan: ${o.plan.name} · connectors available: ${o.plan.connectors.join(", ")} · engine: ${o.engine.ortools_available ? "QUANTARA" : "heuristic"} v${o.engine.model_version} · AI: ${o.ai.mode}`)}</p>}
          </Card>
          <Card title={tr(lang, "الاستخدام", "Usage")}>
            {o ? <dl className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded border border-line p-3"><dt className="num text-[24px] font-bold">{o.usage.plants}{o.plan.plants < 999 && <span className="text-[13px] font-normal text-ink3"> / {o.plan.plants}</span>}</dt><dd className="text-[12px] text-ink2">{tr(lang, "مصانع", "plants")}</dd></div>
              <div className="rounded border border-line p-3"><dt className="num text-[24px] font-bold">{o.usage.runs}</dt><dd className="text-[12px] text-ink2">{tr(lang, "تشغيلات", "runs")}</dd></div>
              <div className="rounded border border-line p-3"><dt className="num text-[24px] font-bold">{o.usage.connectors}</dt><dd className="text-[12px] text-ink2">{tr(lang, "موصّلات", "connectors")}</dd></div>
            </dl> : "…"}
          </Card>
        </div>
        <Card title={tr(lang, "المصانع (مساحات العمل)", "Plants (workspaces)")} actions={<span className="text-[12px] text-ink3">{o?.plants.length ?? 0}</span>}>
          <Q q={ov} empty={d => d.plants.length === 0}>{d => <table className="erp-table w-full text-[13px]"><thead><tr><th>{tr(lang, "المصنع", "Plant")}</th><th>{tr(lang, "الصناعة", "Industry")}</th><th>{tr(lang, "العملة", "Currency")}</th><th className="text-end">{tr(lang, "تشغيلات", "Runs")}</th><th className="text-end">{tr(lang, "موصّلات", "Connectors")}</th><th /></tr></thead>
            <tbody>{d.plants.map(p => <tr key={p.factory_id}><td className="font-semibold"><span className="inline-flex items-center gap-2"><Icon name={INDUSTRY_ICON[p.industry] ?? "factory"} className="text-ink3" />{p.name}</span></td><td className="text-ink2">{p.industry}</td><td>{p.currency}</td><td className="num text-end">{p.runs}</td><td className="num text-end">{p.connectors}</td><td className="text-end"><Link href={`/f/${p.factory_id}`} className="inline-flex items-center gap-1 font-semibold text-accent hover:underline">{tr(lang, "افتح", "Open")}<Icon name="arrow" size={12} /></Link></td></tr>)}</tbody></table>}</Q>
        </Card>
        <Card title={tr(lang, "فتح مساحة عمل جديدة", "Open a new workspace")}>
          <p className="mb-3 text-[13px] text-ink2">{tr(lang, "اختار الصناعة: مساحة العمل بتعرف مصطلحات البيزنس وقيوده وأهدافه وبتسأل بس عن اللي الصناعة دي محتاجاه.", "Pick the industry: the workspace knows the vocabulary, limits and objectives of that business and asks only for what it really needs.")}</p>
          <Q q={inds}>{cards => <div className="grid gap-3 md:grid-cols-3">{cards.map(c => { const on = pick?.id === c.id; return <button key={c.id} disabled={!c.available} onClick={() => { setPick(c); setName(""); }} className={`rounded border p-4 text-start transition-colors ${!c.available ? "cursor-not-allowed border-line bg-canvas text-ink3" : on ? "border-accent bg-accentSoft" : "border-line bg-white hover:border-ink3"}`}>
            <div className="flex items-center gap-2"><span className={`grid h-8 w-8 place-items-center rounded ${on ? "bg-accent text-white" : "bg-canvas text-ink2"}`}><Icon name={INDUSTRY_ICON[c.id] ?? "factory"} /></span><b className="text-[14px]">{bi(lang, c.name)}</b></div>
            <p className="mt-2 text-[12.5px] leading-5 text-ink2">{bi(lang, c.tagline)}</p></button>; })}</div>}</Q>
          {pick && <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
            <input autoFocus value={name} onChange={e => setName(e.target.value)} onKeyDown={e => e.key === "Enter" && !create.isPending && create.mutate()} placeholder={tr(lang, `اسم المصنع — مثلاً ${bi(lang, pick.name)} القاهرة`, `Plant name — e.g. ${bi(lang, pick.name)} Cairo`)} className="w-80 rounded border border-line px-3 py-1.5 text-[13.5px]" />
            <Btn disabled={create.isPending} onClick={() => create.mutate()}>{create.isPending ? "…" : tr(lang, "افتح مساحة العمل", "Open workspace")}<Icon name="arrow" /></Btn>
            <span className="text-[12px] text-ink3">{tr(lang, `العملة الافتراضية ${pick.currency} · الفترة: ${pick.planning_unit}`, `Default currency ${pick.currency} · period: ${pick.planning_unit}`)}</span>
            {create.isError && <div className="basis-full"><ErrorState error={create.error} /></div>}
          </div>}
        </Card>
        {o && o.connectors.length > 0 && <Card title={tr(lang, "الموصّلات", "Connectors")}>
          <table className="erp-table w-full text-[13px]"><thead><tr><th>{tr(lang, "الاسم", "Name")}</th><th>{tr(lang, "النوع", "Kind")}</th><th>{tr(lang, "الحالة", "Status")}</th><th /></tr></thead>
            <tbody>{o.connectors.map(c => <tr key={c.connection_id}><td className="font-semibold">{c.name}</td><td className="font-mono text-[12px]">{c.kind}</td><td><span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${c.status === "ok" ? "bg-accentSoft text-accent" : c.status === "error" ? "bg-red-50 text-red-700" : "bg-slate-100 text-ink2"}`}>{c.status}</span></td><td className="text-end"><Link href={`/f/${c.factory_id}/integrations`} className="text-accent hover:underline">{tr(lang, "إدارة", "Manage")}</Link></td></tr>)}</tbody></table>
        </Card>}
      </main>
    </div>
  );
}
