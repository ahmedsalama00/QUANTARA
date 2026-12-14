"""Explain an optimization run to the manager, in Arabic or English.

Design rule (same as the rest of the AI layer): the narrative is produced DETERMINISTICALLY from the solver result —
every sentence is backed by a number in `run["result"]`. When a Gemini key is configured the text is only re-phrased
for fluency; Gemini receives the finished facts and is instructed not to add, drop or change any figure. If Gemini is
unavailable the deterministic text is returned as-is, so the feature always works.

    explain_run(run, lang="ar"|"en") -> {"language", "headline", "sections": [{"title", "text"}], "facts": {...}, "engine": "rules"|"gemini"}
"""
from __future__ import annotations

from app.core.config import settings


def _n(v, d=0):
    if v is None:
        return "—"
    try:
        v = float(v)
    except (TypeError, ValueError):
        return str(v)
    return f"{v:,.{d}f}" if abs(v) >= 100 or d == 0 else f"{v:,.{d}f}"


def _pct(v):
    return "—" if v is None else f"{float(v):.1f}%"


TEMPLATE_NAME = {
    "maximize_profit_v1": ("تعظيم الربح", "maximize profit"),
    "minimize_cost_v1": ("تقليل التكلفة", "minimize total cost"),
    "maximize_output_v1": ("تعظيم الإنتاج", "maximize output"),
    "meet_demand_v1": ("تغطية كل الطلب داخل الميزانية", "meet all demand within budget"),
}
CONSTRAINT_NAME = {
    "capacity": ("سعة الماكينة / الخط", "machine / line capacity"),
    "resource": ("مورد مشترك", "shared resource"),
    "material": ("توازن الخامات", "material balance"),
    "purchase": ("حد الشراء من المورد", "supplier purchase limit"),
    "transport": ("سعة النقل للمنطقة", "transport capacity"),
    "budget": ("الميزانية", "budget"),
    "demand": ("الطلب", "demand"),
    "balance": ("توازن الإنتاج والشحن", "production/shipping balance"),
}


def _facts(run: dict) -> dict:
    r = run.get("result") or {}
    f = r.get("financials") or {}
    inp = run.get("input") or {}
    cur = inp.get("currency", "")
    total_cost = sum(float(f.get(k) or 0) for k in ("production_cost", "material_purchase_cost", "resource_cost", "transport_cost", "shortage_penalty"))
    util = r.get("utilization") or []
    res_use = r.get("resource_use") or []
    ship = r.get("shipments") or []
    unmet = [s for s in ship if float(s.get("unmet") or 0) > 0]
    demand_total = sum(float(s.get("demand") or 0) for s in ship)
    served_total = sum(float(s.get("quantity") or 0) for s in ship)
    binding = list(r.get("binding_constraints") or [])
    plan = r.get("production_plan") or []
    by_product: dict[str, float] = {}
    for l in plan:
        by_product[l["product"]] = by_product.get(l["product"], 0) + float(l.get("quantity") or 0)
    top_products = sorted(by_product.items(), key=lambda x: -x[1])[:5]
    zero_products = [p["id"] for p in inp.get("products", []) if by_product.get(p["id"], 0) <= 1e-9]
    purchases = [m for m in (r.get("material_usage") or []) if float(m.get("purchased") or 0) > 0]
    at_limit = [m for m in purchases if m.get("purchase_limit") is not None and float(m["purchased"]) >= float(m["purchase_limit"]) - 1e-6]
    costs = {"production_cost": f.get("production_cost"), "material_purchase_cost": f.get("material_purchase_cost"), "resource_cost": f.get("resource_cost"), "transport_cost": f.get("transport_cost"), "shortage_penalty": f.get("shortage_penalty")}
    biggest = max(((k, float(v or 0)) for k, v in costs.items()), key=lambda x: x[1], default=(None, 0))
    return {
        "status": r.get("status"), "method": r.get("method"), "template": run.get("template") or r.get("template"),
        "objective_label": r.get("objective_label"), "objective_sense": r.get("objective_sense"), "objective_value": r.get("objective_value"),
        "currency": cur, "revenue": f.get("revenue"), "profit": f.get("profit"), "total_cost": round(total_cost, 2),
        "budget": inp.get("budget"), "budget_used_pct": f.get("budget_used_pct"), "costs": costs, "biggest_cost": biggest,
        "utilization": util, "resource_use": res_use, "binding": binding,
        "demand_total": demand_total, "served_total": served_total, "fill_rate": (100 * served_total / demand_total) if demand_total else None,
        "unmet": unmet, "top_products": top_products, "zero_products": zero_products, "purchases": purchases, "purchases_at_limit": at_limit,
        "diagnostics": r.get("diagnostics") or {}, "solve_time_ms": r.get("solve_time_ms"), "horizon": inp.get("horizon_label", "week"),
        "demand_policy": inp.get("demand_policy"),
    }


def _kind(name: str) -> str:
    return name.split("[")[0]


def _rules_en(x: dict) -> tuple[str, list[dict]]:
    cur = x["currency"]; tpl = TEMPLATE_NAME.get(x["template"], ("", x["template"] or "the chosen objective"))[1]
    S = []
    if x["status"] == "INFEASIBLE":
        head = "No plan can satisfy all the limits you entered."
        why = x["diagnostics"].get("summary") or []
        S.append({"title": "What happened", "text": f"The engine was asked to {tpl}, but the combination of demand, capacity, material limits and budget has no feasible solution. " + (" ".join(why) if why else "")})
        if x["diagnostics"].get("hint"):
            S.append({"title": "What to change", "text": x["diagnostics"]["hint"]})
        S.append({"title": "Next step", "text": "Open Scenarios and relax one limit at a time (switch demand policy to shortage_allowed, add machine hours, raise the budget, or reduce the demand of one product) to see which change restores a feasible plan."})
        return head, S
    sense = "highest" if x["objective_sense"] == "max" else "lowest"
    obj = {"profit": "profit", "total_cost": "total cost", "units_delivered": "delivered units"}.get(x["objective_label"], x["objective_label"] or "objective")
    proven = "proven optimal" if x["status"] == "OPTIMAL" else ("feasible but not proven optimal" if x["status"] in ("FEASIBLE", "TIME_LIMIT") else x["status"])
    unit = cur if obj != "delivered units" else "units"
    head = f"The {proven} plan reaches a {obj} of {_n(x['objective_value'])} {unit} for this {x['horizon']}."
    S.append({"title": "Result", "text": f"Objective: {tpl}. Revenue {_n(x['revenue'])} {cur}, total cost {_n(x['total_cost'])} {cur}, profit {_n(x['profit'])} {cur}. "
              f"Budget used: {_pct(x['budget_used_pct'])} of {_n(x['budget'])} {cur}. Status {x['status']} ({'exact solver' if x['method'] != 'heuristic_fallback' else 'heuristic fallback — OR-Tools not installed'}), "
              f"solved in {_n((x['solve_time_ms'] or 0) / 1000, 2)} s."})
    if x["top_products"]:
        parts = ", ".join(f"{p} {_n(q)}" for p, q in x["top_products"])
        zero = f" Not produced at all: {', '.join(x['zero_products'])} — their margin per scarce hour or material is lower than the alternatives." if x["zero_products"] else ""
        S.append({"title": "What to produce", "text": f"Largest quantities: {parts}.{zero}"})
    if x["binding"]:
        kinds = {}
        for b in x["binding"]:
            kinds.setdefault(_kind(b), []).append(b)
        txt = []
        for k, names in kinds.items():
            txt.append(f"{CONSTRAINT_NAME.get(k, (k, k))[1]} ({', '.join(names[:4])}{'…' if len(names) > 4 else ''})")
        S.append({"title": "What limits the plan", "text": "These limits are fully used (zero slack), so they are what stops the result from being better: " + "; ".join(txt) + ". Adding capacity anywhere else would not change the result."})
    full = [u for u in x["utilization"] if float(u.get("pct") or 0) >= 99.5]
    idle = [u for u in x["utilization"] if float(u.get("pct") or 0) < 50]
    ut = ", ".join(f"{u['machine']} {_pct(u['pct'])}" for u in x["utilization"])
    extra = ""
    if full:
        extra += f" Running at the limit: {', '.join(u['machine'] for u in full)}."
    if idle:
        extra += f" Under half used: {', '.join(u['machine'] for u in idle)} — spare capacity that cannot be converted into more profit under the current limits."
    if x["utilization"]:
        S.append({"title": "Machines", "text": f"Utilization: {ut}.{extra}"})
    if x["resource_use"]:
        rt = ", ".join(f"{u['resource']} {_pct(u['pct'])}" for u in x["resource_use"])
        rf = [u["resource"] for u in x["resource_use"] if float(u.get("pct") or 0) >= 99.5]
        S.append({"title": "Shared resources", "text": f"{rt}." + (f" Fully consumed: {', '.join(rf)} — this is the real bottleneck of the plant this period." if rf else "")})
    if x["demand_total"]:
        if x["unmet"]:
            lines = ", ".join(f"{s['product']}→{s['region']} short {_n(s['unmet'])} of {_n(s['demand'])}" for s in x["unmet"][:6])
            S.append({"title": "Demand", "text": f"Fill rate {_pct(x['fill_rate'])}: {_n(x['served_total'])} of {_n(x['demand_total'])} units served. Unmet: {lines}. "
                      f"Under the policy '{x['demand_policy']}' the engine leaves demand unmet only when serving it would cost more than the shortage penalty or is impossible within the limits above."})
        else:
            S.append({"title": "Demand", "text": f"All demand is served: {_n(x['served_total'])} units, fill rate 100%."})
    if x["purchases"]:
        pl = ", ".join(f"{m['material']} {_n(m['purchased'])}" for m in x["purchases"][:6])
        lim = f" At the supplier limit: {', '.join(m['material'] for m in x['purchases_at_limit'])} — a second supplier or a larger shipment would raise the result." if x["purchases_at_limit"] else ""
        S.append({"title": "Procurement", "text": f"Buy this period: {pl}.{lim}"})
    k, v = x["biggest_cost"]
    if k:
        name = {"production_cost": "conversion (machine time)", "material_purchase_cost": "raw-material purchases", "resource_cost": "shared resources (energy / labour / furnace / tanks)", "transport_cost": "transport", "shortage_penalty": "shortage penalties"}[k]
        S.append({"title": "Where the money goes", "text": f"The largest cost block is {name}: {_n(v)} {cur} ({_pct(100 * v / x['total_cost'] if x['total_cost'] else 0)} of total cost). Negotiating that line has the biggest effect on margin."})
    S.append({"title": "Recommended next step", "text": "Run the what-if library in Scenarios: it will show how much one extra shift on the binding machine, a 10% larger budget or a second supplier for the limiting material is worth — each as a solved plan, not an estimate."})
    return head, S


def _rules_ar(x: dict) -> tuple[str, list[dict]]:
    cur = x["currency"]; tpl = TEMPLATE_NAME.get(x["template"], (x["template"] or "الهدف المختار", ""))[0]
    S = []
    if x["status"] == "INFEASIBLE":
        head = "مفيش خطة تقدر تحقق كل القيود اللي دخلتها."
        why = x["diagnostics"].get("summary") or []
        S.append({"title": "اللي حصل", "text": f"المحرك اتطلب منه {tpl}، لكن الطلب والسعات وحدود الخامات والميزانية مع بعض ملهمش حل ممكن. " + (" ".join(why) if why else "")})
        if x["diagnostics"].get("hint"):
            S.append({"title": "تغيّر إيه", "text": x["diagnostics"]["hint"]})
        S.append({"title": "الخطوة الجاية", "text": "افتح السيناريوهات وخفّف قيد واحد كل مرة (سياسة الطلب shortage_allowed، زوّد ساعات ماكينة، زوّد الميزانية، أو قلّل طلب منتج) عشان تشوف أنهي تغيير بيرجّع خطة ممكنة."})
        return head, S
    obj = {"profit": "ربح", "total_cost": "تكلفة إجمالية", "units_delivered": "وحدات مسلَّمة"}.get(x["objective_label"], x["objective_label"] or "الهدف")
    proven = "مثلى ومثبتة" if x["status"] == "OPTIMAL" else ("صالحة بس الأمثلية مش مثبتة" if x["status"] in ("FEASIBLE", "TIME_LIMIT") else x["status"])
    unit = cur if x["objective_label"] != "units_delivered" else "وحدة"
    period = "الأسبوع" if x["horizon"] == "week" else x["horizon"]
    head = f"الخطة {proven}: {obj} {_n(x['objective_value'])} {unit} لـ{period} ده."
    S.append({"title": "النتيجة", "text": f"الهدف: {tpl}. الإيراد {_n(x['revenue'])} {cur}، إجمالي التكلفة {_n(x['total_cost'])} {cur}، الربح {_n(x['profit'])} {cur}. "
              f"استُخدم {_pct(x['budget_used_pct'])} من ميزانية {_n(x['budget'])} {cur}. الحالة {x['status']} ({'حل دقيق' if x['method'] != 'heuristic_fallback' else 'حل تقريبي — OR-Tools مش متثبت'})، في {_n((x['solve_time_ms'] or 0) / 1000, 2)} ثانية."})
    if x["top_products"]:
        parts = "، ".join(f"{p} {_n(q)}" for p, q in x["top_products"])
        zero = f" مفيش إنتاج خالص من: {'، '.join(x['zero_products'])} — هامشها لكل ساعة أو خامة نادرة أقل من البدائل." if x["zero_products"] else ""
        S.append({"title": "ننتج إيه", "text": f"أكبر كميات: {parts}.{zero}"})
    if x["binding"]:
        kinds = {}
        for b in x["binding"]:
            kinds.setdefault(_kind(b), []).append(b)
        txt = "؛ ".join(f"{CONSTRAINT_NAME.get(k, (k, k))[0]} ({', '.join(n[:4])}{'…' if len(n) > 4 else ''})" for k, n in kinds.items())
        S.append({"title": "إيه اللي بيحدّ الخطة", "text": "القيود دي مستهلكة بالكامل (slack = صفر)، فهي اللي مانعة النتيجة تبقى أحسن: " + txt + ". أي زيادة في سعة تانية مش هتغيّر النتيجة."})
    full = [u for u in x["utilization"] if float(u.get("pct") or 0) >= 99.5]
    idle = [u for u in x["utilization"] if float(u.get("pct") or 0) < 50]
    ut = "، ".join(f"{u['machine']} {_pct(u['pct'])}" for u in x["utilization"])
    extra = ""
    if full:
        extra += f" شغالة على آخرها: {'، '.join(u['machine'] for u in full)}."
    if idle:
        extra += f" أقل من النص: {'، '.join(u['machine'] for u in idle)} — سعة فاضية مش هتتحول لربح أكتر تحت القيود الحالية."
    if x["utilization"]:
        S.append({"title": "الماكينات", "text": f"الاستغلال: {ut}.{extra}"})
    if x["resource_use"]:
        rt = "، ".join(f"{u['resource']} {_pct(u['pct'])}" for u in x["resource_use"])
        rf = [u["resource"] for u in x["resource_use"] if float(u.get("pct") or 0) >= 99.5]
        S.append({"title": "الموارد المشتركة", "text": f"{rt}." + (f" مستهلك بالكامل: {'، '.join(rf)} — ده عنق الزجاجة الحقيقي في المصنع الفترة دي." if rf else "")})
    if x["demand_total"]:
        if x["unmet"]:
            lines = "، ".join(f"{s['product']}→{s['region']} عجز {_n(s['unmet'])} من {_n(s['demand'])}" for s in x["unmet"][:6])
            S.append({"title": "الطلب", "text": f"نسبة التلبية {_pct(x['fill_rate'])}: اتسلّم {_n(x['served_total'])} من {_n(x['demand_total'])} وحدة. العجز: {lines}. "
                      f"تحت سياسة '{x['demand_policy']}' المحرك بيسيب طلب من غير تلبية بس لما تلبيته تكلّف أكتر من غرامة العجز أو تكون مستحيلة تحت القيود اللي فوق."})
        else:
            S.append({"title": "الطلب", "text": f"كل الطلب اتلبّى: {_n(x['served_total'])} وحدة، نسبة تلبية 100%."})
    if x["purchases"]:
        pl = "، ".join(f"{m['material']} {_n(m['purchased'])}" for m in x["purchases"][:6])
        lim = f" على حد المورد: {'، '.join(m['material'] for m in x['purchases_at_limit'])} — مورد تاني أو شحنة أكبر هترفع النتيجة." if x["purchases_at_limit"] else ""
        S.append({"title": "المشتريات", "text": f"نشتري الفترة دي: {pl}.{lim}"})
    k, v = x["biggest_cost"]
    if k:
        name = {"production_cost": "التشغيل (وقت الماكينات)", "material_purchase_cost": "شراء الخامات", "resource_cost": "الموارد المشتركة (كهرباء / عمالة / صهر / خزانات)", "transport_cost": "النقل", "shortage_penalty": "غرامات العجز"}[k]
        S.append({"title": "الفلوس بتروح فين", "text": f"أكبر بند تكلفة هو {name}: {_n(v)} {cur} ({_pct(100 * v / x['total_cost'] if x['total_cost'] else 0)} من إجمالي التكلفة). التفاوض على البند ده هو أكبر تأثير على الهامش."})
    S.append({"title": "الخطوة اللي ننصح بيها", "text": "شغّل مكتبة الـ what-if في السيناريوهات: هتوريك وردية زيادة على الماكينة اللي بتحدّك، أو ميزانية أكبر 10%، أو مورد تاني للخامة المحدودة — بتساوي كام، كل واحدة كخطة محلولة مش تقدير."})
    return head, S


def _polish(lang: str, headline: str, sections: list[dict]) -> tuple[str, list[dict], str]:
    """Optional Gemini re-phrasing. Figures must stay identical; on any failure the rules text is returned."""
    if not settings.GEMINI_API_KEY or settings.AI_MODE == "offline":
        return headline, sections, "rules"
    try:
        import json
        from app.ai.gemini_client import GeminiClient
        sys_prompt = ("You are rewriting a factory-planning report for a plant manager. Rewrite the given sections in natural, fluent "
                      + ("Egyptian-standard Arabic" if lang == "ar" else "business English")
                      + ". Keep EVERY number, percentage, unit, product code and constraint name exactly as given. Do not add facts, "
                      "advice or numbers that are not in the input. Return JSON: {\"headline\": str, \"sections\": [{\"title\": str, \"text\": str}]}.")
        out = GeminiClient().generate_structured_extraction(sys_prompt, json.dumps({"headline": headline, "sections": sections}, ensure_ascii=False))
        data = json.loads(out)
        new_secs = data.get("sections") or []
        if not isinstance(new_secs, list) or len(new_secs) != len(sections):
            return headline, sections, "rules"
        # guard: every number present in the rules text must survive
        import re
        nums = set(re.findall(r"\d[\d,\.]*", " ".join(s["text"] for s in sections)))
        kept = set(re.findall(r"\d[\d,\.]*", " ".join(str(s.get("text", "")) for s in new_secs)))
        if not nums.issubset(kept):
            return headline, sections, "rules"
        return str(data.get("headline") or headline), [{"title": str(s.get("title", "")), "text": str(s.get("text", ""))} for s in new_secs], "gemini"
    except Exception:
        return headline, sections, "rules"


def explain_run(run: dict, lang: str = "en") -> dict:
    lang = "ar" if str(lang).lower().startswith("ar") else "en"
    if not run.get("result"):
        return {"language": lang, "headline": "—", "sections": [], "facts": {}, "engine": "rules"}
    x = _facts(run)
    headline, sections = (_rules_ar if lang == "ar" else _rules_en)(x)
    headline, sections, engine = _polish(lang, headline, sections)
    facts = {k: x[k] for k in ("status", "template", "objective_value", "revenue", "profit", "total_cost", "budget_used_pct", "binding", "fill_rate", "zero_products")}
    return {"language": lang, "headline": headline, "sections": sections, "facts": facts, "engine": engine}
