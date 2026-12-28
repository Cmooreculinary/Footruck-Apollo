"""The same person on two phones: no save may silently undo another, and using the app keeps them signed in."""
import asyncio
from datetime import datetime, timedelta, timezone

import httpx
import jwt
import pytest

import server
from test_account_work import BREAK_EVEN, RECIPE, crew
from test_billing import client  # noqa: F401  (fixture)

DESIGN = {"primary_color": "#ffffff", "accent_color": "#ffffff", "finish_type": "gloss", "business_name": "Rosa's"}
SAVES = {
    "design": ("/api/truck-designs", "/api/truck-designs/latest", DESIGN),
    "kitchen": ("/api/kitchen-layouts", "/api/kitchen-layouts/latest", {"truck_model": "trailer", "equipment": []}),
    "customers": ("/api/customer-profiles", "/api/customer-profiles/latest",
                  {"archetypes": ["student"], "age_range": [18, 30], "income_level": 2}),
    "dish": ("/api/dishes", "/api/dishes/latest",
             {"narrative": "", "primary_component": "Beef", "x_factor": "", "flavor_profiles": []}),
    "break-even": ("/api/break-even", "/api/break-even/latest", BREAK_EVEN),
    "payroll": ("/api/payroll-plans", "/api/payroll-plans/latest", {"location": "Main truck", "crew_schedule": [crew()]}),
    "equipment": ("/api/scaled-batches", "/api/scaled-batches/latest", {
        "recipe_name": server.EQUIPMENT_BUILD, "target_servings": 1, "total_batch_cost": 1, "cost_per_unit": 1,
        "prep_time_hours": 0, "ingredients": [],
    }),
}


@pytest.mark.parametrize("save, load, body", SAVES.values(), ids=SAVES)
def test_a_save_never_wipes_one_the_screen_has_not_seen(client, save, load, body):
    assert client.post(save, params={"base": ""}, json=body).status_code == 200  # Nothing was there.
    # Both phones open it.
    opened = client.get(load).json()["created_at"]
    assert client.post(save, params={"base": opened}, json=body).status_code == 200
    newer = client.get(load).json()["created_at"]

    refused = client.post(save, params={"base": opened}, json=body)
    assert refused.status_code == 412
    assert refused.json()["detail"]["message"] == server.CHANGED_ELSEWHERE
    assert datetime.fromisoformat(refused.json()["detail"]["saved_at"]) == datetime.fromisoformat(newer)
    assert client.post(save, params={"base": ""}, json=body).status_code == 412
    assert client.get(load).json()["created_at"] == newer

    # The owner looked and chose their own, or the page is from before this rule.
    assert client.post(save, json=body).status_code == 200


def test_a_recipe_changed_on_another_phone_is_not_overwritten(client):
    recipe = client.post("/api/recipes", json=RECIPE).json()
    path, opened = f"/api/recipes/{recipe['id']}", {"base": recipe["created_at"]}
    assert client.put(path, params=opened, json={**RECIPE, "batch_yield": 60}).status_code == 200
    assert client.put(path, params=opened, json=RECIPE).status_code == 412
    assert client.get("/api/recipes").json()[0]["batch_yield"] == 60
    now = client.get("/api/recipes").json()[0]["created_at"]
    assert client.put(path, params={"base": now}, json=RECIPE).status_code == 200


def test_names_are_checked_one_by_one(client):
    """Another scenario or location that was saved since does not stand in the way."""
    first = client.post("/api/break-even", json=BREAK_EVEN).json()["created_at"]
    assert client.post("/api/break-even", params={"base": ""}, json={**BREAK_EVEN, "name": "Winter"}).status_code == 200
    assert client.post("/api/break-even", params={"base": first}, json=BREAK_EVEN).status_code == 200
    assert client.post("/api/break-even", params={"base": ""}, json={**BREAK_EVEN, "name": " winter "}).status_code == 412


def test_two_phones_can_check_off_different_steps(client):
    path = "/api/launch-checklist"
    client.put(path, json={"done": ["costs", "spot"], "launch_date": "2027-04-10"})
    assert client.patch(path, json={"launch_date": "2027-05-01"}).json() == {"done": ["costs", "spot"], "launch_date": "2027-05-01"}
    assert client.patch(path, json={"check": ["menu", "costs"]}).json()["done"] == ["costs", "spot", "menu"]
    assert client.patch(path, json={"uncheck": ["spot"]}).json() == {"done": ["costs", "menu"], "launch_date": "2027-05-01"}
    assert client.patch(path, json={"launch_date": None}).json()["launch_date"] is None
    assert client.get(path).json() == {"done": ["costs", "menu"], "launch_date": None}
    assert client.patch(path, json={"check": [f"step-{n}" for n in range(60)]}).status_code == 422


def test_ticks_that_arrive_together_are_all_kept(client):
    """Leaving the page sends every tick still waiting at the same moment."""
    async def together():
        transport = httpx.ASGITransport(app=server.app)
        async with httpx.AsyncClient(transport=transport, base_url="https://testserver", cookies=dict(client.cookies)) as phone:
            return await asyncio.gather(*[
                phone.patch("/api/launch-checklist", json={"check": [f"step-{n}"]}) for n in range(12)
            ])

    assert {answer.status_code for answer in asyncio.run(together())} == {200}
    assert sorted(client.get("/api/launch-checklist").json()["done"]) == sorted(f"step-{n}" for n in range(12))


def test_the_first_tick_starts_the_checklist(client):
    assert client.patch("/api/launch-checklist", json={"check": ["costs"]}).json() == {"done": ["costs"], "launch_date": None}


def test_using_the_app_keeps_you_signed_in(client):
    def session(days_left):
        payload = {"user_id": client.user_id, "ver": 0, "exp": datetime.now(timezone.utc) + timedelta(days=days_left)}
        client.cookies.clear()
        client.cookies.set("session_token", jwt.encode(payload, server.jwt_secret(), algorithm="HS256"), domain="testserver.local", path="/")
        return client.get("/api/auth/me")

    fresh = session(server.SESSION_DAYS)
    assert fresh.status_code == 200 and "set-cookie" not in fresh.headers
    older = session(2)
    assert older.status_code == 200
    renewed = jwt.decode(older.cookies["session_token"], server.jwt_secret(), algorithms=["HS256"])
    assert renewed["exp"] > (datetime.now(timezone.utc) + timedelta(days=server.SESSION_DAYS - 1)).timestamp()
    assert f"Max-Age={server.SESSION_DAYS * 86400}" in older.headers["set-cookie"]


def test_a_session_ended_elsewhere_is_never_renewed(client):
    payload = {"user_id": client.user_id, "ver": 0, "exp": datetime.now(timezone.utc) + timedelta(days=2)}
    old = jwt.encode(payload, server.jwt_secret(), algorithm="HS256")
    asyncio.run(server.db.users.update_one({"user_id": client.user_id}, {"$set": {"session_version": 1}}))
    client.cookies.clear()
    client.cookies.set("session_token", old, domain="testserver.local", path="/")
    ended = client.get("/api/auth/me")
    assert ended.status_code == 401 and "set-cookie" not in ended.headers
