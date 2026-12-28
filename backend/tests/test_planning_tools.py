"""Saved kitchen layouts, permits and recipes come back the way they were saved."""
import pytest
from fastapi.testclient import TestClient

import server
from sqlite_motor import AsyncSQLiteClient

LAYOUT = {
    "truck_model": "trailer",
    "equipment": [{"id": "a", "equipmentId": "griddle_36", "x": 12, "y": 0, "rotation": 90}],
}
RECIPE = {
    "name": "Chili", "prep_time": 20, "cook_time": 90, "batch_yield": 40, "waste_percent": 8,
    "cost_per_serving": 1.25, "ingredients": [], "steps": [],
}


@pytest.fixture
def client(tmp_path, monkeypatch):
    database = AsyncSQLiteClient(str(tmp_path / "planning.sqlite3"))
    monkeypatch.setattr(server, "db", database["planning"])
    monkeypatch.setattr(server, "_failed_logins", {})
    yield TestClient(server.app, base_url="https://testserver")
    database.close()


@pytest.fixture
def signed_in(client):
    response = client.post("/api/auth/register", json={
        "name": "Test Owner", "email": "planning@example.com", "password": "correct-horse-1",
    })
    assert response.status_code == 200, response.text
    return client


def test_kitchen_layout_is_restored_with_truck_and_positions(signed_in):
    assert signed_in.get("/api/kitchen-layouts/latest").json() is None
    assert signed_in.post("/api/kitchen-layouts", json=LAYOUT).status_code == 200
    saved = signed_in.get("/api/kitchen-layouts/latest").json()
    assert saved["truck_model"] == "trailer"
    assert saved["equipment"] == [{**item, "place": None} for item in LAYOUT["equipment"]]
    assert signed_in.get("/api/scaled-batches").json() == []


def test_kitchen_layout_needs_sign_in(client):
    assert client.post("/api/kitchen-layouts", json=LAYOUT).status_code == 401
    assert client.get("/api/kitchen-layouts/latest").status_code == 401


def test_permit_can_be_removed_only_by_its_owner(signed_in):
    permit = signed_in.post("/api/permits", json={"name": "Hood inspection", "category": "fire"}).json()
    signed_in.cookies.clear()
    signed_in.post("/api/auth/register", json={
        "name": "Someone Else", "email": "other@example.com", "password": "correct-horse-1",
    })
    assert signed_in.delete(f"/api/permits/{permit['id']}").status_code == 404
    signed_in.cookies.clear()
    signed_in.post("/api/auth/login", json={"email": "planning@example.com", "password": "correct-horse-1"})
    assert signed_in.delete(f"/api/permits/{permit['id']}").status_code == 200
    assert signed_in.get("/api/permits").json() == []


def test_recipe_keeps_its_yield_and_waste(signed_in):
    signed_in.post("/api/recipes", json=RECIPE)
    saved = signed_in.get("/api/recipes/latest").json()
    assert (saved["batch_yield"], saved["waste_percent"], saved["cook_time"]) == (40, 8, 90)
    assert signed_in.post("/api/recipes", json={**RECIPE, "batch_yield": 0}).status_code == 422


def test_saving_a_recipe_again_never_hides_the_others(signed_in):
    signed_in.post("/api/recipes", json={**RECIPE, "name": "Slaw"})
    for servings in range(1, 104):
        saved = signed_in.post("/api/recipes?replace=true", json={**RECIPE, "name": " tacos " if servings % 2 else "Tacos", "batch_yield": servings})
        assert saved.status_code == 200
    listed = signed_in.get("/api/recipes").json()
    assert [(recipe["name"].strip().lower(), recipe["batch_yield"]) for recipe in listed] == [("tacos", 103), ("slaw", RECIPE["batch_yield"])]


def test_recipes_have_a_limit_and_can_be_deleted(signed_in, monkeypatch):
    monkeypatch.setattr(server, "MAX_SAVED_ITEMS", 2)
    save = lambda name: signed_in.post("/api/recipes", json={**RECIPE, "name": name})
    first = save("One").json()["id"]
    assert [save(name).status_code for name in ("Two", "Three", "two")] == [200, 409, 409]
    assert signed_in.post("/api/recipes?replace=true", json={**RECIPE, "name": "two"}).status_code == 200
    assert signed_in.delete(f"/api/recipes/{first}").status_code == 200
    assert signed_in.delete(f"/api/recipes/{first}").status_code == 404
    assert save("Three").status_code == 200


def test_break_even_can_be_saved_when_price_is_below_cost(signed_in):
    response = signed_in.post("/api/break-even", json={
        "fixed_expenses": 4500, "avg_menu_price": 4, "avg_cost_per_plate": 5, "operating_days": 20,
        "avg_customers_per_day": 65, "break_even_units": None, "projected_sales": 1300, "net_profit": -5800,
    })
    assert response.status_code == 200
    assert response.json()["break_even_units"] is None


def test_launch_checklist_is_kept_per_owner_and_replaced_on_save(client, signed_in):
    assert signed_in.get("/api/launch-checklist").json() == {"done": [], "launch_date": None}
    signed_in.put("/api/launch-checklist", json={"done": ["social", "maps"], "launch_date": "2027-04-01"})
    signed_in.put("/api/launch-checklist", json={"done": ["maps"], "launch_date": "2027-04-01"})
    assert signed_in.get("/api/launch-checklist").json() == {"done": ["maps"], "launch_date": "2027-04-01"}
    assert len(signed_in.get("/api/auth/export").json()["launch_checklists"]) == 1

    signed_in.cookies.clear()
    assert client.get("/api/launch-checklist").status_code == 401
    assert client.put("/api/launch-checklist", json={"done": []}).status_code == 401
    client.post("/api/auth/register", json={
        "name": "Someone Else", "email": "other@example.com", "password": "correct-horse-1",
    })
    assert client.get("/api/launch-checklist").json()["done"] == []


def test_launch_checklist_refuses_oversized_or_invalid_input(signed_in):
    assert signed_in.put("/api/launch-checklist", json={"done": ["x" * 41]}).status_code == 422
    assert signed_in.put("/api/launch-checklist", json={"done": ["x"] * 61}).status_code == 422
    assert signed_in.put("/api/launch-checklist", json={"done": [], "launch_date": "soon"}).status_code == 422
