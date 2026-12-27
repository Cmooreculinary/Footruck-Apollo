"""Repeated saves: the newest is always the one opened, and old copies cannot fill the shared disk."""
import asyncio
import json

import pytest

import server
from test_billing import client  # noqa: F401  (fixture)

BREAK_EVEN = {
    "name": "Plan", "fixed_expenses": 1, "avg_menu_price": 10, "avg_cost_per_plate": 4,
    "operating_days": 20, "avg_customers_per_day": 1, "projected_sales": 20, "net_profit": 119,
}


def stored(client, collection):
    return client.get("/api/auth/export").json()[collection]


def save_layout(client, cost, truck_id=None):
    params = {"truck_id": truck_id} if truck_id else {}
    body = {"truck_model": "trailer", "equipment": [], "estimated_cost": cost}
    assert client.post("/api/kitchen-layouts", params=params, json=body).status_code == 200


def test_only_the_newest_versions_are_kept(client):
    for expenses in range(9):
        assert client.post("/api/break-even", json={**BREAK_EVEN, "fixed_expenses": expenses}).status_code == 200
    assert client.get("/api/break-even/latest").json()["fixed_expenses"] == 8
    assert sorted(item["fixed_expenses"] for item in stored(client, "break_even_scenarios")) == [4, 5, 6, 7, 8]


def test_one_trucks_saves_never_push_out_another_trucks(client):
    asyncio.run(server.get_wallet(client.user_id))
    asyncio.run(server.db.wallets.update_one({"user_id": client.user_id}, {"$set": {"pro": True}}))
    second = client.post("/api/trucks", json={"name": "Second"}).json()["id"]
    save_layout(client, 111)
    save_layout(client, 222, second)
    for _ in range(server.KEPT_VERSIONS + 2):
        save_layout(client, 333)
    assert client.get("/api/kitchen-layouts/latest", params={"truck_id": second}).json()["estimated_cost"] == 222
    for _ in range(server.KEPT_VERSIONS + 2):
        save_layout(client, 444, second)
    assert client.get("/api/kitchen-layouts/latest").json()["estimated_cost"] == 333


def test_an_equipment_build_survives_many_saved_batches(client):
    def save(name, servings):
        assert client.post("/api/scaled-batches", json={
            "recipe_name": name, "target_servings": servings, "total_batch_cost": 1, "cost_per_unit": 1,
            "prep_time_hours": 1, "ingredients": [],
        }).status_code == 200

    save(server.EQUIPMENT_BUILD, 3)
    for servings in range(server.KEPT_BATCHES + 3):
        save("Tacos", servings)
    names = [batch["recipe_name"] for batch in client.get("/api/scaled-batches").json()]
    assert names.count("Tacos") == server.KEPT_BATCHES
    assert names.count(server.EQUIPMENT_BUILD) == 1


def test_training_can_be_marked_and_unmarked(client):
    for completed in (True, False, True, False):
        client.post("/api/training-progress", json={"module_id": 2, "module_title": "Cleaning", "completed": completed})
    client.post("/api/training-progress", json={"module_id": 3, "module_title": "Greeting", "completed": True})
    assert {item["module_id"]: item["completed"] for item in client.get("/api/training-progress").json()} == {2: False, 3: True}
    assert len(stored(client, "training_progress")) == 2


def test_the_file_list_is_light_and_each_file_opens_on_its_own(client):
    body = {"name": "plan.pdf", "file_type": "application/pdf", "size": 3, "data_url": "data:application/pdf;base64,AAAA"}
    created = client.post("/api/training-documents", json=body).json()
    assert "data_url" not in created
    assert client.get("/api/training-documents").json() == [created]
    opened = client.get(f"/api/training-documents/{created['id']}").json()
    assert opened == {**created, "data_url": body["data_url"]}

    client.post("/api/auth/register", json={"email": "other@example.com", "password": "taco-truck-1", "name": "Other"})
    assert client.get(f"/api/training-documents/{created['id']}").status_code == 404


@pytest.mark.parametrize("number", ["NaN", "Infinity", "-Infinity"])
def test_numbers_that_cannot_be_read_back_are_refused(client, number):
    body = json.dumps(BREAK_EVEN).replace("119", number)
    assert client.post("/api/break-even", content=body, headers={"content-type": "application/json"}).status_code == 422
    assert client.get("/api/break-even/latest").json() is None


def test_permits_have_a_limit(client, monkeypatch):
    monkeypatch.setattr(server, "MAX_SAVED_ITEMS", 1)
    permit = {"name": "Fire", "category": "fire"}
    assert [client.post("/api/permits", json=permit).status_code for _ in range(2)] == [200, 409]


def test_the_business_plan_skips_payroll_saved_in_the_old_format(client):
    asyncio.run(server.get_wallet(client.user_id))
    asyncio.run(server.db.wallets.update_one({"user_id": client.user_id}, {"$set": {"pro": True}}))
    asyncio.run(server.db.payroll_plans.insert_one({
        "user_id": client.user_id, "created_at": "2100-01-01T00:00:00+00:00", "crew_schedule": [{"name": "Sample", "shifts": ["08:00"]}],
    }))
    assert client.get("/api/business-plan").json()["payroll"] is None
