"use client";
import { createContext, useContext, useEffect, useState, ReactNode } from "react";
export type Lang = "ar" | "en";
const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: "ar", setLang: () => {} });
export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("ar");
  useEffect(() => { const saved = typeof window !== "undefined" ? localStorage.getItem("quantara_lang") : null; if (saved === "en" || saved === "ar") setLangState(saved); }, []);
  const setLang = (l: Lang) => { setLangState(l); if (typeof window !== "undefined") localStorage.setItem("quantara_lang", l); };
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.title = "QUANTARA";
  }, [lang]);
  return <Ctx.Provider value={{ lang, setLang }}>{children}</Ctx.Provider>;
}
export const useLang = () => useContext(Ctx);
export const tr = (lang: Lang, ar: string, en: string) => (lang === "ar" ? ar : en);
