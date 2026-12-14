"use client";
import Icon from "@/components/Icon";
import { useLang, tr } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";

export default function ThemeToggle({ className = "" }: { className?: string }) {
  const { theme, toggle } = useTheme(); const { lang } = useLang();
  const dark = theme === "dark";
  return <button type="button" onClick={toggle} aria-label={dark ? tr(lang, "الوضع الفاتح", "Light mode") : tr(lang, "الوضع الداكن", "Dark mode")} title={dark ? tr(lang, "الوضع الفاتح", "Light mode") : tr(lang, "الوضع الداكن", "Dark mode")}
    className={`relative inline-flex h-8 w-8 items-center justify-center rounded-md border border-line bg-white text-ink2 transition-colors hover:border-accent hover:text-accent ${className}`}>
    <span className={`absolute transition-all duration-300 ${dark ? "rotate-90 scale-0 opacity-0" : "rotate-0 scale-100 opacity-100"}`}><Icon name="sun" size={15} /></span>
    <span className={`absolute transition-all duration-300 ${dark ? "rotate-0 scale-100 opacity-100" : "-rotate-90 scale-0 opacity-0"}`}><Icon name="moon" size={15} /></span>
  </button>;
}
