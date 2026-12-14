"""v2.2 — Administration: runtime settings (AI key, model, mode, organisation, plan) editable from the UI.

    GET  /api/v1/admin/settings          current values (secrets masked) + where each comes from (db | env)
    PUT  /api/v1/admin/settings          {gemini_api_key?, gemini_model_name?, ai_mode?, org_name?, plan_tier?}
    POST /api/v1/admin/settings/test-ai  one tiny Gemini call with the stored key -> {ok, detail}

Values are stored in `app_settings`, applied to the process immediately (settings object + environment, which is
what the AI module reads) and re-applied at startup (`apply_from_db`). Protected by the same API token as everything else.
"""
from __future__ import annotations
import os
from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.models.settings import AppSetting

router = APIRouter(prefix="/api/v1", tags=["admin"])

EDITABLE = {"GEMINI_API_KEY": "gemini_api_key", "GEMINI_MODEL_NAME": "gemini_model_name", "AI_MODE": "ai_mode", "ORG_NAME": "org_name", "PLAN_TIER": "plan_tier"}
SECRET = {"GEMINI_API_KEY"}
ALLOWED = {"AI_MODE": {"auto", "gemini", "offline"}, "PLAN_TIER": {"starter", "growth", "enterprise"}}


def _apply(key: str, value: str) -> None:
    setattr(settings, key, value)
    if value:
        os.environ[key] = value
    else:
        os.environ.pop(key, None)


def apply_from_db(db: Session) -> int:
    """Called at startup: DB rows override environment defaults."""
    n = 0
    for row in db.scalars(select(AppSetting)).all():
        if row.key in EDITABLE:
            _apply(row.key, row.value); n += 1
    return n


def _mask(v: str) -> str:
    return "" if not v else ("•" * 8 + v[-4:] if len(v) > 8 else "•" * len(v))


class SettingsBody(BaseModel):
    gemini_api_key: Optional[str] = None
    gemini_model_name: Optional[str] = None
    ai_mode: Optional[str] = None
    org_name: Optional[str] = None
    plan_tier: Optional[str] = None


@router.get("/admin/settings")
def get_settings(db: Session = Depends(get_db)):
    stored = {r.key for r in db.scalars(select(AppSetting)).all()}
    out = {}
    for key, name in EDITABLE.items():
        val = getattr(settings, key, "") or ""
        out[name] = {"value": _mask(val) if key in SECRET else val, "set": bool(val), "source": "db" if key in stored else "env"}
    return {"settings": out, "ai_available": bool(settings.GEMINI_API_KEY) and settings.AI_MODE != "offline"}


@router.put("/admin/settings")
def put_settings(body: SettingsBody, db: Session = Depends(get_db)):
    changed = []
    for key, name in EDITABLE.items():
        val = getattr(body, name)
        if val is None:
            continue
        val = val.strip()
        if key in ALLOWED and val and val not in ALLOWED[key]:
            from fastapi import HTTPException
            raise HTTPException(422, f"{name} must be one of {sorted(ALLOWED[key])}")
        row = db.get(AppSetting, key)
        if row is None:
            db.add(AppSetting(key=key, value=val))
        else:
            row.value = val
        _apply(key, val); changed.append(name)
    db.commit()
    return {"ok": True, "changed": changed, **get_settings(db)}


@router.post("/admin/settings/test-ai")
def test_ai():
    if not settings.GEMINI_API_KEY:
        return {"ok": False, "detail": "no Gemini API key stored"}
    try:
        from app.ai.gemini_client import GeminiClient
        res = GeminiClient().generate_structured_extraction("You answer with JSON only.", "Reply with the JSON object {\"ok\": true} and nothing else.")
        return {"ok": True, "detail": str(res)[:200], "model": settings.GEMINI_MODEL_NAME}
    except Exception as exc:  # noqa: BLE001
        return {"ok": False, "detail": str(exc)[:300]}
