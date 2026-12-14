"use client";
// All decision models of the engine, grouped by family. Pick one, edit its example data, run it.
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import Card from "@/components/Card";
import ModelRunner from "@/components/ModelRunner";
import { ErrorState, LoadingSkeleton } from "@/components/States";
import { engineCatalog, engineHealth, type EngineModel } from "@/lib/api/client";
import { useLang, tr } from "@/lib/i18n";

const PLANT_ONLY = new Set(["production", "production_sensitivity", "production_diagnose", "scenario_library", "scenario_batch", "sweep", "bottlenecks"]);
const FAMILY_AR: Record<string, string> = { production: "الإنتاج", analysis: "التحليل", logistics: "اللوجستيات", "network design": "تصميم الشبكة", network: "الشبكات", workforce: "القوى العاملة", scheduling: "الجدولة", procurement: "المشتريات", inventory: "المخزون", finance: "المالية", risk: "المخاطر", planning: "التخطيط" };

export default function ModelsPage() {
  const { lang } = useLang();
  const health = useQuery({ queryKey: ["engine-health"], queryFn: engineHealth });
  const cat = useQuery({ queryKey: ["engine-catalog"], queryFn: engineCatalog });
  const [sel, setSel] = useState<string>("lot_sizing");
  const model: EngineModel | undefined = useMemo(() => cat.data?.find(m => m.id === sel), [cat.data, sel]);
  const groups = useMemo(() => { const g: Record<string, EngineModel[]> = {}; for (const m of cat.data ?? []) if (!PLANT_ONLY.has(m.id)) (g[m.family] ??= []).push(m); return g; }, [cat.data]);
  if (cat.isLoading) return <LoadingSkeleton />;
  if (cat.isError) return <ErrorState error={cat.error} onRetry={cat.refetch} />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h1 className="text-[20px] font-semibold text-ink">{tr(lang, "نماذج القرار", "Decision models")}</h1>
          <p className="text-[13.5px] text-ink2">{tr(lang, "كل نموذج يجاوب على سؤال تشغيلي واحد. اختر، عدّل الأرقام، شغّل.", "Each model answers one operational question. Pick, edit the numbers, run.")}</p></div>
        <span className="rounded border border-line px-2 py-1 text-[12px] text-ink2">{health.data?.available ? tr(lang, `المحرك متصل · ${health.data.engine?.models} نموذج`, `Engine online · ${health.data.engine?.models} models`) : tr(lang, "المحرك غير متصل", "Engine offline")}</span>
      </div>
      <div className="grid gap-4 lg:grid-cols-[290px_1fr]">
        <Card title={tr(lang, "الكتالوج", "Catalogue")}>
          <div className="max-h-[70vh] space-y-3 overflow-auto pe-1">
            {Object.entries(groups).map(([fam, list]) => <div key={fam}>
              <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-ink3">{lang === "ar" ? FAMILY_AR[fam] ?? fam : fam}</div>
              {list.map(m => <button key={m.id} onClick={() => setSel(m.id)} className={`block w-full rounded-md px-2.5 py-1.5 text-start text-[13px] ${sel === m.id ? "bg-accentSoft text-accent" : "text-ink hover:bg-canvas"}`}>{m.name}</button>)}
            </div>)}
          </div>
        </Card>
        <ModelRunner modelId={sel} model={model} />
      </div>
    </div>
  );
}
