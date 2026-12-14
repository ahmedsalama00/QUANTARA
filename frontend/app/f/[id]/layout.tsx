"use client";
// Plant shell (v2.2). One persistent sidebar with every page, grouped — nothing hides behind a module tab.
// Light top bar: logo, plant switcher, language, sign out. Breadcrumb above the work area. Pages are unchanged.
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import Icon, { INDUSTRY_ICON, type IconName } from "@/components/Icon";
import LangToggle from "@/components/LangToggle";
import ThemeToggle from "@/components/ThemeToggle";
import { Wordmark } from "@/components/site/SiteChrome";
import { TourProvider, useTour } from "@/components/Tour";
import { getFactory, listFactories, setToken } from "@/lib/api/client";
import { SUITES } from "@/lib/suites";
import { useLang, tr } from "@/lib/i18n";

type Page = { href: string; ar: string; en: string; icon: IconName; match?: string };
type Group = { id: string; ar: string; en: string; pages: Page[] };

const GROUPS: Group[] = [
  { id: "home", ar: "", en: "", pages: [{ href: "", ar: "لوحة المصنع", en: "Plant dashboard", icon: "compass" }] },
  { id: "plan", ar: "التخطيط", en: "Planning", pages: [
    { href: "/assistant", ar: "المساعد الذكي", en: "AI assistant", icon: "target" },
    { href: "/guided", ar: "الإعداد الموجّه", en: "Guided setup", icon: "compass" },
    { href: "/review", ar: "المراجعة والتأكيد", en: "Review & confirm", icon: "check" },
    { href: "/runs", ar: "التشغيلات والنتائج", en: "Runs & results", icon: "doc", match: "/runs" }] },
  { id: "suites", ar: "مساحات العمل", en: "Workspaces", pages: [
    { href: "/suites", ar: "كل المساحات", en: "All workspaces", icon: "grid", match: "/suites$" },
    ...SUITES.map(s => ({ href: `/suites/${s.id}`, ar: s.name.ar, en: s.name.en, icon: s.icon, match: `/suites/${s.id}` }))] },
  { id: "data", ar: "البيانات", en: "Data", pages: [
    { href: "/data/products", ar: "جداول المصنع", en: "Plant tables", icon: "factory", match: "/data/(?!discover)" },
    { href: "/import", ar: "استيراد ملف", en: "Import a file", icon: "download" },
    { href: "/data/discover", ar: "اكتشاف البيانات", en: "Data discovery", icon: "upload", match: "/data/discover" },
    { href: "/integrations", ar: "التكامل مع الأنظمة", en: "Integrations", icon: "plug" }] },
  { id: "scen", ar: "السيناريوهات", en: "Scenarios", pages: [
    { href: "/scenarios/library", ar: "مكتبة السيناريوهات", en: "Scenario library", icon: "bulb" },
    { href: "/scenarios/instant", ar: "What-if فوري", en: "Instant what-if", icon: "flask" },
    { href: "/scenarios", ar: "المقارنة اليدوية", en: "Manual compare", icon: "target", match: "/scenarios$" },
    { href: "/models", ar: "نماذج القرار", en: "Decision models", icon: "wrench", match: "/models" }] },
  { id: "admin", ar: "الإعدادات", en: "Settings", pages: [{ href: "/admin", ar: "الإعدادات والذكاء الاصطناعي", en: "Settings & AI", icon: "info" }] },
];
const ALL = GROUPS.flatMap(g => g.pages.map(p => ({ ...p, group: g })));

function current(rel: string) {
  if (rel === "" || rel === "/") return ALL[0];
  const hits = ALL.filter(p => p.href && (p.match ? new RegExp("^" + p.match).test(rel) : rel === p.href || rel.startsWith(p.href + "/")));
  return hits.sort((a, b) => b.href.length - a.href.length)[0] ?? ALL[0];
}

function TourButton() {
  const { open } = useTour(); const { lang } = useLang();
  return <button onClick={open} className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-[13.5px] text-ink2 hover:bg-canvas hover:text-ink"><Icon name="compass" />{tr(lang, "جولة تعريفية", "Take the tour")}</button>;
}

export default function Shell({ children }: { children: ReactNode }) {
  const { id } = useParams<{ id: string }>(); const path = usePathname(); const { lang } = useLang(); const r = useRouter();
  const f = useQuery({ queryKey: ["factory", id], queryFn: () => getFactory(id) });
  const all = useQuery({ queryKey: ["factories"], queryFn: listFactories });
  const [open, setOpen] = useState(false);
  const base = `/f/${id}`; const rel = path.slice(base.length);
  const cur = current(rel); const industry = f.data?.industry ?? "custom";
  const Sidebar = (
    <nav className="flex h-full flex-col">
      <div className="border-b border-line px-4 py-3">
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-ink3"><Icon name={INDUSTRY_ICON[industry] ?? "factory"} size={13} />{tr(lang, "المصنع", "Plant")}</div>
        <select value={id} onChange={e => r.push(`/f/${e.target.value}`)} className="mt-1 w-full rounded-md border border-line bg-white px-2 py-1.5 text-[13px] font-semibold text-ink">
          {(all.data ?? (f.data ? [f.data] : [])).map(x => <option key={x.factory_id} value={x.factory_id}>{x.name}</option>)}
        </select>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto p-3">
        {GROUPS.map(g => <div key={g.id}>
          {g.ar && <div className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wide text-ink3">{tr(lang, g.ar, g.en)}</div>}
          <div className="space-y-0.5">{g.pages.map(p => {
            const on = p === cur;
            return <Link key={p.href} href={base + p.href} onClick={() => setOpen(false)} className={`flex items-center gap-2.5 rounded-md px-3 py-[7px] text-[13.5px] transition ${on ? "bg-accentSoft font-semibold text-accent" : "text-ink2 hover:bg-canvas hover:text-ink"}`}><Icon name={p.icon} size={16} className={on ? "text-accent" : "text-ink3"} />{tr(lang, p.ar, p.en)}</Link>;
          })}</div>
        </div>)}
      </div>
      <div className="border-t border-line p-2"><TourButton /><Link href="/app" className="flex items-center gap-2.5 rounded-md px-3 py-2 text-[13.5px] text-ink2 hover:bg-canvas hover:text-ink"><Icon name="arrowBack" className="rtl:-scale-x-100" />{tr(lang, "كل المصانع", "All plants")}</Link></div>
    </nav>
  );
  return (
    <TourProvider factoryId={id}>
      <div className="flex min-h-screen flex-col bg-canvas">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-white px-4">
          <button className="rounded-md p-1.5 text-ink2 hover:bg-canvas lg:hidden" onClick={() => setOpen(o => !o)} aria-label="menu"><Icon name="grid" size={18} /></button>
          <Link href="/app" className="shrink-0"><Wordmark size="md" /></Link>
          <span className="hidden truncate text-[13px] text-ink3 md:inline">· {f.data?.name ?? "…"}</span>
          <span className="ms-auto flex shrink-0 items-center gap-3">
            <ThemeToggle /><LangToggle />
            <button className="rounded-md border border-line px-2.5 py-1 text-[12.5px] text-ink2 hover:bg-canvas" onClick={() => { setToken(""); r.push("/"); }}>{tr(lang, "تسجيل الخروج", "Sign out")}</button>
          </span>
        </header>
        <div className="flex flex-1">
          <aside className={`${open ? "block" : "hidden"} fixed inset-y-14 start-0 z-30 w-64 border-e border-line bg-white lg:static lg:block lg:w-60 lg:shrink-0`}>{Sidebar}</aside>
          <main className="min-w-0 flex-1">
            <div className="flex h-10 items-center gap-1.5 border-b border-line bg-white px-5 text-[12.5px] text-ink2">
              <Link href="/app" className="hover:text-ink">{tr(lang, "المصانع", "Plants")}</Link><Icon name="chevronRight" size={12} className="text-ink3 rtl:-scale-x-100" />
              <Link href={base} className="hover:text-ink">{f.data?.name ?? "…"}</Link><Icon name="chevronRight" size={12} className="text-ink3 rtl:-scale-x-100" />
              {cur.group.ar && <><span>{tr(lang, cur.group.ar, cur.group.en)}</span><Icon name="chevronRight" size={12} className="text-ink3 rtl:-scale-x-100" /></>}
              <span className="font-semibold text-ink">{tr(lang, cur.ar, cur.en)}</span>
            </div>
            <div className="mx-auto max-w-[1240px] space-y-4 p-5 lg:p-6">{children}</div>
          </main>
        </div>
      </div>
    </TourProvider>
  );
}
