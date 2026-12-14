// Small 16px line-icon set (SVG, currentColor). Replaces every emoji / text symbol in the UI.
import type { ReactNode } from "react";

export type IconName = "arrow" | "arrowBack" | "download" | "check" | "x" | "plus" | "info" | "chevronDown" | "chevronRight" | "compass" | "alert" | "bulb" | "question" | "target" | "flask" | "steel" | "wrench" | "factory" | "wave" | "dot" | "dotOutline" | "doc" | "plug" | "upload" | "grid" | "profit" | "truck" | "cart" | "box" | "map" | "menu" | "sun" | "moon";

const PATHS: Record<IconName, ReactNode> = {
  grid: <><rect x="2.5" y="2.5" width="4.5" height="4.5" rx="0.8" /><rect x="9" y="2.5" width="4.5" height="4.5" rx="0.8" /><rect x="2.5" y="9" width="4.5" height="4.5" rx="0.8" /><rect x="9" y="9" width="4.5" height="4.5" rx="0.8" /></>,
  profit: <path d="M2 12l3.5-4 3 2.5L13 4M9.5 4H13v3.5" />,
  truck: <><path d="M1.5 4.5h8v6h-8zM9.5 7h3l2 2v1.5h-5z" /><circle cx="4" cy="12" r="1.3" /><circle cx="12" cy="12" r="1.3" /></>,
  cart: <><path d="M1.5 2.5h2l1.5 7h7l1.5-5H4.2" /><circle cx="6" cy="12.5" r="1" /><circle cx="11" cy="12.5" r="1" /></>,
  box: <><path d="M2 5l6-3 6 3v6l-6 3-6-3z" /><path d="M2 5l6 3 6-3M8 8v6" /></>,
  map: <><path d="M1.5 4l4-1.5 5 1.5 4-1.5v9.5l-4 1.5-5-1.5-4 1.5z" /><path d="M5.5 2.5v9.5M10.5 4v9.5" /></>,
  menu: <path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11" />,
  sun: <><circle cx="8" cy="8" r="3" /><path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1" /></>,
  moon: <path d="M13 9.5A5.5 5.5 0 016.5 3a5.5 5.5 0 100 10 5.5 5.5 0 006.5-3.5z" />,
  arrow: <path d="M3 8h10M9 4l4 4-4 4" />,
  arrowBack: <path d="M13 8H3M7 4L3 8l4 4" />,
  download: <path d="M8 2v8M5 7l3 3 3-3M3 13h10" />,
  check: <path d="M3 8.5l3 3 7-7" />,
  x: <path d="M4 4l8 8M12 4l-8 8" />,
  plus: <path d="M8 3v10M3 8h10" />,
  info: <><circle cx="8" cy="8" r="6.25" /><path d="M8 7v4M8 5.2v.1" /></>,
  chevronDown: <path d="M4 6l4 4 4-4" />,
  chevronRight: <path d="M6 4l4 4-4 4" />,
  compass: <><circle cx="8" cy="8" r="6.25" /><path d="M10.5 5.5l-1.6 3.4-3.4 1.6 1.6-3.4z" /></>,
  alert: <><path d="M8 2.5l6 11H2z" /><path d="M8 6.5v3M8 11.5v.1" /></>,
  bulb: <><path d="M5.5 10.5a4 4 0 115 0V12h-5z" /><path d="M6.5 14h3" /></>,
  question: <><circle cx="8" cy="8" r="6.25" /><path d="M6.2 6.3a1.9 1.9 0 113.1 1.5c-.8.6-1.3 1-1.3 1.9M8 11.8v.1" /></>,
  target: <><circle cx="8" cy="8" r="6.25" /><circle cx="8" cy="8" r="3.25" /><circle cx="8" cy="8" r="0.6" /></>,
  flask: <><path d="M6 2.5h4M7 2.5v4L3.5 12a1 1 0 00.9 1.5h7.2a1 1 0 00.9-1.5L9 6.5v-4" /><path d="M5 10h6" /></>,
  steel: <><path d="M2.5 11.5h11M4 11.5V7l4-2.5L12 7v4.5" /><path d="M6.5 11.5V8.5h3v3" /></>,
  wrench: <path d="M9.5 2.5a3.5 3.5 0 00-3.3 4.7L2.5 11l2.5 2.5 3.8-3.7A3.5 3.5 0 0013.5 6l-2 2-2-.5-.5-2 2-2a3.5 3.5 0 00-1.5-1z" />,
  factory: <><path d="M2.5 13.5V6l3.5 2.5V6l3.5 2.5V4h4v9.5z" /><path d="M5 11h1.5M8.5 11H10" /></>,
  wave: <><path d="M4 8.5V5a1 1 0 112 0v3M6 7.5V4a1 1 0 112 0v3.5M8 7V4.5a1 1 0 112 0V8M10 7.5a1 1 0 112 0v2.5a4 4 0 01-4 4H7.5a3.5 3.5 0 01-3-1.7L2.6 9.6a1 1 0 011.7-1L5.5 10" /></>,
  dot: <circle cx="8" cy="8" r="3.5" fill="currentColor" stroke="none" />,
  dotOutline: <circle cx="8" cy="8" r="3.5" />,
  doc: <><path d="M4 2h5l3 3v9H4z" /><path d="M9 2v3h3M6 9h4M6 11.5h4" /></>,
  plug: <><path d="M5.5 2.5v3M10.5 2.5v3M4 5.5h8v2a4 4 0 01-8 0z" /><path d="M8 11.5v2" /></>,
  upload: <path d="M8 10V2M5 5l3-3 3 3M3 13h10" />,
};

export default function Icon({ name, size = 16, className = "" }: { name: IconName; size?: number; className?: string }) {
  const flip = name === "arrow" || name === "arrowBack" || name === "chevronRight" ? " rtl:-scale-x-100" : "";
  return <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`inline-block shrink-0 align-[-0.15em] ${className}${flip}`}>{PATHS[name]}</svg>;
}

export const INDUSTRY_ICON: Record<string, IconName> = { perfume: "flask", steel: "steel", custom: "wrench" };
