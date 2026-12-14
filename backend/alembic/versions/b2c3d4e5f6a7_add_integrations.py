"""add integration_connections and integration_events (v2.0 connectors)

Revision ID: b2c3d4e5f6a7
Revises: a1b2c3d4e5f6
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from app.db.types import UUID, JSONB

revision: str = "b2c3d4e5f6a7"
down_revision: Union[str, Sequence[str], None] = "a1b2c3d4e5f6"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "integration_connections",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("factory_id", UUID(as_uuid=True), sa.ForeignKey("factory_sites.id"), nullable=False),
        sa.Column("kind", sa.String(length=30), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("config", JSONB, nullable=False),
        sa.Column("api_key_hash", sa.String(length=64), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="configured"),
        sa.Column("last_sync_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_result", JSONB, nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_table(
        "integration_events",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("connection_id", UUID(as_uuid=True), sa.ForeignKey("integration_connections.id"), nullable=False),
        sa.Column("direction", sa.String(length=10), nullable=False),
        sa.Column("entity", sa.String(length=30), nullable=True),
        sa.Column("rows", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("ok", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("detail", JSONB, nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_integration_connections_factory", "integration_connections", ["factory_id"])
    op.create_index("ix_integration_events_connection", "integration_events", ["connection_id"])


def downgrade() -> None:
    op.drop_index("ix_integration_events_connection", table_name="integration_events")
    op.drop_index("ix_integration_connections_factory", table_name="integration_connections")
    op.drop_table("integration_events")
    op.drop_table("integration_connections")
