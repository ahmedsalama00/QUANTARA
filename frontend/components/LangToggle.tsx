"use client";
import { useLang } from "@/lib/i18n";
export default function LangToggle({ dark = false }: { dark?: boolean }) {
  const { lang, setLang } = useLang();
  const base = dark ? "border-white/30 text-white/90 hover:bg-white/10" : "border-line text-ink2 hover:bg-canvas";
  return <button className={`rounded border px-2.5 py-1 text-[12px] font-semibold ${base}`} onClick={() => setLang(lang === "ar" ? "en" : "ar")}>{lang === "ar" ? "EN" : "عربي"}</button>;
}
