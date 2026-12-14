"""v2.2 — runtime settings from the Administration page: persist, mask, apply to process + env, validate, test-ai guard."""
import os, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ["DATABASE_URL"] = "sqlite:///./test_admin.db"
os.environ["AI_MODE"] = "offline"
try: os.remove("test_admin.db")
except FileNotFoundError: pass

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402
from app.core.config import settings  # noqa: E402
from app.api.v1.admin import apply_from_db  # noqa: E402
from app.db.session import SessionLocal  # noqa: E402

client = TestClient(app)
API = "/api/v1"


def test_get_defaults_come_from_env():
    r = client.get(f"{API}/admin/settings"); assert r.status_code == 200
    s = r.json()["settings"]
    assert s["ai_mode"]["value"] == "offline" and s["ai_mode"]["source"] == "env"
    assert s["gemini_api_key"]["set"] is False and r.json()["ai_available"] is False


def test_put_persists_masks_and_applies():
    r = client.put(f"{API}/admin/settings", json={"gemini_api_key": "AIzaSyTESTKEY1234", "ai_mode": "auto", "org_name": "Delta Steel"})
    assert r.status_code == 200, r.text
    j = r.json(); assert set(j["changed"]) == {"gemini_api_key", "ai_mode", "org_name"}
    assert j["settings"]["gemini_api_key"]["value"].endswith("1234") and "AIza" not in j["settings"]["gemini_api_key"]["value"]
    assert j["settings"]["gemini_api_key"]["source"] == "db" and j["ai_available"] is True
    assert settings.GEMINI_API_KEY == "AIzaSyTESTKEY1234" and os.environ["GEMINI_API_KEY"] == "AIzaSyTESTKEY1234" and settings.ORG_NAME == "Delta Steel"
    assert client.get(f"{API}/account/overview").json()["organisation"] == "Delta Steel"
    # clearing removes it from the environment too
    client.put(f"{API}/admin/settings", json={"gemini_api_key": ""})
    assert "GEMINI_API_KEY" not in os.environ and settings.GEMINI_API_KEY == ""


def test_validation_and_reapply_at_startup():
    assert client.put(f"{API}/admin/settings", json={"plan_tier": "platinum"}).status_code == 422
    client.put(f"{API}/admin/settings", json={"plan_tier": "growth", "ai_mode": "offline"})
    settings.PLAN_TIER = "enterprise"
    db = SessionLocal()
    try: assert apply_from_db(db) >= 2
    finally: db.close()
    assert settings.PLAN_TIER == "growth"
    assert client.get(f"{API}/account/overview").json()["plan"]["tier"] == "growth"


def test_test_ai_without_key_is_graceful():
    client.put(f"{API}/admin/settings", json={"gemini_api_key": ""})
    r = client.post(f"{API}/admin/settings/test-ai"); assert r.status_code == 200 and r.json()["ok"] is False
