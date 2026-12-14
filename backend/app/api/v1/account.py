"""v2.0 — account home after login: plan tier, the organisation's plants, connectors, recent runs, enabled services."""
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.models.factory import FactorySite
from app.models.integrations import IntegrationConnection
from app.models.runs import OptimizationRun
from app.services import run_tools, assistant_service

router = APIRouter(prefix="/api/v1", tags=["account"])

# Tiers are configuration, not a billing system: PLAN_TIER on the server decides which services the account sees.
TIERS = {
    "starter": {"name": "Starter", "plants": 1, "users": 1, "services": ["planning", "import", "assistant", "scenarios"], "connectors": ["csv_drop", "rest_ingest"]},
    "growth": {"name": "Growth", "plants": 1, "users": 5, "services": ["planning", "import", "assistant", "scenarios", "scenario_library", "explanations", "api"], "connectors": ["csv_drop", "rest_ingest", "generic_odata"]},
    "enterprise": {"name": "Enterprise", "plants": 999, "users": 999, "services": ["planning", "import", "assistant", "scenarios", "scenario_library", "explanations", "api", "integrations", "audit", "sso"], "connectors": ["csv_drop", "rest_ingest", "generic_odata", "odoo", "sap_b1", "dynamics365"]},
}


@router.get("/account/overview")
def overview(db: Session = Depends(get_db)):
    tier = TIERS.get(settings.PLAN_TIER, TIERS["enterprise"])
    plants = db.scalars(select(FactorySite).order_by(FactorySite.created_at.desc())).all()
    conns = db.scalars(select(IntegrationConnection)).all()
    all_runs = db.scalars(select(OptimizationRun)).all()
    runs_total = len(all_runs)
    by_plant: dict[str, int] = {}
    for r in all_runs:
        by_plant[str(r.factory_id)] = by_plant.get(str(r.factory_id), 0) + 1
    return {
        "organisation": settings.ORG_NAME, "plan": {"tier": settings.PLAN_TIER, **tier},
        "plants": [{"factory_id": str(p.id), "name": p.name, "industry": p.industry, "currency": p.currency, "runs": by_plant.get(str(p.id), 0),
                    "connectors": sum(1 for c in conns if str(c.factory_id) == str(p.id))} for p in plants],
        "connectors": [{"connection_id": str(c.id), "factory_id": str(c.factory_id), "kind": c.kind, "name": c.name, "status": c.status} for c in conns],
        "usage": {"plants": len(plants), "runs": runs_total, "connectors": len(conns)},
        "engine": {"ortools_available": run_tools.ORTOOLS_AVAILABLE, "model_version": run_tools.MODEL_VERSION, "templates": list(run_tools.TEMPLATES)},
        "ai": {"mode": assistant_service._mode(), "explanations": True},
        "auth_required": bool(settings.API_TOKEN),
    }
