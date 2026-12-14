"use client";
// Suite workspaces of this plant: one card per suite, each a full workspace with its own objectives, models and scenarios.
import Link from "next/link";
import { useParams } from "next/navigation";
import Icon from "@/components/Icon";
import { SUITES } from "@/lib/suites";
import { bi } from "@/lib/useIndustry";
import { useLang, tr } from "@/lib/i18n";

export default function SuitesHome() {
  const { id } = useParams<{ id: string }>(); const { lang } = useLang();
  return (
    <div className="space-y-5">
      <div><h1 className="text-[20px] font-semibold text-ink">{tr(lang, "مساحات العمل", "Workspaces")}</h1>
        <p className="text-[13.5px] text-ink2">{tr(lang, "نفس المصنع، خمس زوايا قرار. كل مساحة عمل لها أهدافها ونماذجها وسيناريوهاتها.", "One plant, five decision angles. Each workspace has its own objectives, models and scenarios.")}</p></div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {SUITES.map(s => <Link key={s.id} href={`/f/${id}/suites/${s.id}`} className="group flex flex-col rounded-lg border border-line bg-white p-5 transition hover:border-accent hover:shadow-sm">
          <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-md bg-accentSoft text-accent"><Icon name={s.icon} size={20} /></span>
            <div><div className="text-[15.5px] font-semibold text-ink">{bi(lang, s.name)}</div><div className="text-[12.5px] text-ink3">{s.models.length} {tr(lang, "نماذج", "models")} · {s.objectives.length} {tr(lang, "أهداف", "objectives")}</div></div></div>
          <p className="mt-3 text-[13px] leading-6 text-ink2">{bi(lang, s.tagline)}</p>
          <ul className="mt-3 space-y-1 text-[12.5px] text-ink2">{s.objectives.slice(0, 3).map((o, i) => <li key={i} className="flex gap-2"><Icon name="check" size={14} className="mt-1 shrink-0 text-accent" />{bi(lang, o)}</li>)}</ul>
          <span className="mt-auto flex items-center gap-1 pt-4 text-[13px] font-semibold text-accent">{tr(lang, "افتح مساحة العمل", "Open workspace")}<Icon name="arrow" size={14} className="rtl:-scale-x-100" /></span>
        </Link>)}
      </div>
    </div>
  );
}
