"use client";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import Card from "@/components/Card";
import Icon from "@/components/Icon";
import StatusBadge from "@/components/StatusBadge";
import { Q } from "@/components/States";
import { PageHelp } from "@/components/Tour";
import { listRuns } from "@/lib/api/client";
import { n } from "@/lib/fmt";
import { useLang, tr } from "@/lib/i18n";

export default function RunsIndex() {
  const { id } = useParams<{ id: string }>(); const { lang } = useLang();
  const runs = useQuery({ queryKey: ["runs", id], queryFn: () => listRuns(id) });
  return <>
    <h1 className="text-2xl font-bold">{tr(lang, "التشغيلات والنتائج", "Runs & results")}</h1>
    <PageHelp ar="كل تشغيل للمحرك محفوظ هنا بمدخلاته ونتيجته وشرحه. افتح أي تشغيل لتشوف الخطة، فحص القيود، وشرح المساعد." en="Every engine run is stored here with its input, result and explanation. Open a run to see the plan, the constraint checks and the assistant's explanation." />
    <Card>
      <Q q={runs} empty={d => d.length === 0}>{d => <div className="overflow-x-auto"><table className="erp-table w-full text-[13px]"><thead><tr><th>{tr(lang, "التشغيل", "Run")}</th><th>{tr(lang, "السيناريو", "Scenario")}</th><th>{tr(lang, "القالب", "Template")}</th><th>{tr(lang, "الطريقة", "Method")}</th><th>{tr(lang, "الحالة", "Status")}</th><th className="text-end">{tr(lang, "الربح", "Profit")}</th><th className="text-end">{tr(lang, "الميزانية %", "Budget %")}</th><th className="text-end">{tr(lang, "تلبية الطلب %", "Fill %")}</th><th>{tr(lang, "التاريخ", "Created")}</th><th /></tr></thead>
        <tbody>{d.map(r => <tr key={r.run_id}><td className="font-mono text-[12px]">{r.run_id.slice(0, 8)}</td><td className="font-semibold">{r.scenario_name || "—"}</td><td className="text-ink2">{r.template ?? "—"}</td><td className="text-ink2">{r.method}</td><td>{r.solver_status ? <StatusBadge status={r.solver_status} /> : r.status}</td><td className="num text-end">{n(r.profit)}</td><td className="num text-end">{n(r.budget_used_pct)}</td><td className="num text-end">{n(r.demand_fulfilled_pct)}</td><td className="num text-ink2">{r.created_at ? new Date(r.created_at).toLocaleString() : "—"}</td><td className="text-end"><Link className="inline-flex items-center gap-1 font-semibold text-accent hover:underline" href={`/f/${id}/runs/${r.run_id}`}>{tr(lang, "افتح", "Open")}<Icon name="arrow" size={12} /></Link></td></tr>)}</tbody></table></div>}</Q>
    </Card>
  </>;
}
