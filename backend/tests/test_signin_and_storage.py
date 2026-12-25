import asyncio

import pytest
from fastapi.testclient import TestClient

import server
from sqlite_motor import AsyncSQLiteClient


@pytest.fixture
def client(tmp_path, monkeypatch):
    database = AsyncSQLiteClient(str(tmp_path / "signin.sqlite3"))
    monkeypatch.setattr(server, "db", database["signin"])
    monkeypatch.setattr(server, "_failed_logins", {})
    yield TestClient(server.app, base_url="https://testserver")
    database.close()


def register(client, email="Chef@Example.com", password="taco-truck-1"):
    return client.post("/api/auth/register", json={"email": email, "password": password, "name": "Chef"})


@pytest.mark.parametrize("email,password", [
    ("chef@example.com", "ab"),
    ("chef@example.com", "x" * 73),
    ("not-an-email", "taco-truck-1"),
])
def test_register_rejects_weak_passwords_and_bad_emails(client, email, password):
    assert register(client, email, password).status_code == 422


def test_email_capitals_do_not_matter(client):
    assert register(client).status_code == 200
    assert register(client, "chef@example.com").status_code == 400
    for email in ("chef@example.com", "CHEF@EXAMPLE.COM"):
        response = client.post("/api/auth/login", json={"email": email, "password": "taco-truck-1"})
        assert response.status_code == 200, email


def test_accounts_saved_with_capitals_by_older_versions_still_sign_in(client):
    from passlib.hash import bcrypt

    asyncio.run(server.db.users.insert_one({
        "user_id": "user_old", "email": "Old@Example.com", "name": "Old", "password_hash": bcrypt.hash("ab"),
    }))
    assert client.post("/api/auth/login", json={"email": "Old@Example.com", "password": "ab"}).status_code == 200
    assert register(client, "Old@Example.com").status_code == 400


def test_password_guessing_is_slowed_down(client):
    register(client)
    login = {"email": "chef@example.com", "password": "wrong-password"}
    for _ in range(server.MAX_FAILED_LOGINS):
        assert client.post("/api/auth/login", json=login).status_code == 401
    blocked = client.post("/api/auth/login", json={**login, "password": "taco-truck-1"})
    assert blocked.status_code == 429

    server._failed_logins["chef@example.com"] = [
        at - server.FAILED_LOGIN_WINDOW_SECONDS for at in server._failed_logins["chef@example.com"]
    ]
    assert client.post("/api/auth/login", json={**login, "password": "taco-truck-1"}).status_code == 200


def test_saving_without_an_account_says_so_instead_of_losing_the_work(client):
    response = client.post("/api/recipes", json={
        "name": "Tacos", "prep_time": 1, "cook_time": 1, "batch_yield": 1,
        "cost_per_serving": 1, "ingredients": [], "steps": [],
    })
    assert response.status_code == 401
    assert response.json()["detail"] == "Sign in to save or load your work"


def test_simultaneous_updates_are_all_kept(tmp_path):
    async def run():
        database = AsyncSQLiteClient(str(tmp_path / "race.sqlite3"))
        counters = database["race"].counters
        await counters.insert_one({"_id": "orders", "count": 0})
        await asyncio.gather(*[counters.update_one({"_id": "orders"}, {"$inc": {"count": 1}}) for _ in range(50)])
        count = (await counters.find_one({"_id": "orders"}))["count"]
        database.close()
        return count

    assert asyncio.run(run()) == 50


def test_simultaneous_first_saves_create_one_record(tmp_path):
    async def run():
        database = AsyncSQLiteClient(str(tmp_path / "upsert.sqlite3"))
        designs = database["race"].truck_designs
        await asyncio.gather(*[
            designs.update_one({"user_id": "u1"}, {"$set": {"color": n}}, upsert=True) for n in range(20)
        ])
        total = await designs.count_documents({"user_id": "u1"})
        database.close()
        return total

    assert asyncio.run(run()) == 1


def test_loading_one_customer_does_not_read_other_customers(tmp_path):
    async def run():
        database = AsyncSQLiteClient(str(tmp_path / "isolation.sqlite3"))
        documents = database["isolation"].training_documents
        for n in range(20):
            await documents.insert_one({"id": f"doc_{n}", "user_id": f"user_{n}"})
        loaded = await documents._load_documents({"user_id": "user_3"})
        database.close()
        return loaded

    assert [document["user_id"] for document in asyncio.run(run())] == ["user_3"]
