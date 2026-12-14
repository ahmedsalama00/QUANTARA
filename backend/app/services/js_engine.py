"""Client for the QUANTARA JavaScript optimisation engine (engine/server.js).

Selected with  SOLVER_BACKEND=js  (+ ENGINE_URL, default http://localhost:8090).  The engine returns the
same OptimizationResult contract as optimization-core, so nothing downstream (explanation, scenarios,
comparison, CSV export) changes.  Standard library only (urllib) — no new Python dependency.

    solve_remote(payload, timeout_s=35) -> dict          raises EngineUnavailable on network / HTTP errors
    engine_health() -> dict | None
"""
from __future__ import annotations
import json
import urllib.error
import urllib.request

from app.core.config import settings


class EngineUnavailable(RuntimeError):
    pass


def _url(path: str) -> str:
    base = (getattr(settings, "ENGINE_URL", None) or "http://localhost:8090").rstrip("/")
    return base + path


def _headers() -> dict:
    h = {"Content-Type": "application/json"}
    key = getattr(settings, "ENGINE_API_KEY", "") or ""
    if key:
        h["X-Api-Key"] = key
    return h


def _post(path: str, body: dict, timeout_s: float) -> dict:
    req = urllib.request.Request(_url(path), data=json.dumps(body).encode("utf-8"), headers=_headers(), method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout_s) as resp:  # noqa: S310 (internal service URL from settings)
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        try:
            detail = json.loads(e.read().decode("utf-8"))
        except Exception:
            detail = {"error": str(e)}
        raise EngineUnavailable(f"engine HTTP {e.code}: {detail.get('error')}") from e
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        raise EngineUnavailable(f"engine unreachable at {_url(path)}: {e}") from e


def solve_remote(payload: dict, timeout_s: float | None = None) -> dict:
    """Solve the core model on the JS engine. Timeout = payload time limit + 5 s unless given."""
    t = timeout_s if timeout_s is not None else float(payload.get("time_limit_seconds") or settings.SOLVER_TIME_LIMIT) + 5
    res = _post("/solve", payload, t)
    res.pop("_timing_ms", None)
    res.setdefault("method", "quantara_js_milp")
    return res


def run_model(model_id: str, body: dict, timeout_s: float = 30) -> dict:
    """Any catalogue model: run_model('lot_sizing', {...}), run_model('vrp', {...}) ..."""
    return _post(f"/solve/{model_id}", body, timeout_s)


def engine_health() -> dict | None:
    try:
        with urllib.request.urlopen(_url("/health"), timeout=2) as resp:  # noqa: S310
            return json.loads(resp.read().decode("utf-8"))
    except Exception:
        return None
