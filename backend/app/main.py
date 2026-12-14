import hmac
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.assistant import router as assistant_router
from app.api.v1.setup import router as setup_router
from app.api.v1.scenarios import router as scenarios_router
from app.api.v1.integrations import router as integrations_router
from app.api.v1.engine import router as engine_router
from app.api.v1.admin import router as admin_router
from app.api.v1.account import router as account_router
from app.api.v1.factories import router as factories_router
from app.api.v1.industries import router as industries_router
from app.api.v1.factory_data import router as factory_data_router
from app.api.v1.imports import router as imports_router
from app.api.v1.optimization_runs import router as runs_router
from app.core.config import settings
from app.core.errors import register_error_handlers
from app.services import run_tools, assistant_service, js_engine

APP_VERSION = "2.3.0"


def _create_tables():
    from app.db.session import Base, engine
    from app.models import factory, planning, runs, assistant, integrations, settings as _settings_model  # noqa: F401  (registers every table on Base)
    Base.metadata.create_all(engine)


def create_app() -> FastAPI:
    # Production (API_TOKEN set): interactive docs and the OpenAPI schema are switched off unless DOCS_ENABLED=true.
    expose_docs = (not settings.API_TOKEN) or settings.DOCS_ENABLED
    api = FastAPI(
        title="QUANTARA Planning & Optimization API",
        version=APP_VERSION,
        description="The AI extracts, the backend validates, the optimization engine decides. Manager confirmation is required before every solve.",
        docs_url="/docs" if expose_docs else None, redoc_url=None, openapi_url="/openapi.json" if expose_docs else None,
    )
    api.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"], allow_headers=["Authorization", "Content-Type", "X-Api-Key"])
    register_error_handlers(api)

    if settings.API_TOKEN:
        @api.middleware("http")
        async def require_token(request: Request, call_next):
            """Shared-secret auth: every /api/v1 call needs `Authorization: Bearer <API_TOKEN>` (health and docs stay open)."""
            path = request.url.path
            if path.startswith("/api/v1") and request.method != "OPTIONS":
                auth = request.headers.get("authorization", "")
                if not hmac.compare_digest(auth, f"Bearer {settings.API_TOKEN}"):
                    return JSONResponse(status_code=401, content={"error": {"code": "UNAUTHORIZED", "message": "Missing or invalid API token", "details": [], "request_id": "-"}})
            return await call_next(request)

    @api.middleware("http")
    async def security_headers(request: Request, call_next):
        resp = await call_next(request)
        resp.headers.setdefault("X-Content-Type-Options", "nosniff")
        resp.headers.setdefault("X-Frame-Options", "DENY")
        resp.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        resp.headers.setdefault("Cache-Control", "no-store")
        if request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https":
            resp.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
        return resp

    if settings.is_sqlite or settings.AUTO_CREATE_TABLES:
        # Dev / single-container mode: create the tables directly. PostgreSQL deployments use `alembic upgrade head`.
        _create_tables()

    # v2.2: runtime settings saved from the Administration page override the environment
    try:
        from app.db.session import SessionLocal
        from app.api.v1.admin import apply_from_db
        _db = SessionLocal()
        try: apply_from_db(_db)
        finally: _db.close()
    except Exception:  # noqa: BLE001 — table may not exist before the first migration; the app must still boot
        pass

    def health():
        return {"status": "ok", "version": APP_VERSION,
                "database": "sqlite" if settings.is_sqlite else "postgresql",
                "optimizer": {"model_version": run_tools.MODEL_VERSION, "ortools_available": run_tools.ORTOOLS_AVAILABLE},
                "ortools_available": run_tools.ORTOOLS_AVAILABLE,
                "solver_backend": {"setting": settings.SOLVER_BACKEND, "engine_url": settings.ENGINE_URL, "js_engine": js_engine.engine_health()},
                "ai": {"mode": assistant_service._mode(), "gemini_key_set": bool(settings.GEMINI_API_KEY)},
                "auth_required": bool(settings.API_TOKEN), "templates": list(run_tools.TEMPLATES)}

    def root():
        # The backend is an API; the UI lives on the frontend (port 3000). Send browsers to the interactive docs.
        return RedirectResponse(url="/docs")

    api.add_api_route("/", root, methods=["GET"], include_in_schema=False)
    api.add_api_route("/health", health, methods=["GET"], tags=["meta"])
    api.add_api_route("/api/v1/health", health, methods=["GET"], tags=["meta"])

    api.include_router(industries_router)
    api.include_router(factories_router)
    api.include_router(factory_data_router)
    api.include_router(imports_router)
    api.include_router(runs_router)
    api.include_router(assistant_router)
    api.include_router(setup_router)
    api.include_router(scenarios_router)
    api.include_router(integrations_router)
    api.include_router(account_router)
    api.include_router(engine_router)
    api.include_router(admin_router)
    return api


app = create_app()
