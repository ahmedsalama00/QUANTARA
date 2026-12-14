"""v2.1 — JS engine adapter: backend selection, remote solve mapping, fallback and hard-failure behaviour.
No network: urllib is monkey-patched."""
from __future__ import annotations
import io, json
import urllib.error

from app.core.config import settings
from app.services import js_engine, run_tools

SAMPLE = {"template": "maximize_profit_v1", "products": [{"id": "A"}], "machines": [{"id": "M1", "capacity_hours": 100}],
          "materials": [], "regions": [{"id": "R1", "transport_capacity": 1000}],
          "production": [{"product": "A", "machine": "M1", "time_per_unit": 1, "cost_per_unit": 10}], "bom": [],
          "demand": [{"product": "A", "region": "R1", "quantity": 50, "price": 30}], "budget": 10000}

ENGINE_RESULT = {"status": "OPTIMAL", "method": "quantara_js_milp", "objective_value": 1000.0, "financials": {"profit": 1000.0},
                 "production_plan": [{"product": "A", "machine": "M1", "quantity": 50}], "shipments": [], "material_usage": [],
                 "utilization": [], "constraint_checks": [], "binding_constraints": ["capacity[M1]"], "warnings": [], "diagnostics": {}, "_timing_ms": 3.2}


class _Resp(io.BytesIO):
    def __enter__(self): return self
    def __exit__(self, *a): return False


def _patch(monkeypatch, handler):
    monkeypatch.setattr(js_engine.urllib.request, "urlopen", handler)


def test_solve_remote_maps_contract(monkeypatch):
    seen = {}
    def fake(req, timeout=None):
        seen["url"] = req.full_url; seen["body"] = json.loads(req.data); seen["timeout"] = timeout
        return _Resp(json.dumps(ENGINE_RESULT).encode())
    _patch(monkeypatch, fake)
    res = js_engine.solve_remote(SAMPLE)
    assert seen["url"].endswith("/solve") and seen["body"]["budget"] == 10000 and seen["timeout"] == 35
    assert res["status"] == "OPTIMAL" and "_timing_ms" not in res and res["method"] == "quantara_js_milp"


def test_backend_js_uses_engine_and_reports_error_when_down(monkeypatch):
    monkeypatch.setattr(settings, "SOLVER_BACKEND", "js")
    _patch(monkeypatch, lambda req, timeout=None: _Resp(json.dumps(ENGINE_RESULT).encode()))
    res = run_tools.solve(SAMPLE)
    assert res["solver_status"] == "OPTIMAL" and res["method"] == "quantara_js_milp" and res["is_mock"] is False
    def down(req, timeout=None): raise urllib.error.URLError("connection refused")
    _patch(monkeypatch, down)
    res = run_tools.solve(SAMPLE)
    assert res["status"] == "ERROR" and "unreachable" in res["error"]


def test_backend_auto_falls_back_to_python_when_engine_absent(monkeypatch):
    monkeypatch.setattr(settings, "SOLVER_BACKEND", "auto")
    run_tools._engine_seen.update({"ok": None, "at": 0.0})
    def down(req, timeout=None): raise urllib.error.URLError("connection refused")
    _patch(monkeypatch, down)
    res = run_tools.solve(SAMPLE)
    assert res["method"] != "quantara_js_milp" and res["status"] in ("OPTIMAL", "FEASIBLE")
    assert run_tools._use_js_engine() is False  # cached probe


def test_backend_python_never_calls_engine(monkeypatch):
    monkeypatch.setattr(settings, "SOLVER_BACKEND", "python")
    def boom(req, timeout=None): raise AssertionError("engine must not be called")
    _patch(monkeypatch, boom)
    assert run_tools.solve(SAMPLE)["status"] in ("OPTIMAL", "FEASIBLE")
    assert run_tools.solve(SAMPLE, method="baseline")["method"] == "baseline_greedy"


def test_engine_http_error_is_engine_unavailable(monkeypatch):
    def http_err(req, timeout=None):
        raise urllib.error.HTTPError(req.full_url, 400, "bad", {}, io.BytesIO(b'{"error":"invalid JSON body"}'))
    _patch(monkeypatch, http_err)
    try:
        js_engine.solve_remote(SAMPLE); assert False
    except js_engine.EngineUnavailable as e:
        assert "HTTP 400" in str(e) and "invalid JSON" in str(e)
    assert js_engine.engine_health() is None
