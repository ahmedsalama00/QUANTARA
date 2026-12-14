"""v2.1 — gateway to the QUANTARA JS optimisation engine (engine/server.js).

    GET  /api/v1/engine/catalog                     every model the engine exposes (what it decides, data it needs)
    POST /api/v1/engine/solve/{model_id}            run any catalogue model with a JSON body
    POST /api/v1/engine/discover                    upload CSV/XLSX -> recognised tables, constraint families, payload
    POST /api/v1/engine/discover/solve              same + solve the payload
    POST /api/v1/factories/{id}/engine/scenarios    full 50-scenario batch on the plant data (fast path, no DB runs)

The engine is reached over HTTP (settings.ENGINE_URL). When it is down every route answers 503 ENGINE_UNAVAILABLE.
"""
from __future__ import annotations
import base64
import json
import urllib.error
import urllib.request
import uuid

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.models.factory import FactorySite
from app.services import js_engine, optimization_service, payload_builder as pb

router = APIRouter(prefix="/api/v1", tags=["engine"])


def _call(method: str, path: str, body: dict | None = None, timeout: float = 60) -> dict:
    try:
        if method == "GET":
            with urllib.request.urlopen(js_engine._url(path), timeout=timeout) as r:  # noqa: S310
                return json.loads(r.read().decode("utf-8"))
        return js_engine._post(path, body or {}, timeout)
    except js_engine.EngineUnavailable as e:
        raise HTTPException(503, {"code": "ENGINE_UNAVAILABLE", "message": str(e)})
    except (urllib.error.URLError, OSError) as e:
        raise HTTPException(503, {"code": "ENGINE_UNAVAILABLE", "message": f"engine unreachable: {e}"})


@router.get("/engine/catalog")
def catalog():
    return _call("GET", "/catalog")


@router.get("/engine/health")
def engine_health():
    h = js_engine.engine_health()
    return {"available": h is not None, "engine": h, "url": settings.ENGINE_URL, "solver_backend": settings.SOLVER_BACKEND}


@router.post("/engine/solve/{model_id}")
def solve_model(model_id: str, body: dict, lang: str = "en"):
    if not model_id.replace("_", "").isalnum():
        raise HTTPException(422, "invalid model id")
    return _call("POST", f"/solve/{model_id}?lang={lang}", body)


async def _discover(file: UploadFile, solve: bool, lang: str) -> dict:
    raw = await file.read()
    if not raw:
        raise HTTPException(422, "empty file")
    name = file.filename or "upload.csv"
    body = {"name": name, "xlsx_base64": base64.b64encode(raw).decode()} if name.lower().endswith((".xlsx", ".xlsm")) else {"name": name, "csv": raw.decode("utf-8-sig", errors="replace")}
    return _call("POST", ("/discover/solve" if solve else "/discover") + f"?lang={lang}", body)


@router.post("/engine/discover")
async def discover(file: UploadFile = File(...), lang: str = "en"):
    """Upload one CSV or an XLSX workbook (many sheets). Returns tables, constraint families (with evidence / missing), payload or payload_errors."""
    return await _discover(file, False, lang)


@router.post("/engine/discover/solve")
async def discover_and_solve(file: UploadFile = File(...), lang: str = "en"):
    return await _discover(file, True, lang)


@router.post("/factories/{factory_id}/engine/scenarios")
def plant_scenarios(factory_id: uuid.UUID, body: dict | None = None, db: Session = Depends(get_db)):
    """Solve the whole generated scenario library (or `groups` / `limit` / custom `scenarios`) on the JS engine in one call.
    Nothing is persisted — this is the instant exploration path; use /scenarios/batch to keep runs."""
    if db.get(FactorySite, factory_id) is None:
        raise HTTPException(404, "Factory not found")
    rows = optimization_service.rows_by_entity(db, factory_id)
    if not pb.completeness(rows)["complete"]:
        raise HTTPException(409, {"code": "DATA_INCOMPLETE", "message": "plant tables are incomplete"})
    body = body or {}
    payload = optimization_service.build_payload_for_factory(db, factory_id, body.get("overrides"))
    if body.get("template"):
        payload["template"] = body["template"]
    req = {"payload": payload, "limit": min(int(body.get("limit", 60)), 80)}
    if body.get("groups"):
        req["groups"] = body["groups"]
    if body.get("scenarios"):
        req["scenarios"] = body["scenarios"]
    return _call("POST", "/scenarios/batch", req, timeout=120)
