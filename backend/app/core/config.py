from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # SQLite by default so anyone can run the API with zero setup. Use PostgreSQL in the team environment:
    #   DATABASE_URL=postgresql+psycopg://user:pass@localhost:5432/planning   (then: alembic upgrade head)
    DATABASE_URL: str = "sqlite:///./dev.db"
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL_NAME: str = "gemini-2.5-flash"
    # auto   -> Gemini when GEMINI_API_KEY is set, otherwise the offline rule-based extractor
    # gemini -> Gemini only (503 AI_UNAVAILABLE if the key is missing / API fails)
    # offline-> never call Gemini (CI, demos without internet)
    AI_MODE: str = "auto"
    SOLVER_TIME_LIMIT: int = 30
    # v2.1 solver backend:  python -> optimization-core (OR-Tools)   js -> QUANTARA JS engine over HTTP (engine/server.js)
    #                      auto   -> js when the engine answers /health, otherwise python
    SOLVER_BACKEND: str = "auto"
    ENGINE_URL: str = "http://localhost:8090"
    ENGINE_API_KEY: str = ""
    # create tables at startup even on PostgreSQL (single-container demo). Prefer alembic in real deployments.
    AUTO_CREATE_TABLES: bool = False
    # Optional shared secret. Empty = open API (local/dev). Set it and every /api/v1 call needs
    # the header  Authorization: Bearer <API_TOKEN>   (the frontend has a login screen for it).
    API_TOKEN: str = ""
    # Swagger / OpenAPI are served only when the API is open (no token) or this is explicitly true.
    DOCS_ENABLED: bool = False
    # v2.0 account / tenant settings (single-organisation deployment; multi-tenant is on the roadmap)
    ORG_NAME: str = "QUANTARA demo organisation"
    PLAN_TIER: str = "enterprise"          # starter | growth | enterprise -> decides which services the UI shows
    CORS_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def is_sqlite(self) -> bool:
        return self.DATABASE_URL.startswith("sqlite")

    def model_post_init(self, __context) -> None:  # noqa: D401
        # Managed hosts (Render, Railway, Heroku) hand out "postgres://..." which SQLAlchemy 2 does not accept;
        # normalise it to the psycopg2 driver that is in requirements.txt.
        url = self.DATABASE_URL
        if url.startswith("postgres://"):
            url = "postgresql+psycopg2://" + url[len("postgres://"):]
        elif url.startswith("postgresql://"):
            url = "postgresql+psycopg2://" + url[len("postgresql://"):]
        if url != self.DATABASE_URL:
            object.__setattr__(self, "DATABASE_URL", url)


settings = Settings()
