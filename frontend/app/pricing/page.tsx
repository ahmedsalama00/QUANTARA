"use client";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import Icon from "@/components/Icon";
import { PLANS, PRICE_ANCHOR } from "@/lib/site";
import { bi } from "@/lib/useIndustry";
import { useLang, tr } from "@/lib/i18n";

const ROWS: { label: [string, string]; v: [string, string, string] }[] = [
  { label: ["المصانع / المستخدمون", "Plants / users"], v: ["1 / 1", "1 / 5", "∞ / ∞"] },
  { label: ["نماذج القرار", "Decision models"], v: ["4 core", "32", "32"] },
  { label: ["مساحات العمل الصناعية", "Industry workspaces"], v: ["1", "all", "all + custom"] },
  { label: ["استيراد Excel / CSV", "Excel / CSV import"], v: ["yes", "yes", "yes"] },
  { label: ["المساعد: بناء المصنع من الكلام", "Assistant: build plant from conversation"], v: ["yes", "yes", "yes"] },
  { label: ["شرح النتائج بالذكاء الاصطناعي (عربي/إنجليزي)", "AI explanation of results (AR/EN)"], v: ["yes", "yes", "yes"] },
  { label: ["مكتبة السيناريوهات (دفعات)", "Scenario library (batch what-ifs)"], v: ["manual what-if only", "yes", "yes"] },
  { label: ["API وارد + فولدر تصدير", "Inbound API + drop folder"], v: ["—", "yes", "yes"] },
  { label: ["موصّل OData / REST عام", "Generic OData / REST connector"], v: ["—", "yes", "yes"] },
  { label: ["Odoo · SAP B1 · Dynamics 365 + إرجاع الخطة", "Odoo · SAP B1 · Dynamics 365 + plan write-back"], v: ["—", "—", "yes"] },
  { label: ["سجل تدقيق، صلاحيات، SSO", "Audit trail, roles, SSO"], v: ["—", "audit", "yes"] },
  { label: ["النشر", "Deployment"], v: ["cloud", "cloud", "cloud / on-premise / hybrid"] },
  { label: ["وقت التشغيل", "Time to go live"], v: ["same day", "same day", "1 week with ERP connectors"] },
  { label: ["الدعم", "Support"], v: ["email", "chat", "SLA, quarterly model review"] },
];

export default function Pricing() {
  const { lang } = useLang();
  return (
    <div className="min-h-screen bg-white">
      <SiteHeader />
      <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-14">
        <h1 className="text-[32px] font-bold tracking-tight">{tr(lang, "الأسعار", "Pricing")}</h1>
        <p className="mt-2 max-w-2xl text-ink2">{tr(lang, "خطة لكل مرحلة: شركة ناشئة بخط واحد، مصنع نامي عنده مخطط، أو مجموعة متعددة المصانع محتاجة ربط ERP وon-premise.", "A plan for every stage: a startup with one line, a growing plant with a planner, or a multi-plant group that needs ERP integration and on-premise deployment.")}</p>
        <div className="mt-10 grid gap-4 md:grid-cols-3">{PLANS.map(p => <div key={p.id} className={`lift rounded border bg-white p-5 ${p.highlight ? "border-accent" : "border-line"}`}>
          <h2 className="text-[17px] font-bold">{p.name}</h2><div className="num mt-2 text-[30px] font-bold">{bi(lang, p.price)}</div><div className="text-[12.5px] text-ink3">{bi(lang, p.unit)}</div>
          <p className="mt-2 text-[13px] text-ink2">{bi(lang, p.for)}</p>
          <Link href={p.id === "enterprise" ? "mailto:hello@quantara.example" : "/login?next=/app"} className={`mt-5 block rounded px-4 py-2 text-center text-[13.5px] font-semibold ${p.highlight ? "bg-accent text-white hover:bg-cyanDark" : "border border-line hover:bg-canvas"}`}>{bi(lang, p.cta)}</Link>
        </div>)}</div>
        <div className="mt-12 overflow-x-auto rounded border border-line">
          <table className="erp-table w-full text-[13px]"><thead><tr><th>{tr(lang, "الميزة", "Feature")}</th>{PLANS.map(p => <th key={p.id}>{p.name}</th>)}</tr></thead>
            <tbody>{ROWS.map(r => <tr key={r.label[1]}><td className="font-medium">{tr(lang, r.label[0], r.label[1])}</td>{r.v.map((v, i) => <td key={i} className="text-ink2">{v === "yes" ? <Icon name="check" className="text-accent" /> : v}</td>)}</tr>)}</tbody></table>
        </div>
        <div className="mt-10 grid gap-6 md:grid-cols-3 text-[13.5px] leading-6 text-ink2">
          <div><b className="text-ink">{tr(lang, "بدون رسوم تنفيذ", "No implementation fee")}</b><p>{bi(lang, PRICE_ANCHOR)}</p></div>
          <div><b className="text-ink">{tr(lang, "رخصة On-premise", "On-premise licence")}</b><p>{tr(lang, "رخصة سنوية + 20% صيانة وتحديثات. نفس النسخة السحابية.", "Annual licence + 20% maintenance and updates. Same images as the cloud version.")}</p></div>
          <div><b className="text-ink">{tr(lang, "التشخيص المجاني", "Free diagnosis")}</b><p>{tr(lang, "ارفع ملف الإكسل بتاعك واستلم خطة واحدة محلولة بالكامل مع شرحها — من غير بطاقة ائتمان.", "Upload your spreadsheet and receive one fully solved plan with its explanation — no credit card.")}</p></div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
