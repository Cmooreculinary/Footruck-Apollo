"""Account recovery, sessions, export, deletion and upload limits. No network, no real cards."""
import asyncio

import pytest

import server
from test_billing import buy, checkout_event, client, fake_stripe  # noqa: F401  (fixtures)

EMAIL, PASSWORD, NEW_PASSWORD = "owner@example.com", "taco-truck-1", "burger-truck-2"
RECIPE = {
    "name": "Tacos", "prep_time": 1, "cook_time": 1, "batch_yield": 1,
    "cost_per_serving": 1, "ingredients": [], "steps": [],
}


def sign_in(client, password):
    return client.post("/api/auth/login", json={"email": EMAIL, "password": password}).status_code


def recovery_code(client):
    response = client.post("/api/auth/recovery-code", json={"password": PASSWORD})
    assert response.status_code == 200, response.text
    return response.json()["recovery_code"]


def reset(client, code, password=NEW_PASSWORD, email=EMAIL):
    return client.post("/api/auth/reset-password", json={
        "email": email, "recovery_code": code, "new_password": password,
    })


def test_registering_gives_a_recovery_code_that_is_never_stored(client):
    response = client.post("/api/auth/register", json={"email": "new@example.com", "password": PASSWORD, "name": "New"})
    code = response.json()["recovery_code"]
    assert len(code) == 23
    assert code not in str(asyncio.run(server.db.users.find({}).to_list(None)))
    assert client.get("/api/auth/me").json()["has_recovery_code"] is True


def test_recovery_code_sets_a_new_password_once(client):
    code = recovery_code(client)
    # Lower case and spaces are fine: people type this by hand.
    response = reset(client, code.lower().replace("-", " "))
    assert response.status_code == 200
    assert sign_in(client, PASSWORD) == 401
    assert sign_in(client, NEW_PASSWORD) == 200
    assert reset(client, code).status_code == 401
    assert reset(client, response.json()["recovery_code"]).status_code == 200


def test_recovery_does_not_reveal_who_has_an_account(client):
    wrong = reset(client, "WRONG")
    unknown = reset(client, "WRONG", email="nobody@example.com")
    assert (wrong.status_code, wrong.json()) == (unknown.status_code, unknown.json()) == (401, wrong.json())


def test_account_without_a_recovery_code_cannot_be_reset(client):
    asyncio.run(server.db.users.update_one({"email": EMAIL}, {"$unset": {"recovery_code_hash": ""}}))
    assert reset(client, "").status_code == 401


def test_guessing_recovery_codes_is_slowed_down(client):
    code = recovery_code(client)
    for _ in range(server.MAX_FAILED_LOGINS):
        assert reset(client, "WRONG").status_code == 401
    assert reset(client, code).status_code == 429


@pytest.mark.parametrize("action,body", [
    ("sign-out-everywhere", {"password": PASSWORD}),
    ("change-password", {"password": PASSWORD, "new_password": NEW_PASSWORD}),
])
def test_other_devices_are_signed_out_and_this_one_stays(client, action, body):
    stolen = {"Cookie": f"session_token={client.cookies['session_token']}"}
    assert client.post(f"/api/auth/{action}", json=body).status_code == 200
    assert client.get("/api/auth/me").status_code == 200
    client.cookies.clear()
    assert client.get("/api/auth/me", headers=stolen).status_code == 401


@pytest.mark.parametrize("action", ["sign-out-everywhere", "change-password", "recovery-code", "delete-account"])
def test_risky_changes_need_the_password(client, action):
    body = {"password": "wrong-password", "new_password": NEW_PASSWORD}
    assert client.post(f"/api/auth/{action}", json=body).status_code == 403
    assert sign_in(client, PASSWORD) == 200


def test_export_holds_the_owners_work_and_no_secrets(client):
    client.post("/api/recipes", json=RECIPE)
    export = client.get("/api/auth/export")
    assert export.json()["recipes"][0]["name"] == "Tacos"
    assert "hash" not in export.text


def test_every_owned_collection_is_covered_by_export_and_deletion():
    import re
    from pathlib import Path
    used = set(re.findall(r"\bdb\.([a-z_]+)\.", Path(server.__file__).read_text()))
    # "panel_usage" only counts reviews per day; it names nobody.
    assert used - {"users", "panel_usage"} == set(server.OWNED_COLLECTIONS)


def test_deleting_an_account_removes_everything_but_nobody_elses_work(client, fake_stripe):
    client.post("/api/recipes", json=RECIPE)
    client.get("/api/wallet")
    asyncio.run(server.db.recipes.insert_one({"id": "other", "user_id": "someone_else"}))
    assert client.post("/api/auth/delete-account", json={"password": PASSWORD}).status_code == 200
    assert client.get("/api/auth/me").status_code == 401
    assert sign_in(client, PASSWORD) == 401
    for name in server.OWNED_COLLECTIONS:
        assert not asyncio.run(server.db[name].find({"user_id": client.user_id}).to_list(None)), name
    assert asyncio.run(server.db.recipes.find_one({"id": "other"}))
    assert fake_stripe.calls == []


def test_deleting_an_account_stops_the_card_from_being_charged(client, fake_stripe):
    session_id = buy(client, fake_stripe)
    fake_stripe.down = True
    assert client.post("/api/auth/delete-account", json={"password": PASSWORD}).status_code == 502
    assert client.get("/api/auth/me").status_code == 200

    fake_stripe.down = False
    assert client.post("/api/auth/delete-account", json={"password": PASSWORD}).status_code == 200
    assert fake_stripe.can_still_charge() == []
    # Stripe may repeat an old event; it must not rebuild the deleted record.
    checkout_event(client, session_id, "sub_1")
    assert asyncio.run(server.db.subscriptions.find({}).to_list(None)) == []


def upload(client, size, name="Checklist"):
    return client.post("/api/training-documents", json={
        "name": name, "file_type": "application/pdf", "size": size, "data_url": "x" * size,
    }).status_code


def test_one_account_cannot_fill_the_disk(client, monkeypatch):
    monkeypatch.setattr(server, "MAX_TRAINING_STORAGE", 250)
    assert [upload(client, 100) for _ in range(3)] == [200, 200, 413]
    first = client.get("/api/training-documents").json()[0]["id"]
    client.delete(f"/api/training-documents/{first}")
    assert upload(client, 100) == 200


def test_oversized_saves_are_refused(client):
    huge = {**RECIPE, "steps": [{"text": "x" * server.MAX_BODY_BYTES}]}
    assert client.post("/api/recipes", json=huge).status_code == 413


def test_other_websites_cannot_use_an_owners_session(client):
    for origin, expected in [("https://evil.example", 403), ("null", 403), (server.FRONTEND_URL, 200)]:
        assert client.post("/api/recipes", json=RECIPE, headers={"Origin": origin}).status_code == expected
