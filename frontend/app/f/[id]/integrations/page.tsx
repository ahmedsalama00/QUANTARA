"use client";
// Connectors for this plant: catalogue (what can be connected, which credentials it needs), the configured
// connections with Test / Sync / Events, and the inbound-API contract (API key shown once).
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { Fragment, useState } from "react";
import Card, { Btn } from "@/components/Card";
import Icon from "@/components/Icon";
import { ErrorState, LoadingSkeleton } from "@/components/States";
import { PageHelp } from "@/components/Tour";
import { BASE, connectionEvents, createConnection, deleteConnection, getConnectorCatalog, listConnections, syncConnection, testConnection } from "@/lib/api/client";
import type { Connection, ConnectorKind } from "@/lib/api/types";
import { useLang, tr } from "@/lib/i18n";

const FIELD_HELP: Record<string, [string, string]> = {
  url: ["رابط النظام (مثلاً https://erp.company.com)", "System URL (e.g. https://erp.company.com)"], db: ["اسم قاعدة بيانات Odoo", "Odoo database name"], username: ["مستخدم تكامل", "Integration user"],
  api_key: ["مفتاح API للمستخدم (Odoo: Settings › Users › API keys)", "User API key (Odoo: Settings › Users › API keys)"], password: ["كلمة مرور مستخدم التكامل", "Integration user password"],
  company_db: ["اسم شركة SAP (CompanyDB)", "SAP company database (CompanyDB)"], base_url: ["رابط الـ API الأساسي", "API base URL"], company_id: ["معرّف الشركة في Business Central", "Business Central company id"],
  access_token: ["رمز OAuth2 (client-credentials)", "OAuth2 access token (client-credentials)"], folder: ["مسار الفولدر على الخادم (SFTP / S3 mount / مشاركة)", "Folder path on the server (SFTP / S3 mount / share)"],
  entities: ["JSON: {\"products\": {\"path\": \"Products\", \"map\": {\"code\": \"Code\", \"name\": \"Name\", \"unit\": \"UoM\"}}}", "JSON: {\"products\": {\"path\": \"Products\", \"map\": {\"code\": \"Code\", \"name\": \"Name\", \"unit\": \"UoM\"}}}"],
};
const STATUS_CLS: Record<string, string> = { ok: "bg-accentSoft text-accent", error: "bg-red-50 text-red-700", configured: "bg-slate-100 text-ink2" };

function Events({ fid, cid }: { fid: string; cid: string }) {
  const { lang } = useLang();
  const q = useQuery({ queryKey: ["conn-events", cid], queryFn: () => connectionEvents(fid, cid) });
  if (q.isLoading) return <LoadingSkeleton />;
  if (!q.data?.length) return <p className="text-[12.5px] text-ink3">{tr(lang, "مفيش أحداث لسه.", "No events yet.")}</p>;
  return <table className="erp-table w-full text-[12.5px]"><thead><tr><th>{tr(lang, "الوقت", "Time")}</th><th>{tr(lang, "الاتجاه", "Direction")}</th><th>{tr(lang, "الجدول", "Table")}</th><th className="text-end">{tr(lang, "صفوف", "Rows")}</th><th>{tr(lang, "النتيجة", "Result")}</th></tr></thead>
    <tbody>{q.data.map(e => <tr key={e.id}><td className="num">{new Date(e.created_at).toLocaleString()}</td><td>{e.direction}</td><td className="font-mono">{e.entity ?? "—"}</td><td className="num text-end">{e.rows}</td><td>{e.ok ? <Icon name="check" className="text-accent" /> : <span className="text-red-600">{typeof e.detail === "object" && e.detail ? JSON.stringify(e.detail).slice(0, 120) : String(e.detail ?? "error")}</span>}</td></tr>)}</tbody></table>;
}

export default function Integrations() {
  const { id } = useParams<{ id: string }>(); const { lang } = useLang(); const qc = useQueryClient();
  const cat = useQuery({ queryKey: ["connector-catalog"], queryFn: getConnectorCatalog });
  const conns = useQuery({ queryKey: ["connections", id], queryFn: () => listConnections(id) });
  const [kind, setKind] = useState<ConnectorKind | null>(null); const [name, setName] = useState(""); const [cfg, setCfg] = useState<Record<string, string>>({}); const [writeBack, setWriteBack] = useState(false);
  const [created, setCreated] = useState<Connection | null>(null); const [open, setOpen] = useState<string | null>(null); const [msg, setMsg] = useState<Record<string, string>>({});
  const inv = () => { qc.invalidateQueries({ queryKey: ["connections", id] }); qc.invalidateQueries({ queryKey: ["account"] }); };
  const create = useMutation({
    mutationFn: () => { const config: Record<string, unknown> = { ...cfg }; if (kind!.kind === "generic_odata" && typeof config.entities === "string") config.entities = JSON.parse(config.entities as string); if (writeBack) config.write_back = true; return createConnection(id, { kind: kind!.kind, name: name || kind!.name, config }); },
    onSuccess: c => { setCreated(c); setKind(null); setName(""); setCfg({}); inv(); },
  });
  const test = useMutation({ mutationFn: (cid: string) => testConnection(id, cid), onSuccess: (r, cid) => { setMsg(m => ({ ...m, [cid]: `${r.ok ? "OK" : "ERROR"} — ${r.detail}` })); inv(); } });
  const sync = useMutation({ mutationFn: (cid: string) => syncConnection(id, cid, true), onSuccess: (r, cid) => { setMsg(m => ({ ...m, [cid]: r.ok ? tr(lang, `تمت المزامنة: ${Object.entries(r.inserted).map(([k, v]) => `${k} ${v}`).join("، ")}`, `Synced: ${Object.entries(r.inserted).map(([k, v]) => `${k} ${v}`).join(", ")}`) : tr(lang, "أخطاء في بعض الجداول — شوف الأحداث", "Errors in some tables — see events") })); inv(); qc.invalidateQueries({ queryKey: ["data", id] }); qc.invalidateQueries({ queryKey: ["summary", id] }); }, onError: (e, cid) => setMsg(m => ({ ...m, [cid]: String((e as Error).message) })) });
  const remove = useMutation({ mutationFn: (cid: string) => deleteConnection(id, cid), onSuccess: inv });
  return <>
    <h1 className="text-2xl font-bold">{tr(lang, "الموصّلات", "Connectors")}</h1>
    <PageHelp ar="واجهة الإدخال الوحيدة للمنصة هي 11 جدول قياسي. الموصّل هو أي حاجة تقدر تملاهم: فولدر تصدير مجدول، API وارد بمفتاح (أي ERP/CRM أو منصة ربط زي Nango/Make/n8n تدفع لنا)، أو موصّل أصلي لـ Odoo / SAP Business One / Dynamics 365 / OData عام. المزامنة بتحفظ كل جدول «كله أو لا شيء» بنفس تحقق الإدخال اليدوي، وكل عملية مسجّلة في سجل الأحداث. موصّلات Odoo و SAP تقدر ترجّع الخطة كأوامر إنتاج (تجريبي لحد ما تفعّل write_back)."
      en="The platform's only ingestion interface is 11 canonical tables. A connector is anything that can fill them: a scheduled export folder, an inbound API with a key (any ERP/CRM or an iPaaS such as Nango/Make/n8n pushes to us), or a native connector for Odoo / SAP Business One / Dynamics 365 / generic OData. A sync saves each table all-or-nothing with the same validation as manual entry, and every operation is in the event log. Odoo and SAP connectors can push the plan back as production orders (dry-run until write_back is enabled)." />
    {created?.api_key && <Card title={tr(lang, "مفتاح API — يظهر مرة واحدة فقط", "API key — shown only once")} className="border-amber/50">
      <p className="text-[13px]">{tr(lang, "انسخ المفتاح ده الآن؛ بنخزّن الـ hash بس. النظام الخارجي يبعت الصفوف كده:", "Copy this key now; only its hash is stored. The external system sends rows like this:")}</p>
      <pre className="mt-2 overflow-x-auto rounded bg-navy p-3 text-[12px] text-white" dir="ltr">{`X-Api-Key: ${created.api_key}\nPOST ${BASE}/api/v1/integrations/${created.connection_id}/ingest/products\n{"rows": [{"code": "P1", "name": "Product 1", "unit": "unit"}], "replace": false}`}</pre>
      <p className="mt-2 text-[12px] text-ink3">{tr(lang, "الجداول: products, machines, materials, regions, resources, routes, bom, resource_usage, inventory, demand, budget — الأعمدة في البيانات الرئيسية › قالب CSV.", "Tables: products, machines, materials, regions, resources, routes, bom, resource_usage, inventory, demand, budget — columns as in Master data › CSV template.")}</p>
    </Card>}
    <Card title={tr(lang, "الموصّلات المضبوطة", "Configured connections")}>
      {conns.isLoading && <LoadingSkeleton />}
      {conns.isError && <ErrorState error={conns.error} onRetry={() => conns.refetch()} />}
      {conns.data && conns.data.length === 0 && <p className="text-[13px] text-ink2">{tr(lang, "مفيش موصّلات لسه — اختار نوع من الكتالوج تحت.", "No connectors yet — pick a type from the catalogue below.")}</p>}
      {!!conns.data?.length && <table className="erp-table w-full text-[13px]"><thead><tr><th>{tr(lang, "الاسم", "Name")}</th><th>{tr(lang, "النوع", "Kind")}</th><th>{tr(lang, "الحالة", "Status")}</th><th>{tr(lang, "آخر مزامنة", "Last sync")}</th><th>{tr(lang, "الإعدادات", "Config")}</th><th className="text-end">{tr(lang, "إجراءات", "Actions")}</th></tr></thead>
        <tbody>{conns.data.map(c => <Fragment key={c.connection_id}>
          <tr><td className="font-semibold">{c.name}</td><td className="font-mono text-[12px]">{c.kind}</td><td><span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${STATUS_CLS[c.status] ?? STATUS_CLS.configured}`}>{c.status}</span></td><td className="num text-ink2">{c.last_sync_at ? new Date(c.last_sync_at).toLocaleString() : "—"}</td><td className="font-mono text-[11px] text-ink2">{Object.entries(c.config).filter(([k]) => !["_uid"].includes(k)).map(([k, v]) => `${k}=${typeof v === "object" ? "{…}" : String(v)}`).join(" · ").slice(0, 90)}</td>
            <td className="text-end"><span className="inline-flex flex-wrap justify-end gap-1">
              <Btn className="border border-line bg-white text-ink hover:bg-canvas" disabled={test.isPending} onClick={() => test.mutate(c.connection_id)}>{tr(lang, "اختبار", "Test")}</Btn>
              {c.kind !== "rest_ingest" && <Btn disabled={sync.isPending} onClick={() => confirm(tr(lang, "المزامنة هتستبدل الجداول اللي الموصّل بيرجّعها. متابعة؟", "Sync replaces the tables returned by the connector. Continue?")) && sync.mutate(c.connection_id)}>{sync.isPending ? "…" : tr(lang, "مزامنة", "Sync")}</Btn>}
              <Btn className="border border-line bg-white text-ink hover:bg-canvas" onClick={() => setOpen(open === c.connection_id ? null : c.connection_id)}>{tr(lang, "الأحداث", "Events")}</Btn>
              <Btn className="border border-line bg-white text-red-700 hover:bg-red-50" onClick={() => confirm(tr(lang, "حذف الموصّل؟", "Delete this connector?")) && remove.mutate(c.connection_id)}>{tr(lang, "حذف", "Delete")}</Btn></span>
              {msg[c.connection_id] && <div className="mt-1 text-[12px] text-ink2">{msg[c.connection_id]}</div>}</td></tr>
          {open === c.connection_id && <tr><td colSpan={6} className="bg-canvas"><Events fid={id} cid={c.connection_id} /></td></tr>}
        </Fragment>)}</tbody></table>}
    </Card>
    <Card title={tr(lang, "كتالوج الموصّلات", "Connector catalogue")}>
      {cat.isLoading && <LoadingSkeleton />}
      {cat.data && <div className="grid gap-3 md:grid-cols-3">{cat.data.connectors.map(k => <button key={k.kind} onClick={() => { setKind(k); setCfg({}); setName(k.name); setCreated(null); }} className={`rounded border p-4 text-start transition-colors ${kind?.kind === k.kind ? "border-accent bg-accentSoft" : "border-line hover:border-ink3"}`}>
        <div className="flex items-center justify-between"><b className="text-[14px]">{k.name}</b><span className="rounded bg-slate-100 px-1.5 text-[10.5px] font-semibold uppercase text-ink2">{k.direction}</span></div>
        <p className="mt-1 text-[12.5px] leading-5 text-ink2">{k.summary}</p>
        {k.fields.length > 0 && <p className="mt-2 font-mono text-[11px] text-ink3">{tr(lang, "يحتاج:", "needs:")} {k.fields.join(", ")}</p>}
      </button>)}</div>}
      {kind && <div className="mt-4 border-t border-line pt-4">
        <h3 className="text-[14px] font-semibold">{tr(lang, "إعداد", "Configure")} — {kind.name}</h3>
        {kind.kind !== "rest_ingest" && kind.kind !== "csv_drop" && <p className="mt-1 text-[12.5px] text-amber">{tr(lang, "هتحتاج من فريق الـ ERP عندك: مستخدم تكامل + بيانات اعتماد API للنظام ده. من غيرهم استخدم «فولدر التصدير» أو «API وارد» مؤقتاً.", "You will need from your ERP team: an integration user + API credentials for this system. Until then use the drop folder or the inbound API.")}</p>}
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <label className="text-[12.5px] font-semibold text-ink2">{tr(lang, "اسم الموصّل", "Connector name")}<input className="mt-1 w-full rounded border border-line px-2 py-1.5 font-normal" value={name} onChange={e => setName(e.target.value)} /></label>
          {kind.fields.map(f => <label key={f} className="text-[12.5px] font-semibold text-ink2">{f}<span className="ms-1 font-normal text-ink3">— {tr(lang, ...(FIELD_HELP[f] ?? [f, f]))}</span>
            {f === "entities" ? <textarea dir="ltr" rows={4} className="mt-1 w-full rounded border border-line px-2 py-1.5 font-mono text-[12px] font-normal" value={cfg[f] ?? ""} onChange={e => setCfg({ ...cfg, [f]: e.target.value })} />
              : <input dir="ltr" type={["api_key", "password", "access_token"].includes(f) ? "password" : "text"} className="mt-1 w-full rounded border border-line px-2 py-1.5 font-normal" value={cfg[f] ?? ""} onChange={e => setCfg({ ...cfg, [f]: e.target.value })} />}</label>)}
          {(kind.kind === "odoo" || kind.kind === "sap_b1") && <label className="flex items-center gap-2 text-[13px] md:col-span-2"><input type="checkbox" checked={writeBack} onChange={e => setWriteBack(e.target.checked)} />{tr(lang, "السماح بإرجاع الخطة للـ ERP كأوامر إنتاج (بدونها الإرسال تجريبي)", "Allow writing the plan back to the ERP as production orders (otherwise push is a dry-run)")}</label>}
        </div>
        <div className="mt-3 flex items-center gap-3"><Btn disabled={create.isPending || kind.fields.some(f => !cfg[f])} onClick={() => create.mutate()}>{create.isPending ? "…" : tr(lang, "إنشاء الموصّل", "Create connector")}</Btn><Btn className="border border-line bg-white text-ink hover:bg-canvas" onClick={() => setKind(null)}>{tr(lang, "إلغاء", "Cancel")}</Btn></div>
        {create.isError && <div className="mt-2"><ErrorState error={create.error} /></div>}
      </div>}
    </Card>
  </>;
}
