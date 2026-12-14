"""v2.0 — run explanation + what-if scenario library."""
import uuid
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.factory import FactorySite
from app.services import explain_service, optimization_service, payload_builder as pb, scenario_library as sl

router = APIRouter(prefix="/api/v1", tags=["scenarios"])


@router.get("/optimization-runs/{run_id}/explanation", tags=["explanation"])
def explain(run_id: uuid.UUID, lang: str = "en", db: Session = Depends(get_db)):
    """Manager-facing narrative of a run in `lang` (ar|en). Deterministic from the result; Gemini only re-phrases when configured."""
    return explain_service.explain_run(optimization_service.get_run(db, run_id), lang)


@router.get("/factories/{factory_id}/scenarios/library")
def scenario_library(factory_id: uuid.UUID, db: Session = Depends(get_db)):
    """Ready-to-run what-if scenarios generated from the plant data, grouped (budget, machines, resources, materials, demand, policy, stress)."""
    if db.get(FactorySite, factory_id) is None:
        raise HTTPException(404, "Factory not found")
    rows = optimization_service.rows_by_entity(db, factory_id)
    if not pb.completeness(rows)["complete"]:
        return {"groups": sl.GROUPS, "scenarios": [], "complete": False}
    payload = optimization_service.build_payload_for_factory(db, factory_id)
    return {"groups": sl.GROUPS, "scenarios": sl.generate(payload), "complete": True}


class BatchRequest(BaseModel):
    scenario_ids: list[str] = []
    scenarios: list[dict] = []          # custom {id, name, overrides}
    template: Optional[str] = None
    method: Literal["auto", "ortools", "baseline"] = "auto"
    base_run_id: Optional[uuid.UUID] = None
    confirmed: bool = False


@router.post("/factories/{factory_id}/scenarios/batch", status_code=201)
def scenario_batch(factory_id: uuid.UUID, body: BatchRequest, db: Session = Depends(get_db)):
    """Run many what-if scenarios (library ids and/or custom overrides) and return the comparison against a base run."""
    if db.get(FactorySite, factory_id) is None:
        raise HTTPException(404, "Factory not found")
    if not body.confirmed:
        raise HTTPException(422, "The manager must confirm the batch (confirmed=true)")
    chosen = list(body.scenarios)
    if body.scenario_ids:
        payload = optimization_service.build_payload_for_factory(db, factory_id)
        lib = {s["id"]: s for s in sl.generate(payload)}
        missing = [i for i in body.scenario_ids if i not in lib]
        if missing:
            raise HTTPException(422, f"Unknown scenario ids: {missing}")
        chosen += [lib[i] for i in body.scenario_ids]
    if not chosen:
        raise HTTPException(422, "No scenarios given")
    if len(chosen) > 40:
        raise HTTPException(422, "At most 40 scenarios per batch")
    return sl.run_batch(db, factory_id, chosen, body.template, body.method, str(body.base_run_id) if body.base_run_id else None)
