import type { ReactNode } from "react";
// ERP-style panel: flat white, 1px border, small radius, header strip.
export default function Card({ title, children, className = "", actions }: { title?: ReactNode; children: ReactNode; className?: string; actions?: ReactNode }) {
  return <section className={`rounded border border-line bg-white shadow-panel ${className}`}>
    {(title || actions) && <header className="flex items-center gap-3 border-b border-line px-4 py-2"><h2 className="flex-1 text-[13px] font-semibold uppercase tracking-wide text-ink2">{title}</h2>{actions}</header>}
    <div className="p-4">{children}</div></section>;
}
export const Btn = ({ children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button {...p} className={`inline-flex items-center justify-center gap-1.5 rounded px-3.5 py-1.5 text-[13px] font-semibold transition-colors disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 ${p.className ?? "bg-accent text-white hover:bg-cyanDark"}`}>{children}</button>
);
export const Th = ({ children }: { children: ReactNode }) => <th className="border-b border-line bg-[#EEF0F3] px-3 py-1.5 text-start text-[12px] font-semibold uppercase tracking-wide text-ink2">{children}</th>;
