"use client";
// Light / dark theme. The choice is persisted; the first paint is handled by the inline script in app/layout.tsx so
// there is no flash. Every colour in tailwind.config.ts is a CSS variable defined in globals.css, so flipping the
// `dark` class on <html> re-themes the public site and the application together.
import { createContext, useContext, useEffect, useState, ReactNode } from "react";

export type Theme = "light" | "dark";
const KEY = "quantara_theme";
const Ctx = createContext<{ theme: Theme; setTheme: (t: Theme) => void; toggle: () => void }>({ theme: "light", setTheme: () => {}, toggle: () => {} });

function apply(t: Theme) {
  const root = document.documentElement;
  root.classList.toggle("dark", t === "dark");
  root.style.colorScheme = t;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("light");
  useEffect(() => {
    const saved = localStorage.getItem(KEY);
    const initial: Theme = saved === "dark" || saved === "light" ? saved : (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    setThemeState(initial); apply(initial);
  }, []);
  const setTheme = (t: Theme) => { setThemeState(t); apply(t); localStorage.setItem(KEY, t); };
  return <Ctx.Provider value={{ theme, setTheme, toggle: () => setTheme(theme === "dark" ? "light" : "dark") }}>{children}</Ctx.Provider>;
}
export const useTheme = () => useContext(Ctx);

// Runs before hydration: picks the saved theme (or the OS preference) so the first frame is already correct.
export const THEME_BOOT_SCRIPT = `(function(){try{var s=localStorage.getItem("${KEY}");var d=s?s==="dark":matchMedia("(prefers-color-scheme: dark)").matches;if(d){document.documentElement.classList.add("dark")}document.documentElement.style.colorScheme=d?"dark":"light"}catch(e){}})();`;
