"use client";
// Scroll-reveal wrapper: fades/slides children in once when they enter the viewport. Respects prefers-reduced-motion
// through the CSS in globals.css. Use `delay` (ms) to stagger siblings.
import { useEffect, useRef, useState, type ReactNode } from "react";

export default function Reveal({ children, className = "", delay = 0, as: Tag = "div" }: { children: ReactNode; className?: string; delay?: number; as?: "div" | "section" | "li" | "article" }) {
  const ref = useRef<HTMLElement | null>(null); const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    if (!("IntersectionObserver" in window)) { setOn(true); return; }
    const io = new IntersectionObserver(es => { es.forEach(e => { if (e.isIntersecting) { setOn(true); io.disconnect(); } }); }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    io.observe(el); return () => io.disconnect();
  }, []);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const T = Tag as any;
  return <T ref={ref} className={`reveal ${on ? "is-in" : ""} ${className}`} style={delay ? { transitionDelay: `${delay}ms` } : undefined}>{children}</T>;
}
