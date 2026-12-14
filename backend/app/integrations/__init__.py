"""Connector framework (v2.0).

Design: the ONLY ingestion interface of the platform is the set of canonical tables
(products, machines, materials, regions, resources, routes, bom, resource_usage, inventory, demand, budget) that
`data_service.save_rows` already validates. A connector is anything that fills those tables and, optionally, pushes a
solved plan back. Every connector implements `BaseConnector`:

    test_connection() -> {"ok": bool, "detail": str}
    pull(entities)    -> {entity: [canonical rows]}       (read from the external system)
    push_plan(run)    -> {"ok": bool, "detail": ..., "documents": [...]}   (write production / purchase documents back)

Registered kinds: rest_ingest (inbound API with X-Api-Key), csv_drop (folder / SFTP-mounted files), odoo (JSON-RPC),
sap_b1 (Service Layer OData), dynamics365 (Business Central OData v4), generic_odata.
"""
from .base import BaseConnector, ConnectorError, CATALOG, get_connector  # noqa: F401
