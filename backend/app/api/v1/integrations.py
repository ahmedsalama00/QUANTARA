"""v2.0 — ERP / CRM / file / inbound-API connectors per plant.

Flow:  GET /integrations/catalog            → what can be connected and which fields each needs
       POST /factories/{id}/integrations    → create a connection (rest_ingest returns the API key ONCE)
       POST /factories/{id}/integrations/{cid}/test
       POST /factories/{id}/integrations/{cid}/sync      → pull canonical rows and save them (all-or-nothing per table)
       POST /factories/{id}/integrations/{cid}/push/{run_id}  → write the plan back to the ERP (dry-run unless write_back)
       POST /integrations/{cid}/ingest/{entity}  (X-Api-Key) → external system pushes rows to us
       GET  /factories/{id}/integrations/{cid}/events    → audit trail
"""
from __future__ import annotations

import hashlib
import secrets
import uuid
from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.integrations import CATALOG, ConnectorError, get_connector
from app.integrations.base import CANONICAL
from app.models.factory import FactorySite
from app.models.integrations import IntegrationConnection, IntegrationEvent
from app.services import data_service, optimization_service

router = APIRouter(prefix="/api/v1", tags=["integrations"])
SECRET_KEYS = {"api_key", "password", "access_token", "basic_auth"}


def _mask(cfg: dict) -> dict:
    return {k: ("••••" if k in SECRET_KEYS and v else v) for k, v in (cfg or {}).items() if not k.startswith("_")}


def _view(c: IntegrationConnection) -> dict:
    return {"connection_id": str(c.id), "factory_id": str(c.factory_id), "kind": c.kind, "name": c.name, "config": _mask(c.config),
            "status": c.status, "last_sync_at": c.last_sync_at.isoformat() if isinstance(c.last_sync_at, datetime) else c.last_sync_at,
            "last_result": c.last_result, "created_at": c.created_at.isoformat() if isinstance(c.created_at, datetime) else str(c.created_at)}


def _event(db: Session, cid, direction: str, entity: str | None, rows: int, ok: bool, detail: Any = None):
    db.add(IntegrationEvent(connection_id=cid, direction=direction, entity=entity, rows=rows, ok=1 if ok else 0, detail=detail))


def _get(db: Session, factory_id, cid) -> IntegrationConnection:
    c = db.get(IntegrationConnection, cid)
    if c is None or str(c.factory_id) != str(factory_id):
        raise HTTPException(404, "Connection not found")
    return c


def _save_tables(db: Session, factory_id, tables: dict[str, list[dict]], replace: bool) -> dict:
    """Save in dependency order; each table is all-or-nothing (data_service rejects the whole table if one row is bad)."""
    order = [e for e in CANONICAL if e in tables]
    report = {"inserted": {}, "errors": {}}
    for e in order:
        rows = tables[e]
        if not rows:
            continue
        if replace:
            data_service.clear_rows(db, factory_id, e)
        res = data_service.save_rows(db, factory_id, e, rows)
        report["inserted"][e] = res.get("inserted", 0)
        if res.get("errors"):
            report["errors"][e] = res["errors"][:20]
    return report


@router.get("/integrations/catalog")
def catalog():
    return {"connectors": CATALOG, "canonical_tables": CANONICAL,
            "inbound_contract": {"method": "POST", "path": "/api/v1/integrations/{connection_id}/ingest/{entity}", "header": "X-Api-Key", "body": {"rows": [{"...": "canonical columns, see GET /factories/{id}/data/schema"}], "replace": False}}}


class ConnectionCreate(BaseModel):
    kind: str
    name: str = Field(min_length=1)
    config: dict[str, Any] = Field(default_factory=dict)


@router.get("/factories/{factory_id}/integrations")
def list_connections(factory_id: uuid.UUID, db: Session = Depends(get_db)):
    if db.get(FactorySite, factory_id) is None:
        raise HTTPException(404, "Factory not found")
    rows = db.scalars(select(IntegrationConnection).where(IntegrationConnection.factory_id == factory_id)).all()
    return {"connections": [_view(c) for c in rows]}


@router.post("/factories/{factory_id}/integrations", status_code=201)
def create_connection(factory_id: uuid.UUID, body: ConnectionCreate, db: Session = Depends(get_db)):
    if db.get(FactorySite, factory_id) is None:
        raise HTTPException(404, "Factory not found")
    try:
        get_connector(body.kind, dict(body.config))        # validates kind + required fields
    except ConnectorError as e:
        raise HTTPException(422, str(e))
    c = IntegrationConnection(factory_id=factory_id, kind=body.kind, name=body.name, config=dict(body.config), status="configured")
    api_key = None
    if body.kind == "rest_ingest":
        api_key = "qk_" + secrets.token_urlsafe(32)
        c.api_key_hash = hashlib.sha256(api_key.encode()).hexdigest()
    db.add(c); db.commit(); db.refresh(c)
    out = _view(c)
    if api_key:
        out["api_key"] = api_key          # shown once; only the hash is stored
        out["ingest_url"] = f"/api/v1/integrations/{c.id}/ingest/{{entity}}"
    return out


@router.delete("/factories/{factory_id}/integrations/{cid}", status_code=204)
def delete_connection(factory_id: uuid.UUID, cid: uuid.UUID, db: Session = Depends(get_db)):
    c = _get(db, factory_id, cid)
    for ev in db.scalars(select(IntegrationEvent).where(IntegrationEvent.connection_id == cid)).all():
        db.delete(ev)
    db.delete(c); db.commit()


@router.post("/factories/{factory_id}/integrations/{cid}/test")
def test_connection(factory_id: uuid.UUID, cid: uuid.UUID, db: Session = Depends(get_db)):
    c = _get(db, factory_id, cid)
    try:
        res = get_connector(c.kind, dict(c.config)).test_connection()
    except Exception as e:  # noqa: BLE001
        res = {"ok": False, "detail": str(e)}
    c.status = "ok" if res["ok"] else "error"; c.last_result = res
    _event(db, c.id, "test", None, 0, res["ok"], res); db.commit()
    return res


class SyncRequest(BaseModel):
    entities: Optional[list[str]] = None
    replace: bool = True


@router.post("/factories/{factory_id}/integrations/{cid}/sync")
def sync(factory_id: uuid.UUID, cid: uuid.UUID, body: SyncRequest | None = None, db: Session = Depends(get_db)):
    body = body or SyncRequest()
    c = _get(db, factory_id, cid)
    if c.kind == "rest_ingest":
        raise HTTPException(422, "Inbound connector: the external system pushes rows; nothing to pull")
    try:
        tables = get_connector(c.kind, dict(c.config)).pull(body.entities)
    except Exception as e:  # noqa: BLE001
        c.status = "error"; c.last_result = {"ok": False, "detail": str(e)}
        _event(db, c.id, "pull", None, 0, False, {"error": str(e)}); db.commit()
        raise HTTPException(502, f"Connector failed: {e}")
    report = _save_tables(db, factory_id, tables, body.replace)
    ok = not report["errors"]
    c.status = "ok" if ok else "error"; c.last_sync_at = datetime.now(timezone.utc); c.last_result = report
    for e, n in report["inserted"].items():
        _event(db, c.id, "pull", e, n, e not in report["errors"], report["errors"].get(e))
    db.commit()
    return {"ok": ok, **report, "pulled_tables": list(tables)}


@router.post("/factories/{factory_id}/integrations/{cid}/push/{run_id}")
def push_plan(factory_id: uuid.UUID, cid: uuid.UUID, run_id: uuid.UUID, db: Session = Depends(get_db)):
    c = _get(db, factory_id, cid)
    run = optimization_service.get_run(db, run_id)
    if str(run["factory_id"]) != str(factory_id):
        raise HTTPException(404, "Run not found for this factory")
    try:
        res = get_connector(c.kind, dict(c.config)).push_plan(run)
    except Exception as e:  # noqa: BLE001
        res = {"ok": False, "detail": str(e)}
    _event(db, c.id, "push", "plan", len((res.get("documents") or {}).get("production_orders", [])), res.get("ok", False), {"run_id": str(run_id), "detail": res.get("detail")})
    db.commit()
    return res


class IngestBody(BaseModel):
    rows: list[dict[str, Any]]
    replace: bool = False


@router.post("/integrations/{cid}/ingest/{entity}", status_code=201)
def ingest(cid: uuid.UUID, entity: str, body: IngestBody, x_api_key: str = Header(default=""), db: Session = Depends(get_db)):
    """Inbound contract for any external system. Validated exactly like a manual save; a bad row rejects the table."""
    c = db.get(IntegrationConnection, cid)
    if c is None or c.kind != "rest_ingest":
        raise HTTPException(404, "Connection not found")
    if not x_api_key or hashlib.sha256(x_api_key.encode()).hexdigest() != c.api_key_hash:
        raise HTTPException(401, "Invalid X-Api-Key")
    if entity not in CANONICAL:
        raise HTTPException(422, f"Unknown entity {entity}; one of {CANONICAL}")
    report = _save_tables(db, c.factory_id, {entity: body.rows}, body.replace)
    ok = not report["errors"]
    c.status = "ok" if ok else "error"; c.last_sync_at = datetime.now(timezone.utc); c.last_result = report
    _event(db, c.id, "inbound", entity, report["inserted"].get(entity, 0), ok, report["errors"].get(entity)); db.commit()
    if not ok:
        raise HTTPException(422, {"message": "Rows rejected", "errors": report["errors"][entity]})
    return {"ok": True, "inserted": report["inserted"].get(entity, 0)}


@router.get("/factories/{factory_id}/integrations/{cid}/events")
def events(factory_id: uuid.UUID, cid: uuid.UUID, db: Session = Depends(get_db)):
    _get(db, factory_id, cid)
    rows = db.scalars(select(IntegrationEvent).where(IntegrationEvent.connection_id == cid).order_by(IntegrationEvent.created_at.desc())).all()
    return {"events": [{"id": str(e.id), "direction": e.direction, "entity": e.entity, "rows": e.rows, "ok": bool(e.ok), "detail": e.detail,
                        "created_at": e.created_at.isoformat() if isinstance(e.created_at, datetime) else str(e.created_at)} for e in rows[:200]]}
