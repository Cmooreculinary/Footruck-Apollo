"""Saves made at the same moment, the room each account has, and values that cannot be right."""
import asyncio
import gc
import json
import logging
import math
import random
import shutil
from collections import namedtuple
from decimal import Decimal, ROUND_HALF_UP
from fractions import Fraction

import httpx
import pytest

import chef_panel
import server
import sqlite_motor
from test_billing import client  # noqa: F401  (fixture)

PASSWORD = "taco-truck-1"
BREAK_EVEN = {
    "name": "Plan", "fixed_expenses": 1, "avg_menu_price": 10, "avg_cost_per_plate": 4,
    "operating_days": 20, "avg_customers_per_day": 1, "break_even_units": 1, "projected_sales": 20, "net_profit": 119,
}
RECIPE = {
    "name": "Birria", "prep_time": 10, "cook_time": 20, "batch_yield": 30, "cost_per_serving": 2.5,
    "ingredients": [{"name": "Beef", "qty": 2, "unit": "lb", "unitCost": 5}], "steps": [{"id": 1, "content": "Braise"}],
}
PERMIT = {"name": "Health permit", "category": "health"}
BATCH = {
    "recipe_name": server.EQUIPMENT_BUILD, "target_servings": 1, "total_batch_cost": 1, "cost_per_unit": 0,
    "prep_time_hours": 0, "ingredients": [],
}


def together(client, *calls, stagger=0.02):
    """Send requests while earlier ones are still being handled. Each call is (method, path, kwargs)."""
    async def run():
        transport = httpx.ASGITransport(app=server.app)
        async with httpx.AsyncClient(
            transport=transport, base_url="https://testserver", cookies=dict(client.cookies), timeout=20,
        ) as session:
            async def send(index, method, path, kwargs):
                await asyncio.sleep(index * stagger)
                return await session.request(method, path, **kwargs)

            return await asyncio.gather(*(send(index, *call) for index, call in enumerate(calls)))

    return asyncio.run(run())


def slow(monkeypatch, method, collection, seconds=0.15):
    """Make one storage step of one collection take a while, so another request can arrive meanwhile."""
    owner = sqlite_motor.AsyncSQLiteCollection
    real = getattr(owner, method)

    async def waits(self, *args, **kwargs):
        result = await real(self, *args, **kwargs)
        if self.collection_name == collection:
            await asyncio.sleep(seconds)
        return result

    monkeypatch.setattr(owner, method, waits)


def records(client, collection):
    return asyncio.run(server.db[collection].find({"user_id": client.user_id}).to_list(None))


def fill(client, collection, size):
    asyncio.run(server.db[collection].insert_one({"user_id": client.user_id, "id": f"filler-{size}", "text": "x" * size}))


def make_pro(client):
    asyncio.run(server.get_wallet(client.user_id))
    asyncio.run(server.db.wallets.update_one({"user_id": client.user_id}, {"$set": {"pro": True}}))


# ---------------- saves at the same moment ----------------

def test_two_saves_of_one_plan_at_once_leave_one_saved(client, monkeypatch):
    slow(monkeypatch, "insert_one", "break_even_scenarios")
    answers = together(client, *[("POST", "/api/break-even", {"json": BREAK_EVEN})] * 2)
    assert [answer.status_code for answer in answers] == [200, 200]
    assert len(records(client, "break_even_scenarios")) == 1


def test_the_changed_elsewhere_check_holds_when_two_screens_save_at_once(client, monkeypatch):
    body = {"truck_model": "trailer", "equipment": []}
    base = client.post("/api/kitchen-layouts", json=body).json()["created_at"]
    slow(monkeypatch, "find_one", "kitchen_layouts")
    answers = together(client, *[("POST", "/api/kitchen-layouts", {"json": body, "params": {"base": base}})] * 2)
    assert sorted(answer.status_code for answer in answers) == [200, 412]


def test_uploads_sent_at_once_stay_inside_the_total(client, monkeypatch):
    monkeypatch.setattr(server, "MAX_TRAINING_STORAGE", 2_500)
    slow(monkeypatch, "insert_one", "training_documents")
    body = {"name": "a.pdf", "file_type": "application/pdf", "size": 1, "data_url": "x" * 1_000}
    answers = together(client, *[("POST", "/api/training-documents", {"json": body})] * 4)
    assert sorted(answer.status_code for answer in answers) == [200, 200, 413, 413]


def test_a_save_in_flight_leaves_nothing_behind_when_the_account_is_deleted(client, monkeypatch):
    slow(monkeypatch, "count_documents", "permits")
    saved, deleted = together(
        client,
        ("POST", "/api/permits", {"json": PERMIT}),
        ("POST", "/api/auth/delete-account", {"json": {"password": PASSWORD}}),
    )
    assert deleted.status_code == 200
    assert records(client, "permits") == []


def test_a_save_that_waits_behind_a_deletion_is_told_to_sign_in(client, monkeypatch):
    slow(monkeypatch, "delete_many", "recipes", 0.3)
    deleted, saved = together(
        client,
        ("POST", "/api/auth/delete-account", {"json": {"password": PASSWORD}}),
        ("POST", "/api/permits", {"json": PERMIT}),
        stagger=0.4,
    )
    assert (deleted.status_code, saved.status_code) == (200, 401)
    assert records(client, "permits") == []


def test_one_owners_slow_save_does_not_hold_up_another_owner(client, monkeypatch):
    other = server.create_session_token("someone-else")
    order = []

    async def run():
        async with server.user_lock(client.user_id):
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=server.app), base_url="https://testserver",
            ) as session:
                await asyncio.wait_for(session.post(
                    "/api/permits", json=PERMIT, headers={"Authorization": f"Bearer {other}"}), 5)
                await asyncio.wait_for(session.post("/api/permits", json=PERMIT), 5)
                order.append("others went through")

    asyncio.run(run())
    assert order == ["others went through"]


def test_the_lock_is_let_go_after_an_error_or_a_dropped_request(client, monkeypatch):
    async def breaks(self, *args, **kwargs):
        raise RuntimeError("storage broke")

    async def hangs(self, *args, **kwargs):
        await asyncio.sleep(60)

    async def run():
        transport = httpx.ASGITransport(app=server.app)
        async with httpx.AsyncClient(transport=transport, base_url="https://testserver",
                                     cookies=dict(client.cookies)) as session:
            real = sqlite_motor.AsyncSQLiteCollection.insert_one
            monkeypatch.setattr(sqlite_motor.AsyncSQLiteCollection, "insert_one", breaks)
            with pytest.raises(RuntimeError):
                await session.post("/api/permits", json=PERMIT)
            assert not server.user_lock(client.user_id).locked()

            monkeypatch.setattr(sqlite_motor.AsyncSQLiteCollection, "insert_one", hangs)
            waiting = asyncio.create_task(session.post("/api/permits", json=PERMIT))
            await asyncio.sleep(0.2)
            assert server.user_lock(client.user_id).locked()
            waiting.cancel()
            with pytest.raises(asyncio.CancelledError):
                await waiting
            assert not server.user_lock(client.user_id).locked()

            monkeypatch.setattr(sqlite_motor.AsyncSQLiteCollection, "insert_one", real)
            answer = await asyncio.wait_for(session.post("/api/permits", json=PERMIT), 5)
            assert answer.status_code == 200

    asyncio.run(run())
    gc.collect()
    assert len(server._user_locks) == 0


def test_a_review_that_finishes_after_the_account_is_gone_is_not_kept(client, monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-only")
    client.post("/api/recipes", json=RECIPE)
    answers = {}

    async def review(facts):
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=server.app), base_url="https://testserver",
                                     cookies=dict(client.cookies)) as session:
            # The review does not hold up the owner's own saves or deletion.
            answers["save"] = await asyncio.wait_for(session.post("/api/permits", json=PERMIT), 5)
            answers["delete"] = await asyncio.wait_for(
                session.post("/api/auth/delete-account", json={"password": PASSWORD}), 5)
        return {"summary": "x", "seats": [], "facts": facts}

    monkeypatch.setattr(chef_panel, "review", review)
    answer = client.post("/api/panel/reviews")
    assert (answers["save"].status_code, answers["delete"].status_code) == (200, 200)
    assert answer.status_code == 401
    for name in server.OWNED_COLLECTIONS:
        assert records(client, name) == [], name


# ---------------- how much can be saved ----------------

@pytest.mark.parametrize("path, body", [
    ("/api/permits", {**PERMIT, "name": "x" * 201}),
    ("/api/permits", {**PERMIT, "notes": "x" * 5_001}),
    ("/api/recipes", {**RECIPE, "name": "x" * 201}),
    ("/api/recipes", {**RECIPE, "ingredients": [{"name": "a"}] * 201}),
    ("/api/recipes", {**RECIPE, "steps": [{"content": "x" * 13_000}]}),
    ("/api/dishes", {"narrative": "x" * 5_001, "primary_component": "a", "x_factor": "a", "flavor_profiles": []}),
    ("/api/dishes", {"narrative": "a", "primary_component": "a", "x_factor": "a", "flavor_profiles": ["a"] * 201}),
    ("/api/customer-profiles", {"archetypes": ["x" * 121], "age_range": [1, 2], "income_level": 1}),
    ("/api/assessments", {"progress": 1, "answers": {"a": "x" * 21_000}}),
    ("/api/training-progress", {"module_id": 1, "module_title": "x" * 201}),
    ("/api/simulation-progress", {"scenario_id": 1, "selected_answer": "x" * 201, "is_correct": True,
                                  "progress_percent": 1}),
    ("/api/truck-designs", {"primary_color": "x" * 121, "accent_color": "a", "finish_type": "a", "business_name": "a"}),
    ("/api/break-even", {**BREAK_EVEN, "name": "x" * 201}),
    ("/api/scaled-batches", {**BATCH, "ingredients": [{}] * 201}),
])
def test_oversized_text_and_lists_are_refused(client, path, body):
    assert client.post(path, json=body).status_code == 422


@pytest.mark.parametrize("path, key", [("/api/training-progress", "module_id"), ("/api/simulation-progress", "scenario_id")])
def test_progress_records_are_counted(client, path, key):
    def save(number):
        body = {"module_id": number, "module_title": "m"} if key == "module_id" else {
            "scenario_id": number, "selected_answer": "A", "is_correct": True, "progress_percent": 1}
        return client.post(path, json=body)

    for number in range(server.MAX_SAVED_ITEMS):
        assert save(number).status_code == 200
    assert save(10_000).status_code == 409
    assert save(5).status_code == 200  # saving one again is not a new record


def test_a_full_account_cannot_grow_but_can_still_be_tidied(client, monkeypatch):
    permit = client.post("/api/permits", json=PERMIT).json()["id"]
    monkeypatch.setattr(server, "MAX_ACCOUNT_BYTES", 10_000)
    fill(client, "dishes", 10_000)
    refused = client.post("/api/permits", json=PERMIT)
    assert refused.status_code == 413 and "Delete" in refused.json()["detail"]
    assert client.patch(f"/api/permits/{permit}", json={"status": "complete"}).status_code == 413
    assert client.delete(f"/api/permits/{permit}").status_code == 200
    assert client.get("/api/auth/export").status_code == 200
    assert client.post("/api/auth/sign-out-everywhere", json={"password": PASSWORD}).status_code == 200
    assert client.post("/api/auth/login", json={"email": "owner@example.com", "password": PASSWORD}).status_code == 200
    assert client.post("/api/auth/delete-account", json={"password": PASSWORD}).status_code == 200


def test_the_account_total_counts_only_that_owner_and_uses_the_index(client):
    asyncio.run(server.db.dishes.insert_one({"user_id": "another", "text": "x" * 5_000}))
    total = asyncio.run(server.db.stored_bytes(server.OWNED_COLLECTIONS, client.user_id))
    assert total < 1_000
    seen = []
    server.db.client._connection.set_trace_callback(seen.append)
    asyncio.run(server.db.stored_bytes(server.OWNED_COLLECTIONS, client.user_id))
    server.db.client._connection.set_trace_callback(None)
    query = next(statement for statement in seen if "SUM(LENGTH" in statement)
    plan = server.db.client._connection.execute(f"EXPLAIN QUERY PLAN {query}").fetchall()
    assert "idx_documents_user_id" in str(plan)


def test_a_nearly_full_disk_refuses_saves_but_not_deletions(client, monkeypatch, caplog):
    permit = client.post("/api/permits", json=PERMIT).json()["id"]
    assert client.get("/api/").json()["storage_ok"] is True
    usage = namedtuple("usage", "total used free")
    monkeypatch.setattr(shutil, "disk_usage", lambda path: usage(10**9, 10**9 - 1_000_000, 1_000_000))
    monkeypatch.setattr(server, "_disk_warned_at", None)
    with caplog.at_level(logging.ERROR):
        first, second = client.post("/api/permits", json=PERMIT), client.post("/api/permits", json=PERMIT)
    assert first.status_code == second.status_code == 503
    assert "not lost" in first.json()["detail"]
    assert sum("disk" in record.message.lower() for record in caplog.records) == 1
    health = client.get("/api/")
    assert health.status_code == 200 and health.json()["storage_ok"] is False
    assert client.delete(f"/api/permits/{permit}").status_code == 200
    assert client.post("/api/auth/login", json={"email": "owner@example.com", "password": PASSWORD}).status_code == 200
    assert client.post("/api/auth/delete-account", json={"password": PASSWORD}).status_code == 200


def test_a_new_break_even_name_is_refused_when_full_and_nothing_is_deleted(client):
    def save(name, price=10):
        return client.post("/api/break-even", json={**BREAK_EVEN, "name": name, "avg_menu_price": price})

    for number in range(server.KEPT_SCENARIOS):
        assert save(f"S{number}").status_code == 200
    refused = save("One more")
    assert refused.status_code == 409
    assert refused.json()["detail"] == "You can keep 20 versions. Delete one to add another."
    assert {item["name"] for item in client.get("/api/break-even").json()} == {
        f"S{number}" for number in range(server.KEPT_SCENARIOS)}
    assert save(" s3 ", price=12).status_code == 200  # replacing a name still works
    listed = client.get("/api/break-even").json()
    assert len(listed) == server.KEPT_SCENARIOS and listed[0]["avg_menu_price"] == 12
    assert client.delete(f"/api/break-even/{listed[-1]['id']}").status_code == 200
    assert save("One more").status_code == 200


# ---------------- what goes to the AI ----------------

def test_what_goes_to_the_ai_has_a_size_limit():
    recipes = [{
        "name": f"Recipe {number} " + "n" * 600, "cost_per_serving": 1.0, "batch_yield": 10**300, "prep_time": 1,
        "cook_time": 1, "steps": [], "ingredients": [{"name": "lorem ipsum " * 50, "unitCost": "abc"}] * 750,
    } for number in range(12)]
    dish = {"name": "d" * 600, "primary_component": "p" * 600, "x_factor": "x" * 600, "narrative": "n" * 600,
            "flavor_profiles": ["f" * 600] * 200}
    customers = {"archetypes": ["g" * 600] * 200, "age_range": [10**300] * 200}
    facts = chef_panel.build_facts(recipes, dish, customers, {"avg_menu_price": 1e-320})
    assert len(json.dumps(facts, indent=1)) <= chef_panel.MAX_FACTS == 30_000
    assert facts["recipes"][0]["name"].startswith("Recipe 0 ")  # the newest are kept
    assert all(len(recipe["ingredients"]) <= 40 for recipe in facts["recipes"])
    assert all(len(name) <= 80 for name in facts["recipes"][0]["ingredients"])
    assert len(facts["signature_dish"]["flavors"]) == 20
    assert len(facts["target_customers"]["groups"]) == 20
    assert max(map(len, facts["target_customers"]["groups"])) == 80


# ---------------- sign-in ----------------

@pytest.mark.parametrize("path, body", [
    ("/api/auth/login", {"email": "a" * 100_000, "password": "x"}),
    ("/api/auth/login", {"email": "a@example.com", "password": "x" * 1_001}),
    ("/api/auth/reset-password", {"email": "a" * 100_000, "recovery_code": "x", "new_password": PASSWORD}),
    ("/api/auth/delete-account", {"password": "x" * 1_001}),
    ("/api/auth/change-password", {"password": "x" * 1_001, "new_password": PASSWORD}),
])
def test_huge_sign_in_values_are_refused_and_never_kept(client, path, body):
    assert client.post(path, json=body).status_code == 422
    assert server._failed_logins == {}


def test_someone_elses_failed_sign_ins_do_not_block_the_signed_in_owner(client):
    for _ in range(server.MAX_FAILED_LOGINS + 1):
        answer = client.post("/api/auth/login", json={"email": "owner@example.com", "password": "wrong-guess"})
    assert answer.status_code == 429
    changed = client.post("/api/auth/change-password", json={"password": PASSWORD, "new_password": "new-taco-truck"})
    assert changed.status_code == 200
    for _ in range(server.MAX_FAILED_LOGINS):
        client.post("/api/auth/delete-account", json={"password": "wrong-guess"})
    assert client.post("/api/auth/delete-account", json={"password": "new-taco-truck"}).status_code == 429


def test_no_account_is_made_when_the_server_has_no_signing_key(client, monkeypatch):
    monkeypatch.delenv("JWT_SECRET")
    monkeypatch.delenv("ALLOW_DEV_JWT_SECRET", raising=False)
    answer = client.post("/api/auth/register", json={"email": "new@example.com", "password": PASSWORD, "name": "N"})
    assert answer.status_code == 503
    assert asyncio.run(server.db.users.find_one({"email": "new@example.com"})) is None


# ---------------- values that cannot be right ----------------

@pytest.mark.parametrize("value", ["abc", "-1", -1, "nan", "1e999", True, [1], {"a": 1}, 10**400])
@pytest.mark.parametrize("key", ["qty", "unitCost", "quantity"])
def test_ingredient_numbers_must_be_real_numbers(client, key, value):
    item = {"name": "Beef", key: value}
    assert client.post("/api/recipes", json={**RECIPE, "ingredients": [item]}).status_code == 422
    assert client.post("/api/scaled-batches", json={**BATCH, "ingredients": [item]}).status_code == 422
    assert records(client, "recipes") == [] == records(client, "scaled_batches")


def test_ingredient_numbers_may_be_empty_or_typed_as_text(client):
    items = [{"name": "a", "qty": None, "unitCost": "", "pack": {"paid": None, "size": None, "unit": "lb"}},
             {"name": "b", "qty": "2", "unitCost": "0.5", "quantity": "3", "total": 1}]
    assert client.post("/api/recipes", json={**RECIPE, "ingredients": items}).status_code == 200
    assert client.post("/api/scaled-batches", json={**BATCH, "ingredients": items}).status_code == 200
    assert client.get("/api/summary").json()["equipment"]["items"] == 4
    assert client.get("/api/panel").status_code == 200


@pytest.mark.parametrize("path, body", [
    ("/api/recipes", {**RECIPE, "ingredients": [{"name": "taco \ud83c"}]}),
    ("/api/assessments", {"progress": 1, "answers": {"\udf2e": "a"}}),
    ("/api/permits", {**PERMIT, "notes": "half \ud83c"}),
])
def test_text_cut_through_a_character_is_refused(client, path, body):
    answer = client.post(path, content=json.dumps(body), headers={"content-type": "application/json"})
    assert answer.status_code == 422, answer.text
    assert client.get("/api/auth/export").status_code == 200


def test_whole_emoji_are_kept(client):
    assert client.post("/api/permits", json={**PERMIT, "name": "Taco \U0001F32E"}).status_code == 200
    assert client.get("/api/permits").json()[0]["name"] == "Taco \U0001F32E"


def test_bad_values_already_stored_do_not_break_the_owners_screens(client):
    owner = {"user_id": client.user_id, "created_at": "2026-01-01T00:00:00+00:00"}
    raw = server.db.client._connection
    stored = [
        ("recipes", {**RECIPE, **owner, "id": "r", "_id": "r", "ingredients": [
            {"name": "taco \ud83c", "unitCost": "abc", "qty": "x"}]}),
        ("scaled_batches", {**BATCH, **owner, "id": "b", "_id": "b", "ingredients": [
            {"quantity": "2"}, {"quantity": "abc"}, {"quantity": 1e308}, {"quantity": 1e308}]}),
        ("break_even_scenarios", {**BREAK_EVEN, **owner, "id": "e", "_id": "e", "avg_menu_price": 1e-320}),
    ]
    with raw:
        for collection, document in stored:
            raw.execute("INSERT INTO documents VALUES ('billing', ?, ?, ?, 'x')",
                        (collection, document["_id"], json.dumps(document)))
    for path in ("/api/summary", "/api/panel", "/api/recipes", "/api/auth/export"):
        assert client.get(path).status_code == 200, path


# ---------------- break-even ----------------

@pytest.mark.parametrize("changes", [
    {"fixed_expenses": -1}, {"fixed_expenses": 100_000_001}, {"avg_menu_price": -0.01}, {"avg_cost_per_plate": -1},
    {"operating_days": -1}, {"operating_days": 32}, {"avg_customers_per_day": -1}, {"avg_customers_per_day": 100_001},
    {"avg_menu_price": None}, {"avg_cost_per_plate": None},
])
def test_impossible_break_even_numbers_are_refused(client, changes):
    assert client.post("/api/break-even", json={**BREAK_EVEN, **changes}).status_code == 422


@pytest.mark.parametrize("name, value", [("fixed_expenses", "NaN"), ("net_profit", "Infinity")])
def test_break_even_numbers_must_be_finite(client, name, value):
    body = json.dumps({**BREAK_EVEN, name: float(value)})
    assert client.post("/api/break-even", content=body, headers={"content-type": "application/json"}).status_code == 422


@pytest.mark.parametrize("changes", [
    {"target_servings": -1}, {"target_servings": 1_000_001}, {"total_batch_cost": -1},
    {"total_batch_cost": 100_000_001}, {"cost_per_unit": -1}, {"prep_time_hours": -1},
])
def test_impossible_batch_numbers_are_refused(client, changes):
    assert client.post("/api/scaled-batches", json={**BATCH, **changes}).status_code == 422
    assert client.post("/api/scaled-batches", json=BATCH).status_code == 200


# Worked out by running analyzeBreakEven in frontend/src/lib/breakEven.mjs with node.
# fixed, price, plate cost, days, customers, break-even plates, plates sold, net profit
FROM_THE_SCREEN = [
    (0,0,0,0,0, None, 0, 0),
    (3500,12,4.5,22,60, 467, 1320, 6400),
    (1,10,4,20,1, 1, 20, 119),
    (9000,8,8,25,100, None, 2500, -9000),
    (9000,8,9.5,25,100, None, 2500, -12750),
    (100,0.3,0.1,31,100000, 500, 3100000, 619900),
    (1.005,1.015,0.005,3,7, 1, 21, 20.2),  # each amount counts as it shows: $1.01, $1.02 and $0.01
    (4545.67,14,4.5,20,65, 479, 1300, 7804.33),
    (100000000,0.01,0,31,100000, 10000000000, 3100000, -99969000),
    (0.07,0.29,0.28,1,1, 7, 1, -0.06),
    (5000,0,0,0,0, None, 0, -5000),
    (1234.565,9.995,3.335,18,37, 186, 666, 3200.99),  # $1,234.57, $10.00 and $3.34
    (6280.999,14.0000001,3.6,20,0, 604, 0, -6281),
]


@pytest.mark.parametrize("fixed, price, cost, days, customers, units, sales, profit", FROM_THE_SCREEN)
def test_the_server_works_out_break_even_like_the_screen(client, fixed, price, cost, days, customers, units, sales, profit):
    body = {
        "name": "Plan", "fixed_expenses": fixed, "avg_menu_price": price, "avg_cost_per_plate": cost,
        "operating_days": days, "avg_customers_per_day": customers,
        # Whatever the browser claims is worked out again.
        "break_even_units": -7, "projected_sales": -7, "net_profit": 999_999,
    }
    saved = client.post("/api/break-even", json=body).json()
    assert (saved["break_even_units"], saved["projected_sales"], saved["net_profit"]) == (units, sales, profit)
    assert client.get("/api/break-even/latest").json() == saved


def test_break_even_matches_exact_arithmetic_on_many_random_numbers():
    def cents(value):
        return int((Decimal(value) * 100).quantize(Decimal(1), rounding=ROUND_HALF_UP))

    chance = random.Random(7)
    for _ in range(5_000):
        fixed = chance.choice([0, chance.randrange(0, 10_000_000)]) / 100
        price, cost = (chance.randrange(0, 1_000_000) / 100 for _ in range(2))
        days, customers = chance.randrange(0, 32), chance.randrange(0, 100_001)
        margin = cents(str(price)) - cents(str(cost))
        sales = days * customers
        units = math.ceil(Fraction(cents(str(fixed)), margin)) if margin > 0 else None
        profit = float(Decimal(sales * margin - cents(str(fixed))) / 100)
        assert server.work_out_break_even(fixed, price, cost, days, customers) == (units, sales, profit)
