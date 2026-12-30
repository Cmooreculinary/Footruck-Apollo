"""Editing and removing saved work, the home screen summary, and errors in plain words."""
import server
from test_billing import client  # noqa: F401  (fixture)

RECIPE = {
    "name": "Birria", "prep_time": 10, "cook_time": 20, "batch_yield": 30, "cost_per_serving": 2.5,
    "ingredients": [{"name": "Beef"}], "steps": [{"id": 1, "text": "Braise"}],
}
BREAK_EVEN = {
    "name": "Plan", "fixed_expenses": 1, "avg_menu_price": 10, "avg_cost_per_plate": 4,
    "operating_days": 20, "avg_customers_per_day": 1, "break_even_units": 1, "projected_sales": 20, "net_profit": 119,
}


def crew(name="Ana"):
    return {"name": name, "hourly_rate_cents": 1500, "daily_minutes": [60, 0, 0, 0, 0, 0, 0]}


def test_the_root_says_what_is_switched_on(client, monkeypatch):
    monkeypatch.delenv("SHOP_ENABLED", raising=False)
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    assert client.get("/api/").json()["features"] == {"shop": False, "panel": False}
    monkeypatch.setenv("SHOP_ENABLED", "1")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-only")
    assert client.get("/api/").json()["features"] == {"shop": True, "panel": True}


def test_a_recipe_is_updated_by_id_and_a_used_name_is_refused(client):
    first = client.post("/api/recipes", json=RECIPE).json()
    refused = client.post("/api/recipes", json={**RECIPE, "name": " birria "})
    assert refused.status_code == 409 and "already have a recipe" in refused.json()["detail"]
    other = client.post("/api/recipes", json={**RECIPE, "name": "Slaw"}).json()

    renamed = client.put(f"/api/recipes/{first['id']}", json={**RECIPE, "name": "Birria Tacos"})
    assert renamed.status_code == 200 and renamed.json()["id"] == first["id"]
    assert [item["name"] for item in client.get("/api/recipes").json()] == ["Birria Tacos", "Slaw"]

    assert client.put(f"/api/recipes/{first['id']}", json={**RECIPE, "name": "slaw"}).status_code == 409
    assert client.put(f"/api/recipes/{first['id']}?replace=true", json={**RECIPE, "name": "slaw"}).status_code == 200
    assert [item["id"] for item in client.get("/api/recipes").json()] == [first["id"]] != [other["id"]]
    assert client.put("/api/recipes/missing", json=RECIPE).status_code == 404


def test_break_even_keeps_one_scenario_per_name_and_at_most_twenty(client):
    lines = [{"label": "Rent", "amount": 900}, {"label": "Gas", "amount": None}]
    client.post("/api/break-even", json={**BREAK_EVEN, "name": "Plan", "fixed_costs": lines})
    assert client.get("/api/break-even/latest").json()["fixed_costs"] == lines
    client.post("/api/break-even", json={**BREAK_EVEN, "name": " plan ", "fixed_expenses": 7})
    assert [item["fixed_expenses"] for item in client.get("/api/break-even").json()] == [7]
    for number in range(server.KEPT_SCENARIOS + 2):
        client.post("/api/break-even", json={**BREAK_EVEN, "name": f"S{number}"})
    listed = client.get("/api/break-even").json()
    # "plan" takes one of the twenty places, so the last three are refused and nothing is dropped.
    assert len(listed) == server.KEPT_SCENARIOS and listed[0]["name"] == "S18"
    assert client.delete(f"/api/break-even/{listed[0]['id']}").status_code == 200
    assert client.delete(f"/api/break-even/{listed[0]['id']}").status_code == 404
    assert client.get("/api/break-even/latest").json()["name"] == "S17"


def test_any_field_of_a_permit_can_be_edited(client):
    permit = client.post("/api/permits", json={"name": "Hood", "category": "fire", "due_date": "2027-01-05"}).json()
    edited = client.patch(f"/api/permits/{permit['id']}", json={"name": "Hood check", "notes": "Call Sam"}).json()
    assert (edited["name"], edited["notes"], edited["due_date"], edited["category"]) == (
        "Hood check", "Call Sam", "2027-01-05", "fire")
    assert client.patch(f"/api/permits/{permit['id']}", json={"due_date": None}).json()["due_date"] is None
    assert client.patch(f"/api/permits/{permit['id']}?status=complete").json()["status"] == "complete"
    assert client.patch(f"/api/permits/{permit['id']}", json={"status": "lost"}).status_code == 422
    assert client.patch("/api/permits/missing", json={"notes": "x"}).status_code == 404
    assert client.patch(f"/api/permits/{permit['id']}", json={"name": "  "}).status_code == 422


def test_payroll_keeps_one_plan_for_each_location(client):
    for location, name in (("Truck 1", "Ana"), ("Truck 2", "Ben"), (" truck 1", "Cy")):
        client.post("/api/payroll-plans", json={"location": location, "crew_schedule": [crew(name)]})
    plans = client.get("/api/payroll-plans").json()
    assert [(plan["location"], plan["crew_schedule"][0]["name"]) for plan in plans] == [("truck 1", "Cy"), ("Truck 2", "Ben")]
    assert client.delete(f"/api/payroll-plans/{plans[0]['id']}").status_code == 200
    assert [plan["location"] for plan in client.get("/api/payroll-plans").json()] == ["Truck 2"]
    assert client.delete(f"/api/payroll-plans/{plans[0]['id']}").status_code == 404


def test_batches_and_practice_answers_can_be_removed(client):
    batch = client.post("/api/scaled-batches", json={
        "recipe_name": "Tacos", "target_servings": 3, "total_batch_cost": 1, "cost_per_unit": 1,
        "prep_time_hours": 1, "ingredients": []}).json()
    assert client.delete(f"/api/scaled-batches/{batch['id']}").status_code == 200
    assert client.delete(f"/api/scaled-batches/{batch['id']}").status_code == 404
    client.post("/api/simulation-progress", json={
        "scenario_id": 1, "selected_answer": "A", "is_correct": True, "progress_percent": 50})
    assert client.delete("/api/simulation-progress").status_code == 200
    assert client.get("/api/simulation-progress").json() == []


def test_a_document_can_be_renamed_and_moved_to_another_category(client):
    created = client.post("/api/training-documents", json={
        "name": "a.pdf", "file_type": "application/pdf", "size": 3, "data_url": "data:application/pdf;base64,AAAA"}).json()
    url = f"/api/training-documents/{created['id']}"
    assert client.patch(url, json={"name": " Fire plan.pdf ", "category": "emergency"}).json() == {
        **created, "name": "Fire plan.pdf", "category": "emergency"}
    assert client.get(url).json()["data_url"].endswith("AAAA")
    assert client.patch(url, json={"name": "  "}).status_code == 422
    assert client.patch("/api/training-documents/missing", json={"name": "x"}).status_code == 404


def test_a_kitchen_layout_keeps_a_custom_inside_size(client):
    body = {"truck_model": "custom", "equipment": [], "interior": {"width": 90, "depth": 192}}
    assert client.post("/api/kitchen-layouts", json=body).status_code == 200
    assert client.get("/api/kitchen-layouts/latest").json()["interior"] == body["interior"]
    assert client.post("/api/kitchen-layouts", json={**body, "interior": {"width": 0, "depth": 9}}).status_code == 422


def test_a_kitchen_piece_can_hang_under_the_truck_or_be_set_aside(client):
    def piece(place):
        return {"id": f"tank-{place}", "equipmentId": "water_tank_fresh", "x": 0, "y": 0, "rotation": 0, "place": place}
    pieces = [piece("outside"), piece("aside"), piece(None)]
    assert client.post("/api/kitchen-layouts", json={"truck_model": "truck_01", "equipment": pieces}).status_code == 200
    assert client.get("/api/kitchen-layouts/latest").json()["equipment"] == pieces
    assert client.post("/api/kitchen-layouts", json={"truck_model": "truck_01", "equipment": [piece("roof")]}).status_code == 422


def test_break_even_keeps_what_a_plate_costs(client):
    costs = {"food": 3.6, "packaging": 0.4, "card_fee_percent": 2.9}
    client.post("/api/break-even", json={**BREAK_EVEN, "plate_costs": costs})
    assert client.get("/api/break-even/latest").json()["plate_costs"] == costs
    assert client.post("/api/break-even", json={**BREAK_EVEN, "plate_costs": {"food": -1}}).status_code == 422
    client.post("/api/break-even", json=BREAK_EVEN)
    assert client.get("/api/break-even/latest").json()["plate_costs"] is None


def test_the_summary_says_where_each_tool_stands(client):
    empty = client.get("/api/summary").json()
    assert set(empty.values()) == {None} and len(empty) == 12
    client.post("/api/truck-designs", json={
        "primary_color": "#fff", "accent_color": "#000", "finish_type": "CATALOG", "business_name": "Ana's",
        "base_model": "van", "paint_id": 4})
    client.post("/api/kitchen-layouts", json={
        "truck_model": "van", "equipment": [{"id": "a", "equipmentId": "grill", "x": 0, "y": 0}], "estimated_cost": 900})
    client.post("/api/scaled-batches", json={
        "recipe_name": server.EQUIPMENT_BUILD, "target_servings": 2, "total_batch_cost": 500, "cost_per_unit": 0,
        "prep_time_hours": 0, "ingredients": [{"id": 1}, {"id": 2, "quantity": 3}]})
    client.post("/api/customer-profiles", json={"archetypes": ["family"], "age_range": [20, 40], "income_level": 3})
    client.post("/api/dishes", json={"name": "Taco", "narrative": "", "primary_component": "", "x_factor": "", "flavor_profiles": []})
    client.post("/api/recipes", json=RECIPE)
    client.post("/api/break-even", json=BREAK_EVEN)
    long_week = {**crew("Bo"), "hourly_rate_cents": 1650, "daily_minutes": [561, 561, 561, 561, 561, 0, 0]}
    client.post("/api/payroll-plans", json={"location": "Truck", "crew_schedule": [crew(), long_week]})
    for name, status, due in (("A", "complete", "2027-01-01"), ("B", "pending", "2027-03-01"), ("C", "pending", "2027-02-01")):
        client.post("/api/permits", json={"name": name, "category": "city", "status": status, "due_date": due})
    client.put("/api/launch-checklist", json={"done": ["costs", "spot"], "launch_date": "2027-04-01"})
    client.post("/api/training-progress", json={"module_id": 1, "module_title": "x", "completed": True})
    client.post("/api/simulation-progress", json={
        "scenario_id": 1, "selected_answer": "A", "is_correct": False, "progress_percent": 50})
    assert client.get("/api/summary").json() == {
        "design": {"vehicle": "van", "paint_id": 4, "name": "Ana's"},
        "kitchen": {"pieces": 1, "cost": 900},
        "equipment": {"items": 4, "cost": 500},
        "customers": {"groups": ["family"]},
        "dish": {"name": "Taco"},
        "recipes": {"count": 1, "name": "Birria", "cost_per_serving": 2.5},
        "break_even": {
            "break_even_units": 1, "operating_days": 20, "net_profit": 119, "crew_pay": None, "name": "Plan", "versions": 1,
        },
        "payroll": {"weekly_cents": 1500 + 82706, "people": 2, "plans": 1},  # 46:45 hours at $16.50, overtime at 1.5
        "permits": {"total": 3, "approved": 1, "due_dates": ["2027-02-01", "2027-03-01"]},
        "checklist": {"done": ["costs", "spot"], "launch_date": "2027-04-01"},
        "training": {"done": 1},
        "practice": {"answered": 1, "right": 0},
    }


def test_the_summary_adds_up_every_location_and_knows_the_crew_pay_in_break_even(client):
    client.post("/api/payroll-plans", json={"location": "Truck 1", "crew_schedule": [crew(), crew("Bo")]})
    client.post("/api/payroll-plans", json={"location": "Truck 2", "crew_schedule": [crew("Cy")]})
    client.post("/api/break-even", json=BREAK_EVEN)
    lines = [{"label": "Insurance", "amount": 200}, {"label": "Crew pay", "amount": 2400}]
    client.post("/api/break-even", json={**BREAK_EVEN, "name": "Festival", "fixed_costs": lines})
    summary = client.get("/api/summary").json()
    assert summary["payroll"] == {"weekly_cents": 4500, "people": 3, "plans": 2}
    assert (summary["break_even"]["name"], summary["break_even"]["versions"], summary["break_even"]["crew_pay"]) == ("Festival", 2, 2400)
    client.post("/api/break-even", json={**BREAK_EVEN, "name": "Festival", "fixed_costs": lines[:1]})
    assert client.get("/api/summary").json()["break_even"]["crew_pay"] == 0  # Listed bills, and none for crew.


def test_the_summary_needs_an_account(client):
    client.cookies.clear()
    assert client.get("/api/summary").status_code == 401


def test_form_errors_are_sentences_that_name_the_field(client):
    client.cookies.clear()

    def refused(**changes):
        body = {"email": "new@example.com", "password": "taco-truck-1", "name": "Ana", **changes}
        response = client.post("/api/auth/register", json=body)
        assert response.status_code == 422
        return response.json()["detail"]

    assert refused(email="bob@gmail") == "Email: enter a full email address, like name@example.com."
    assert refused(password="short") == "Password must be at least 8 characters."
    assert refused(password="x" * 80) == "Password is too long. Use 72 characters or fewer."
    assert refused(name="   ") == "Name is empty."
    assert refused(name="n" * 121) == "Name can be at most 120 characters."
    assert client.post("/api/recipes", json={**RECIPE, "batch_yield": 0}).json()["detail"] == "Servings must be at least 1."


def test_the_lock_message_says_recovery_still_works(client):
    client.cookies.clear()
    body = {"email": "locked@example.com", "password": "wrong-password"}
    for _ in range(server.MAX_FAILED_LOGINS):
        client.post("/api/auth/login", json=body)
    assert "Forgot your password?" in client.post("/api/auth/login", json=body).json()["detail"]


def test_a_new_password_must_be_different(client):
    client.post("/api/auth/register", json={"email": "same@example.com", "password": "taco-truck-1", "name": "Ana"})
    response = client.post("/api/auth/change-password", json={"password": "taco-truck-1", "new_password": "taco-truck-1"})
    assert response.status_code == 400 and "same as the old one" in response.json()["detail"]
