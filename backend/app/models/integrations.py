import uuid
from datetime import datetime

from sqlalchemy import String, ForeignKey, DateTime, Integer, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base
from app.db.types import UUID, JSONB


class IntegrationConnection(Base):
    """One configured connector for one plant (ERP / CRM / file drop / inbound API).

    kind:    rest_ingest | csv_drop | odoo | sap_b1 | dynamics365 | generic_odata
    config:  connector-specific settings (URLs, db name, company, mapping overrides). Secrets are stored here
             as given — in production put them in a secret store and keep only the reference (see README security).
    api_key_hash: for `rest_ingest`, sha256 of the key the external system sends in X-Api-Key.
    """
    __tablename__ = "integration_connections"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    factory_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("factory_sites.id"))
    kind: Mapped[str] = mapped_column(String(30))
    name: Mapped[str] = mapped_column(String(200))
    config: Mapped[dict] = mapped_column(JSONB, default=dict)
    api_key_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="configured")     # configured | ok | error
    last_sync_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_result: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class IntegrationEvent(Base):
    """Audit trail of every sync / push / inbound call (who, when, what, how many rows, errors)."""
    __tablename__ = "integration_events"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    connection_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("integration_connections.id"))
    direction: Mapped[str] = mapped_column(String(10))      # pull | push | inbound | test
    entity: Mapped[str | None] = mapped_column(String(30), nullable=True)
    rows: Mapped[int] = mapped_column(Integer, default=0)
    ok: Mapped[int] = mapped_column(Integer, default=1)
    detail: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
