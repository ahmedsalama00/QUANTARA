import type { Config } from "tailwindcss";
// Design tokens. Every colour is a CSS variable (see app/globals.css) so light and dark mode are one class flip on
// <html>. Legacy names (navy/cyan/slate/white/red/orange/green) are mapped onto the same variables so every existing
// screen re-themes without edits. Corners stay small (ERP convention); motion is subtle.
const v = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;
export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        white: v("surface"), black: v("strong"),
        canvas: v("canvas"), canvas2: v("canvas2"), line: v("line"), ink: v("ink"), ink2: v("ink2"), ink3: v("ink3"),
        accent: v("accent"), accentSoft: v("accent-soft"), amber: v("warn"), amberSoft: v("warn-soft"),
        navy: v("strong"), navy2: v("strong2"), cyan: v("accent-2"), cyanDark: v("accent-deep"),
        slate: { 50: v("canvas"), 100: v("canvas2"), 200: v("line"), 300: v("line"), 400: v("ink3"), 500: v("ink3"), 600: v("ink2"), 700: v("ink2"), 800: v("ink"), 900: v("ink") },
        gray: { 200: v("line"), 800: v("ink") },
        red: { 50: v("bad-soft"), 100: v("bad-soft"), 300: v("bad"), 500: v("bad"), 600: v("bad"), 700: v("bad"), 800: v("bad") },
        orange: { 50: v("warn-soft"), 100: v("warn-soft"), 300: v("warn"), 400: v("warn"), 500: v("warn"), 600: v("warn"), 700: v("warn"), 800: v("warn") },
        green: { 50: v("good-soft"), 100: v("good-soft"), 600: v("good"), 700: v("good"), 800: v("good") },
      },
      fontFamily: { sans: ["\"Segoe UI\"", "\"Helvetica Neue\"", "Arial", "\"Noto Sans Arabic\"", "Tahoma", "sans-serif"] },
      borderRadius: { DEFAULT: "4px", lg: "6px", xl: "8px", "2xl": "10px", full: "9999px" },
      boxShadow: { sm: "0 1px 2px rgb(var(--shadow) / 0.06)", panel: "0 1px 0 rgb(var(--shadow) / 0.05)", lift: "0 10px 30px -12px rgb(var(--shadow) / 0.25)" },
      keyframes: {
        rise: { from: { opacity: "0", transform: "translateY(6px)" }, to: { opacity: "1", transform: "none" } },
        fadeIn: { from: { opacity: "0" }, to: { opacity: "1" } },
        drift: { "0%": { transform: "translate3d(0,0,0)" }, "100%": { transform: "translate3d(0,-14px,0)" } },
        grow: { from: { transform: "scaleX(0)" }, to: { transform: "scaleX(1)" } },
      },
      animation: { rise: "rise 0.35s cubic-bezier(.2,.7,.2,1) both", fadeIn: "fadeIn 0.3s ease-out both", drift: "drift 7s ease-in-out infinite alternate", grow: "grow 0.9s cubic-bezier(.2,.7,.2,1) both" },
    },
  },
  plugins: [],
} satisfies Config;
