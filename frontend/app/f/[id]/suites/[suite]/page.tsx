"use client";
// One suite workspace: objectives, starting points, the models of this suite (runnable right here), and its scenario families.
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import Card from "@/components/Card";
import Icon from "@/components/Icon";
import ModelRunner from "@/components/ModelRunner";
import { engineCatalog } from "@/lib/api/client";
import { SUITES, suiteById } from "@/lib/suites";
import { bi } from "@/lib/useIndustry";
import { useLang, tr } from "@/lib/i18n";

export default function SuiteWorkspace() {
  const { id, suite } = useParams<{ id: string; suite: string }>(); const { lang } = useLang();
  const s = suiteById(suite);
  const cat = useQuery({ queryKey: ["engine-catalog"], queryFn: engineCatalog });
  const [sel, setSel] = useState<string>(s?.models.find(m => m.id !== "production")?.id ?? "lot_sizing");
  if (!s) return <p className="text-ink2">{tr(lang, "مساحة العمل غير موجودة.", "Workspace not found.")}</p>;
  const model = cat.data?.find(m => m.id === sel);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-md bg-accentSoft text-accent"><Icon name={s.icon} size={22} /></span>
          <div><h1 className="text-[20px] font-semibold text-ink">{bi(lang, s.name)}</h1><p className="text-[13.5px] text-ink2">{bi(lang, s.tagline)}</p></div></div>
        <nav className="flex flex-wrap gap-1 text-[12.5px]">{SUITES.map(x => <Link key={x.id} href={`/f/${id}/suites/${x.id}`} className={`rounded-md px-2.5 py-1 ${x.id === s.id ? "bg-ink text-white" : "border border-line text-ink2 hover:bg-canvas"}`}>{bi(lang, x.name)}</Link>)}</nav>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title={tr(lang, "الأهداف", "Objectives")}><ul className="space-y-1.5 text-[13px] text-ink">{s.objectives.map((o, i) => <li key={i} className="flex gap-2"><Icon name="target" size={14} className="mt-1 shrink-0 text-accent" />{bi(lang, o)}</li>)}</ul></Card>
        <Card title={tr(lang, "ابدأ من هنا", "Start here")}>
          <div className="space-y-1.5">{s.start.map(st => <Link key={st.href} href={`/f/${id}${st.href}`} className="flex items-center gap-2 rounded-md border border-line px-3 py-2 text-[13px] text-ink hover:border-accent hover:bg-accentSoft/40"><Icon name={st.icon} size={15} className="text-accent" />{bi(lang, st.label)}</Link>)}
            {s.core && <Link href={`/f/${id}/review`} className="flex items-center gap-2 rounded-md border border-line px-3 py-2 text-[13px] text-ink hover:border-accent hover:bg-accentSoft/40"><Icon name="check" size={15} className="text-accent" />{tr(lang, "راجع وأكّد ثم حلّ", "Review, confirm, solve")}</Link>}</div>
        </Card>
        <Card title={tr(lang, "سيناريوهات هذه المساحة", "Scenarios of this workspace")}><ul className="space-y-1.5 text-[13px] text-ink2">{s.scenarios.map((o, i) => <li key={i} className="flex gap-2"><Icon name="flask" size={14} className="mt-1 shrink-0 text-accent" />{bi(lang, o)}</li>)}</ul>
          {s.core && <Link href={`/f/${id}/scenarios/instant`} className="mt-3 inline-flex items-center gap-1 text-[13px] font-semibold text-accent">{tr(lang, "شغّلها كلها دفعة واحدة", "Run them all at once")}<Icon name="arrow" size={14} className="rtl:-scale-x-100" /></Link>}</Card>
      </div>
      <div id="models" className="grid gap-4 lg:grid-cols-[290px_1fr]">
        <Card title={tr(lang, "نماذج هذه المساحة", "Models of this workspace")}>
          <div className="space-y-1">{s.models.map(m => m.id === "production"
            ? <Link key={m.id} href={`/f/${id}/guided`} className="block rounded-md border border-dashed border-line px-2.5 py-2 text-start hover:bg-canvas"><div className="text-[13px] font-semibold text-ink">{bi(lang, m.name)}</div><div className="text-[12px] text-ink3">{bi(lang, m.question)} →</div></Link>
            : <button key={m.id} onClick={() => setSel(m.id)} className={`block w-full rounded-md px-2.5 py-2 text-start ${sel === m.id ? "bg-accentSoft" : "hover:bg-canvas"}`}><div className={`text-[13px] font-semibold ${sel === m.id ? "text-accent" : "text-ink"}`}>{bi(lang, m.name)}</div><div className="text-[12px] text-ink3">{bi(lang, m.question)}</div></button>)}</div>
        </Card>
        <ModelRunner modelId={sel} model={model} />
      </div>
    </div>
  );
}
