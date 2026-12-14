"use client";
// Public-site header / footer. Left-aligned, dense, no decorative gradients (see artifacts-builder skill: avoid "AI slop").
import Link from "next/link";
import LangToggle from "@/components/LangToggle";
import ThemeToggle from "@/components/ThemeToggle";
import Icon from "@/components/Icon";
import { useState } from "react";
import { BRAND } from "@/lib/site";
import { useLang, tr } from "@/lib/i18n";

export function Wordmark({ dark = false, size = "md" }: { dark?: boolean; size?: "sm" | "md" | "lg" }) {
  const s = { sm: "text-[14px]", md: "text-[17px]", lg: "text-[22px]" }[size];
  return <span className={`inline-flex items-center gap-2 font-bold tracking-[0.18em] ${s} ${dark ? "text-white" : "text-ink"}`}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src="/logo-mark.svg" alt="" className="h-[1.45em] w-[1.45em] rounded-[4px]" />{BRAND}</span>;
}

export function SiteHeader() {
  const { lang } = useLang(); const [open, setOpen] = useState(false);
  const nav = [["#suites", "الحزم", "Suites"], ["#how", "إزاي بيشتغل", "How it works"], ["#integrations", "التكامل", "Integrations"], ["/pricing", "الأسعار", "Pricing"], ["#security", "الأمان", "Security"]];
  const href = (h: string) => (h.startsWith("#") ? `/${h}` : h);
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white/90 backdrop-blur supports-[backdrop-filter]:bg-white/75">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-4 sm:px-6">
        <Link href="/" aria-label="QUANTARA"><Wordmark /></Link>
        <nav className="hidden items-center gap-6 text-[13.5px] text-ink2 lg:flex">{nav.map(([h, a, e]) => <Link key={h} href={href(h)} className="underline-grow hover:text-ink">{tr(lang, a, e)}</Link>)}</nav>
        <div className="ms-auto flex items-center gap-2 sm:gap-3">
          <ThemeToggle />
          <LangToggle />
          <Link href="/login" className="hidden text-[13.5px] font-semibold text-ink2 hover:text-ink sm:inline">{tr(lang, "تسجيل الدخول", "Sign in")}</Link>
          <Link href="/login?next=/app" className="hidden rounded bg-accent px-3.5 py-1.5 text-[13.5px] font-semibold text-white transition-colors hover:bg-cyanDark sm:inline-block">{tr(lang, "ابدأ التشخيص المجاني", "Start free diagnosis")}</Link>
          <button type="button" aria-label="menu" aria-expanded={open} onClick={() => setOpen(o => !o)} className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-line text-ink2 lg:hidden"><Icon name={open ? "x" : "menu"} size={16} /></button>
        </div>
      </div>
      {open && <div className="border-t border-line bg-white lg:hidden animate-rise">
        <nav className="mx-auto grid max-w-7xl gap-1 px-4 py-3 text-[14px] sm:px-6">
          {nav.map(([h, a, e]) => <Link key={h} href={href(h)} onClick={() => setOpen(false)} className="rounded-md px-3 py-2 text-ink hover:bg-canvas">{tr(lang, a, e)}</Link>)}
          <div className="mt-2 flex flex-col gap-2 border-t border-line pt-3 sm:flex-row">
            <Link href="/login" onClick={() => setOpen(false)} className="rounded border border-line px-4 py-2 text-center font-semibold text-ink">{tr(lang, "تسجيل الدخول", "Sign in")}</Link>
            <Link href="/login?next=/app" onClick={() => setOpen(false)} className="rounded bg-accent px-4 py-2 text-center font-semibold text-white">{tr(lang, "ابدأ التشخيص المجاني", "Start free diagnosis")}</Link>
          </div>
        </nav>
      </div>}
    </header>
  );
}

export function SiteFooter() {
  const { lang } = useLang();
  return (
    <footer className="border-t border-line bg-white">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 text-[13px] text-ink2 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
        <div><Wordmark size="sm" /><p className="mt-3 max-w-xs leading-5">{tr(lang, "منصة ذكاء قرار للعمليات الصناعية واللوجستية. بحوث عمليات حقيقية، مش تخمين.", "Decision-intelligence platform for industrial and logistics operations. Real operations research, not guesswork.")}</p></div>
        <div><div className="mb-2 font-semibold text-ink">{tr(lang, "المنتج", "Product")}</div><ul className="space-y-1"><li><Link href="/#suites">{tr(lang, "الحزم", "Suites")}</Link></li><li><Link href="/pricing">{tr(lang, "الأسعار", "Pricing")}</Link></li><li><Link href="/#integrations">{tr(lang, "التكامل", "Integrations")}</Link></li><li><Link href="/#security">{tr(lang, "الأمان والنشر", "Security & deployment")}</Link></li></ul></div>
        <div><div className="mb-2 font-semibold text-ink">{tr(lang, "الشركة", "Company")}</div><ul className="space-y-1"><li>{tr(lang, "القاهرة، مصر", "Cairo, Egypt")}</li><li>hello@quantara.example</li></ul></div>
        <div><div className="mb-2 font-semibold text-ink">{tr(lang, "لماذا نحن", "Why us")}</div><ul className="space-y-1"><li>{tr(lang, "خطة مثبتة الأمثلية، مش تقديرية", "A proven-optimal plan, not an estimate")}</li><li>{tr(lang, "تشغيل من أول يوم على ملفاتك", "Live from day one on your own files")}</li><li>{tr(lang, "عربي وإنجليزي، سحابة أو داخل شركتك", "Arabic and English, cloud or on-premise")}</li></ul></div>
      </div>
      <div className="border-t border-line px-6 py-3 text-center text-[12px] text-ink3">© {new Date().getFullYear()} {BRAND}. {tr(lang, "كل الأرقام في الصفحة دي من تشغيلات فعلية على بيانات اصطناعية موثقة.", "All figures on this page come from actual runs on documented synthetic data.")}</div>
    </footer>
  );
}
