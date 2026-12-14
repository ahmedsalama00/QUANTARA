"""What-if scenario library.

`generate(payload, industry_profile)` builds a catalogue of ready-to-run scenarios from the plant's own data:
budget ladder, every machine down / with an extra shift, every shared resource ±, every material supplier limit ±,
demand ±, price ±, demand-policy switch, and a few combined "stress" scenarios. Each scenario is a name + the
`overrides` dict that `payload_builder.apply_overrides` already understands, so running one is identical to a manual
what-if. `run_batch` solves a list of them sequentially and returns the comparison table.

Override keys supported (payload_builder.apply_overrides): budget, demand_policy, shortage_penalty,
machine_capacity {code: hours}, resource_capacity {code: cap}, demand_scale, price_scale, purchase_limit {code: limit},
time_limit_seconds.
"""
from __future__ import annotations

import uuid

from sqlalchemy.orm import Session

from app.schemas.runs import RunCreate
from app.services import optimization_service, run_tools

GROUPS = {
    "budget": ("الميزانية", "Budget"),
    "machines": ("الماكينات والخطوط", "Machines & lines"),
    "resources": ("الموارد المشتركة", "Shared resources"),
    "materials": ("الخامات والموردين", "Materials & suppliers"),
    "demand": ("الطلب والأسعار", "Demand & prices"),
    "policy": ("سياسة الطلب", "Demand policy"),
    "stress": ("اختبارات ضغط مركّبة", "Combined stress tests"),
}


def _s(sid: str, group: str, ar: str, en: str, overrides: dict, why_ar: str, why_en: str) -> dict:
    return {"id": sid, "group": group, "name": {"ar": ar, "en": en}, "overrides": overrides, "why": {"ar": why_ar, "en": why_en}}


def generate(payload: dict) -> list[dict]:
    out: list[dict] = []
    B = float(payload.get("budget") or 0)
    cur = payload.get("currency", "")
    # --- budget ladder
    for pct in (-30, -20, -10, 10, 20, 30, 50):
        if B > 0:
            out.append(_s(f"budget_{pct:+d}", "budget", f"الميزانية {pct:+d}%", f"Budget {pct:+d}%", {"budget": round(B * (1 + pct / 100), 2)},
                          f"يبين قيمة كل جنيه إضافي أو كام هتخسر لو الكاش قل.", f"Shows what each extra {cur or 'unit of cash'} is worth, or how much is lost when cash is tighter."))
    # --- machines
    for m in payload.get("machines", []):
        cap = float(m.get("capacity_hours") or 0)
        out.append(_s(f"machine_down_{m['id']}", "machines", f"ماكينة {m['id']} واقفة", f"{m['id']} down", {"machine_capacity": {m["id"]: 0}},
                      "خطة الطوارئ لو الماكينة دي وقعت الأسبوع ده.", "Contingency plan if this machine fails this period."))
        out.append(_s(f"machine_shift_{m['id']}", "machines", f"وردية إضافية على {m['id']} (+50%)", f"Extra shift on {m['id']} (+50%)", {"machine_capacity": {m["id"]: round(cap * 1.5, 2)}},
                      "هل الوردية الزيادة تستاهل؟ قارن الربح بتكلفة الوردية.", "Is the extra shift worth it? Compare the profit delta with the shift cost."))
        out.append(_s(f"machine_half_{m['id']}", "machines", f"{m['id']} بنص السعة (صيانة)", f"{m['id']} at half capacity (maintenance)", {"machine_capacity": {m["id"]: round(cap * 0.5, 2)}},
                      "تأثير صيانة مجدولة على الخطة.", "Effect of a planned maintenance window."))
    # --- resources
    for r in payload.get("resources", []):
        cap = float(r.get("capacity") or 0)
        for pct in (-20, 20):
            out.append(_s(f"resource_{r['id']}_{pct:+d}", "resources", f"{r['id']} {pct:+d}%", f"{r['id']} {pct:+d}%", {"resource_capacity": {r["id"]: round(cap * (1 + pct / 100), 4)}},
                          "قيمة الكهرباء/العمالة/الصهر/الخزانات الإضافية أو تأثير نقصها.", "Value of extra energy / labour / furnace / tank capacity, or the effect of losing some."))
    # --- materials
    for k in payload.get("materials", []):
        lim = float(k.get("purchase_limit") or 0)
        out.append(_s(f"supplier2_{k['id']}", "materials", f"مورد تاني لـ {k['id']} (حد الشراء ×2)", f"Second supplier for {k['id']} (limit ×2)", {"purchase_limit": {k["id"]: round(lim * 2, 4)}},
                      "هل الخامة دي هي اللي بتحدّك؟ لو الربح زاد، المورد التاني يستاهل.", "Is this material the bottleneck? If profit rises, a second supplier pays off."))
        out.append(_s(f"shortage_{k['id']}", "materials", f"نقص توريد {k['id']} (−40%)", f"Supply shortage of {k['id']} (−40%)", {"purchase_limit": {k["id"]: round(lim * 0.6, 4)}},
                      "مرونة الخطة لو المورد قصّر.", "Resilience of the plan if the supplier under-delivers."))
    # --- demand & prices
    for pct in (-20, -10, 10, 20, 30):
        out.append(_s(f"demand_{pct:+d}", "demand", f"الطلب {pct:+d}%", f"Demand {pct:+d}%", {"demand_scale": 1 + pct / 100},
                      "موسم أعلى أو أضعف: هل عندنا سعة؟ وهل نشتري أكتر؟", "Stronger or weaker season: do we have the capacity, and should we buy more?"))
    for pct in (-10, 10, 15):
        out.append(_s(f"price_{pct:+d}", "demand", f"الأسعار {pct:+d}%", f"Prices {pct:+d}%", {"price_scale": 1 + pct / 100},
                      "حساسية الخطة لتغيير السعر — المزيج بيتغيّر ولا الربح بس؟", "Price sensitivity — does the product mix change or only the profit?"))
    # --- policy
    cur_policy = payload.get("demand_policy", "shortage_allowed")
    other = "must_fulfil" if cur_policy == "shortage_allowed" else "shortage_allowed"
    out.append(_s(f"policy_{other}", "policy", f"سياسة الطلب: {other}", f"Demand policy: {other}", {"demand_policy": other},
                  "هل نقدر نلبّي كل الطلب؟ وبكام؟", "Can all demand be met, and at what cost?"))
    for pen in (0, 50):
        out.append(_s(f"penalty_{pen}", "policy", f"غرامة العجز = {pen}", f"Shortage penalty = {pen}", {"shortage_penalty": pen},
                      "كام الخطة بتتغيّر لما نغلّي أو نرخّص تكلفة خسارة العميل؟", "How much the plan changes when losing a customer is priced higher or lower."))
    # --- stress combos
    if payload.get("machines"):
        biggest = max(payload["machines"], key=lambda m: float(m.get("capacity_hours") or 0))
        out.append(_s("stress_peak_season", "stress", "موسم ذروة: طلب +20% وميزانية +10%", "Peak season: demand +20%, budget +10%",
                      {"demand_scale": 1.2, "budget": round(B * 1.1, 2)}, "هل نقدر ناخد الموسم؟", "Can we take the season?"))
        out.append(_s("stress_cash_crunch", "stress", "ضغط سيولة: ميزانية −25% وكل الطلب لازم يتلبّى", "Cash crunch: budget −25% with must_fulfil",
                      {"budget": round(B * 0.75, 2), "demand_policy": "must_fulfil"}, "أسوأ حالة للكاش.", "Worst case for cash."))
        out.append(_s("stress_breakdown_peak", "stress", f"عطل {biggest['id']} في موسم الطلب +10%", f"{biggest['id']} down during demand +10%",
                      {"machine_capacity": {biggest["id"]: 0}, "demand_scale": 1.1}, "أكبر ماكينة تقع في أسوأ وقت.", "The biggest machine fails at the worst time."))
    return out


def run_batch(db: Session, factory_id: uuid.UUID, scenarios: list[dict], template: str | None, method: str, base_run_id: str | None = None) -> dict:
    """Solve each scenario as a normal run (manager confirmation is implied by pressing Run in the UI) and compare."""
    run_ids: list[str] = []
    if base_run_id:
        run_ids.append(str(base_run_id))
    else:
        rid, _ = optimization_service.create_run(db, RunCreate(factory_id=factory_id, confirmed=True, template=template, method=method, scenario_name="Base", overrides={}))
        run_ids.append(str(rid))
    results = []
    for sc in scenarios:
        name = sc.get("name", {})
        label = name.get("en") if isinstance(name, dict) else str(name or sc.get("id"))
        rid, status = optimization_service.create_run(db, RunCreate(factory_id=factory_id, confirmed=True, template=template, method=method, scenario_name=label, overrides=sc.get("overrides") or {}))
        run_ids.append(str(rid))
        results.append({"scenario_id": sc.get("id"), "run_id": str(rid), "status": status})
    runs = [optimization_service.get_run(db, uuid.UUID(r)) for r in run_ids]
    cmp = run_tools.compare(runs)
    return {"base_run_id": run_ids[0], "runs": results, "compare": cmp}
