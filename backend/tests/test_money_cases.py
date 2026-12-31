"""The break-even answers the screen and the server must both give, for amounts typed with a half cent too.

The cases are in break_even_cases.json. The screen's test (frontend/src/lib/breakEven.test.mjs) reads the same file,
so the two cannot drift apart.
"""
import json
import random
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

import pytest

import server

CASES = json.loads((Path(__file__).parent / "break_even_cases.json").read_text())["cases"]


def cents(typed: str) -> int:
    """What was typed, to the cent, halves up. Exact: no computer rounding."""
    return int((Decimal(typed) * 100).quantize(Decimal(1), rounding=ROUND_HALF_UP))


def exact_answer(fixed: str, price: str, cost: str, days: int, customers: int) -> tuple:
    fixed_cents, margin = cents(fixed), cents(price) - cents(cost)
    sales = days * customers
    units = -(-fixed_cents // margin) if margin > 0 else None  # whole plates, rounded up
    return units, sales, sales * margin - fixed_cents


def from_server(fixed: str, price: str, cost: str, days: int, customers: int) -> tuple:
    units, sales, profit = server.work_out_break_even(float(fixed), float(price), float(cost), days, customers)
    return units, sales, round(profit * 100)


def test_there_are_enough_cases_and_many_have_a_half_cent():
    half_cents = [case for case in CASES if any(case[key].endswith("5") and len(case[key].partition(".")[2]) == 3 for key in ("fixed", "price", "cost"))]
    assert len(CASES) >= 200 and len(half_cents) >= 50


@pytest.mark.parametrize("case", CASES, ids=lambda case: f"{case['fixed']}/{case['price']}/{case['cost']}")
def test_the_file_and_the_server_both_match_exact_arithmetic(case):
    typed = (case["fixed"], case["price"], case["cost"], case["days"], case["customers"])
    wanted = (case["units"], case["sales"], case["profit_cents"])
    assert exact_answer(*typed) == wanted, "the file itself is wrong"
    assert from_server(*typed) == wanted
    # The profit is whole cents turned into dollars, with nothing left over.
    assert server.work_out_break_even(*(float(value) for value in typed[:3]), *typed[3:])[2] == case["profit_cents"] / 100


def test_a_price_with_a_half_cent_counts_as_the_price_on_screen():
    # $37.285 shows as $37.29. With $18.66 a plate, each plate leaves $18.63, so $1,863 of bills needs 100 plates.
    assert server.work_out_break_even(1863, 37.285, 18.66, 20, 5) == (100, 100, 0.0)


def test_many_random_amounts_with_up_to_four_decimals_match_exact_arithmetic():
    chance = random.Random(11)

    def typed(limit: int) -> str:
        places = chance.choice([0, 1, 2, 3, 3, 4])
        whole = chance.choice([0, chance.randrange(0, 100), chance.randrange(0, limit)])
        if places == 0:
            return str(whole)
        part = chance.randrange(0, 10 ** places)
        if places == 3 and chance.random() < 0.7:
            part = part // 10 * 10 + 5  # ends in a half cent
        return f"{whole}.{part:0{places}d}"

    for _ in range(20_000):
        case = (typed(100_000_000), typed(1_000_000), typed(1_000_000), chance.randrange(0, 32), chance.randrange(0, 100_001))
        assert from_server(*case) == exact_answer(*case), case
