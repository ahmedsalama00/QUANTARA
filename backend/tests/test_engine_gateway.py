"""v2.1 — /api/v1/engine/* gateway to the JS engine. The engine is replaced by an in-process fake (urllib patched),
so these tests prove routing, body shaping (CSV vs XLSX upload, plant scenarios) and the 503 behaviour."""
import io, json, os, pathlib, sys
import urllib.error

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ["DATABASE_URL"] = "sqlite:///./test_engine_gw.db"
os.environ["AI_MODE"] = "offline"
try: os.remove("test_engine_gw.db")
except FileNotFoundError: pass

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402
from app.services.demo_data import DATA  # noqa: E402
from app.services import js_engine  # noqa: E402

client = TestClient(app)
API = "/api/v1"
CALLS: list[tuple[str, dict | None]] = []


class _Resp(io.BytesIO):
    def __enter__(self): return self
    def __exit__(self, *a): return False


def fake_engine(req, timeout=None):
    url = req if isinstance(req, str) else req.full_url
    path = url.split("8090", 1)[1]
    body = json.loads(req.data) if not isinstance(req, str) and req.data else None
    CALLS.append((path, body))
    if path.startswith("/health"): out = {"ok": True, "version": "2.1.0", "models": 32}
    elif path.startswith("/catalog"): out = {"models": [{"id": "production"}, {"id": "vrp"}]}
    elif path.startswith("/solve/vrp"): out = {"status": "FEASIBLE", "routes": [], "echo": body}
    elif path.startswith("/discover"): out = {"tables": [{"sheet": "x", "entity": "demand"}], "constraints": [], "payload": None, "payload_errors": ["machines"], "kind": "csv" if "csv" in body else "xlsx"}
    elif path.startswith("/scenarios/batch"): out = {"rows": [{"id": "base"}] * (1 + len(body.get("scenarios", [])) or 1), "n_products": len(body["payload"]["products"]), "limit": body.get("limit"), "groups": body.get("groups")}
    else: raise urllib.error.HTTPError(url, 404, "nf", {}, io.BytesIO(b'{"error":"not found"}'))
    return _Resp(json.dumps(out).encode())


def _patch(fn): js_engine.urllib.request.urlopen = fn  # module-level patch for the whole file


_real = js_engine.urllib.request.urlopen
_patch(fake_engine)


def test_catalog_health_and_solve_model():
    assert client.get(f"{API}/engine/catalog").json()["models"][1]["id"] == "vrp"
    h = client.get(f"{API}/engine/health").json(); assert h["available"] is True and h["engine"]["models"] == 32
    r = client.post(f"{API}/engine/solve/vrp?lang=ar", json={"depot": {"id": "D"}}); assert r.status_code == 200 and r.json()["echo"]["depot"]["id"] == "D"
    assert CALLS[-1][0] == "/solve/vrp?lang=ar"
    assert client.post(f"{API}/engine/solve/bad;id", json={}).status_code == 422
    assert client.post(f"{API}/engine/solve/unknown_model", json={}).status_code == 503  # fake 404 -> EngineUnavailable -> 503


def test_discover_upload_csv_and_xlsx():
    r = client.post(f"{API}/engine/discover", files={"file": ("demand.csv", b"product,region,quantity,price\nA,CAI,1,2", "text/csv")})
    assert r.status_code == 200 and r.json()["kind"] == "csv" and CALLS[-1][1]["csv"].startswith("product")
    r = client.post(f"{API}/engine/discover/solve?lang=ar", files={"file": ("plant.xlsx", b"PK\x03\x04fake", "application/octet-stream")})
    assert r.status_code == 200 and r.json()["kind"] == "xlsx" and CALLS[-1][0] == "/discover/solve?lang=ar"
    assert client.post(f"{API}/engine/discover", files={"file": ("e.csv", b"", "text/csv")}).status_code == 422


def test_plant_scenarios_builds_payload_from_tables():
    fid = client.post(f"{API}/factories", json={"name": "GW plant", "currency": "EGP"}).json()["factory_id"]
    assert client.post(f"{API}/factories/{fid}/engine/scenarios", json={}).status_code == 409  # no data yet
    for entity, rows in DATA:
        assert client.post(f"{API}/factories/{fid}/data", json={"entity_type": entity, "rows": rows}).status_code == 200
    r = client.post(f"{API}/factories/{fid}/engine/scenarios", json={"groups": ["budget"], "limit": 500, "template": "minimize_cost_v1"})
    assert r.status_code == 200, r.text
    j = r.json(); assert j["n_products"] > 0 and j["limit"] == 80 and j["groups"] == ["budget"]
    assert CALLS[-1][1]["payload"]["template"] == "minimize_cost_v1"
    assert client.post(f"{API}/factories/00000000-0000-0000-0000-000000000000/engine/scenarios", json={}).status_code == 404


def test_engine_down_gives_503():
    def down(req, timeout=None): raise urllib.error.URLError("refused")
    _patch(down)
    try:
        r = client.get(f"{API}/engine/catalog"); assert r.status_code == 503 and "ENGINE_UNAVAILABLE" in r.text
        assert client.get(f"{API}/engine/health").json()["available"] is False
        assert client.post(f"{API}/engine/solve/vrp", json={}).status_code == 503
    finally:
        _patch(_real)
