"use client";
// "Send plan to ERP" button on the results page: lists the plant's connectors that support write-back
// (odoo, sap_b1) and calls POST /integrations/{cid}/push/{run_id}. Dry-run unless the connector has write_back=true.
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Btn } from "@/components/Card";
import Icon from "@/components/Icon";
import { listConnections, pushPlan } from "@/lib/api/client";
import { useLang, tr } from "@/lib/i18n";

const WRITE_BACK = new Set(["odoo", "sap_b1"]);

export default function PushToErp({ factoryId, runId }: { factoryId: string; runId: string }) {
  const { lang } = useLang();
  const conns = useQuery({ queryKey: ["connections", factoryId], queryFn: () => listConnections(factoryId) });
  const targets = (conns.data ?? []).filter(c => WRITE_BACK.has(c.kind));
  const [cid, setCid] = useState("");
  const m = useMutation({ mutationFn: () => pushPlan(factoryId, cid || targets[0].connection_id, runId) });
  if (!targets.length) return null;
  return <span className="inline-flex items-center gap-1.5">
    {targets.length > 1 && <select className="rounded border border-line px-2 py-1.5 text-[13px]" value={cid || targets[0].connection_id} onChange={e => setCid(e.target.value)}>{targets.map(c => <option key={c.connection_id} value={c.connection_id}>{c.name}</option>)}</select>}
    <Btn className="inline-flex items-center gap-1.5 border border-line bg-white text-ink hover:bg-canvas" disabled={m.isPending} onClick={() => m.mutate()}><Icon name="upload" />{m.isPending ? "…" : tr(lang, "إرسال الخطة للـ ERP", "Send plan to ERP")}</Btn>
    {m.data && <span className={`text-[12px] ${m.data.ok ? "text-accent" : "text-red-600"}`}>{m.data.detail}</span>}
  </span>;
}
