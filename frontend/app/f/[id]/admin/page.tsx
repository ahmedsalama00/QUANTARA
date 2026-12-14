"use client";
// Settings & AI (v2.2): paste the Gemini key here, pick the model and mode, name the organisation, set the plan.
// Saved server-side and applied immediately. Plus access facts and engine status.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import Card, { Btn } from "@/components/Card";
import Icon from "@/components/Icon";
import { ErrorState, LoadingSkeleton } from "@/components/States";
import { PageHelp } from "@/components/Tour";
import { accountOverview, BASE, engineHealth, getAdminSettings, getToken, health, putAdminSettings, setToken, testAi } from "@/lib/api/client";
import { useLang, tr } from "@/lib/i18n";

const Row = ({ k, v }: { k: string; v: React.ReactNode }) => <div className="flex justify-between gap-3 border-b border-line py-1.5 text-[13px] last:border-0"><dt className="text-ink2">{k}</dt><dd className="text-end font-medium text-ink">{v}</dd></div>;
const inp = "w-full rounded-md border border-line bg-white px-2.5 py-1.5 text-[13px] text-ink";

export default function Admin() {
  const { id } = useParams<{ id: string }>(); const { lang } = useLang(); const qc = useQueryClient();
  const ov = useQuery({ queryKey: ["account"], queryFn: accountOverview });
  const h = useQuery({ queryKey: ["health"], queryFn: health, retry: false });
  const eh = useQuery({ queryKey: ["engine-health"], queryFn: engineHealth, retry: false });
  const st = useQuery({ queryKey: ["admin-settings"], queryFn: getAdminSettings });
  const [form, setForm] = useState({ gemini_api_key: "", gemini_model_name: "", ai_mode: "auto", org_name: "", plan_tier: "enterprise" });
  useEffect(() => { if (st.data) setForm(f => ({ ...f, gemini_model_name: st.data!.settings.gemini_model_name.value, ai_mode: st.data!.settings.ai_mode.value || "auto", org_name: st.data!.settings.org_name.value, plan_tier: st.data!.settings.plan_tier.value || "enterprise" })); }, [st.data]);
  const save = useMutation({ mutationFn: () => putAdminSettings({ ...form, gemini_api_key: form.gemini_api_key || undefined }), onSuccess: () => { setForm(f => ({ ...f, gemini_api_key: "" })); qc.invalidateQueries({ queryKey: ["admin-settings"] }); qc.invalidateQueries({ queryKey: ["account"] }); qc.invalidateQueries({ queryKey: ["health"] }); } });
  const clearKey = useMutation({ mutationFn: () => putAdminSettings({ gemini_api_key: "" }), onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-settings"] }) });
  const test = useMutation({ mutationFn: testAi });
  const o = ov.data; const s = st.data?.settings;
  return <>
    <h1 className="text-[20px] font-semibold text-ink">{tr(lang, "الإعدادات والذكاء الاصطناعي", "Settings & AI")}</h1>
    <PageHelp ar="الصق مفتاح Gemini هنا مرة واحدة؛ يُحفظ على الخادم ويعمل فوراً للمساعد وشرح النتائج. هنا أيضاً اسم المؤسسة والخطة وحالة المحرك ومعلومات الوصول." en="Paste the Gemini key once; it is stored on the server and used immediately by the assistant and the explanations. Organisation name, plan, engine status and access facts live here too." />
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title={tr(lang, "الذكاء الاصطناعي (Gemini)", "AI (Gemini)")} className="lg:row-span-2">
        {!s ? <LoadingSkeleton /> : <div className="space-y-3 text-[13px]">
          <div className={`flex items-center gap-2 rounded-md px-3 py-2 ${st.data!.ai_available ? "bg-accentSoft text-accent" : "bg-canvas text-ink2"}`}><Icon name={st.data!.ai_available ? "check" : "info"} />{st.data!.ai_available ? tr(lang, "المساعد يعمل بـ Gemini", "The assistant is running on Gemini") : tr(lang, "بدون مفتاح: المساعد يعمل بالقواعد المحلية (بدون إنترنت)", "No key: the assistant runs on the local rule-based mode (offline)")}</div>
          <label className="block"><span className="text-ink2">{tr(lang, "مفتاح API", "API key")}</span>
            <input className={inp} type="password" dir="ltr" placeholder={s.gemini_api_key.set ? `${tr(lang, "محفوظ", "stored")} ${s.gemini_api_key.value}` : "AIza…"} value={form.gemini_api_key} onChange={e => setForm({ ...form, gemini_api_key: e.target.value })} autoComplete="off" />
            <span className="text-[12px] text-ink3">{tr(lang, "من Google AI Studio → Get API key. يُحفظ على الخادم فقط ولا يظهر مرة أخرى.", "From Google AI Studio → Get API key. Stored on the server only; never shown again.")}</span></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block"><span className="text-ink2">{tr(lang, "النموذج", "Model")}</span><input className={inp} dir="ltr" value={form.gemini_model_name} onChange={e => setForm({ ...form, gemini_model_name: e.target.value })} placeholder="gemini-2.5-flash" /></label>
            <label className="block"><span className="text-ink2">{tr(lang, "الوضع", "Mode")}</span><select className={inp} value={form.ai_mode} onChange={e => setForm({ ...form, ai_mode: e.target.value })}>
              <option value="auto">{tr(lang, "تلقائي — Gemini عند توفر المفتاح", "Auto — Gemini when a key exists")}</option><option value="gemini">{tr(lang, "Gemini فقط", "Gemini only")}</option><option value="offline">{tr(lang, "محلي بدون إنترنت", "Offline, rule-based")}</option></select></label>
          </div>
          <div className="flex flex-wrap gap-2">
            <Btn onClick={() => save.mutate()} disabled={save.isPending}><Icon name="check" />{save.isPending ? tr(lang, "جارٍ الحفظ…", "Saving…") : tr(lang, "حفظ", "Save")}</Btn>
            <Btn className="border border-line bg-white text-ink hover:bg-canvas" onClick={() => test.mutate()} disabled={test.isPending}>{test.isPending ? tr(lang, "جارٍ الاختبار…", "Testing…") : tr(lang, "اختبر الاتصال", "Test connection")}</Btn>
            {s.gemini_api_key.set && <Btn className="border border-line bg-white text-red-700 hover:bg-red-50" onClick={() => clearKey.mutate()}>{tr(lang, "حذف المفتاح", "Remove key")}</Btn>}
          </div>
          {save.isSuccess && <p className="text-accent">{tr(lang, "تم الحفظ وتفعيله فوراً.", "Saved and applied immediately.")}</p>}
          {save.isError && <ErrorState error={save.error} />}
          {test.data && <p className={test.data.ok ? "text-accent" : "text-red-700"}>{test.data.ok ? tr(lang, `الاتصال ناجح (${test.data.model})`, `Connected (${test.data.model})`) : `${tr(lang, "فشل الاتصال: ", "Connection failed: ")}${test.data.detail}`}</p>}
          <div className="rounded-md bg-canvas p-3 text-[12.5px] text-ink2">{tr(lang, "ما الذي يفعله الذكاء الاصطناعي: يفهم كلامك ويستخرج الأرقام، يسأل عن الناقص، ويشرح النتيجة بلغتك. ما لا يفعله: لا يخترع رقماً ولا يحسب الخطة — المحرك الرياضي هو من يقرر بعد تأكيدك.", "What the AI does: understands your text and extracts the numbers, asks for what is missing, and explains the result in your language. What it never does: invent a number or compute the plan — the mathematical engine decides after you confirm.")}</div>
        </div>}
      </Card>
      <Card title={tr(lang, "المؤسسة والخطة", "Organisation & plan")}>
        {!s ? <LoadingSkeleton /> : <div className="space-y-3 text-[13px]">
          <label className="block"><span className="text-ink2">{tr(lang, "اسم المؤسسة", "Organisation name")}</span><input className={inp} value={form.org_name} onChange={e => setForm({ ...form, org_name: e.target.value })} /></label>
          <label className="block"><span className="text-ink2">{tr(lang, "الخطة", "Plan")}</span><select className={inp} value={form.plan_tier} onChange={e => setForm({ ...form, plan_tier: e.target.value })}><option value="starter">Starter</option><option value="growth">Growth</option><option value="enterprise">Enterprise</option></select></label>
          {o && <div className="flex flex-wrap gap-1">{o.plan.services.map(x => <span key={x} className="rounded bg-canvas px-2 py-0.5 text-[12px] text-ink2">{x}</span>)}</div>}
          <Btn onClick={() => save.mutate()} disabled={save.isPending}><Icon name="check" />{tr(lang, "حفظ", "Save")}</Btn>
        </div>}
      </Card>
      <Card title={tr(lang, "المحرك", "Engine")}>
        <dl>
          <Row k={tr(lang, "محرك التحسين", "Optimization engine")} v={eh.data?.available ? `QUANTARA JS ${eh.data.engine?.version} · ${eh.data.engine?.models} ${tr(lang, "نموذج", "models")}` : (h.data?.ortools_available ? "Python / OR-Tools" : tr(lang, "غير متصل", "offline"))} />
          <Row k={tr(lang, "المسار المفعّل", "Active backend")} v={<span className="font-mono">{eh.data?.solver_backend ?? "…"}</span>} />
          <Row k={tr(lang, "أنواع القرار الأساسية", "Core decision types")} v={o ? o.engine.templates.length : "…"} />
          <Row k={tr(lang, "شرح النتائج", "Result explanations")} v={tr(lang, "مفعّل في لغة الواجهة", "on, in the UI language")} />
        </dl>
      </Card>
      <Card title={tr(lang, "الوصول", "Access")}>
        <dl>
          <Row k={tr(lang, "عنوان الواجهة البرمجية", "API address")} v={<span className="font-mono text-[12px]">{BASE}/api/v1</span>} />
          <Row k={tr(lang, "رمز الدخول مطلوب", "Access token required")} v={h.data ? (h.data.auth_required ? tr(lang, "نعم", "yes") : tr(lang, "لا (مفتوح محلياً)", "no (open, local)")) : "…"} />
          <Row k={tr(lang, "رمز محفوظ على هذا الجهاز", "Token stored on this device")} v={getToken() ? tr(lang, "نعم", "yes") : tr(lang, "لا", "no")} />
        </dl>
        <Btn className="mt-3 border border-line bg-white text-ink hover:bg-canvas" onClick={() => { setToken(""); location.href = "/login?next=/f/" + id; }}>{tr(lang, "تغيير رمز الدخول", "Change access token")}</Btn>
      </Card>
    </div>
  </>;
}
