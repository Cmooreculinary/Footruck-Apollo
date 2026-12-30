"""Practice money, truck upgrades, panel reviews, the free day and the paid year. Stripe and the AI are local stand-ins."""
import asyncio
import json
from datetime import datetime, timedelta, timezone
from concurrent.futures import ThreadPoolExecutor

import anthropic
import httpx2
import pytest

import chef_panel
import server
import sqlite_motor
from test_billing import client, fake_stripe, send_event  # noqa: F401  (fixtures)

DESIGN = {"primary_color": "#FFF", "accent_color": "#000", "finish_type": "CATALOG", "business_name": "Tacos"}
FEATURES = {
    "lettering": {"lettering_font": "GOTHIC"},
    "logo": {"logo_url": "data:image/png;base64,AAAA"},
    "stripe": {"accessories": ["racing_stripe"]},
    "awning": {"awning": "solid"},
    "underglow": {"accessories": ["led_underglow"]},
    "sign": {"accessories": ["roof_signage"]},
    "wrap": {"wrap_id": "carbon"},
}
RECIPE = {
    "name": "Tacos", "prep_time": 20, "cook_time": 10, "batch_yield": 10, "cost_per_serving": 4.2,
    "ingredients": [{"name": "Pork", "qty": 2, "unitCost": 20}, {"name": "Salt", "qty": 1, "unitCost": 0}], "steps": [],
}
BUDGET = {
    "one_time": [{"label": "Truck", "amount": 45000}], "monthly": [{"label": "Commissary", "amount": 700}],
    "contingency_percent": 10, "reserve_months": 3, "own_cash": 20000,
    "loan_amount": 40000, "loan_rate_percent": 9, "loan_months": 60,
}


def wallet(client):
    return client.get("/api/wallet").json()


def buy_upgrade(client, upgrade):
    return client.post("/api/wallet/upgrades", json={"upgrade_id": upgrade})


def save_design(client, truck_id=None, **features):
    return client.post("/api/truck-designs", params={"truck_id": truck_id} if truck_id else {}, json={**DESIGN, **features})


def set_time(client, **ends):
    """Moves the end of the free day or the paid year to this many hours from now."""
    client.get("/api/wallet")
    asyncio.run(server.db.wallets.update_one({"user_id": client.user_id}, {"$set": {
        name: (datetime.now(timezone.utc) + timedelta(hours=hours)).isoformat() for name, hours in ends.items()
    }}))


def hours_left(client):
    return (datetime.fromisoformat(wallet(client)["until"]) - datetime.now(timezone.utc)).total_seconds() / 3600


def give_year(client):
    set_time(client, paid_until=24 * 365)


# ---------- capital and upgrades ----------

def test_every_free_account_starts_with_ten_thousand_once(client):
    assert [wallet(client)["balance"], wallet(client)["balance"]] == [10_000, 10_000]
    assert len(wallet(client)["history"]) == 1


def test_the_wallet_needs_an_account(client):
    client.cookies.clear()
    for method, path in [("GET", "wallet"), ("GET", "panel"), ("POST", "panel/reviews"), ("GET", "trucks"), ("GET", "business-plan")]:
        assert client.request(method, f"/api/{path}").status_code == 401, path
    assert buy_upgrade(client, "wrap").status_code == 401


def test_every_upgrade_has_a_limit_test():
    assert set(FEATURES) == set(server.TRUCK_UPGRADES)


@pytest.mark.parametrize("upgrade", FEATURES)
def test_an_upgrade_can_only_be_saved_after_buying_it(client, upgrade):
    refused = save_design(client, **FEATURES[upgrade])
    assert refused.status_code == 403
    assert server.TRUCK_UPGRADES[upgrade]["name"] in refused.json()["detail"]
    assert buy_upgrade(client, upgrade).json()["balance"] == 10_000 - server.TRUCK_UPGRADES[upgrade]["cost"]
    assert save_design(client, **FEATURES[upgrade]).status_code == 200


def test_a_plain_design_is_free(client):
    assert save_design(client).status_code == 200


def test_owners_cannot_spend_more_than_they_have(client):
    buy_upgrade(client, "wrap")
    assert buy_upgrade(client, "wrap").json()["balance"] == 4_000, "Buying twice must not charge twice"
    buy_upgrade(client, "sign")
    refused = buy_upgrade(client, "awning")
    assert refused.status_code == 409
    assert "2,000 more" in refused.json()["detail"]
    assert wallet(client)["balance"] == 500


def test_simultaneous_upgrades_cannot_overspend(client):
    wallet(client)
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(lambda item: buy_upgrade(client, item), ["wrap", "sign", "awning", "underglow"]))
    after = wallet(client)
    spent = sum(item["cost"] for item in after["upgrades"] if item["owned"])
    assert after["balance"] == 10_000 - spent >= 0


# ---------- real money ----------

def checkout(client, item="year"):
    return client.post("/api/shop/checkout", json={"item_id": item, "origin_url": server.FRONTEND_URL})


def pay(client, fake_stripe, session_id="cs_1"):
    fake_stripe.sessions[session_id].update(status="complete", payment_status="paid", payment_intent=f"pi_{session_id}")
    send_event(client, "checkout.session.completed", {
        "id": session_id, "object": "checkout.session", "payment_status": "paid", "payment_intent": f"pi_{session_id}",
        "metadata": {"kind": "shop", "user_id": client.user_id},
    })


def refund(client, session_id="cs_1"):
    send_event(client, "charge.refunded", {"id": "ch_1", "refunded": True, "payment_intent": f"pi_{session_id}"})


@pytest.fixture
def shop_open(monkeypatch):
    monkeypatch.setenv("SHOP_ENABLED", "1")


def test_nothing_is_on_sale_until_the_shop_is_switched_on(client, fake_stripe):
    assert client.get("/api/shop").json() == {"items": []}
    assert checkout(client).status_code == 403
    assert fake_stripe.calls == []


def test_the_price_is_the_one_the_owner_set(client, shop_open):
    prices = {item["id"]: item["price_cents"] for item in client.get("/api/shop").json()["items"]}
    assert prices == {"year": 1200}


def test_stripe_adds_the_sales_tax_on_top_of_the_price(client, fake_stripe, shop_open):
    checkout(client)
    request = fake_stripe.requests[0]
    price = request["line_items"][0]["price_data"]
    assert request["mode"] == "payment", "It must never renew by itself"
    assert request["managed_payments"] == {"enabled": True}
    assert (price["unit_amount"], price["tax_behavior"]) == (1200, "exclusive")
    assert all(item.tax_code.startswith("txcd_10") for item in server.SHOP_ITEMS.values())


def test_simulated_capital_is_never_sold():
    assert not [name for name in server.ShopItem._fields if "capital" in name or "balance" in name]


def test_bought_reviews_arrive_exactly_once(client, fake_stripe, shop_open):
    assert checkout(client).status_code == 200
    assert client.get("/api/shop/checkout/cs_1").json()["status"] == "pending"
    assert wallet(client)["reviews"] == 1
    pay(client, fake_stripe)
    pay(client, fake_stripe)
    assert client.get("/api/shop/checkout/cs_1").json()["status"] == "paid"
    assert wallet(client)["reviews"] == 11
    assert 365 * 24 < hours_left(client) <= 366 * 24
    assert wallet(client)["balance"] == 10_000
    # A one-time purchase must never create a monthly plan.
    assert client.get("/api/subscription/status").json()["subscription"] is None


def test_a_payment_is_not_lost_when_the_server_stops_halfway(client, fake_stripe, shop_open, monkeypatch):
    """The first report changes the wallet or the purchase, then the server dies. The next one finishes."""
    for stopped_after in ("wallets", "purchases"):
        set_time(client, paid_until=24)
        session_id = checkout(client).json()["url"].rsplit("/", 1)[1]
        paid = {"id": session_id, "payment_status": "paid", "payment_intent": f"pi_{session_id}"}
        before = wallet(client)["reviews"]
        real_update = sqlite_motor.AsyncSQLiteCollection.update_one

        async def update_then_stop(self, query, update, upsert=False):
            result = await real_update(self, query, update, upsert)
            if self.collection_name == stopped_after and not upsert:
                raise RuntimeError("server stopped")
            return result

        with monkeypatch.context() as patch:
            patch.setattr(sqlite_motor.AsyncSQLiteCollection, "update_one", update_then_stop)
            with pytest.raises(RuntimeError):
                asyncio.run(server.deliver_purchase(paid))
        asyncio.run(server.deliver_purchase(paid))
        asyncio.run(server.deliver_purchase(paid))
        assert wallet(client)["reviews"] == before + 10
        assert 366 * 24 < hours_left(client) <= 367 * 24, "Paid for once, so one more year"


def test_an_abandoned_payment_page_is_closed_for_good(client, fake_stripe, shop_open):
    checkout(client)
    fake_stripe.sessions["cs_1"]["status"] = "expired"
    checkout(client)
    fake_stripe.calls.clear()
    checkout(client)
    assert ("session.retrieve", "cs_1") not in fake_stripe.calls
    send_event(client, "checkout.session.expired", {"id": "cs_3"})
    assert client.get("/api/auth/export").json()["purchases"][-1]["status"] == "expired"


def test_an_account_is_not_deleted_while_a_bank_payment_clears(client, fake_stripe, shop_open):
    checkout(client)
    fake_stripe.sessions["cs_1"]["status"] = "complete"
    assert client.post("/api/auth/delete-account", json={"password": "taco-truck-1"}).status_code == 409
    assert client.get("/api/auth/me").status_code == 200


def test_stripe_is_asked_to_try_again_when_its_key_is_missing(client, monkeypatch):
    monkeypatch.delenv("STRIPE_API_KEY", raising=False)
    assert client.post("/api/webhook/stripe", content="{}").status_code == 500


def test_a_refund_takes_the_purchase_back_once(client, fake_stripe, shop_open):
    checkout(client)
    pay(client, fake_stripe)
    refund(client)
    refund(client)
    assert wallet(client)["reviews"] == 1


def test_a_year_is_bought_once_and_ends_with_a_refund(client, fake_stripe, shop_open):
    checkout(client)
    checkout(client)
    assert ("session.expire", "cs_1") in fake_stripe.calls, "Two open pages could both be paid"
    pay(client, fake_stripe, "cs_2")
    assert wallet(client)["plan"] == "year"
    assert checkout(client).status_code == 409
    refund(client, "cs_2")
    assert wallet(client)["plan"] == "trial"


def test_a_lost_bank_dispute_takes_the_purchase_back(client, fake_stripe, shop_open):
    checkout(client)
    pay(client, fake_stripe)
    dispute = {"id": "dp_1", "payment_intent": "pi_cs_1"}
    send_event(client, "charge.dispute.closed", {**dispute, "status": "won"})
    assert wallet(client)["plan"] == "year"
    send_event(client, "charge.dispute.closed", {**dispute, "status": "lost"})
    refund(client)
    assert wallet(client)["plan"] == "trial"


def test_a_year_is_not_sold_twice_when_stripes_message_is_lost(client, fake_stripe, shop_open):
    checkout(client)
    fake_stripe.sessions["cs_1"].update(status="complete", payment_status="paid", payment_intent="pi_cs_1")
    assert checkout(client).status_code == 409
    assert wallet(client)["plan"] == "year"
    assert len(fake_stripe.sessions) == 1


def test_a_year_is_not_sold_twice_while_a_bank_payment_clears(client, fake_stripe, shop_open):
    checkout(client)
    fake_stripe.sessions["cs_1"]["status"] = "complete"
    assert checkout(client).status_code == 409
    assert wallet(client)["plan"] == "trial"
    send_event(client, "checkout.session.async_payment_failed", {"id": "cs_1", "payment_status": "unpaid"})
    assert checkout(client).status_code == 200


def test_unknown_items_are_refused(client, fake_stripe, shop_open):
    assert checkout(client, "capital").status_code == 400


def test_deleting_an_account_closes_an_open_payment_page(client, fake_stripe, shop_open):
    checkout(client)
    assert client.post("/api/auth/delete-account", json={"password": "taco-truck-1"}).status_code == 200
    assert ("session.expire", "cs_1") in fake_stripe.calls
    pay(client, fake_stripe)
    assert asyncio.run(server.db.wallets.find({}).to_list(None)) == []


# ---------- the free day, and after ----------

def test_the_free_day_opens_everything_from_sign_up(client, shop_open):
    assert wallet(client)["plan"] == "trial"
    assert 23.9 < hours_left(client) <= 24
    first = wallet(client)["until"]
    assert wallet(client)["until"] == first, "Coming back must not start the day again"
    assert client.post("/api/startup-budgets", json=BUDGET).status_code == 200
    assert client.post("/api/trucks", json={"name": "Second"}).status_code == 200
    assert save_design(client, **FEATURES["wrap"]).status_code == 200


def test_after_the_free_day_work_can_be_seen_and_downloaded_but_not_changed(client, fake_stripe, shop_open):
    recipe = client.post("/api/recipes", json=RECIPE).json()
    client.post("/api/startup-budgets", json=BUDGET)
    set_time(client, trial_until=-1)
    assert wallet(client)["plan"] == "ended"
    for method, path, body in [
        ("POST", "recipes", RECIPE), ("PUT", f"recipes/{recipe['id']}", RECIPE), ("DELETE", f"recipes/{recipe['id']}", None),
        ("POST", "startup-budgets", BUDGET), ("POST", "trucks", {"name": "x"}), ("POST", "truck-designs", DESIGN),
        ("PATCH", "launch-checklist", {}), ("POST", "panel/reviews", None), ("POST", "wallet/upgrades", {"upgrade_id": "wrap"}),
    ]:
        assert client.request(method, f"/api/{path}", json=body).status_code == 402, (method, path)
    assert [saved["id"] for saved in client.get("/api/recipes").json()] == [recipe["id"]]
    assert client.get("/api/startup-budgets/latest").json()["own_cash"] == 20000
    assert client.get("/api/business-plan").status_code == 200
    assert client.get("/api/auth/export").json()["recipes"]

    checkout(client)
    pay(client, fake_stripe)
    assert client.post("/api/startup-budgets", json=BUDGET).status_code == 200
    refund(client)
    assert client.post("/api/startup-budgets", json=BUDGET).status_code == 402
    assert client.post("/api/auth/delete-account", json={"password": "taco-truck-1"}).status_code == 200


def test_nothing_locks_while_nothing_is_on_sale(client):
    set_time(client, trial_until=-1)
    assert wallet(client)["plan"] == "free"
    assert client.post("/api/recipes", json=RECIPE).status_code == 200


def test_another_year_is_added_to_the_end_of_this_one(client, fake_stripe, shop_open):
    set_time(client, paid_until=24 * 31)
    assert checkout(client).status_code == 409
    set_time(client, paid_until=24 * 20)
    assert checkout(client).status_code == 200
    pay(client, fake_stripe)
    assert 385 * 24 < hours_left(client) <= 386 * 24
    refund(client)
    assert 19 * 24 < hours_left(client) <= 20 * 24


# ---------- chef panel ----------

SEATS = [{"seat": seat, "rating": "workable", "strength": "a", "concern": "b", "next_step": "c"}
         for seat in ("food_cost", "line_speed", "menu_fit")]


class FakeClaude:
    """Answers at the network level, so the real SDK builds and checks every request."""

    def __init__(self):
        self.requests = []
        self.text = json.dumps({"summary": "Raise the price first.", "seats": SEATS})
        self.stop_reason, self.status = "end_turn", 200

    def handle(self, request):
        self.requests.append(json.loads(request.content))
        if self.status != 200:
            return httpx2.Response(self.status, json={"type": "error", "error": {"type": "api_error", "message": "down"}})
        return httpx2.Response(200, json={
            "id": "msg_1", "type": "message", "role": "assistant", "model": "test", "stop_reason": self.stop_reason,
            "stop_sequence": None, "content": [{"type": "text", "text": self.text}],
            "usage": {"input_tokens": 1, "output_tokens": 1},
        })


@pytest.fixture
def claude(monkeypatch):
    fake, real = FakeClaude(), anthropic.AsyncAnthropic
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-only")
    monkeypatch.setattr(chef_panel.anthropic, "AsyncAnthropic", lambda **options: real(
        http_client=anthropic.DefaultAsyncHttpxClient(transport=httpx2.MockTransport(fake.handle)), **options,
    ))
    return fake


def ask_panel(client):
    return client.post("/api/panel/reviews")


def test_the_first_review_is_free_and_the_next_needs_a_token(client, claude):
    client.post("/api/recipes", json=RECIPE)
    review = ask_panel(client)
    assert review.status_code == 200, review.text
    assert review.json()["summary"] == "Raise the price first."
    assert ask_panel(client).status_code == 402
    panel = client.get("/api/panel").json()
    assert panel["reviews_left"] == 0
    assert [saved["id"] for saved in panel["reviews"]] == [review.json()["id"]]
    assert len(claude.requests) == 1


def test_the_panel_gets_worked_out_numbers_and_nothing_personal(client, claude):
    client.post("/api/recipes?replace=true", json={**RECIPE, "cost_per_serving": 9})
    client.post("/api/recipes?replace=true", json=RECIPE)
    client.post("/api/break-even", json={
        "fixed_expenses": 4500, "avg_menu_price": 12, "avg_cost_per_plate": 4, "operating_days": 20,
        "avg_customers_per_day": 60, "projected_sales": 1200, "net_profit": 0,
    })
    ask_panel(client)
    request = claude.requests[0]
    sent = request["messages"][0]["content"]
    assert '"food_cost_percent": 35' in sent
    assert sent.count('"cost_per_serving"') == 1, "Only the newest version of a recipe counts"
    assert '"ingredients_without_a_price": [\n    "Salt"' in sent
    assert "owner@example.com" not in json.dumps(request) and client.user_id not in json.dumps(request)
    assert request["output_config"]["effort"] == "low"
    assert request["output_config"]["format"]["type"] == "json_schema"


@pytest.mark.parametrize("failure", [
    {"status": 500}, {"stop_reason": "refusal"}, {"text": '{"summary": "cut'}, {"text": '{"summary": "x", "seats": []}'},
])
def test_a_failed_review_is_not_charged(client, claude, failure):
    client.post("/api/recipes", json=RECIPE)
    for name, value in failure.items():
        setattr(claude, name, value)
    assert ask_panel(client).status_code == 502
    assert client.get("/api/panel").json()["reviews_left"] == 1


def test_the_daily_limit_caps_ai_spending(client, claude, monkeypatch):
    monkeypatch.setattr(server, "PANEL_DAILY_LIMIT", 0)
    client.post("/api/recipes", json=RECIPE)
    assert ask_panel(client).status_code == 503
    assert client.get("/api/panel").json()["reviews_left"] == 1
    assert claude.requests == []


def test_no_token_is_spent_without_a_menu_or_a_key(client, claude, monkeypatch):
    assert ask_panel(client).status_code == 409
    monkeypatch.delenv("ANTHROPIC_API_KEY")
    client.post("/api/recipes", json=RECIPE)
    assert ask_panel(client).status_code == 503
    assert client.get("/api/panel").json()["reviews_left"] == 1


# ---------- budget, business plan and more trucks ----------

def test_they_are_closed_before_selling_starts(client):
    assert client.post("/api/startup-budgets", json=BUDGET).status_code == 403
    assert client.get("/api/startup-budgets/latest").status_code == 403
    assert client.get("/api/business-plan").status_code == 403
    assert client.post("/api/trucks", json={"name": "Second"}).status_code == 403
    assert [truck["id"] for truck in client.get("/api/trucks").json()] == [None]


def test_a_paid_year_uses_every_upgrade_without_simulated_capital(client):
    give_year(client)
    assert save_design(client, **FEATURES["wrap"]).status_code == 200
    assert wallet(client)["balance"] == 10_000


def test_each_truck_keeps_its_own_design_kitchen_and_budget(client):
    assert save_design(client, business_name="First").status_code == 200
    give_year(client)
    truck = client.post("/api/trucks", json={"name": "Second"}).json()["id"]
    at = {"truck_id": truck}
    assert client.get("/api/truck-designs/latest", params=at).json() is None
    save_design(client, truck, business_name="Second")
    client.post("/api/kitchen-layouts", params=at, json={"truck_model": "trailer", "equipment": [], "estimated_cost": 5})
    client.post("/api/startup-budgets", params=at, json=BUDGET)

    assert client.get("/api/truck-designs/latest").json()["business_name"] == "First"
    assert client.get("/api/kitchen-layouts/latest").json() is None
    assert client.get("/api/startup-budgets/latest").json() is None
    plan = client.get("/api/business-plan", params=at).json()
    assert plan["design"]["business_name"] == "Second"
    assert plan["kitchen"]["estimated_cost"] == 5
    assert plan["budget"]["own_cash"] == 20000

    assert client.delete(f"/api/trucks/{truck}").status_code == 200
    assert client.get("/api/truck-designs/latest").json()["business_name"] == "First"
    assert client.get("/api/business-plan", params=at).status_code == 404


def test_nobody_can_use_another_owners_truck(client):
    asyncio.run(server.db.trucks.insert_one({"id": "theirs", "user_id": "someone_else", "name": "x"}))
    assert save_design(client, "theirs").status_code == 404
    assert client.delete("/api/trucks/theirs").status_code == 404


def test_truck_limit(client, monkeypatch):
    give_year(client)
    monkeypatch.setattr(server, "MAX_TRUCKS", 2)
    assert [client.post("/api/trucks", json={"name": "x"}).status_code for _ in range(2)] == [200, 409]


def test_a_blank_cost_is_saved_as_blank_and_zero_as_zero(client):
    give_year(client)
    lines = [{"label": "Permits", "amount": None}, {"label": "Donated sign", "amount": 0}]
    assert client.post("/api/startup-budgets", json={**BUDGET, "one_time": lines, "loan_rate_percent": None}).status_code == 200
    saved = client.get("/api/business-plan").json()["budget"]
    assert saved["one_time"] == lines
    assert saved["loan_rate_percent"] is None


@pytest.mark.parametrize("change", [{"own_cash": -1}, {"loan_months": 9999}, {"one_time": [{"label": "x", "amount": -5}]}])
def test_impossible_budget_numbers_are_refused(client, change):
    give_year(client)
    assert client.post("/api/startup-budgets", json={**BUDGET, **change}).status_code == 422
