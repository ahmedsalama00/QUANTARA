"use client";
// "What the assistant says about this plan": loads GET /optimization-runs/{id}/explanation in the current UI language,
// automatically, as soon as a run page opens. Every sentence is derived from solver numbers (see explain_service.py).
import { useQuery } from "@tanstack/react-query";
import Card from "@/components/Card";
import Icon from "@/components/Icon";
import { LoadingSkeleton } from "@/components/States";
import { getExplanation } from "@/lib/api/client";
import { useLang, tr } from "@/lib/i18n";

export default function Explanation({ runId }: { runId: string }) {
  const { lang } = useLang();
  const q = useQuery({ queryKey: ["explanation", runId, lang], queryFn: () => getExplanation(runId, lang), staleTime: 60_000 });
  return (
    <Card title={<span className="inline-flex items-center gap-2"><Icon name="target" />{tr(lang, "شرح المساعد للخطة", "The assistant explains this plan")}</span>}
      actions={q.data && <span className="text-[11px] font-normal normal-case text-ink3">{q.data.engine === "gemini" ? tr(lang, "صياغة Gemini · الأرقام من المحرك", "Phrased by Gemini · numbers from the engine") : tr(lang, "مولَّد من نتيجة المحرك مباشرة", "Generated directly from the engine result")}</span>}>
      {q.isLoading && <LoadingSkeleton />}
      {q.data && <div dir={lang === "ar" ? "rtl" : "ltr"} className="space-y-3">
        <p className="text-[15px] font-semibold leading-6">{q.data.headline}</p>
        <dl className="grid gap-x-6 gap-y-3 md:grid-cols-2">{q.data.sections.map((s, i) => <div key={i} className="border-s-2 border-line ps-3"><dt className="text-[11.5px] font-semibold uppercase tracking-wide text-ink3">{s.title}</dt><dd className="mt-0.5 text-[13.5px] leading-6">{s.text}</dd></div>)}</dl>
        <p className="text-[12px] text-ink3">{tr(lang, "المساعد بيشرح بس؛ كل رقم هنا جاي من المحرك الرياضي والمدقّق المستقل. الاقتراحات محتاجة قرارك.", "The assistant only explains; every number here comes from the engine and the independent validator. Suggestions need your decision.")}</p>
      </div>}
    </Card>
  );
}
