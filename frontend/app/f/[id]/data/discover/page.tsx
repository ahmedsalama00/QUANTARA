"use client";
// Data discovery (v2.1): drop the customer's own CSV or XLSX workbook. The engine recognises which planning tables the
// sheets are (English or Arabic headers), lists the constraint families the data supports — with evidence and exactly
// what is missing — and, when the data is complete, solves the plan right away.
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import Card, { Btn } from "@/components/Card";
import Icon from "@/components/Icon";
import { ErrorState } from "@/components/States";
import { engineDiscover, type Discovery } from "@/lib/api/client";
import { useLang, tr } from "@/lib/i18n";

const ENTITY_AR: Record<string, string> = { products: "المنتجات", machines: "الماكينات", materials: "الخامات", regions: "المناطق", production: "مسارات الإنتاج", bom: "قائمة المكونات", demand: "الطلب", resources: "الموارد المشتركة", resource_usage: "استهلاك الموارد", demand_by_period: "الطلب بالفترة", locations: "المواقع", lanes: "خطوط النقل", jobs: "أوامر التشغيل", parameters: "الإعدادات" };

export default function DiscoverPage() {
  const { lang } = useLang();
  const [file, setFile] = useState<File | null>(null);
  const [solve, setSolve] = useState(true);
  const m = useMutation({ mutationFn: () => engineDiscover(file as File, solve, lang) });
  const d: Discovery | undefined = m.data;
  const fin = (d?.result as { financials?: Record<string, number>; status?: string; objective_value?: number; binding_constraints?: string[] } | undefined);
  return (
    <div className="space-y-4">
      <div><h1 className="text-[18px] font-semibold text-ink">{tr(lang, "اكتشاف البيانات والقيود", "Data & constraint discovery")}</h1>
        <p className="text-[13px] text-ink2">{tr(lang, "ارفع ملف Excel أو CSV بأي أسماء أعمدة (عربي أو إنجليزي). النظام يتعرف على الجداول، يحدد القيود التي تدعمها بياناتك، ويقول لك بالضبط ما الناقص.", "Upload an Excel or CSV file with any column names (Arabic or English). The system recognises the tables, derives the constraints your data supports, and tells you exactly what is missing.")}</p></div>
      <Card title={tr(lang, "الملف", "File")}>
        <div className="flex flex-wrap items-center gap-3">
          <input type="file" accept=".csv,.xlsx,.xlsm,.tsv,.txt" onChange={e => { setFile(e.target.files?.[0] ?? null); m.reset(); }} className="text-[13px]" />
          <label className="flex items-center gap-2 text-[13px] text-ink2"><input type="checkbox" checked={solve} onChange={e => setSolve(e.target.checked)} />{tr(lang, "حل الخطة مباشرة إذا كانت البيانات كاملة", "Solve immediately when the data is complete")}</label>
          <Btn onClick={() => m.mutate()} disabled={!file || m.isPending}><Icon name="upload" />{m.isPending ? tr(lang, "جارٍ التحليل…", "Analysing…") : tr(lang, "حلّل", "Analyse")}</Btn>
        </div>
        <p className="mt-2 text-[12px] text-ink3">{tr(lang, "ملف XLSX واحد بعدة أوراق (منتجات، ماكينات، خامات، مناطق، مسارات، مكونات، طلب، إعدادات) هو الأفضل. لا يُحفظ شيء في جداول المصنع من هذه الصفحة.", "One XLSX workbook with several sheets (products, machines, materials, regions, routes, BOM, demand, parameters) works best. Nothing is written to the plant tables from this page.")}</p>
        {m.isError && <ErrorState error={m.error} />}
      </Card>
      {d && <>
        <Card title={tr(lang, "الخلاصة", "Summary")}><p className="text-[13.5px] text-ink">{d.summary}</p>
          {d.warnings.length > 0 && <ul className="mt-2 list-disc ps-5 text-[12.5px] text-amber-700">{d.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>}
        </Card>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title={tr(lang, "الجداول المتعرَّف عليها", "Recognised tables")}>
            <table className="erp-table w-full text-[12.5px]"><thead><tr><th>{tr(lang, "الورقة", "Sheet")}</th><th>{tr(lang, "النوع", "Entity")}</th><th className="text-end">{tr(lang, "الثقة", "Confidence")}</th><th className="text-end">{tr(lang, "صفوف", "Rows")}</th><th>{tr(lang, "أعمدة غير مستخدمة", "Unmapped columns")}</th></tr></thead>
              <tbody>{d.tables.map(t => <tr key={t.sheet}><td className="font-mono">{t.sheet}</td><td>{t.entity ? (lang === "ar" ? ENTITY_AR[t.entity] ?? t.entity : t.entity) : <span className="text-ink3">{tr(lang, "غير معروف", "unknown")}</span>}</td><td className="num text-end">{Math.round(t.confidence * 100)}%</td><td className="num text-end">{t.row_count}</td><td className="text-ink3">{t.unmapped.join(", ") || "—"}</td></tr>)}</tbody></table>
          </Card>
          <Card title={tr(lang, "عائلات القيود", "Constraint families")}>
            <ul className="space-y-1.5 text-[12.5px]">{d.constraints.map(c => <li key={c.family} className="flex gap-2">
              <span className={`mt-0.5 ${c.enabled ? "text-accent" : "text-ink3"}`}><Icon name={c.enabled ? "check" : "info"} /></span>
              <div><div className={c.enabled ? "text-ink" : "text-ink3"}>{lang === "ar" ? c.text_ar : c.text_en}</div>
                {c.enabled && c.evidence.length > 0 && <div className="text-[11.5px] text-ink3">{c.evidence.join(" · ")}</div>}
                {!c.enabled && c.missing.length > 0 && <div className="text-[11.5px] text-amber-700">{tr(lang, "الناقص: ", "Missing: ")}{c.missing.join("; ")}</div>}</div></li>)}</ul>
          </Card>
        </div>
        {d.payload_errors.length > 0 && <Card title={tr(lang, "قبل الحل", "Before solving")}><ul className="list-disc ps-5 text-[12.5px] text-red-700">{d.payload_errors.map((e, i) => <li key={i}>{e}</li>)}</ul></Card>}
        {fin && <Card title={tr(lang, "النتيجة الفورية", "Instant result")} actions={<span className="text-[12px] text-ink3">{fin.status}</span>}>
          {fin.financials ? <table className="erp-table w-full text-[12.5px]"><tbody>{Object.entries(fin.financials).map(([k, v]) => <tr key={k}><td className="text-ink2">{k.replace(/_/g, " ")}</td><td className="num text-end font-medium">{v.toLocaleString()}</td></tr>)}</tbody></table> : <pre className="text-[11.5px]" dir="ltr">{JSON.stringify(d.result, null, 2)}</pre>}
          {fin.binding_constraints && fin.binding_constraints.length > 0 && <p className="mt-2 text-[12.5px] text-ink2">{tr(lang, "القيود المقيِّدة: ", "Binding constraints: ")}<span className="font-mono">{fin.binding_constraints.join(", ")}</span></p>}
        </Card>}
        {d.other_models.length > 0 && <Card title={tr(lang, "نماذج أخرى تناسب بياناتك", "Other models this data fits")}><ul className="list-disc ps-5 text-[12.5px] text-ink">{d.other_models.map(o => <li key={o.id}><span className="font-mono">{o.id}</span> — {o.reason}</li>)}</ul></Card>}
      </>}
    </div>
  );
}
