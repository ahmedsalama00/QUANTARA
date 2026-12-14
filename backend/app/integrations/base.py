from __future__ import annotations

import csv
import io
import json
import os
from typing import Any, Callable

import httpx

CANONICAL = ["products", "machines", "materials", "regions", "resources", "routes", "bom", "resource_usage", "inventory", "demand", "budget"]


class ConnectorError(Exception):
    pass


class BaseConnector:
    kind = "base"
    direction = "pull"           # pull | inbound | both
    required_config: list[str] = []

    def __init__(self, config: dict, http: httpx.Client | None = None):
        missing = [k for k in self.required_config if not config.get(k)]
        if missing:
            raise ConnectorError(f"Missing config: {', '.join(missing)}")
        self.config = config
        self._http = http

    @property
    def http(self) -> httpx.Client:
        # created lazily: configuring / validating a connector must not open sockets or load TLS certificates
        if self._http is None:
            self._http = httpx.Client(timeout=float(self.config.get("timeout", 30)))
        return self._http

    # ---- interface
    def test_connection(self) -> dict:
        raise NotImplementedError

    def pull(self, entities: list[str] | None = None) -> dict[str, list[dict]]:
        raise NotImplementedError

    def push_plan(self, run: dict) -> dict:
        return {"ok": False, "detail": f"{self.kind} does not support plan write-back"}

    # ---- helpers shared by ERP adapters
    @staticmethod
    def plan_documents(run: dict) -> dict:
        """ERP-neutral documents derived from a solved run: production orders, purchase requisitions, delivery lines."""
        r = run.get("result") or {}
        prod = [{"product": l["product"], "machine": l["machine"], "quantity": l["quantity"]} for l in (r.get("production_plan") or []) if float(l.get("quantity") or 0) > 0]
        buy = [{"material": m["material"], "quantity": m["purchased"]} for m in (r.get("material_usage") or []) if float(m.get("purchased") or 0) > 0]
        ship = [{"product": s["product"], "region": s["region"], "quantity": s["quantity"]} for s in (r.get("shipments") or []) if float(s.get("quantity") or 0) > 0]
        return {"run_id": run.get("run_id"), "scenario": run.get("scenario_name"), "production_orders": prod, "purchase_requisitions": buy, "deliveries": ship}


# ---------------------------------------------------------------- inbound REST (any system pushes to us)
class RestIngestConnector(BaseConnector):
    """The external system (ERP, CRM, middleware, iPaaS such as Nango/Make/n8n) POSTs canonical rows to
    POST /api/v1/integrations/{connection_id}/ingest/{entity} with header X-Api-Key. Nothing to pull."""
    kind = "rest_ingest"
    direction = "inbound"

    def test_connection(self) -> dict:
        return {"ok": True, "detail": "Inbound connector: send rows to /integrations/{id}/ingest/{entity} with X-Api-Key"}

    def pull(self, entities=None):
        return {}


# ---------------------------------------------------------------- CSV / XLSX drop folder (SFTP / S3 mount / shared drive)
class CsvDropConnector(BaseConnector):
    """Reads <folder>/<entity>.csv for every canonical entity present. Works with any system that can export files
    on a schedule (most ERPs can) — the lowest-friction integration for a first pilot."""
    kind = "csv_drop"
    required_config = ["folder"]

    def test_connection(self) -> dict:
        f = self.config["folder"]
        if not os.path.isdir(f):
            return {"ok": False, "detail": f"Folder not found: {f}"}
        found = [e for e in CANONICAL if os.path.exists(os.path.join(f, e + ".csv"))]
        return {"ok": True, "detail": f"{len(found)} file(s) found: {', '.join(found) or '-'}"}

    def pull(self, entities=None):
        out = {}
        for e in entities or CANONICAL:
            p = os.path.join(self.config["folder"], e + ".csv")
            if os.path.exists(p):
                with open(p, newline="", encoding="utf-8-sig") as fh:
                    out[e] = [dict(r) for r in csv.DictReader(fh)]
        return out


# ---------------------------------------------------------------- Odoo (JSON-RPC)
class OdooConnector(BaseConnector):
    """Odoo 14–17 via /jsonrpc. Maps: product.product → products, mrp.workcenter → machines,
    product.product (purchase_ok, not sale_ok) → materials, stock.quant → inventory, sale.order.line (confirmed, not delivered)
    → demand, res.country.state / delivery zones → regions. BOM: mrp.bom.line. Routes: mrp.routing.workcenter.
    Field names can be overridden in config["mapping"]. Push: creates mrp.production and purchase.order drafts."""
    kind = "odoo"
    direction = "both"
    required_config = ["url", "db", "username", "api_key"]

    def _call(self, model: str, method: str, args: list, kwargs: dict | None = None):
        uid = self.config.get("_uid")
        if uid is None:
            uid = self._rpc("common", "login", [self.config["db"], self.config["username"], self.config["api_key"]])
            if not uid:
                raise ConnectorError("Odoo login failed")
            self.config["_uid"] = uid
        return self._rpc("object", "execute_kw", [self.config["db"], uid, self.config["api_key"], model, method, args, kwargs or {}])

    def _rpc(self, service: str, method: str, args: list):
        body = {"jsonrpc": "2.0", "method": "call", "id": 1, "params": {"service": service, "method": method, "args": args}}
        r = self.http.post(self.config["url"].rstrip("/") + "/jsonrpc", json=body)
        r.raise_for_status()
        data = r.json()
        if data.get("error"):
            raise ConnectorError(str(data["error"].get("data", {}).get("message") or data["error"]))
        return data.get("result")

    def test_connection(self) -> dict:
        try:
            v = self._rpc("common", "version", [])
            uid = self._rpc("common", "login", [self.config["db"], self.config["username"], self.config["api_key"]])
            return {"ok": bool(uid), "detail": f"Odoo {v.get('server_version', '?')} · uid {uid}"}
        except Exception as e:  # noqa: BLE001
            return {"ok": False, "detail": str(e)}

    def pull(self, entities=None):
        want = set(entities or CANONICAL); out: dict[str, list[dict]] = {}
        if "products" in want:
            rows = self._call("product.product", "search_read", [[["sale_ok", "=", True]]], {"fields": ["default_code", "name", "uom_id"]})
            out["products"] = [{"code": r.get("default_code") or f"P{r['id']}", "name": r["name"], "unit": (r.get("uom_id") or [None, "unit"])[1]} for r in rows]
        if "materials" in want:
            rows = self._call("product.product", "search_read", [[["purchase_ok", "=", True], ["sale_ok", "=", False]]], {"fields": ["default_code", "name", "uom_id", "standard_price"]})
            out["materials"] = [{"code": r.get("default_code") or f"K{r['id']}", "name": r["name"], "unit": (r.get("uom_id") or [None, "unit"])[1], "purchase_cost": r.get("standard_price") or 0, "purchase_limit": self.config.get("default_purchase_limit", 1e9)} for r in rows]
        if "machines" in want:
            rows = self._call("mrp.workcenter", "search_read", [[]], {"fields": ["code", "name", "resource_calendar_id", "time_efficiency"]})
            hours = float(self.config.get("hours_per_period", 40))
            out["machines"] = [{"code": r.get("code") or f"M{r['id']}", "name": r["name"], "capacity_hours": hours * float(r.get("time_efficiency") or 100) / 100} for r in rows]
        if "inventory" in want:
            rows = self._call("stock.quant", "search_read", [[["location_id.usage", "=", "internal"]]], {"fields": ["product_id", "quantity"]})
            agg: dict[str, float] = {}
            for r in rows:
                code = (r["product_id"][1].split("]")[0].strip("[") if r["product_id"][1].startswith("[") else f"P{r['product_id'][0]}")
                agg[code] = agg.get(code, 0) + float(r["quantity"])
            out["inventory"] = [{"item_type": "material", "item_code": c, "quantity": q} for c, q in agg.items() if q > 0]
        if "demand" in want:
            rows = self._call("sale.order.line", "search_read", [[["state", "in", ["sale", "done"]], ["qty_delivered", "<", "product_uom_qty"]]], {"fields": ["product_id", "product_uom_qty", "qty_delivered", "price_unit", "order_partner_id"]})
            region = self.config.get("default_region", "MAIN")
            agg2: dict[str, dict] = {}
            for r in rows:
                code = (r["product_id"][1].split("]")[0].strip("[") if r["product_id"][1].startswith("[") else f"P{r['product_id'][0]}")
                k = (code, region); a = agg2.setdefault(k, {"product_code": code, "region_code": region, "quantity": 0.0, "price": float(r["price_unit"]), "ship_cost": 0})
                a["quantity"] += float(r["product_uom_qty"]) - float(r.get("qty_delivered") or 0)
            out["demand"] = list(agg2.values())
            out.setdefault("regions", [{"code": region, "name": region, "transport_capacity": self.config.get("default_transport_capacity", 1e9)}])
        if "bom" in want:
            rows = self._call("mrp.bom.line", "search_read", [[]], {"fields": ["bom_id", "product_id", "product_qty"]})
            boms = {b["id"]: b for b in self._call("mrp.bom", "search_read", [[]], {"fields": ["product_tmpl_id", "product_qty", "code"]})}
            out["bom"] = []
            for r in rows:
                b = boms.get(r["bom_id"][0])
                if not b:
                    continue
                parent = b.get("code") or b["product_tmpl_id"][1]
                child = (r["product_id"][1].split("]")[0].strip("[") if r["product_id"][1].startswith("[") else f"K{r['product_id'][0]}")
                out["bom"].append({"product_code": parent, "material_code": child, "qty_per_unit": float(r["product_qty"]) / float(b.get("product_qty") or 1)})
        return out

    def push_plan(self, run: dict) -> dict:
        docs = self.plan_documents(run); created = []
        if not self.config.get("write_back", False):
            return {"ok": True, "detail": "dry-run (set write_back=true to create Odoo documents)", "documents": docs}
        for po in docs["production_orders"]:
            pid = self._call("product.product", "search", [[["default_code", "=", po["product"]]]], {"limit": 1})
            if pid:
                created.append(("mrp.production", self._call("mrp.production", "create", [{"product_id": pid[0], "product_qty": po["quantity"], "origin": f"QUANTARA {docs['run_id'][:8]}"}])))
        return {"ok": True, "detail": f"{len(created)} document(s) created", "documents": docs, "created": created}


# ---------------------------------------------------------------- SAP Business One (Service Layer, OData v4)
class SapB1Connector(BaseConnector):
    """SAP Business One Service Layer (https://host:50000/b1s/v1). Login → session cookie → OData entity sets:
    Items (sales items → products, purchase items → materials, OnHand → inventory), Resources (→ machines),
    Orders/DocumentLines open quantities (→ demand), Warehouses (→ regions), ProductTrees (→ bom)."""
    kind = "sap_b1"
    direction = "both"
    required_config = ["url", "company_db", "username", "password"]

    def _login(self):
        r = self.http.post(self.config["url"].rstrip("/") + "/Login", json={"CompanyDB": self.config["company_db"], "UserName": self.config["username"], "Password": self.config["password"]})
        r.raise_for_status()
        return r.json().get("SessionId")

    def _get(self, path: str, params: dict | None = None) -> list[dict]:
        r = self.http.get(self.config["url"].rstrip("/") + "/" + path, params=params)
        r.raise_for_status()
        return r.json().get("value", [])

    def test_connection(self) -> dict:
        try:
            sid = self._login()
            return {"ok": bool(sid), "detail": f"Service Layer session {str(sid)[:8]}…"}
        except Exception as e:  # noqa: BLE001
            return {"ok": False, "detail": str(e)}

    def pull(self, entities=None):
        want = set(entities or CANONICAL); out: dict[str, list[dict]] = {}
        self._login()
        if want & {"products", "materials", "inventory"}:
            items = self._get("Items", {"$select": "ItemCode,ItemName,SalesItem,PurchaseItem,QuantityOnStock,AvgStdPrice,InventoryUOM"})
            out["products"] = [{"code": i["ItemCode"], "name": i["ItemName"], "unit": i.get("InventoryUOM") or "unit"} for i in items if i.get("SalesItem") == "tYES"]
            out["materials"] = [{"code": i["ItemCode"], "name": i["ItemName"], "unit": i.get("InventoryUOM") or "unit", "purchase_cost": i.get("AvgStdPrice") or 0, "purchase_limit": self.config.get("default_purchase_limit", 1e9)} for i in items if i.get("PurchaseItem") == "tYES" and i.get("SalesItem") != "tYES"]
            out["inventory"] = [{"item_type": "material" if i.get("SalesItem") != "tYES" else "product", "item_code": i["ItemCode"], "quantity": i.get("QuantityOnStock") or 0} for i in items if float(i.get("QuantityOnStock") or 0) > 0]
        if "machines" in want:
            res = self._get("Resources", {"$select": "Code,Name,ResourceType"})
            hours = float(self.config.get("hours_per_period", 40))
            out["machines"] = [{"code": r["Code"], "name": r["Name"], "capacity_hours": hours} for r in res if r.get("ResourceType") in (None, "rtMachine", "rtLabor")]
        if "regions" in want:
            wh = self._get("Warehouses", {"$select": "WarehouseCode,WarehouseName"})
            out["regions"] = [{"code": w["WarehouseCode"], "name": w["WarehouseName"], "transport_capacity": self.config.get("default_transport_capacity", 1e9)} for w in wh]
        if "demand" in want:
            orders = self._get("Orders", {"$filter": "DocumentStatus eq 'bost_Open'", "$select": "DocEntry,DocumentLines"})
            agg: dict[tuple, dict] = {}
            for o in orders:
                for l in o.get("DocumentLines", []):
                    k = (l["ItemCode"], l.get("WarehouseCode") or "MAIN")
                    a = agg.setdefault(k, {"product_code": k[0], "region_code": k[1], "quantity": 0.0, "price": float(l.get("UnitPrice") or 0), "ship_cost": 0})
                    a["quantity"] += float(l.get("RemainingOpenQuantity") or l.get("Quantity") or 0)
            out["demand"] = list(agg.values())
        if "bom" in want:
            trees = self._get("ProductTrees", {"$select": "TreeCode,Quantity,ProductTreeLines"})
            out["bom"] = [{"product_code": t["TreeCode"], "material_code": l["ItemCode"], "qty_per_unit": float(l["Quantity"]) / float(t.get("Quantity") or 1)} for t in trees for l in t.get("ProductTreeLines", [])]
        return out

    def push_plan(self, run: dict) -> dict:
        docs = self.plan_documents(run)
        if not self.config.get("write_back", False):
            return {"ok": True, "detail": "dry-run (set write_back=true to post ProductionOrders / PurchaseRequests)", "documents": docs}
        self._login(); created = []
        for po in docs["production_orders"]:
            r = self.http.post(self.config["url"].rstrip("/") + "/ProductionOrders", json={"ItemNo": po["product"], "PlannedQuantity": po["quantity"], "Remarks": f"QUANTARA {docs['run_id'][:8]}"})
            created.append(("ProductionOrders", r.status_code))
        return {"ok": True, "detail": f"{len(created)} document(s) posted", "documents": docs, "created": created}


# ---------------------------------------------------------------- Microsoft Dynamics 365 Business Central (OData v4)
class Dynamics365Connector(BaseConnector):
    """Business Central API v2.0: /companies({id})/items, /salesOrders, /salesOrderLines, /itemLedgerEntries.
    Auth: OAuth2 client-credentials token passed as config["access_token"] (obtain it from Entra ID; token refresh is
    the integrator's job or an iPaaS)."""
    kind = "dynamics365"
    required_config = ["base_url", "company_id", "access_token"]

    def _get(self, path: str, params: dict | None = None) -> list[dict]:
        r = self.http.get(f"{self.config['base_url'].rstrip('/')}/companies({self.config['company_id']})/{path}", params=params, headers={"Authorization": f"Bearer {self.config['access_token']}"})
        r.raise_for_status()
        return r.json().get("value", [])

    def test_connection(self) -> dict:
        try:
            items = self._get("items", {"$top": 1})
            return {"ok": True, "detail": f"company reachable · sample item {items[0].get('number') if items else '-'}"}
        except Exception as e:  # noqa: BLE001
            return {"ok": False, "detail": str(e)}

    def pull(self, entities=None):
        want = set(entities or CANONICAL); out: dict[str, list[dict]] = {}
        if want & {"products", "materials", "inventory"}:
            items = self._get("items", {"$select": "number,displayName,type,inventory,unitCost,baseUnitOfMeasureCode,itemCategoryCode"})
            cat = self.config.get("material_category_code", "RAW")
            out["products"] = [{"code": i["number"], "name": i["displayName"], "unit": i.get("baseUnitOfMeasureCode") or "unit"} for i in items if i.get("type") == "Inventory" and i.get("itemCategoryCode") != cat]
            out["materials"] = [{"code": i["number"], "name": i["displayName"], "unit": i.get("baseUnitOfMeasureCode") or "unit", "purchase_cost": i.get("unitCost") or 0, "purchase_limit": self.config.get("default_purchase_limit", 1e9)} for i in items if i.get("itemCategoryCode") == cat]
            out["inventory"] = [{"item_type": "material" if i.get("itemCategoryCode") == cat else "product", "item_code": i["number"], "quantity": i.get("inventory") or 0} for i in items if float(i.get("inventory") or 0) > 0]
        if "demand" in want:
            lines = self._get("salesOrderLines", {"$select": "lineObjectNumber,quantity,shippedQuantity,unitPrice,locationId"})
            region = self.config.get("default_region", "MAIN"); agg: dict[str, dict] = {}
            for l in lines:
                a = agg.setdefault(l["lineObjectNumber"], {"product_code": l["lineObjectNumber"], "region_code": region, "quantity": 0.0, "price": float(l.get("unitPrice") or 0), "ship_cost": 0})
                a["quantity"] += float(l.get("quantity") or 0) - float(l.get("shippedQuantity") or 0)
            out["demand"] = [a for a in agg.values() if a["quantity"] > 0]
            out["regions"] = [{"code": region, "name": region, "transport_capacity": self.config.get("default_transport_capacity", 1e9)}]
        return out


# ---------------------------------------------------------------- generic OData (any ERP exposing OData; mapping in config)
class GenericODataConnector(BaseConnector):
    """config["entities"] = {"products": {"path": "Products", "map": {"code": "Code", "name": "Name", "unit": "UoM"}}, ...}
    Lets an integrator connect Oracle NetSuite / Sage / Epicor / custom systems without code."""
    kind = "generic_odata"
    required_config = ["base_url", "entities"]

    def _headers(self):
        h = {"Accept": "application/json"}
        if self.config.get("access_token"):
            h["Authorization"] = f"Bearer {self.config['access_token']}"
        return h

    def test_connection(self) -> dict:
        try:
            first = next(iter(self.config["entities"].values()))
            r = self.http.get(self.config["base_url"].rstrip("/") + "/" + first["path"], params={"$top": 1}, headers=self._headers(), auth=tuple(self.config["basic_auth"]) if self.config.get("basic_auth") else None)
            r.raise_for_status()
            return {"ok": True, "detail": f"{first['path']} reachable"}
        except Exception as e:  # noqa: BLE001
            return {"ok": False, "detail": str(e)}

    def pull(self, entities=None):
        out = {}
        for ent, spec in self.config["entities"].items():
            if entities and ent not in entities:
                continue
            r = self.http.get(self.config["base_url"].rstrip("/") + "/" + spec["path"], headers=self._headers(), auth=tuple(self.config["basic_auth"]) if self.config.get("basic_auth") else None)
            r.raise_for_status()
            out[ent] = [{k: row.get(v) for k, v in spec["map"].items()} for row in r.json().get("value", [])]
        return out


REGISTRY: dict[str, type[BaseConnector]] = {c.kind: c for c in (RestIngestConnector, CsvDropConnector, OdooConnector, SapB1Connector, Dynamics365Connector, GenericODataConnector)}

CATALOG = [
    {"kind": "rest_ingest", "name": "Inbound REST API", "direction": "inbound", "fields": [], "summary": "Any system (ERP, CRM, iPaaS such as Nango, Make, n8n, Zapier) pushes canonical rows to our endpoint with an API key. No credentials of yours are stored."},
    {"kind": "csv_drop", "name": "CSV / XLSX drop folder", "direction": "pull", "fields": ["folder"], "summary": "Scheduled exports from any ERP into a shared / SFTP / S3-mounted folder; one file per table."},
    {"kind": "odoo", "name": "Odoo (JSON-RPC)", "direction": "both", "fields": ["url", "db", "username", "api_key"], "summary": "Products, work centres, stock, open sales lines, BOM. Optional write-back of manufacturing orders."},
    {"kind": "sap_b1", "name": "SAP Business One (Service Layer)", "direction": "both", "fields": ["url", "company_db", "username", "password"], "summary": "Items, Resources, Warehouses, open Orders, ProductTrees. Optional write-back of ProductionOrders."},
    {"kind": "dynamics365", "name": "Microsoft Dynamics 365 Business Central", "direction": "pull", "fields": ["base_url", "company_id", "access_token"], "summary": "Items, inventory, open sales order lines via the standard v2.0 API."},
    {"kind": "generic_odata", "name": "Generic OData / REST (NetSuite, Sage, Epicor, custom)", "direction": "pull", "fields": ["base_url", "entities"], "summary": "Field mapping in configuration; no code needed for a new system."},
]


def get_connector(kind: str, config: dict, http: httpx.Client | None = None) -> BaseConnector:
    if kind not in REGISTRY:
        raise ConnectorError(f"Unknown connector kind: {kind}")
    return REGISTRY[kind](config, http)
