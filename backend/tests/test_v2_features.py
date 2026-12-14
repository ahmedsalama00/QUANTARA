"""v2.0 features: run explanation (AR/EN), what-if scenario library + batch, connectors (inbound API key, CSV drop,
Odoo via a fake JSON-RPC server), account overview.

Run:  cd backend && python -m pytest tests/test_v2_features.py -q
"""
import csv, os, sys, pathlib, tempfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ["DATABASE_URL"] = "sqlite:///./test_v2.db"
os.environ["AI_MODE"] = "offline"
for f in ("test_v2.db",):
    try: os.remove(f)
    except FileNotFoundError: pass

import httpx  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402
from app.services.demo_data import DATA  # noqa: E402
from app.integrations import get_connector  # noqa: E402
from app.services import explain_service  # noqa: E402

client = TestClient(app)
API = "/api/v1"


def _factory():
    fid = client.post(f"{API}/factories", json={"name": "V2 plant", "currency": "EGP"}).json()["factory_id"]
    for entity, rows in DATA:
        r = client.post(f"{API}/factories/{fid}/data", json={"entity_type": entity, "rows": rows}); assert r.status_code == 200, r.text
    return fid


FID = _factory()


def _run(**ov):
    r = client.post(f"{API}/optimization-runs", json={"factory_id": FID, "confirmed": True, "scenario_name": "Base", "overrides": ov})
    assert r.status_code == 201, r.text
    return r.json()


def test_explanation_en_and_ar_are_grounded_in_result():
    run = _run()
    for lang in ("en", "ar"):
        r = client.get(f"{API}/optimization-runs/{run['run_id']}/explanation", params={"lang": lang}); assert r.status_code == 200
        ex = r.json()
        assert ex["language"] == lang and ex["engine"] == "rules" and len(ex["sections"]) >= 4
        text = " ".join(s["text"] for s in ex["sections"])
        profit = run["result"]["financials"]["profit"]
        assert f"{profit:,.0f}" in text                      # the headline number is the solver's number
        for b in run["result"].get("binding_constraints", [])[:2]:
            assert b in text                                   # binding constraints are named
    ar = client.get(f"{API}/optimization-runs/{run['run_id']}/explanation", params={"lang": "ar"}).json()
    assert any("\u0600" <= ch <= "\u06FF" for ch in ar["headline"])


def test_explanation_for_infeasible_run_gives_reasons():
    run = _run(demand_policy="must_fulfil", budget=1)
    assert run["result"]["status"] == "INFEASIBLE"
    ex = client.get(f"{API}/optimization-runs/{run['run_id']}/explanation", params={"lang": "en"}).json()
    assert "No plan" in ex["headline"] and any(s["title"] == "Next step" for s in ex["sections"])


def test_scenario_library_is_generated_from_plant_data():
    lib = client.get(f"{API}/factories/{FID}/scenarios/library").json()
    assert lib["complete"] and len(lib["scenarios"]) >= 25
    ids = {s["id"] for s in lib["scenarios"]}
    machines = [m["code"] for m in dict(DATA)["machines"]]
    for m in machines:
        assert f"machine_down_{m}" in ids and f"machine_shift_{m}" in ids
    assert "budget_+20" in ids and "demand_+20" in ids and "price_+10" in ids and "stress_peak_season" in ids
    groups = {s["group"] for s in lib["scenarios"]}
    assert groups >= {"budget", "machines", "materials", "demand", "policy", "stress"}
    assert all(s["name"]["ar"] and s["name"]["en"] and s["why"]["en"] for s in lib["scenarios"])


def test_scenario_batch_runs_many_and_compares():
    r = client.post(f"{API}/factories/{FID}/scenarios/batch", json={"scenario_ids": ["budget_+20", "budget_-20", "demand_+20", "stress_cash_crunch"], "confirmed": False})
    assert r.status_code == 422                                          # confirmation mandatory
    r = client.post(f"{API}/factories/{FID}/scenarios/batch", json={"scenario_ids": ["budget_+20", "budget_-20", "demand_+20", "stress_cash_crunch"],
                                                                    "scenarios": [{"id": "custom", "name": {"en": "Custom M1 at 10h", "ar": "M1 10 ساعات"}, "overrides": {"machine_capacity": {"M1": 10}}}], "confirmed": True})
    assert r.status_code == 201, r.text
    out = r.json()
    assert len(out["runs"]) == 5 and len(out["compare"]["metrics"]) == 6 and out["compare"]["metrics"][0]["label"].startswith("Base")
    by = {m["label"]: m for m in out["compare"]["metrics"]}
    base = by["Base"]["profit"]
    assert by["Budget +20%"]["profit"] >= base - 1e-6 and by["Budget -20%"]["profit"] <= base + 1e-6
    r = client.post(f"{API}/factories/{FID}/scenarios/batch", json={"scenario_ids": ["nope"], "confirmed": True}); assert r.status_code == 422


def test_price_scale_and_purchase_limit_overrides():
    base = _run(); up = _run(price_scale=1.1)
    assert up["result"]["financials"]["revenue"] >= base["result"]["financials"]["revenue"] - 1e-6
    lim = _run(purchase_limit={dict(DATA)["materials"][0]["code"]: 0})
    assert lim["result"]["status"] in ("OPTIMAL", "FEASIBLE") and lim["result"]["financials"]["profit"] <= base["result"]["financials"]["profit"] + 1e-6


def test_integration_catalog_and_inbound_api_key_flow():
    cat = client.get(f"{API}/integrations/catalog").json()
    assert {c["kind"] for c in cat["connectors"]} >= {"rest_ingest", "csv_drop", "odoo", "sap_b1", "dynamics365", "generic_odata"}
    r = client.post(f"{API}/factories/{FID}/integrations", json={"kind": "rest_ingest", "name": "ERP push"}); assert r.status_code == 201, r.text
    conn = r.json(); key = conn["api_key"]; cid = conn["connection_id"]
    assert key.startswith("qk_") and "api_key" not in client.get(f"{API}/factories/{FID}/integrations").json()["connections"][0]
    rows = [{"code": "PX", "name": "Pushed product", "unit": "unit"}]
    assert client.post(f"{API}/integrations/{cid}/ingest/products", json={"rows": rows}).status_code == 401
    assert client.post(f"{API}/integrations/{cid}/ingest/products", json={"rows": rows}, headers={"X-Api-Key": "wrong"}).status_code == 401
    r = client.post(f"{API}/integrations/{cid}/ingest/products", json={"rows": rows}, headers={"X-Api-Key": key}); assert r.status_code == 201, r.text
    assert any(p["code"] == "PX" for p in client.get(f"{API}/factories/{FID}/data/products").json())
    bad = client.post(f"{API}/integrations/{cid}/ingest/machines", json={"rows": [{"code": "MX", "name": "x", "capacity_hours": -5}]}, headers={"X-Api-Key": key})
    assert bad.status_code == 422                                       # validation identical to manual entry
    ev = client.get(f"{API}/factories/{FID}/integrations/{cid}/events").json()["events"]
    assert len(ev) == 2 and ev[0]["ok"] is False and ev[1]["ok"] is True
    assert client.post(f"{API}/factories/{FID}/integrations/{cid}/sync").status_code == 422   # inbound has nothing to pull
    assert client.delete(f"{API}/factories/{FID}/integrations/{cid}").status_code == 204


def test_csv_drop_connector_syncs_tables():
    d = tempfile.mkdtemp()
    with open(os.path.join(d, "regions.csv"), "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=["code", "name", "transport_capacity"]); w.writeheader()
        w.writerow({"code": "R9", "name": "Drop region", "transport_capacity": 500})
    r = client.post(f"{API}/factories/{FID}/integrations", json={"kind": "csv_drop", "name": "Nightly export", "config": {"folder": d}}); assert r.status_code == 201
    cid = r.json()["connection_id"]
    assert client.post(f"{API}/factories/{FID}/integrations/{cid}/test").json()["ok"]
    r = client.post(f"{API}/factories/{FID}/integrations/{cid}/sync", json={"replace": False}); assert r.status_code == 200, r.text
    assert r.json()["inserted"] == {"regions": 1}
    assert any(x["code"] == "R9" for x in client.get(f"{API}/factories/{FID}/data/regions").json())
    assert client.post(f"{API}/factories/{FID}/integrations", json={"kind": "csv_drop", "name": "no folder"}).status_code == 422


def test_odoo_connector_maps_erp_objects_with_fake_server():
    def handler(request: httpx.Request) -> httpx.Response:
        import json
        body = json.loads(request.content); params = body["params"]
        if params["method"] == "version": return httpx.Response(200, json={"result": {"server_version": "17.0"}})
        if params["method"] == "login": return httpx.Response(200, json={"result": 7})
        model, method = params["args"][3], params["args"][4]
        data = {
            ("product.product", "search_read"): [{"id": 1, "default_code": "A", "name": "Prod A", "uom_id": [1, "Units"], "standard_price": 3.5}],
            ("mrp.workcenter", "search_read"): [{"id": 1, "code": "WC1", "name": "Line 1", "time_efficiency": 100}],
            ("stock.quant", "search_read"): [{"product_id": [1, "[A] Prod A"], "quantity": 12}],
            ("sale.order.line", "search_read"): [{"product_id": [1, "[A] Prod A"], "product_uom_qty": 10, "qty_delivered": 4, "price_unit": 50, "order_partner_id": [1, "Cust"]}],
            ("mrp.bom", "search_read"): [{"id": 5, "product_tmpl_id": [1, "Prod A"], "product_qty": 1, "code": "A"}],
            ("mrp.bom.line", "search_read"): [{"bom_id": [5, "A"], "product_id": [2, "[K1] Alcohol"], "product_qty": 0.08}],
        }
        return httpx.Response(200, json={"result": data.get((model, method), [])})
    http = httpx.Client(transport=httpx.MockTransport(handler))
    c = get_connector("odoo", {"url": "http://odoo.local", "db": "db", "username": "u", "api_key": "k"}, http)
    assert c.test_connection()["ok"]
    t = c.pull()
    assert t["products"] == [{"code": "A", "name": "Prod A", "unit": "Units"}]
    assert t["machines"][0]["capacity_hours"] == 40 and t["inventory"] == [{"item_type": "material", "item_code": "A", "quantity": 12.0}]
    assert t["demand"][0]["quantity"] == 6.0 and t["demand"][0]["price"] == 50.0
    assert t["bom"] == [{"product_code": "A", "material_code": "K1", "qty_per_unit": 0.08}]
    run = _run()
    push = c.push_plan(run)
    assert push["ok"] and "dry-run" in push["detail"] and push["documents"]["production_orders"]


def test_account_overview_lists_plan_services_and_plants():
    o = client.get(f"{API}/account/overview").json()
    assert o["plan"]["tier"] == "enterprise" and "integrations" in o["plan"]["services"]
    assert any(p["factory_id"] == FID and p["runs"] >= 1 for p in o["plants"]) and o["usage"]["runs"] >= 1
