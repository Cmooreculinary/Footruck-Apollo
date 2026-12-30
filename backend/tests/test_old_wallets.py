"""Wallets opened by the earlier version of the server have no paid_until. Buying must still work."""
import asyncio

import server
from test_billing import client, fake_stripe  # noqa: F401  (fixtures)
from test_free_tier import checkout, hours_left, pay, refund, shop_open, wallet  # noqa: F401


def open_old_wallet(client):
    """Swaps the customer's wallet for one as the earlier version made it."""
    asyncio.run(server.db.wallets.delete_many({"user_id": client.user_id}))
    asyncio.run(server.db.wallets.insert_one({
        "user_id": client.user_id, "balance": 10_000, "owned": {}, "reviews": 1, "pro": False, "history": [],
    }))


def test_an_old_wallet_gets_the_year_it_paid_for(client, fake_stripe, shop_open):
    """A customer with an old wallet pays and gets the year and the reviews."""
    open_old_wallet(client)
    assert checkout(client).status_code == 200
    pay(client, fake_stripe)
    assert wallet(client)["plan"] == "year"
    assert 365 * 24 < hours_left(client) <= 367 * 24
    assert wallet(client)["reviews"] == 1 + server.SHOP_ITEMS["year"].reviews


def test_an_old_wallet_can_be_refunded(client, fake_stripe, shop_open):
    """A refund on an old wallet takes back the year and the reviews."""
    open_old_wallet(client)
    checkout(client)
    pay(client, fake_stripe)
    refund(client)
    assert wallet(client)["plan"] != "year"
    assert wallet(client)["reviews"] == 1


def test_the_return_page_works_for_an_old_wallet(client, fake_stripe, shop_open):
    """Coming back from paying works even before Stripe's own message arrives."""
    open_old_wallet(client)
    checkout(client)
    fake_stripe.sessions["cs_1"].update(status="complete", payment_status="paid", payment_intent="pi_cs_1")
    response = client.get("/api/shop/checkout/cs_1")
    assert response.status_code == 200
    assert response.json()["status"] == "paid"
