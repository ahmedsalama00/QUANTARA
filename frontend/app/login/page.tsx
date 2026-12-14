"use client";
// Sign-in. When the server has no API_TOKEN (dev / open deployment) the button simply opens the account home.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Btn } from "@/components/Card";
import LangToggle from "@/components/LangToggle";
import ThemeToggle from "@/components/ThemeToggle";
import { Wordmark } from "@/components/site/SiteChrome";
import { health, listFactories, setToken } from "@/lib/api/client";
import { useLang, tr } from "@/lib/i18n";

function LoginInner() {
  const { lang } = useLang(); const r = useRouter(); const next = useSearchParams().get("next") || "/app";
  const [tok, setTok] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false); const [open, setOpen] = useState<boolean | null>(null);
  useEffect(() => { health().then(h => setOpen(!h.auth_required)).catch(() => setOpen(null)); }, []);
  async function submit() {
    setBusy(true); setErr(""); setToken(tok.trim());
    try { await listFactories(); r.push(next); }
    catch { setToken(""); setErr(tr(lang, "الرمز غير صحيح أو الخادم غير متاح.", "Invalid token or server unreachable.")); }
    finally { setBusy(false); }
  }
  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-navy p-10 text-white lg:flex">
        <Link href="/"><Wordmark dark /></Link>
        <div><h2 className="max-w-md text-[26px] font-bold leading-snug">{tr(lang, "خطة الأسبوع، محسوبة ومثبتة، بلغتك.", "This week's plan, computed and proven, in your language.")}</h2><p className="mt-3 max-w-md text-[14px] leading-6 text-white/75">{tr(lang, "بعد الدخول هتلاقي خدمات حسابك، مصانعك، الموصّلات، ومكتبة السيناريوهات.", "After sign-in you will find your account services, plants, connectors and the scenario library.")}</p></div>
        <p className="text-[12px] text-white/50">{tr(lang, "تخطيط وتحسين — سحابة أو داخل شركتك", "Planning & optimization — cloud or on-premise")}</p>
      </div>
      <div className="flex items-center justify-center p-8">
        <div className="w-full max-w-sm">
          <div className="mb-6 flex items-center justify-between lg:hidden"><Link href="/"><Wordmark /></Link><ThemeToggle /><LangToggle /></div>
          <div className="hidden items-center justify-end gap-2 lg:flex"><ThemeToggle /><LangToggle /></div>
          <h1 className="mt-4 text-[24px] font-bold">{tr(lang, "تسجيل الدخول", "Sign in")}</h1>
          {open === true ? <>
            <p className="mt-2 text-[13.5px] leading-6 text-ink2">{tr(lang, "هذا الخادم لا يطلب رمزاً (وضع التطوير / نشر مفتوح). ادخل مباشرة.", "This server does not require a token (development / open deployment). Enter directly.")}</p>
            <Btn className="mt-5 w-full" onClick={() => r.push(next)}>{tr(lang, "ادخل على المنصة", "Open the platform")}</Btn>
          </> : <>
            <p className="mt-2 text-[13.5px] leading-6 text-ink2">{tr(lang, "الـ API محمي برمز مشترك (API_TOKEN في إعدادات الخادم). أدخله مرة واحدة على هذا الجهاز.", "The API is protected by a shared token (API_TOKEN in the server settings). Enter it once on this device.")}</p>
            <input type="password" className="mt-4 w-full rounded border border-line px-3 py-2" value={tok} onChange={e => setTok(e.target.value)} onKeyDown={e => e.key === "Enter" && submit()} placeholder="API token" />
            {err && <p className="mt-2 text-[13px] text-red-600">{err}</p>}
            <Btn className="mt-3 w-full" disabled={!tok.trim() || busy} onClick={submit}>{busy ? "…" : tr(lang, "دخول", "Sign in")}</Btn>
            {open === null && <p className="mt-3 text-[12px] text-ink3">{tr(lang, "تعذّر الوصول للخادم — تأكد إن الـ backend شغال.", "Server unreachable — make sure the backend is running.")}</p>}
          </>}
          <p className="mt-8 text-[12.5px] text-ink3"><Link href="/" className="hover:text-ink">{tr(lang, "رجوع للموقع", "Back to site")}</Link> · <Link href="/pricing" className="hover:text-ink">{tr(lang, "الأسعار", "Pricing")}</Link></p>
        </div>
      </div>
    </div>
  );
}
export default function Login() { return <Suspense fallback={null}><LoginInner /></Suspense>; }
