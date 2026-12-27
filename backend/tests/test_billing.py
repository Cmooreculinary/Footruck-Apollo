"""Billing tests. Stripe is replaced by an in-memory stand-in: no network, no real cards."""
import asyncio
import json
import time

import pytest
import stripe
from fastapi.testclient import TestClient

import server
from sqlite_motor import AsyncSQLiteClient

PERIOD_END = 1_900_000_000


class FakeStripe:
    """Keeps subscriptions and checkout sessions the way Stripe does, and logs each call."""

    def __init__(self):
        self.subscriptions = {}
        self.sessions = {}
        self.requests = []
        self.calls = []
        self.down = False

    def _call(self, name, target=None):
        self.calls.append((name, target))
        if self.down:
            raise stripe.error.APIConnectionError("network down")

    def add_subscription(self, subscription_id, status="active"):
        self.subscriptions[subscription_id] = {
            "id": subscription_id,
            "object": "subscription",
            "status": status,
            "cancel_at_period_end": False,
            "items": {"object": "list", "data": [{"id": "si_1", "current_period_end": PERIOD_END}]},
        }

    def pay(self, session_id, subscription_id):
        self.add_subscription(subscription_id)
        self.sessions[session_id].update(status="complete", payment_status="paid", subscription=subscription_id)

    def can_still_charge(self):
        return [
            s["id"] for s in self.subscriptions.values()
            if s["status"] not in ("canceled", "incomplete_expired") and not s["cancel_at_period_end"]
        ]

    def _subscription(self, subscription_id):
        return stripe.Subscription.construct_from(self.subscriptions[subscription_id], "sk_test")

    def retrieve_subscription(self, subscription_id):
        self._call("subscription.retrieve", subscription_id)
        return self._subscription(subscription_id)

    def modify_subscription(self, subscription_id, **changes):
        self._call("subscription.modify", subscription_id)
        self.subscriptions[subscription_id].update(changes)
        return self._subscription(subscription_id)

    def cancel_subscription(self, subscription_id):
        self._call("subscription.cancel", subscription_id)
        self.subscriptions[subscription_id]["status"] = "canceled"
        return self._subscription(subscription_id)

    def create_session(self, **kwargs):
        self._call("session.create")
        self.requests.append(kwargs)
        session_id = f"cs_{len(self.sessions) + 1}"
        self.sessions[session_id] = {
            "id": session_id, "object": "checkout.session", "url": f"https://stripe.test/{session_id}",
            "status": "open", "payment_status": "unpaid", "subscription": None,
            "amount_total": 1400, "currency": "usd",
        }
        return self.retrieve_session(session_id)

    def retrieve_session(self, session_id):
        self._call("session.retrieve", session_id)
        return stripe.checkout.Session.construct_from(self.sessions[session_id], "sk_test")

    def expire_session(self, session_id):
        self._call("session.expire", session_id)
        self.sessions[session_id]["status"] = "expired"
        return self.retrieve_session(session_id)


@pytest.fixture
def fake_stripe(monkeypatch):
    fake = FakeStripe()
    monkeypatch.setenv("STRIPE_API_KEY", "sk_test_local")
    monkeypatch.setenv("STRIPE_WEBHOOK_SECRET", "whsec_local")
    monkeypatch.setattr(stripe.Subscription, "retrieve", fake.retrieve_subscription)
    monkeypatch.setattr(stripe.Subscription, "modify", fake.modify_subscription)
    monkeypatch.setattr(stripe.Subscription, "cancel", fake.cancel_subscription)
    monkeypatch.setattr(stripe.checkout.Session, "create", fake.create_session)
    monkeypatch.setattr(stripe.checkout.Session, "retrieve", fake.retrieve_session)
    monkeypatch.setattr(stripe.checkout.Session, "expire", fake.expire_session)
    return fake


@pytest.fixture
def client(tmp_path, monkeypatch):
    """The real app on a real, temporary SQLite file, signed in as one customer."""
    database = AsyncSQLiteClient(str(tmp_path / "billing.sqlite3"))
    monkeypatch.setattr(server, "db", database["billing"])
    monkeypatch.setattr(server, "_failed_logins", {})
    client = TestClient(server.app, base_url="https://testserver")
    account = {"email": "owner@example.com", "password": "taco-truck-1", "name": "Owner"}
    client.user_id = client.post("/api/auth/register", json=account).json()["user_id"]
    yield client
    database.close()


def send_event(client, event_type, data):
    """Deliver a webhook signed exactly as Stripe signs it."""
    body = json.dumps({"id": "evt_1", "object": "event", "type": event_type, "data": {"object": data}})
    timestamp = int(time.time())
    signature = stripe.WebhookSignature._compute_signature(f"{timestamp}.{body}", "whsec_local")
    response = client.post(
        "/api/webhook/stripe", content=body, headers={"stripe-signature": f"t={timestamp},v1={signature}"}
    )
    assert response.status_code == 200, response.text


def open_old_checkout(client, plan="standard"):
    """A monthly checkout as the app recorded it before monthly sales ended."""
    session_id = stripe.checkout.Session.create()["id"]
    asyncio.run(server.db.payment_transactions.insert_one({
        "user_id": client.user_id, "plan_id": plan, "session_id": session_id, "payment_status": "pending",
    }))
    return session_id


def checkout_event(client, session_id, subscription_id, plan="standard"):
    send_event(client, "checkout.session.completed", {
        "id": session_id, "object": "checkout.session", "subscription": subscription_id,
        "metadata": {"user_id": client.user_id, "plan_id": plan},
    })


def buy(client, fake_stripe, subscription_id="sub_1", plan="standard"):
    session_id = open_old_checkout(client, plan)
    fake_stripe.pay(session_id, subscription_id)
    checkout_event(client, session_id, subscription_id, plan)
    return session_id


def status(client):
    return client.get("/api/subscription/status").json()


def invoice(subscription_id, shape):
    if shape == "before 2025-03-31":
        return {"id": "in_1", "object": "invoice", "subscription": subscription_id}
    return {"id": "in_1", "object": "invoice", "parent": {
        "type": "subscription_details", "subscription_details": {"subscription": subscription_id},
    }}


@pytest.mark.parametrize("path", ["start-trial", "checkout"])
def test_monthly_plans_are_no_longer_sold(client, fake_stripe, path):
    response = client.post(
        f"/api/subscription/{path}", json={"plan_id": "standard", "origin_url": "https://apollo.bcappz.com"}
    )
    assert response.status_code == 410
    assert "you can cancel" in response.json()["detail"]
    assert fake_stripe.calls == []
    assert status(client)["status"] == "none"


def test_cancel_stops_the_card_from_being_charged_again(client, fake_stripe):
    buy(client, fake_stripe)
    assert fake_stripe.can_still_charge() == ["sub_1"]

    response = client.post("/api/subscription/cancel")

    assert response.status_code == 200
    assert fake_stripe.can_still_charge() == []
    # The month already paid for is kept.
    assert response.json()["status"] == "active"
    assert response.json()["cancel_at_period_end"] is True
    assert response.json()["current_period_end"].startswith("2030-03-17")
    assert status(client)["subscription"]["cancel_at_period_end"] is True


def test_cancel_never_claims_success_when_stripe_is_unreachable(client, fake_stripe):
    buy(client, fake_stripe)
    fake_stripe.down = True
    response = client.post("/api/subscription/cancel")
    assert response.status_code == 502
    assert "may still renew" in response.json()["detail"]
    assert not status(client)["subscription"]["cancel_at_period_end"]

    fake_stripe.down = False
    assert client.post("/api/subscription/cancel").status_code == 200
    assert fake_stripe.can_still_charge() == []


def test_cancel_works_when_the_payment_webhook_never_arrived(client, fake_stripe):
    session_id = open_old_checkout(client)
    fake_stripe.pay(session_id, "sub_1")
    assert client.get(f"/api/subscription/checkout/status/{session_id}").json()["payment_status"] == "paid"
    assert status(client)["status"] == "active"
    assert client.post("/api/subscription/cancel").status_code == 200
    assert fake_stripe.can_still_charge() == []


def test_cancel_finds_every_subscription_an_older_double_checkout_created(client, fake_stripe):
    buy(client, fake_stripe, "sub_1")
    # The previous code let a paying customer buy again and then forgot the first subscription.
    fake_stripe.add_subscription("sub_2")
    checkout_event(client, "cs_other", "sub_2", "pro")
    assert status(client)["subscription"]["stripe_subscription_id"] == "sub_2"

    assert client.post("/api/subscription/cancel").status_code == 200
    assert fake_stripe.can_still_charge() == []


def test_customer_who_cancelled_under_the_old_code_can_really_cancel(client, fake_stripe):
    buy(client, fake_stripe)
    # What the old endpoint left behind: "cancelled" here, still billing in Stripe.
    asyncio.run(server.db.subscriptions.update_one({"user_id": client.user_id}, {"$set": {"status": "cancelled"}}))
    assert client.post("/api/subscription/cancel").status_code == 200
    assert fake_stripe.can_still_charge() == []


def test_cancel_during_an_overdue_payment_ends_it_immediately(client, fake_stripe):
    buy(client, fake_stripe)
    fake_stripe.subscriptions["sub_1"]["status"] = "past_due"
    response = client.post("/api/subscription/cancel")
    assert response.json()["status"] == "cancelled"
    assert ("subscription.cancel", "sub_1") in fake_stripe.calls
    assert fake_stripe.can_still_charge() == []


def test_free_trial_cancels_without_stripe(client, fake_stripe):
    asyncio.run(server.db.subscriptions.insert_one({"user_id": client.user_id, "plan_id": "pro", "status": "trial"}))
    response = client.post("/api/subscription/cancel")
    assert response.json()["status"] == "cancelled"
    assert fake_stripe.calls == []
    assert client.post("/api/subscription/cancel").status_code == 404



@pytest.mark.parametrize("shape", ["before 2025-03-31", "2025-03-31 and later"])
def test_failed_payment_is_recorded_for_both_stripe_invoice_shapes(client, fake_stripe, shape):
    buy(client, fake_stripe)
    send_event(client, "invoice.payment_failed", invoice("sub_1", shape))
    assert status(client)["status"] == "past_due"
    send_event(client, "invoice.payment_succeeded", invoice("sub_1", shape))
    assert status(client)["status"] == "active"


def test_late_or_repeated_events_do_not_revive_an_ended_plan(client, fake_stripe):
    session_id = buy(client, fake_stripe)
    send_event(client, "customer.subscription.deleted", {"id": "sub_1", "object": "subscription"})
    send_event(client, "invoice.payment_succeeded", invoice("sub_1", "2025-03-31 and later"))
    send_event(client, "customer.subscription.updated", {"id": "sub_1", "object": "subscription", "status": "active"})
    checkout_event(client, session_id, "sub_1")
    assert status(client)["status"] == "cancelled"


def test_subscription_update_reads_the_period_end_from_items(client, fake_stripe):
    buy(client, fake_stripe)
    send_event(client, "customer.subscription.updated", {
        "id": "sub_1", "object": "subscription", "status": "active", "cancel_at_period_end": True,
        "items": {"object": "list", "data": [{"id": "si_1", "current_period_end": PERIOD_END}]},
    })
    subscription = status(client)["subscription"]
    assert subscription["cancel_at_period_end"] is True
    assert subscription["current_period_end"].startswith("2030-03-17")


def test_checkout_status_is_private_to_the_buyer(client, fake_stripe):
    session_id = open_old_checkout(client)
    stranger = TestClient(server.app, base_url="https://testserver")
    assert stranger.get(f"/api/subscription/checkout/status/{session_id}").status_code == 401
    stranger.post("/api/auth/register", json={"email": "x@example.com", "password": "long-enough", "name": "X"})
    assert stranger.get(f"/api/subscription/checkout/status/{session_id}").status_code == 404


def test_a_plan_does_not_start_before_the_bank_payment_clears(client, fake_stripe):
    event = {"id": "cs_1", "subscription": "sub_1", "metadata": {"user_id": client.user_id, "plan_id": "standard"}}
    send_event(client, "checkout.session.completed", {**event, "payment_status": "unpaid"})
    assert asyncio.run(server.db.subscriptions.find_one({"stripe_subscription_id": "sub_1"})) is None
    send_event(client, "checkout.session.async_payment_succeeded", {**event, "payment_status": "paid"})
    assert asyncio.run(server.db.subscriptions.find_one({"stripe_subscription_id": "sub_1"}))["status"] == "active"


def test_records_from_before_the_update_still_follow_stripe(client, fake_stripe):
    asyncio.run(server.db.subscriptions.insert_one({
        "user_id": client.user_id, "plan_id": "standard", "status": "active", "stripe_subscription_id": "sub_old",
    }))
    record = lambda: asyncio.run(server.db.subscriptions.find_one({"stripe_subscription_id": "sub_old"}))
    send_event(client, "invoice.payment_failed", invoice("sub_old", "before 2025-03-31"))
    assert record()["status"] == "past_due"
    send_event(client, "customer.subscription.deleted", {"id": "sub_old", "object": "subscription", "status": "canceled"})
    assert record()["status"] == "cancelled"
