from fastapi import Depends, FastAPI, APIRouter, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from starlette.responses import JSONResponse
from sqlite_motor import AsyncSQLiteClient, InvalidDocument, InvalidText
import chef_panel
from contextlib import asynccontextmanager, nullcontext
import asyncio
import hashlib
import hmac
import json
import jwt
import math
from decimal import Decimal, ROUND_HALF_UP
import os
import logging
import re
import secrets
import shutil
import time
import weakref
from pathlib import Path
from passlib.hash import bcrypt
from pydantic import AfterValidator, BaseModel, EmailStr, Field, ConfigDict, StringConstraints
from pydantic_core import PydanticCustomError
from typing import Annotated, List, Literal, NamedTuple, Optional, Dict, Any
import uuid
from urllib.parse import urlsplit
from datetime import date, datetime, timezone, timedelta
import stripe


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# SQLite connection
db_name = os.environ.get('DB_NAME', 'footruck_apollo')
sqlite_path = os.environ.get('SQLITE_PATH', str(ROOT_DIR / 'data' / f'{db_name}.sqlite3'))
client = AsyncSQLiteClient(sqlite_path)
db = client[db_name]


@asynccontextmanager
async def lifespan(app: FastAPI):
    yield
    client.close()


# Create the main app without a prefix
app = FastAPI(
    title="Foodtruck Apollo API",
    version="1.0.0",
    lifespan=lifespan,
)

# ==================== AUTH MODELS ====================

class User(BaseModel):
    model_config = ConfigDict(extra="ignore")
    user_id: str
    email: str
    name: str
    picture: Optional[str] = None
    has_recovery_code: bool = False
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


# ==================== AUTH HELPER ====================

_DEV_JWT_SECRET = "dev-secret-change-in-production"


def jwt_secret() -> str:
    """Signing key for session tokens. Never fall back to a public default in production."""
    secret = os.environ.get("JWT_SECRET")
    if secret:
        return secret
    if os.environ.get("ALLOW_DEV_JWT_SECRET") == "1":
        return _DEV_JWT_SECRET
    raise RuntimeError("JWT_SECRET is not set")


def owner_query(user: Optional["User"]) -> Dict[str, Any]:
    """Scope a query to the signed-in user. Anonymous callers never see stored records."""
    if not user:
        raise HTTPException(status_code=401, detail="Sign in to save or load your work")
    return {"user_id": user.user_id}


def session_payload(request: Request) -> Optional[Dict[str, Any]]:
    """What a genuine session token says, without looking anything up."""
    session_token = request.cookies.get("session_token")

    if not session_token:
        auth_header = request.headers.get("Authorization")
        if auth_header and auth_header.startswith("Bearer "):
            session_token = auth_header[7:]

    if not session_token:
        return None

    try:
        payload = jwt.decode(session_token, jwt_secret(), algorithms=["HS256"])
    except Exception:
        return None
    return payload if payload.get("user_id") else None


async def get_current_user(request: Request) -> Optional[User]:
    """Get current user by decoding the JWT session token."""
    payload = session_payload(request)
    if not payload:
        return None
    user_id: str = payload["user_id"]

    user_doc = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    # Signing out everywhere raises the stored version, which ends every older session.
    if not user_doc or payload.get("ver", 0) != user_doc.get("session_version", 0):
        return None

    return User(**user_doc, has_recovery_code=bool(user_doc.get("recovery_code_hash")))


# ==================== ONE WRITE AT A TIME, AND ROOM TO SAVE ====================

# The API is one process on one machine, so a lock in memory is enough: each owner's changes happen
# one after another, and none of them can slip in while the account is being deleted. A lock is
# forgotten as soon as no request holds it or waits for it.
_user_locks: "weakref.WeakValueDictionary[tuple, asyncio.Lock]" = weakref.WeakValueDictionary()

WRITE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}
# Reads that can create a wallet or record a payment, so they must not overlap a deletion either.
WRITING_READS = (
    "/api/wallet", "/api/panel", "/api/business-plan", "/api/startup-budgets/",
    "/api/shop/checkout/", "/api/subscription/checkout/status/",
)
# Signing in, passwords, deleting the account and payments are never refused for lack of room.
NOT_SAVES = ("/api/auth/", "/api/subscription/", "/api/shop/", "/api/webhook/")
MAX_ACCOUNT_BYTES = 25_000_000  # stored JSON for one owner
MIN_FREE_DISK_BYTES = 50_000_000  # kept free, so deleting still has room to work
_disk_warned_at: Optional[float] = None


def user_lock(user_id: str) -> asyncio.Lock:
    # A lock belongs to the event loop that uses it. The server has one; some tests start several.
    key = (asyncio.get_running_loop(), user_id)
    lock = _user_locks.get(key)
    if lock is None:
        lock = _user_locks[key] = asyncio.Lock()
    return lock


def disk_is_low() -> bool:
    global _disk_warned_at
    free = shutil.disk_usage(Path(sqlite_path).parent).free
    if free >= MIN_FREE_DISK_BYTES:
        return False
    if _disk_warned_at is None or time.monotonic() - _disk_warned_at > 600:
        _disk_warned_at = time.monotonic()
        logging.error(f"The disk is nearly full ({free} bytes free). New saves are being refused.")
    return True


async def check_room(user_id: str, request: Request) -> None:
    if disk_is_low():
        raise HTTPException(
            status_code=503,
            detail="We cannot save right now. Your work on this screen is not lost. Please try again soon.",
        )
    incoming = int(request.headers.get("content-length") or 0)
    if await db.stored_bytes(OWNED_COLLECTIONS, user_id) + incoming > MAX_ACCOUNT_BYTES:
        raise HTTPException(
            status_code=413,
            detail="Your account is full. Delete something you saved, such as an uploaded file, then save again.",
        )


async def one_write_at_a_time(request: Request):
    """Runs around every route. A handler reads the account again once it holds the lock."""
    path, method = request.url.path, request.method
    payload = session_payload(request) if method in WRITE_METHODS or path.startswith(WRITING_READS) else None
    # Payment reports lock the owner named in the report, in the handler. Never take a lock twice.
    if not payload or path.startswith("/api/webhook/"):
        yield
        return
    # A panel review waits a long time for the AI, so it takes the lock itself, before and after.
    lock = nullcontext() if path == "/api/panel/reviews" else user_lock(payload["user_id"])
    async with lock:
        if method in {"POST", "PUT", "PATCH"} and not path.startswith(NOT_SAVES):
            await check_room(payload["user_id"], request)
        yield


# These keep working after an owner's time runs out: signing in, buying, cancelling, deleting the account.
ALWAYS_OPEN = ("/api/auth/", "/api/shop/", "/api/subscription/", "/api/webhook/")


async def refuse_changes_after_time_runs_out(request: Request) -> None:
    """Saved work can always be read and downloaded. Changing it needs the free day or a paid year."""
    if request.method == "GET" or not shop_enabled() or request.url.path.startswith(ALWAYS_OPEN):
        return
    user = await get_current_user(request)
    if user and not has_everything(await get_wallet(user.user_id)):
        raise HTTPException(status_code=402, detail="Your time has run out, so this was not saved. "
                            "You can still see and download your work. Buy a year on the Pricing page to make changes.")


# Create a router with the /api prefix. "function" lets go of the lock as soon as the handler is done.
api_router = APIRouter(prefix="/api", dependencies=[
    Depends(one_write_at_a_time, scope="function"), Depends(refuse_changes_after_time_runs_out),
])


# ==================== STRIPE SUBSCRIPTION MODELS ====================

class PaymentTransaction(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: Optional[str] = None
    email: Optional[str] = None
    plan_id: str
    amount: float
    currency: str = "usd"
    session_id: str
    payment_status: str = "pending"
    metadata: Optional[Dict[str, Any]] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class UserSubscription(BaseModel):
    model_config = ConfigDict(extra="ignore")
    user_id: str
    email: str
    plan_id: str
    status: str = "trial"  # trial, active, cancelled, expired
    trial_started_at: Optional[datetime] = None
    trial_ends_at: Optional[datetime] = None
    subscription_started_at: Optional[datetime] = None
    current_period_end: Optional[datetime] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


# ==================== OTHER MODELS ====================

# Limits on what can be saved. They are well above what the screens send.
MAX_LIST = 200
ShortText = Annotated[str, Field(max_length=120)]
Name = Annotated[str, Field(max_length=200)]
LongText = Annotated[str, Field(max_length=5_000)]
Money = Annotated[float, Field(ge=0, le=100_000_000, allow_inf_nan=False)]
INGREDIENT_NUMBERS = ("qty", "quantity", "unitCost", "total", "price", "original", "target", "buy", "cost")


def as_amount(value: Any) -> Optional[float]:
    """A finite number, zero or more, from a number or a number typed as text. Otherwise None."""
    if isinstance(value, bool) or not isinstance(value, (int, float, str)):
        return None
    try:
        number = float(value)
    except (ValueError, OverflowError):
        return None
    return number if math.isfinite(number) and number >= 0 else None


def no_bigger_than(limit: int) -> AfterValidator:
    def check(value: Dict[str, Any]) -> Dict[str, Any]:
        if len(json.dumps(value, ensure_ascii=False)) > limit:
            raise PydanticCustomError("entry_too_big", "Too long")
        return value

    return AfterValidator(check)


def check_ingredient_numbers(item: Dict[str, Any]) -> Dict[str, Any]:
    pack = item.get("pack") if isinstance(item.get("pack"), dict) else {}
    values = [item.get(key) for key in INGREDIENT_NUMBERS] + [pack.get("paid"), pack.get("size")]
    if any(value not in (None, "") and as_amount(value) is None for value in values):
        raise PydanticCustomError("bad_amount", "Not an amount")
    return item


Entry = Annotated[Dict[str, Any], no_bigger_than(12_000)]
Ingredient = Annotated[Entry, AfterValidator(check_ingredient_numbers)]

class TruckDesign(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    primary_color: str
    accent_color: str
    finish_type: str
    texture_type: Optional[str] = None  # Legacy field
    business_name: str
    # Truck model & paint
    base_model: Optional[str] = None
    paint_id: Optional[int] = Field(default=None, ge=1, le=30)
    split_pattern: Optional[str] = None
    wrap_id: Optional[str] = None
    wrap_opacity: Optional[float] = None
    # Lettering
    lettering_font: Optional[str] = None
    lettering_color: Optional[str] = None
    lettering_size: Optional[int] = None
    lettering_x: Optional[float] = None
    lettering_y: Optional[float] = None
    lettering_outline: Optional[str] = None
    letter_spacing: Optional[str] = None
    # Accessories
    awning: Optional[str] = None
    awning_color: Optional[str] = None
    lights_color: Optional[str] = None
    signage_illuminated: Optional[bool] = None
    racing_stripe_color: Optional[str] = None
    racing_stripe_width: Optional[str] = None
    accessories: Optional[List[str]] = None
    # Logo
    logo_url: Optional[str] = None
    logo_x: Optional[float] = None
    logo_y: Optional[float] = None
    logo_scale: Optional[float] = None
    logo_rotation: Optional[float] = None
    # Legacy
    serving_window: Optional[str] = None
    wheels: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class TruckDesignCreate(BaseModel):
    primary_color: ShortText
    accent_color: ShortText
    finish_type: ShortText
    texture_type: Optional[ShortText] = None
    business_name: ShortText
    base_model: Optional[ShortText] = None
    paint_id: Optional[int] = Field(default=None, ge=1, le=30)
    split_pattern: Optional[ShortText] = None
    wrap_id: Optional[ShortText] = None
    wrap_opacity: Optional[float] = None
    lettering_font: Optional[ShortText] = None
    lettering_color: Optional[ShortText] = None
    lettering_size: Optional[int] = None
    lettering_x: Optional[float] = None
    lettering_y: Optional[float] = None
    lettering_outline: Optional[ShortText] = None
    letter_spacing: Optional[ShortText] = None
    awning: Optional[ShortText] = None
    awning_color: Optional[ShortText] = None
    lights_color: Optional[ShortText] = None
    signage_illuminated: Optional[bool] = None
    racing_stripe_color: Optional[ShortText] = None
    racing_stripe_width: Optional[ShortText] = None
    accessories: Optional[List[ShortText]] = Field(default=None, max_length=MAX_LIST)
    logo_url: Optional[str] = Field(default=None, max_length=3_500_000)  # the picture itself
    logo_x: Optional[float] = None
    logo_y: Optional[float] = None
    logo_scale: Optional[float] = None
    logo_rotation: Optional[float] = None
    serving_window: Optional[ShortText] = None
    wheels: Optional[ShortText] = None


class Recipe(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    prep_time: int  # minutes
    cook_time: int  # minutes
    batch_yield: int
    cost_per_serving: float
    ingredients: List[Dict[str, Any]]
    steps: List[Dict[str, Any]]
    waste_percent: float = 5
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class RecipeCreate(BaseModel):
    name: Name
    prep_time: int = Field(ge=0)
    cook_time: int = Field(ge=0)
    batch_yield: int = Field(ge=1)
    cost_per_serving: float = Field(ge=0)
    ingredients: List[Ingredient] = Field(max_length=MAX_LIST)
    steps: List[Entry] = Field(max_length=MAX_LIST)
    waste_percent: float = Field(default=5, ge=0, le=100)


class CustomerProfile(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    archetypes: List[str]
    age_range: List[int]
    income_level: int
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class CustomerProfileCreate(BaseModel):
    archetypes: List[ShortText] = Field(max_length=MAX_LIST)
    age_range: List[int] = Field(max_length=MAX_LIST)
    income_level: int


class SignatureDish(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    narrative: str
    primary_component: str
    x_factor: str
    flavor_profiles: List[str]
    status: str = "draft"  # draft, published
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class SignatureDishCreate(BaseModel):
    name: Optional[Name] = ""
    narrative: LongText
    primary_component: LongText
    x_factor: LongText
    flavor_profiles: List[Name] = Field(max_length=MAX_LIST)
    status: Literal["draft", "published"] = "draft"


class Assessment(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    progress: int = 0
    answers: Dict[str, Any] = {}
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class AssessmentCreate(BaseModel):
    progress: int
    answers: Annotated[Dict[str, Any], no_bigger_than(20_000)] = {}


class BudgetLine(BaseModel):
    label: str = Field(max_length=120)
    # None means the owner has not priced it yet. Zero means it is free.
    amount: Optional[float] = Field(default=None, ge=0, le=100_000_000, allow_inf_nan=False)


class PlateCosts(BaseModel):
    """What one plate costs, when the owner split it up. avg_cost_per_plate stays the total."""
    food: Optional[float] = Field(default=None, ge=0, le=1_000_000, allow_inf_nan=False)
    packaging: Optional[float] = Field(default=None, ge=0, le=1_000_000, allow_inf_nan=False)
    card_fee_percent: Optional[float] = Field(default=None, ge=0, le=100, allow_inf_nan=False)


class BreakEvenScenario(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    fixed_expenses: float
    avg_menu_price: float
    avg_cost_per_plate: float
    operating_days: int
    avg_customers_per_day: int
    break_even_units: Optional[int] = None  # None: price does not cover plate cost
    projected_sales: int
    net_profit: float
    fixed_costs: Optional[List[BudgetLine]] = None
    plate_costs: Optional[PlateCosts] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class BreakEvenScenarioCreate(BaseModel):
    name: Name = "Untitled Scenario"
    fixed_expenses: Money
    avg_menu_price: Money
    avg_cost_per_plate: Money
    operating_days: int = Field(ge=0, le=31)
    avg_customers_per_day: int = Field(ge=0, le=100_000)
    # The server works these three out again from the numbers above.
    break_even_units: Optional[int] = None  # None: price does not cover plate cost
    projected_sales: int
    net_profit: float = Field(allow_inf_nan=False)
    fixed_costs: Optional[List[BudgetLine]] = Field(default=None, max_length=60)
    plate_costs: Optional[PlateCosts] = None


class Permit(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    category: str  # federal, state, health, fire, city, county
    status: str  # pending, in_progress, complete
    due_date: Optional[str] = None
    notes: str = ""
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class PermitCreate(BaseModel):
    name: Name
    category: Literal["federal", "state", "health", "fire", "city", "county"]
    status: Literal["pending", "in_progress", "complete"] = "pending"
    due_date: Optional[ShortText] = None
    notes: LongText = ""


class PermitUpdate(BaseModel):
    """Only the fields that are sent change. A due date sent as null is cleared."""
    name: Optional[Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]] = None
    category: Optional[Literal["federal", "state", "health", "fire", "city", "county"]] = None
    status: Optional[Literal["pending", "in_progress", "complete"]] = None
    due_date: Optional[ShortText] = None
    notes: Optional[LongText] = None


class PlacedEquipment(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(max_length=120)
    equipmentId: str = Field(max_length=80)
    x: float
    y: float
    rotation: int = 0
    # "outside": hung under the truck. "aside": kept, but it does not fit the truck right now.
    place: Optional[Literal["outside", "aside"]] = None


class InteriorSize(BaseModel):
    """A custom inside size, in inches."""
    width: float = Field(ge=12, le=1200, allow_inf_nan=False)
    depth: float = Field(ge=12, le=1200, allow_inf_nan=False)


class KitchenLayoutCreate(BaseModel):
    interior: Optional[InteriorSize] = None
    truck_model: str = Field(min_length=1, max_length=80)
    equipment: List[PlacedEquipment] = Field(max_length=200)
    estimated_cost: Optional[float] = Field(default=None, ge=0)


class KitchenLayout(KitchenLayoutCreate):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class PlanNotes(BaseModel):
    """What only the owner can say. Printed in the business plan exactly as written."""
    business_name: str = Field(default="", max_length=120)
    concept: str = Field(default="", max_length=2000)
    owner_background: str = Field(default="", max_length=2000)
    locations: str = Field(default="", max_length=2000)
    marketing: str = Field(default="", max_length=2000)


class StartupBudgetCreate(BaseModel):
    notes: PlanNotes = Field(default_factory=PlanNotes)
    one_time: List[BudgetLine] = Field(max_length=60)
    monthly: List[BudgetLine] = Field(max_length=60)
    # None means not answered yet.
    contingency_percent: Optional[float] = Field(default=None, ge=0, le=100, allow_inf_nan=False)
    reserve_months: Optional[float] = Field(default=None, ge=0, le=24, allow_inf_nan=False)
    own_cash: Optional[float] = Field(default=None, ge=0, le=100_000_000, allow_inf_nan=False)
    loan_amount: Optional[float] = Field(default=None, ge=0, le=100_000_000, allow_inf_nan=False)
    loan_rate_percent: Optional[float] = Field(default=None, ge=0, le=100, allow_inf_nan=False)
    loan_months: Optional[int] = Field(default=None, ge=0, le=600)


class StartupBudget(StartupBudgetCreate):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class ScaledBatch(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    recipe_name: str
    target_servings: int
    total_batch_cost: float
    cost_per_unit: float
    prep_time_hours: float
    ingredients: List[Dict[str, Any]]
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class ScaledBatchCreate(BaseModel):
    recipe_name: Name
    target_servings: int = Field(ge=0, le=1_000_000)
    total_batch_cost: Money
    cost_per_unit: Money
    prep_time_hours: float = Field(ge=0, le=100_000, allow_inf_nan=False)
    ingredients: List[Ingredient] = Field(max_length=MAX_LIST)


class LaunchChecklist(BaseModel):
    """Steps an owner has checked off before opening day, and the date they plan to open."""
    model_config = ConfigDict(extra="ignore")
    done: List[Annotated[str, Field(min_length=1, max_length=40)]] = Field(default_factory=list, max_length=60)
    launch_date: Optional[date] = None


class LaunchChecklistChange(BaseModel):
    """What one tap changed. Two phones can check off different steps without undoing each other."""
    model_config = ConfigDict(extra="forbid")
    check: List[Annotated[str, Field(min_length=1, max_length=40)]] = Field(default_factory=list, max_length=60)
    uncheck: List[Annotated[str, Field(min_length=1, max_length=40)]] = Field(default_factory=list, max_length=60)
    launch_date: Optional[date] = None


PAYROLL_PLAN_VERSION = 2
DailyMinutes = Annotated[int, Field(strict=True, ge=0, le=1440)]


class PayrollCrewMember(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
    hourly_rate_cents: int = Field(strict=True, ge=0, le=999_999)
    daily_minutes: List[DailyMinutes] = Field(min_length=7, max_length=7)

    def weekly_minutes(self) -> int:
        return sum(self.daily_minutes)

    def base_wages_cents(self) -> int:
        # Round to the nearest cent per crew member, with half cents rounded up.
        return (self.weekly_minutes() * self.hourly_rate_cents + 30) // 60


def weekly_pay_cents(crew: List[dict]) -> int:
    """A week of pay with time and a half past 40 hours, rounded per person like the payroll screen."""
    total = 0
    for member in crew:
        minutes = sum(member["daily_minutes"])
        overtime = max(0, minutes - 40 * 60)
        total += ((minutes - overtime) * member["hourly_rate_cents"] * 2 + overtime * member["hourly_rate_cents"] * 3 + 60) // 120
    return total


class PayrollPlanCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    location: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
    crew_schedule: List[PayrollCrewMember] = Field(max_length=50)


class PayrollPlan(PayrollPlanCreate):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    schema_version: Literal[2] = PAYROLL_PLAN_VERSION
    weekly_minutes: int
    base_wages_cents: int
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class TrainingProgress(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    module_id: int
    module_title: str
    completed: bool = False
    completed_at: Optional[datetime] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class TrainingProgressCreate(BaseModel):
    module_id: int
    module_title: Name
    completed: bool = False


class SimulationProgress(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    scenario_id: int
    selected_answer: str
    is_correct: bool
    progress_percent: int
    revenue: float = 0
    satisfaction: int = 0
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class SimulationProgressCreate(BaseModel):
    scenario_id: int
    selected_answer: Name
    is_correct: bool
    progress_percent: int
    revenue: float = 0
    satisfaction: int = 0


class TrainingDocumentDetails(BaseModel):
    """What the list shows. The file itself is sent only when someone opens it."""
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    category: str = "general"  # safety, service, emergency, general
    file_type: str  # mime type, e.g. application/pdf
    size: int  # bytes
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class TrainingDocument(TrainingDocumentDetails):
    data_url: str  # base64 data URL


class TrainingDocumentUpdate(BaseModel):
    name: Optional[Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]] = None
    category: Optional[Literal["safety", "service", "emergency", "general"]] = None


class TrainingDocumentCreate(BaseModel):
    name: Name
    category: ShortText = "general"
    file_type: Name
    size: int
    data_url: str


# ==================== HELPER FUNCTIONS ====================

def serialize_doc(doc):
    """Convert datetime to ISO string for SQLite JSON storage"""
    if isinstance(doc.get('created_at'), datetime):
        doc['created_at'] = doc['created_at'].isoformat()
    if isinstance(doc.get('updated_at'), datetime):
        doc['updated_at'] = doc['updated_at'].isoformat()
    if isinstance(doc.get('timestamp'), datetime):
        doc['timestamp'] = doc['timestamp'].isoformat()
    return doc

def deserialize_doc(doc):
    """Convert ISO string back to datetime"""
    for field in ['created_at', 'updated_at', 'timestamp']:
        if isinstance(doc.get(field), str):
            doc[field] = datetime.fromisoformat(doc[field])
    return doc


# ==================== ROUTES ====================

@api_router.get("/")
async def root():
    return {
        "message": "Foodtruck Apollo API v1.0",
        "status": "healthy",
        "features": {"shop": shop_enabled(), "panel": chef_panel.is_configured()},
        # A field, not an error status: Fly stops sending visitors to a server that fails its check,
        # and they must still be able to delete things.
        "storage_ok": not disk_is_low(),
    }


# ==================== AUTH ROUTES ====================

MIN_PASSWORD_LENGTH = 8
MAX_PASSWORD_BYTES = 72  # bcrypt ignores everything after byte 72

FAILED_LOGIN_WINDOW_SECONDS = 15 * 60
MAX_FAILED_LOGINS = 10
_failed_logins: Dict[str, List[float]] = {}


def normalize_email(email: str) -> str:
    return email.strip().lower()


async def find_user_by_email(email: str) -> Optional[Dict[str, Any]]:
    """Exact match first. Accounts made before emails were normalized may be stored with capitals."""
    return (
        await db.users.find_one({"email": email}, {"_id": 0})
        or await db.users.find_one({"email": {"$ignore_case": normalize_email(email)}}, {"_id": 0})
    )


def recent_failed_logins(email: str) -> List[float]:
    cutoff = time.monotonic() - FAILED_LOGIN_WINDOW_SECONDS
    recent = [at for at in _failed_logins.get(email, []) if at > cutoff]
    if recent:
        _failed_logins[email] = recent
    else:
        _failed_logins.pop(email, None)
    return recent


def record_failed_login(email: str) -> None:
    # The API runs on one machine, so an in-process counter is enough.
    if len(_failed_logins) > 10_000:
        for known in list(_failed_logins):
            recent_failed_logins(known)
    _failed_logins.setdefault(email, []).append(time.monotonic())


def start_attempt(key: str, too_many: str) -> None:
    """Count a try before checking it, so guesses sent at the same moment cannot slip past the limit.

    Clear the count with _failed_logins.pop(key, None) once the secret turns out to be right.
    """
    if len(recent_failed_logins(key)) >= MAX_FAILED_LOGINS:
        raise HTTPException(status_code=429, detail=too_many)
    record_failed_login(key)


# Password hashing is slow on purpose. In a thread, it does not make every other owner wait.
async def hash_password(password: str) -> str:
    return await asyncio.to_thread(bcrypt.hash, password)


async def password_matches(password: str, password_hash: Optional[str]) -> bool:
    if not password_hash:
        return False
    try:
        return await asyncio.to_thread(bcrypt.verify, password, password_hash)
    except ValueError:  # Not something bcrypt can read, so not the password.
        return False


def check_new_password(value: str) -> str:
    if len(value) < MIN_PASSWORD_LENGTH:
        raise ValueError(f"Password must be at least {MIN_PASSWORD_LENGTH} characters")
    if len(value.encode("utf-8")) > MAX_PASSWORD_BYTES:
        raise ValueError(f"Password is too long. Use {MAX_PASSWORD_BYTES} characters or fewer")
    if "\x00" in value:
        raise ValueError("Password has a character that cannot be used")
    return value


NewPassword = Annotated[str, AfterValidator(check_new_password)]


class RegisterRequest(BaseModel):
    email: EmailStr
    password: NewPassword
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]

# The limits also keep huge values out of the failed sign-in counter.
EmailText = Annotated[str, Field(max_length=254)]
PasswordText = Annotated[str, Field(max_length=1_000)]


class LoginRequest(BaseModel):
    email: EmailText
    password: PasswordText

class PasswordConfirmation(BaseModel):
    password: PasswordText

class ChangePasswordRequest(BaseModel):
    password: PasswordText
    new_password: NewPassword

class ResetPasswordRequest(BaseModel):
    email: EmailText
    recovery_code: str = Field(max_length=100)
    new_password: NewPassword


# No 0, 1, I or O: people copy this code by hand.
RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def new_recovery_code() -> str:
    """100 random bits, shown to the owner once. Only its hash is stored."""
    return "-".join("".join(secrets.choice(RECOVERY_ALPHABET) for _ in range(5)) for _ in range(4))


def hash_recovery_code(code: str) -> str:
    # A plain hash is enough because the code is random, unlike a password.
    return hashlib.sha256(re.sub(r"[\s-]", "", code).upper().encode("utf-8")).hexdigest()


SESSION_DAYS = 30  # counted from the last day the app was opened


def create_session_token(user_id: str, session_version: int = 0) -> str:
    payload = {
        "user_id": user_id,
        "ver": session_version,
        "exp": datetime.now(timezone.utc) + timedelta(days=SESSION_DAYS)
    }
    return jwt.encode(payload, jwt_secret(), algorithm="HS256")


def set_session_cookie(response: Response, session_token: str) -> None:
    secure = os.environ.get("COOKIE_SECURE", "true").lower() not in {
        "0",
        "false",
        "no",
    }
    response.set_cookie(
        key="session_token",
        value=session_token,
        httponly=True,
        secure=secure,
        samesite="none" if secure else "lax",
        path="/",
        max_age=SESSION_DAYS * 24 * 60 * 60,
    )


def renew_session(request: Request, response: Response) -> None:
    """Once a day, give a signed-in browser a fresh cookie, so using the app never signs anyone out."""
    token = request.cookies.get("session_token")
    if not token:
        return
    payload = jwt.decode(token, jwt_secret(), algorithms=["HS256"])
    if payload["exp"] - datetime.now(timezone.utc).timestamp() < (SESSION_DAYS - 1) * 24 * 60 * 60:
        set_session_cookie(response, create_session_token(payload["user_id"], payload.get("ver", 0)))


@api_router.post("/auth/register")
async def register(body: RegisterRequest, response: Response):
    """Register a new user with email and password"""
    try:
        jwt_secret()  # Without it nobody could be signed in, so make no account either.
    except RuntimeError as e:
        logging.error(f"Sign-up refused: {e}")
        raise HTTPException(status_code=503, detail="Accounts cannot be made right now. Please try again later.")
    email = normalize_email(body.email)
    if await find_user_by_email(email):
        raise HTTPException(status_code=400, detail="Email already registered")
    user_id = f"user_{uuid.uuid4().hex[:12]}"
    recovery_code = new_recovery_code()
    # Look and create in one step, so a double tap cannot make two accounts.
    created = await db.users.update_one({"email": email}, {"$setOnInsert": {
        "user_id": user_id,
        "name": body.name,
        "password_hash": await hash_password(body.password),
        "recovery_code_hash": hash_recovery_code(recovery_code),
        "created_at": now_iso(),
    }}, upsert=True)
    if not created.upserted_id:
        raise HTTPException(status_code=400, detail="Email already registered")
    await get_wallet(user_id)  # Starts the free day.
    session_token = create_session_token(user_id)
    set_session_cookie(response, session_token)
    return {"user_id": user_id, "email": email, "name": body.name, "recovery_code": recovery_code}

@api_router.post("/auth/login")
async def login(body: LoginRequest, response: Response):
    """Login with email and password"""
    email = normalize_email(body.email)
    start_attempt(email, "Too many failed sign-ins. Wait 15 minutes and try again. "
                         "\"Forgot your password?\" with your recovery code still works now.")
    user = await find_user_by_email(body.email)
    if not await password_matches(body.password, (user or {}).get("password_hash")):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    _failed_logins.pop(email, None)
    session_token = create_session_token(user["user_id"], user.get("session_version", 0))
    set_session_cookie(response, session_token)
    return {"user_id": user["user_id"], "email": user["email"], "name": user.get("name")}

@api_router.get("/auth/me")
async def get_current_user_endpoint(request: Request, response: Response):
    """Get current authenticated user"""
    user = await get_current_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated")
    renew_session(request, response)
    return user.model_dump()


@api_router.post("/auth/logout")
async def logout(response: Response):
    """Logout user and clear session cookie."""
    secure = os.environ.get("COOKIE_SECURE", "true").lower() not in {
        "0",
        "false",
        "no",
    }
    response.delete_cookie(
        key="session_token",
        path="/",
        secure=secure,
        samesite="none" if secure else "lax",
    )
    return {"message": "Logged out successfully"}


async def confirm_password(request: Request, password: str) -> Dict[str, Any]:
    """The signed-in account, once its password is typed again. Required before risky changes."""
    user = await get_current_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated")
    # Its own count: failed sign-ins by someone who only knows the email must not block the owner.
    attempts_key = f"confirm:{user.user_id}"
    start_attempt(attempts_key, "Too many wrong passwords. Wait 15 minutes and try again. "
                         "If you forgot it, sign out and use \"Forgot your password?\" with your recovery code.")
    account = await db.users.find_one({"user_id": user.user_id}, {"_id": 0})
    if not account or not await password_matches(password, account.get("password_hash")):
        raise HTTPException(status_code=403, detail="That password is not right")
    _failed_logins.pop(attempts_key, None)
    return account


async def end_other_sessions(account: Dict[str, Any], response: Response, **changes: Any) -> None:
    """Sign out every device, then give this one a fresh session."""
    version = account.get("session_version", 0) + 1
    await db.users.update_one(
        {"user_id": account["user_id"]}, {"$set": {**changes, "session_version": version}}
    )
    set_session_cookie(response, create_session_token(account["user_id"], version))


@api_router.post("/auth/reset-password")
async def reset_password(body: ResetPasswordRequest, response: Response):
    """Set a new password with the recovery code. The code works once and is replaced."""
    attempts_key = f"recovery:{normalize_email(body.email)}"
    start_attempt(attempts_key, "Too many tries. Wait 15 minutes and try again.")
    account = await find_user_by_email(body.email)
    stored = (account or {}).get("recovery_code_hash") or ""
    if not hmac.compare_digest(stored, hash_recovery_code(body.recovery_code)):
        raise HTTPException(status_code=401, detail="That email and recovery code do not match")
    recovery_code = new_recovery_code()
    await end_other_sessions(
        account, response,
        password_hash=await hash_password(body.new_password),
        recovery_code_hash=hash_recovery_code(recovery_code),
    )
    _failed_logins.pop(attempts_key, None)
    _failed_logins.pop(normalize_email(body.email), None)
    _failed_logins.pop(f"confirm:{account['user_id']}", None)
    return {
        "user_id": account["user_id"], "email": account["email"], "name": account.get("name"),
        "recovery_code": recovery_code,
    }


@api_router.post("/auth/recovery-code")
async def replace_recovery_code(body: PasswordConfirmation, request: Request):
    account = await confirm_password(request, body.password)
    recovery_code = new_recovery_code()
    await db.users.update_one(
        {"user_id": account["user_id"]}, {"$set": {"recovery_code_hash": hash_recovery_code(recovery_code)}}
    )
    return {"recovery_code": recovery_code}


@api_router.post("/auth/change-password")
async def change_password(body: ChangePasswordRequest, request: Request, response: Response):
    account = await confirm_password(request, body.password)
    if body.new_password == body.password:
        raise HTTPException(status_code=400, detail="Your new password is the same as the old one. Choose a different one.")
    await end_other_sessions(account, response, password_hash=await hash_password(body.new_password))
    return {"message": "Password changed. Your other devices are signed out."}


@api_router.post("/auth/sign-out-everywhere")
async def sign_out_everywhere(body: PasswordConfirmation, request: Request, response: Response):
    await end_other_sessions(await confirm_password(request, body.password), response)
    return {"message": "Your other devices are signed out."}


# Everything an owner creates. Account export and deletion both use this list.
OWNED_COLLECTIONS = (
    "truck_designs", "recipes", "customer_profiles", "dishes", "assessments", "break_even_scenarios",
    "permits", "kitchen_layouts", "scaled_batches", "payroll_plans", "startup_budgets",
    "training_progress", "training_documents", "simulation_progress", "launch_checklists",
    "subscriptions", "payment_transactions", "wallets", "purchases",
    "panel_reviews", "trucks",
)


@api_router.get("/auth/export")
async def export_account(request: Request):
    """Everything stored about the signed-in owner, except password and recovery hashes."""
    user = await get_current_user(request)
    owner = owner_query(user)
    records = {name: await db[name].find(owner, {"_id": 0}).to_list(None) for name in OWNED_COLLECTIONS}
    return {"account": user.model_dump(), "exported_at": now_iso(), **records}


@api_router.post("/auth/delete-account")
async def delete_account(body: PasswordConfirmation, request: Request, response: Response):
    """End Stripe billing first, then erase the owner's records, then the account itself."""
    account = await confirm_password(request, body.password)
    owner = {"user_id": account["user_id"]}
    record = await db.subscriptions.find_one(owner) or {}
    if record.get("stripe_subscription_id") or await db.payment_transactions.find_one(owner):
        configure_stripe()
        try:
            for subscription in await live_stripe_subscriptions(account["user_id"], expire_open_checkouts=True):
                await asyncio.to_thread(stripe.Subscription.cancel, subscription["id"])
        except stripe.error.StripeError as e:
            logging.error(f"Account deletion stopped, Stripe unavailable for user {account['user_id']}: {e}")
            raise HTTPException(
                status_code=502,
                detail="We could not reach the payment service to stop your plan, so nothing was deleted. Please try again.",
            )
    if await close_open_payment_pages(owner):
        raise HTTPException(
            status_code=409,
            detail="Your bank is still confirming a payment, so nothing was deleted. Please try again in a few days.",
        )
    for name in OWNED_COLLECTIONS:
        await db[name].delete_many(owner)
    await db.users.delete_one(owner)
    await logout(response)
    return {"message": "Your account and saved work are deleted."}


# ==================== SIMULATED CAPITAL ====================

# Pretend money for planning. It has no cash value and is never paid out.
STARTING_CAPITAL = 10_000

# Every upgrade here works in the Paint Shop. "used" says whether a design includes it.
TRUCK_UPGRADES = {
    "lettering": {"name": "Truck lettering", "cost": 2_000, "used": lambda design: design.lettering_font},
    "logo": {"name": "Logo placement", "cost": 2_000, "used": lambda design: design.logo_url},
    "stripe": {"name": "Racing stripe", "cost": 1_500, "used": lambda design: "racing_stripe" in (design.accessories or [])},
    "awning": {"name": "Awning", "cost": 2_500, "used": lambda design: design.awning},
    "underglow": {"name": "LED underglow", "cost": 2_500, "used": lambda design: "led_underglow" in (design.accessories or [])},
    "sign": {"name": "Roof sign", "cost": 3_500, "used": lambda design: "roof_signage" in (design.accessories or [])},
    "wrap": {"name": "Pattern wrap", "cost": 6_000, "used": lambda design: design.wrap_id not in (None, "", "none")},
}

FREE_PANEL_REVIEWS = 1
MAX_TRUCKS = 10

# Set by the owner on 2026-12-29: a 24-hour trial, then one payment for a year. It never renews by itself.
# The trial and the lock after it start when SHOP_ENABLED=1. Until then nobody could pay to get back in.
TRIAL = timedelta(hours=24)
YEAR = timedelta(days=366)  # Never a day short in a leap year.
BUY_AGAIN_WITHIN = timedelta(days=30)


class ShopItem(NamedTuple):
    name: str
    description: str
    price_cents: int
    tax_code: str
    reviews: int


# Price set by the owner on 2026-12-29. Nothing can be bought until SHOP_ENABLED=1, which waits for
# a full Stripe test-mode run.
# Practice money is never sold.
# The tax code must be on Stripe's Managed Payments list: online software for business use.
SHOP_ITEMS = {
    "year": ShopItem(
        "Foodtruck Apollo for one year",
        "Every tool, up to 10 trucks, a business plan to take to a lender, and 10 simulated chef panel reviews. One payment. It does not renew.",
        1200, "txcd_10103001", reviews=10,
    ),
}


def shop_enabled() -> bool:
    return os.environ.get("SHOP_ENABLED") == "1"


class UpgradePurchase(BaseModel):
    upgrade_id: str = Field(max_length=40)


class ShopCheckout(BaseModel):
    item_id: str = Field(max_length=40)
    origin_url: str = Field(max_length=500)


async def get_wallet(user_id: str) -> Dict[str, Any]:
    """Practice money, panel reviews and time left for one owner. Opened with the free amounts on first use."""
    await db.wallets.update_one({"user_id": user_id}, {"$setOnInsert": {
        "balance": STARTING_CAPITAL,
        "owned": {},
        "reviews": FREE_PANEL_REVIEWS,
        "paid_until": None,
        "history": [{"at": now_iso(), "label": "Free practice money to start", "amount": STARTING_CAPITAL}],
    }}, upsert=True)
    if shop_enabled():
        # Set once. Accounts made before selling began get their free day from their next visit.
        await db.wallets.update_one(
            {"user_id": user_id, "trial_until": {"$exists": False}},
            {"$set": {"trial_until": (datetime.now(timezone.utc) + TRIAL).isoformat()}},
        )
    return await db.wallets.find_one({"user_id": user_id}, {"_id": 0})


def still_running(until: Optional[str]) -> bool:
    return bool(until) and datetime.fromisoformat(until) > datetime.now(timezone.utc)


def has_everything(wallet: Dict[str, Any]) -> bool:
    return still_running(wallet.get("paid_until")) or still_running(wallet.get("trial_until"))


def time_left(wallet: Dict[str, Any]) -> Dict[str, Any]:
    """Which kind of time the owner is on, and when it ends or ended."""
    paid, trial = wallet.get("paid_until"), wallet.get("trial_until")
    if still_running(paid):
        return {"plan": "year", "until": paid}
    if still_running(trial):
        return {"plan": "trial", "until": trial}
    if not shop_enabled():
        return {"plan": "free", "until": None}
    return {"plan": "ended", "until": paid or trial}


def wallet_view(wallet: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "balance": wallet["balance"],
        "starting_capital": STARTING_CAPITAL,
        "reviews": max(0, wallet["reviews"]),
        "everything": has_everything(wallet),
        **time_left(wallet),
        "upgrades": [
            {"id": key, "name": item["name"], "cost": item["cost"], "owned": has_everything(wallet) or key in wallet["owned"]}
            for key, item in TRUCK_UPGRADES.items()
        ],
        "history": wallet["history"][::-1],
    }


@api_router.get("/shop")
async def read_shop():
    """What is on sale. Prices stay hidden until the shop is switched on."""
    return {"items": [
        {"id": key, "name": item.name, "description": item.description, "price_cents": item.price_cents}
        for key, item in SHOP_ITEMS.items()
    ] if shop_enabled() else []}


@api_router.get("/wallet")
async def read_wallet(request: Request):
    owner = owner_query(await get_current_user(request))
    return wallet_view(await get_wallet(owner["user_id"]))


@api_router.post("/wallet/upgrades")
async def buy_upgrade(body: UpgradePurchase, request: Request):
    owner = owner_query(await get_current_user(request))
    upgrade = TRUCK_UPGRADES.get(body.upgrade_id)
    if not upgrade:
        raise HTTPException(status_code=404, detail="That upgrade does not exist")
    wallet = await get_wallet(owner["user_id"])
    if has_everything(wallet) or body.upgrade_id in wallet["owned"]:
        return wallet_view(wallet)
    # The balance check and the spend are one step, so two quick taps cannot overspend.
    result = await db.wallets.update_one(
        {**owner, "balance": {"$gte": upgrade["cost"]}, f"owned.{body.upgrade_id}": {"$exists": False}},
        {
            "$inc": {"balance": -upgrade["cost"]},
            "$set": {f"owned.{body.upgrade_id}": upgrade["cost"]},
            "$push": {"history": {"at": now_iso(), "label": upgrade["name"], "amount": -upgrade["cost"]}},
        },
    )
    wallet = await get_wallet(owner["user_id"])
    if not result.modified_count and body.upgrade_id not in wallet["owned"]:
        short = upgrade["cost"] - wallet["balance"]
        raise HTTPException(status_code=409, detail=f"You need {short:,} more practice money for this upgrade")
    return wallet_view(wallet)


async def refuse_unowned_upgrades(user_id: str, design: "TruckDesignCreate") -> None:
    used = [key for key, item in TRUCK_UPGRADES.items() if item["used"](design)]
    if not used:
        return
    wallet = await get_wallet(user_id)
    missing = [TRUCK_UPGRADES[key]["name"] for key in used if key not in wallet["owned"]]
    if missing and not has_everything(wallet):
        raise HTTPException(status_code=403, detail=f"Buy these upgrades before saving them: {', '.join(missing)}")


async def require_everything(request: Request) -> Dict[str, Any]:
    """For the budget, the business plan and more trucks. Once selling is on, everyone has had them,
    so reading stays open and refuse_changes_after_time_runs_out guards the changes."""
    owner = owner_query(await get_current_user(request))
    if not shop_enabled() and not has_everything(await get_wallet(owner["user_id"])):
        raise HTTPException(status_code=403, detail="This is not open yet")
    return owner


@api_router.post("/shop/checkout")
async def buy_item(body: ShopCheckout, request: Request):
    """A one-time card payment. Never a subscription."""
    if not shop_enabled():
        raise HTTPException(status_code=403, detail="This is not on sale yet")
    user = await get_current_user(request)
    owner = owner_query(user)
    item = SHOP_ITEMS.get(body.item_id)
    if not item:
        raise HTTPException(status_code=400, detail="Invalid item")
    origin = allowed_origin(body.origin_url)
    if not origin:
        raise HTTPException(status_code=400, detail="Invalid origin URL")
    configure_stripe()
    # Two open payment pages could both be paid.
    still_clearing = await close_open_payment_pages({**owner, "item_id": body.item_id})
    paid_until = (await get_wallet(user.user_id)).get("paid_until")
    if paid_until and datetime.fromisoformat(paid_until) - datetime.now(timezone.utc) > BUY_AGAIN_WITHIN:
        raise HTTPException(status_code=409, detail="You already have a paid year. You can add another one in its last 30 days.")
    if still_clearing:
        raise HTTPException(status_code=409, detail="Your bank is still confirming your payment. Please check back later.")
    metadata = {"kind": "shop", "user_id": user.user_id}
    try:
        session = await asyncio.to_thread(
            stripe.checkout.Session.create,
            mode="payment",
            # Stripe is the seller of record: it adds, files and pays sales tax (owner's choice, 2026-12-26).
            managed_payments={"enabled": True},
            line_items=[{"quantity": 1, "price_data": {
                "currency": "usd",
                "unit_amount": item.price_cents,
                "tax_behavior": "exclusive",
                "product_data": {"name": item.name, "description": item.description, "tax_code": item.tax_code},
            }}],
            success_url=f"{origin}/pricing?purchase={{CHECKOUT_SESSION_ID}}",
            cancel_url=f"{origin}/pricing",
            customer_email=user.email,
            metadata=metadata,
            payment_intent_data={"metadata": metadata},
        )
    except stripe.error.StripeError as e:
        logging.error(f"Shop checkout failed for user {user.user_id}: {e}")
        raise HTTPException(status_code=502, detail="We could not reach the payment service. You were not charged.")
    await db.purchases.insert_one({
        **owner, "session_id": session.id, "item_id": body.item_id, "price_cents": item.price_cents,
        "status": "pending", "created_at": now_iso(),
    })
    return {"url": session.url}


async def close_open_payment_pages(query: Dict[str, str]) -> bool:
    """Close unpaid pages and deliver paid ones. True if a bank is still confirming a payment."""
    pending = await db.purchases.find({**query, "status": "pending"}).to_list(None)
    if not pending:
        return False
    configure_stripe()
    still_clearing = False
    try:
        for purchase in pending:
            session = await asyncio.to_thread(stripe.checkout.Session.retrieve, purchase["session_id"])
            if session.get("status") == "open":
                session = await asyncio.to_thread(stripe.checkout.Session.expire, purchase["session_id"])
            if session.get("status") == "expired":
                await _handle_page_expired(session)
            elif session.get("status") == "complete":
                # Stripe's own message about this payment may be late or lost.
                await deliver_purchase(session)
                still_clearing = still_clearing or session.get("payment_status") == "unpaid"
    except stripe.error.StripeError as e:
        logging.error(f"Could not close a payment page: {e}")
        raise HTTPException(
            status_code=502,
            detail="We could not reach the payment service, so nothing was changed. Please try again.",
        )
    return still_clearing


async def deliver_purchase(session: Any) -> None:
    """Hand over what was bought exactly once, however often Stripe or the browser reports the payment.

    The wallet notes which payments it has handed over, in the same write. So if the server stops
    halfway, the next report finishes the job without giving anything twice.
    """
    if session.get("payment_status") != "paid":
        return
    session_id = session["id"]
    purchase = await db.purchases.find_one({"session_id": session_id})
    if not purchase:
        logging.error(f"Payment without a purchase record: {session_id}")
        return
    if purchase["status"] != "pending":
        return
    item = SHOP_ITEMS[purchase["item_id"]]
    paid_until = (await get_wallet(purchase["user_id"])).get("paid_until")
    # A year bought early is added to the end of the one still running.
    start = datetime.fromisoformat(paid_until) if still_running(paid_until) else datetime.now(timezone.utc)
    await db.wallets.update_one(
        {"user_id": purchase["user_id"], f"delivered.{session_id}": {"$exists": False}},
        {"$inc": {"reviews": item.reviews}, "$set": {f"delivered.{session_id}": True, "paid_until": (start + YEAR).isoformat()}},
    )
    await db.purchases.update_one(
        {"session_id": session_id, "status": "pending"},
        {"$set": {"status": "paid", "payment_intent": session.get("payment_intent"), "paid_at": now_iso()}},
    )


async def take_back_purchase(payment_intent: Optional[str], status: str) -> None:
    if not payment_intent:
        return
    paid = {"payment_intent": payment_intent, "status": "paid"}
    purchase = await db.purchases.find_one(paid)
    if not purchase:
        return
    item = SHOP_ITEMS[purchase["item_id"]]
    delivered = f"delivered.{purchase['session_id']}"
    paid_until = (await get_wallet(purchase["user_id"]))["paid_until"]
    await db.wallets.update_one(
        {"user_id": purchase["user_id"], delivered: True},
        {"$inc": {"reviews": -item.reviews}, "$set": {
            delivered: False, "paid_until": (datetime.fromisoformat(paid_until) - YEAR).isoformat() if paid_until else None,
        }},
    )
    await db.purchases.update_one(paid, {"$set": {"status": status}})


async def _handle_charge_refunded(data: dict):
    """A full refund takes back what was bought."""
    if data.get("refunded"):
        await take_back_purchase(data.get("payment_intent"), "refunded")


async def _handle_dispute_closed(data: dict):
    """The buyer's bank took the money back, so what was bought goes back too."""
    if data.get("status") == "lost":
        await take_back_purchase(data.get("payment_intent"), "disputed")


async def _handle_payment_failed(data: dict):
    """A bank payment that was still clearing did not go through."""
    await db.purchases.update_one({"session_id": data.get("id"), "status": "pending"}, {"$set": {"status": "failed"}})


async def _handle_page_expired(data: dict):
    """The buyer left the payment page without paying, and it can no longer be paid."""
    await db.purchases.update_one({"session_id": data.get("id"), "status": "pending"}, {"$set": {"status": "expired"}})


@api_router.get("/shop/checkout/{session_id}")
async def get_purchase(session_id: str, request: Request):
    """Confirms the payment when the buyer returns, in case Stripe's own message is late."""
    owner = owner_query(await get_current_user(request))
    if not await db.purchases.find_one({"session_id": session_id, **owner}):
        raise HTTPException(status_code=404, detail="Purchase not found")
    configure_stripe()
    try:
        await deliver_purchase(await asyncio.to_thread(stripe.checkout.Session.retrieve, session_id))
    except stripe.error.StripeError as e:
        logging.error(f"Purchase status error: {e}")
        raise HTTPException(status_code=502, detail="We could not confirm this payment yet. It will appear shortly.")
    purchase = await db.purchases.find_one({"session_id": session_id, **owner})
    return {"status": purchase["status"], "item": SHOP_ITEMS[purchase["item_id"]].name}


# ==================== CHEF PANEL ====================

# Each review costs real AI fees, so the whole app stops at this many a day.
PANEL_DAILY_LIMIT = 100


async def panel_facts(owner: Dict[str, str]) -> Dict[str, Any]:
    """What the owner is offering, taken only from their own saved work."""
    async def latest(collection: str) -> Optional[Dict[str, Any]]:
        return await db[collection].find_one(owner, {"_id": 0}, sort=[("created_at", -1)])

    recipes = await db.recipes.find(owner, {"_id": 0}).sort("created_at", -1).to_list(None)
    return chef_panel.build_facts(
        recipes=recipes,
        dish=await latest("dishes"),
        customers=await latest("customer_profiles"),
        break_even=await latest("break_even_scenarios"),
    )


async def take_daily_panel_slot() -> bool:
    today = datetime.now(timezone.utc).date().isoformat()
    await db.panel_usage.update_one({"id": today}, {"$setOnInsert": {"count": 0}}, upsert=True)
    result = await db.panel_usage.update_one(
        {"id": today, "count": {"$lt": PANEL_DAILY_LIMIT}}, {"$inc": {"count": 1}}
    )
    return bool(result.modified_count)


@api_router.get("/panel")
async def read_panel(request: Request):
    owner = owner_query(await get_current_user(request))
    facts = await panel_facts(owner)
    reviews = await db.panel_reviews.find(owner, {"_id": 0}).sort("created_at", -1).to_list(20)
    return {
        "available": chef_panel.is_configured(),
        "ready": chef_panel.has_menu(facts),
        "reviews_left": max(0, (await get_wallet(owner["user_id"]))["reviews"]),
        "facts": facts,
        "reviews": reviews,
    }


@api_router.post("/panel/reviews")
async def request_panel_review(request: Request):
    user_id = owner_query(await get_current_user(request))["user_id"]
    if not chef_panel.is_configured():
        raise HTTPException(status_code=503, detail="The chef panel is not open yet")
    # Locked while the review is paid for and again while it is stored, not during the long AI call.
    async with user_lock(user_id):
        owner = owner_query(await get_current_user(request))
        facts = await panel_facts(owner)
        if not chef_panel.has_menu(facts):
            raise HTTPException(status_code=409, detail="Save a recipe or a signature dish first, so the panel has something to review")
        await get_wallet(user_id)
        spent = await db.wallets.update_one({**owner, "reviews": {"$gte": 1}}, {"$inc": {"reviews": -1}})
        if not spent.modified_count:
            raise HTTPException(status_code=402, detail="You have used all your panel reviews")
    try:
        if not await take_daily_panel_slot():
            raise HTTPException(status_code=503, detail="The panel is full for today. Your review was not used. Try again tomorrow.")
        result = await chef_panel.review(facts)
    except Exception as e:
        # Never charge for a review the owner did not get.
        await db.wallets.update_one(owner, {"$inc": {"reviews": 1}})
        if isinstance(e, HTTPException):
            raise
        logging.error(f"Panel review failed: {type(e).__name__}: {e}")
        raise HTTPException(status_code=502, detail="The panel could not finish. Your review was not used. Please try again.")
    review = {"id": str(uuid.uuid4()), "created_at": now_iso(), **result}
    async with user_lock(user_id):
        if not await db.users.find_one(owner):
            raise HTTPException(status_code=401, detail="Sign in to save or load your work")
        await db.panel_reviews.insert_one({**review, **owner})
    return review


# ==================== SEVERAL TRUCKS AND THE BUSINESS PLAN ====================

class TruckCreate(BaseModel):
    name: str = Field(min_length=1, max_length=60)


def truck_query(owner: Dict[str, str], truck_id: Optional[str]) -> Dict[str, Any]:
    """The first truck carries no id, so work saved before several trucks existed still belongs to it."""
    return {**owner, "truck_id": truck_id or {"$exists": False}}


async def check_truck(owner: Dict[str, str], truck_id: Optional[str]) -> Dict[str, str]:
    """Fields to store with a truck's work, once the truck is known to belong to this owner."""
    if not truck_id:
        return owner
    if not await db.trucks.find_one({"id": truck_id, **owner}):
        raise HTTPException(status_code=404, detail="Truck not found")
    return {**owner, "truck_id": truck_id}


@api_router.get("/trucks")
async def list_trucks(request: Request):
    owner = owner_query(await get_current_user(request))
    trucks = await db.trucks.find(owner, {"_id": 0, "user_id": 0}).sort("created_at", 1).to_list(None)
    return [{"id": None, "name": "My first truck"}, *trucks]


@api_router.post("/trucks")
async def create_truck(body: TruckCreate, request: Request):
    owner = await require_everything(request)
    if await db.trucks.count_documents(owner) + 1 >= MAX_TRUCKS:
        raise HTTPException(status_code=409, detail=f"You can keep {MAX_TRUCKS} trucks. Delete one to add another.")
    truck = {"id": str(uuid.uuid4()), "name": body.name.strip() or "New truck", "created_at": now_iso()}
    await db.trucks.insert_one({**truck, **owner})
    return truck


@api_router.delete("/trucks/{truck_id}")
async def delete_truck(truck_id: str, request: Request):
    owner = await check_truck(owner_query(await get_current_user(request)), truck_id)
    for name in ("truck_designs", "kitchen_layouts", "startup_budgets"):
        await db[name].delete_many(owner)
    await db.trucks.delete_one({"id": truck_id, "user_id": owner["user_id"]})
    return {"deleted": True}


@api_router.get("/business-plan")
async def get_business_plan(request: Request, truck_id: Optional[str] = None):
    """Everything the lender document needs, taken from the owner's saved work."""
    owner = await require_everything(request)
    await check_truck(owner, truck_id)

    async def latest(collection: str, query: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        return await db[collection].find_one(query, {"_id": 0, "user_id": 0}, sort=[("created_at", -1)])

    truck = truck_query(owner, truck_id)
    return {
        "design": await latest("truck_designs", truck),
        "kitchen": await latest("kitchen_layouts", truck),
        "budget": await latest("startup_budgets", truck),
        "break_even": await latest("break_even_scenarios", owner),
        "customers": await latest("customer_profiles", owner),
        "dish": await latest("dishes", owner),
        "payroll": await latest("payroll_plans", {**owner, "schema_version": PAYROLL_PLAN_VERSION}),
        "recipes": await db.recipes.find(owner, {"_id": 0, "user_id": 0}).sort("created_at", -1).to_list(None),
        "permits": await db.permits.find(owner, {"_id": 0, "user_id": 0}).to_list(None),
    }


# ==================== SUBSCRIPTION ENDPOINTS ====================

MONTHLY_PLANS_CLOSED = "Monthly plans are no longer sold. If you already have one, it keeps working and you can cancel it any time."


@api_router.post("/subscription/start-trial")
@api_router.post("/subscription/checkout")
async def monthly_plans_closed():
    """Sales ended on 2026-12-26. Status, cancel and webhooks stay for people who already have a plan."""
    raise HTTPException(status_code=410, detail=MONTHLY_PLANS_CLOSED)


@api_router.get("/subscription/status")
async def get_subscription_status(request: Request):
    """Get user's current subscription status"""
    user = await get_current_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    subscription = await db.subscriptions.find_one(
        {"user_id": user.user_id},
        {"_id": 0}
    )
    
    if not subscription:
        return {"status": "none", "subscription": None}
    
    # Check if trial has expired
    if subscription.get("status") == "trial" and subscription.get("trial_ends_at"):
        trial_ends = subscription["trial_ends_at"]
        if isinstance(trial_ends, str):
            trial_ends = datetime.fromisoformat(trial_ends)
        if trial_ends.tzinfo is None:
            trial_ends = trial_ends.replace(tzinfo=timezone.utc)
        if trial_ends < datetime.now(timezone.utc):
            subscription["status"] = "trial_expired"
            await db.subscriptions.update_one(
                {"user_id": user.user_id},
                {"$set": {"status": "trial_expired", "updated_at": datetime.now(timezone.utc).isoformat()}}
            )
    
    return {"status": subscription.get("status"), "subscription": subscription}


# A Stripe subscription in one of these states can never charge the customer again.
ENDED_STRIPE_STATUSES = {"canceled", "incomplete_expired"}


def configure_stripe() -> None:
    api_key = os.environ.get("STRIPE_API_KEY")
    if not api_key:
        raise HTTPException(status_code=500, detail="Stripe not configured")
    stripe.api_key = api_key


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def stripe_period_end(subscription: Any) -> Optional[str]:
    """Period end as ISO text. Stripe moved it onto the subscription items in API version 2025-03-31."""
    period_end = subscription.get("current_period_end")
    if not period_end:
        items = (subscription.get("items") or {}).get("data") or []
        ends = [item.get("current_period_end") for item in items if item.get("current_period_end")]
        period_end = max(ends) if ends else None
    return datetime.fromtimestamp(period_end, timezone.utc).isoformat() if period_end else None


def invoice_subscription_id(invoice: Any) -> Optional[str]:
    """Stripe moved invoice.subscription under invoice.parent in API version 2025-03-31."""
    parent = invoice.get("parent") or {}
    details = parent.get("subscription_details") or {}
    return invoice.get("subscription") or details.get("subscription")


async def activate_subscription(user_id: str, plan_id: str, subscription_id: Optional[str]) -> None:
    if not await db.users.find_one({"user_id": user_id}):
        # A late Stripe event must not bring back records of a deleted account.
        logging.error(f"Payment event for unknown user {user_id}, subscription {subscription_id}")
        return
    current = await db.subscriptions.find_one({"user_id": user_id}, {"_id": 0})
    if subscription_id and current and current.get("stripe_subscription_id") == subscription_id:
        # Stripe repeats events. A repeat must not undo a later cancellation.
        return
    now = datetime.now(timezone.utc)
    changes = {
        "status": "active",
        "plan_id": plan_id,
        "cancel_at_period_end": False,
        "ended_at": None,
        "subscription_started_at": now.isoformat(),
        "current_period_end": (now + timedelta(days=30)).isoformat(),
        "updated_at": now.isoformat(),
    }
    if subscription_id:
        changes["stripe_subscription_id"] = subscription_id
    await db.subscriptions.update_one({"user_id": user_id}, {"$set": changes}, upsert=True)
    logging.info(f"Subscription activated for user {user_id}")


async def live_stripe_subscriptions(user_id: str, expire_open_checkouts: bool = False) -> List[Any]:
    """Every subscription this user bought that Stripe can still charge, asked from Stripe itself.

    Our own record keeps only the latest subscription, so past checkouts are searched too.
    """
    record = await db.subscriptions.find_one({"user_id": user_id}, {"_id": 0}) or {}
    subscription_ids = [record.get("stripe_subscription_id")]

    transactions = await db.payment_transactions.find({"user_id": user_id}, {"_id": 0}).to_list(None)
    for transaction in transactions:
        subscription_id = transaction.get("stripe_subscription_id")
        if not subscription_id and transaction.get("payment_status") != "expired":
            session_id = transaction["session_id"]
            session = await asyncio.to_thread(stripe.checkout.Session.retrieve, session_id)
            subscription_id = session.get("subscription")
            changes = {"stripe_subscription_id": subscription_id} if subscription_id else {}
            if session.get("status") == "open" and expire_open_checkouts:
                # Two open checkout pages could both be paid.
                await asyncio.to_thread(stripe.checkout.Session.expire, session_id)
                changes = {"payment_status": "expired"}
            elif session.get("status") == "expired":
                changes = {"payment_status": "expired"}
            if changes:
                await db.payment_transactions.update_one({"session_id": session_id}, {"$set": changes})
        subscription_ids.append(subscription_id)

    live = []
    for subscription_id in dict.fromkeys(filter(None, subscription_ids)):
        subscription = await asyncio.to_thread(stripe.Subscription.retrieve, subscription_id)
        if subscription.get("status") not in ENDED_STRIPE_STATUSES:
            live.append(subscription)
    return live


@api_router.get("/subscription/checkout/status/{session_id}")
async def get_checkout_status(session_id: str, request: Request):
    """Check payment status and update subscription"""
    owner = owner_query(await get_current_user(request))
    transaction = await db.payment_transactions.find_one({"session_id": session_id, **owner}, {"_id": 0})
    if not transaction:
        raise HTTPException(status_code=404, detail="Checkout not found")
    configure_stripe()

    try:
        session = await asyncio.to_thread(stripe.checkout.Session.retrieve, session_id)
    except stripe.error.StripeError as e:
        logging.error(f"Checkout status error: {e}")
        raise HTTPException(status_code=400, detail="Could not check this payment")

    if transaction.get("payment_status") != session.payment_status:
        await db.payment_transactions.update_one(
            {"session_id": session_id},
            {"$set": {
                "payment_status": session.payment_status,
                "stripe_subscription_id": session.get("subscription"),
                "updated_at": now_iso(),
            }}
        )
        if session.payment_status == "paid":
            await activate_subscription(owner["user_id"], transaction["plan_id"], session.get("subscription"))

    return {
        "status": session.status,
        "payment_status": session.payment_status,
        "amount_total": session.amount_total,
        "currency": session.currency
    }


async def _handle_checkout_completed(data: dict):
    """Process checkout.session.completed event"""
    session_id = data.get("id")
    subscription_id = data.get("subscription")
    metadata = data.get("metadata") or {}
    if metadata.get("kind") == "shop":
        await deliver_purchase(data)
        return
    if data.get("payment_status") == "unpaid":
        # A bank payment is still clearing. Stripe sends another event when it succeeds.
        return

    await db.payment_transactions.update_one(
        {"session_id": session_id},
        {"$set": {
            "payment_status": "paid",
            "stripe_subscription_id": subscription_id,
            "updated_at": now_iso()
        }}
    )

    user_id = metadata.get("user_id")
    if user_id:
        await activate_subscription(user_id, metadata.get("plan_id", "standard"), subscription_id)


async def _update_live_record(subscription_id: Optional[str], changes: Dict[str, Any]) -> None:
    """Apply a Stripe event, unless Stripe already told us this subscription ended."""
    if not subscription_id:
        return
    record = {"stripe_subscription_id": subscription_id}
    # Records from before 2026-12-25 have no ended_at at all, which also means "not ended".
    for still_open in ({"ended_at": None}, {"ended_at": {"$exists": False}}):
        await db.subscriptions.update_one({**record, **still_open}, {"$set": {**changes, "updated_at": now_iso()}})


async def _handle_subscription_updated(data: dict):
    """Process customer.subscription.updated event"""
    if data.get("status") in ENDED_STRIPE_STATUSES:
        await _handle_subscription_cancelled(data)
        return
    changes = {
        "status": data.get("status"),
        "cancel_at_period_end": bool(data.get("cancel_at_period_end") or data.get("cancel_at")),
    }
    period_end = stripe_period_end(data)
    if period_end:
        changes["current_period_end"] = period_end
    await _update_live_record(data.get("id"), changes)


async def _handle_subscription_cancelled(data: dict):
    """Process customer.subscription.deleted: Stripe will not charge this subscription again."""
    await _update_live_record(data.get("id"), {"status": "cancelled", "ended_at": now_iso()})


async def _handle_invoice_result(data: dict, new_status: str):
    """Process invoice payment success/failure"""
    await _update_live_record(invoice_subscription_id(data), {"status": new_status})


_WEBHOOK_HANDLERS = {
    "checkout.session.completed": _handle_checkout_completed,
    "customer.subscription.updated": _handle_subscription_updated,
    "customer.subscription.deleted": _handle_subscription_cancelled,
    "checkout.session.async_payment_succeeded": _handle_checkout_completed,
    "checkout.session.async_payment_failed": _handle_payment_failed,
    "checkout.session.expired": _handle_page_expired,
    "charge.refunded": _handle_charge_refunded,
    "charge.dispute.closed": _handle_dispute_closed,
}


@api_router.post("/webhook/stripe")
async def stripe_webhook(request: Request):
    """Handle Stripe webhooks for subscriptions"""
    
    configure_stripe()  # An error answer makes Stripe send the event again later.
    try:
        body = await request.body()
        webhook_secret = os.environ.get("STRIPE_WEBHOOK_SECRET")
        if not webhook_secret:
            logging.error("STRIPE_WEBHOOK_SECRET not configured — rejecting webhook")
            raise HTTPException(status_code=400, detail="Webhook secret not configured")
        sig_header = request.headers.get("stripe-signature")
        try:
            payload = stripe.Webhook.construct_event(body, sig_header, webhook_secret)
        except (ValueError, stripe.error.SignatureVerificationError):
            raise HTTPException(status_code=400, detail="Invalid webhook signature")
        event_type = payload.get("type", "")
        data = payload.get("data", {}).get("object", {})
        
        logging.info(f"Stripe webhook received: {event_type}")
        
        handler = _WEBHOOK_HANDLERS.get(event_type)
        # A payment report must not overlap the same owner deleting their account.
        user_id = (data.get("metadata") or {}).get("user_id")
        async with user_lock(user_id) if user_id else nullcontext():
            if handler:
                await handler(data)
            elif event_type == "invoice.payment_succeeded":
                await _handle_invoice_result(data, "active")
            elif event_type == "invoice.payment_failed":
                await _handle_invoice_result(data, "past_due")
        
        return {"status": "success", "event": event_type}
    except HTTPException:
        raise
    except Exception as e:
        logging.error(f"Webhook error: {e}")
        raise HTTPException(status_code=500, detail="Webhook processing failed")


@api_router.post("/subscription/cancel")
async def cancel_subscription(request: Request):
    """Stop all future charges in Stripe first, then update our record."""
    user = await get_current_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated")

    record = await db.subscriptions.find_one({"user_id": user.user_id}, {"_id": 0})
    if not record or record.get("ended_at"):
        raise HTTPException(status_code=404, detail="No subscription found")

    owner = {"user_id": user.user_id}
    never_paid = record.get("status") in {"trial", "trial_expired"}
    if never_paid and not await db.payment_transactions.find_one(owner):
        await db.subscriptions.update_one(owner, {"$set": {
            "status": "cancelled", "ended_at": now_iso(), "updated_at": now_iso()
        }})
        return {"message": "Trial cancelled", "status": "cancelled", "cancel_at_period_end": False}

    configure_stripe()
    period_ends = []
    try:
        live = await live_stripe_subscriptions(user.user_id)
        for subscription in live:
            if subscription.get("status") in {"active", "trialing"}:
                # Already paid for: keep access until the period ends, with no renewal.
                updated = await asyncio.to_thread(
                    stripe.Subscription.modify, subscription["id"], cancel_at_period_end=True
                )
                period_ends.append(stripe_period_end(updated) or record.get("current_period_end"))
            else:
                # A payment is overdue: end it now so Stripe stops retrying the card.
                await asyncio.to_thread(stripe.Subscription.cancel, subscription["id"])
    except stripe.error.StripeError as e:
        logging.error(f"Stripe cancellation failed for user {user.user_id}: {e}")
        raise HTTPException(
            status_code=502,
            detail="We could not confirm the cancellation, so your plan may still renew. Please try again or contact support.",
        )

    if not live and not never_paid and not record.get("stripe_subscription_id"):
        logging.error(f"User {user.user_id} has a paid plan with no Stripe subscription on file")
        raise HTTPException(
            status_code=409,
            detail="We could not find your payment record, so nothing was cancelled. Please contact support.",
        )

    if period_ends:
        period_end = max(filter(None, period_ends), default=None)
        changes = {"status": "active", "cancel_at_period_end": True, "current_period_end": period_end}
        message = "Your plan will not renew"
    else:
        changes = {"status": "cancelled", "cancel_at_period_end": False, "ended_at": now_iso()}
        message = "Subscription cancelled"
    await db.subscriptions.update_one(owner, {"$set": {**changes, "updated_at": now_iso()}})

    return {
        "message": message,
        "status": changes["status"],
        "cancel_at_period_end": changes["cancel_at_period_end"],
        "current_period_end": changes.get("current_period_end"),
    }


# Only the newest save is ever opened. A few older ones stay, in case one is needed back.
KEPT_VERSIONS = 5
MAX_SAVED_ITEMS = 100


CHANGED_ELSEWHERE = "This was changed on another phone, computer or tab after you opened it here."


def refuse_if_changed(current: Optional[Dict[str, Any]], base: Optional[str]) -> None:
    """base is the created_at of the save the screen started from, or empty when it saw none.
    Pages from before this rule do not send it, and are let through."""
    if base is None or not current:
        return
    try:
        started, stored = (datetime.fromisoformat(str(value).replace("Z", "+00:00")) for value in (base, current["created_at"]))
    except ValueError:
        started, stored = base, None
    if started != stored:
        raise HTTPException(status_code=412, detail={"message": CHANGED_ELSEWHERE, "saved_at": str(current["created_at"])})


async def newest(collection: str, query: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    return await db[collection].find_one(query, {"_id": 0}, sort=[("created_at", -1)])


async def save_version(collection: str, record: BaseModel, fields: Dict[str, Any], keep: int = KEPT_VERSIONS,
                       query: Optional[Dict[str, Any]] = None) -> None:
    """Store a record with its owner, then drop all but the newest ones that match."""
    await db[collection].insert_one({**serialize_doc(record.model_dump()), **fields})
    await db[collection].keep_newest(query or fields, keep)


# Truck Design endpoints
@api_router.post("/truck-designs", response_model=TruckDesign)
async def create_truck_design(
    input: TruckDesignCreate, request: Request, truck_id: Optional[str] = None, base: Optional[str] = None,
):
    design_obj = TruckDesign(**input.model_dump())
    doc = serialize_doc(design_obj.model_dump())
    
    # One design per truck: update it, or create it on the first save.
    owner = await check_truck(owner_query(await get_current_user(request)), truck_id)
    await refuse_unowned_upgrades(owner["user_id"], input)
    refuse_if_changed(await newest("truck_designs", truck_query(owner, truck_id)), base)
    await db.truck_designs.update_one(truck_query(owner, truck_id), {"$set": {**doc, **owner}}, upsert=True)
    
    return design_obj

@api_router.get("/truck-designs", response_model=List[TruckDesign])
async def get_truck_designs(request: Request):
    # If authenticated, get user's designs; otherwise get all
    user = await get_current_user(request)
    query = owner_query(user)
    designs = await db.truck_designs.find(query, {"_id": 0}).to_list(100)
    return [deserialize_doc(d) for d in designs]

@api_router.get("/truck-designs/latest", response_model=Optional[TruckDesign])
async def get_latest_truck_design(request: Request, truck_id: Optional[str] = None):
    user = await get_current_user(request)
    query = truck_query(owner_query(user), truck_id)
    design = await db.truck_designs.find_one(query, {"_id": 0}, sort=[("created_at", -1)])
    return deserialize_doc(design) if design else None


# Recipe endpoints
def name_key(value: Any) -> str:
    """Two names that differ only in capitals or outer spaces are the same name."""
    return str(value or "").strip().lower()


async def write_recipe(
    owner: Dict[str, str], recipe: Recipe, updating: bool, replace: bool, base: Optional[str] = None,
) -> Recipe:
    saved = await db.recipes.find(owner).to_list()
    if updating:
        current = next((old for old in saved if old["id"] == recipe.id), None)
        if not current:
            raise HTTPException(status_code=404, detail="Recipe not found")
        refuse_if_changed(current, base)
    same = [old["id"] for old in saved if old["id"] != recipe.id and name_key(old["name"]) == name_key(recipe.name)]
    if same and not replace:
        raise HTTPException(
            status_code=409,
            detail=f"You already have a recipe called {recipe.name.strip()}. Replace it, or use another name.",
        )
    if not updating and not same and len(saved) >= MAX_SAVED_ITEMS:
        raise HTTPException(status_code=409, detail=f"You can keep {MAX_SAVED_ITEMS} recipes. Delete one to add another.")
    document = {**serialize_doc(recipe.model_dump()), **owner}
    if updating:
        await db.recipes.update_one({"id": recipe.id, **owner}, {"$set": document})
    else:
        await db.recipes.insert_one(document)
    for recipe_id in same:
        await db.recipes.delete_one({"id": recipe_id, **owner})
    return recipe


@api_router.post("/recipes", response_model=Recipe)
async def create_recipe(input: RecipeCreate, request: Request, replace: bool = False):
    """A new recipe. A name already in use is refused unless the owner chose to replace it."""
    owner = owner_query(await get_current_user(request))
    return await write_recipe(owner, Recipe(**input.model_dump()), updating=False, replace=replace)


@api_router.put("/recipes/{recipe_id}", response_model=Recipe)
async def update_recipe(
    recipe_id: str, input: RecipeCreate, request: Request, replace: bool = False, base: Optional[str] = None,
):
    owner = owner_query(await get_current_user(request))
    return await write_recipe(owner, Recipe(**input.model_dump(), id=recipe_id), updating=True, replace=replace, base=base)


@api_router.delete("/recipes/{recipe_id}")
async def delete_recipe(recipe_id: str, request: Request):
    owner = owner_query(await get_current_user(request))
    if not (await db.recipes.delete_one({"id": recipe_id, **owner})).deleted_count:
        raise HTTPException(status_code=404, detail="Recipe not found")
    return {"deleted": True}


@api_router.get("/recipes", response_model=List[Recipe])
async def get_recipes(request: Request):
    user = await get_current_user(request)
    query = owner_query(user)
    recipes = await db.recipes.find(query, {"_id": 0}).sort("created_at", -1).to_list(100)
    return [deserialize_doc(r) for r in recipes]

@api_router.get("/recipes/latest", response_model=Optional[Recipe])
async def get_latest_recipe(request: Request):
    user = await get_current_user(request)
    query = owner_query(user)
    recipe = await db.recipes.find_one(
        query,
        {"_id": 0},
        sort=[("created_at", -1)],
    )
    return deserialize_doc(recipe) if recipe else None


# Customer Profile endpoints
@api_router.post("/customer-profiles", response_model=CustomerProfile)
async def create_customer_profile(input: CustomerProfileCreate, request: Request, base: Optional[str] = None):
    profile_obj = CustomerProfile(**input.model_dump())
    owner = owner_query(await get_current_user(request))
    refuse_if_changed(await newest("customer_profiles", owner), base)
    await save_version("customer_profiles", profile_obj, owner)
    return profile_obj

@api_router.get("/customer-profiles", response_model=List[CustomerProfile])
async def get_customer_profiles(request: Request):
    user = await get_current_user(request)
    query = owner_query(user)
    profiles = await db.customer_profiles.find(query, {"_id": 0}).to_list(100)
    return [deserialize_doc(p) for p in profiles]

@api_router.get("/customer-profiles/latest", response_model=Optional[CustomerProfile])
async def get_latest_customer_profile(request: Request):
    user = await get_current_user(request)
    query = owner_query(user)
    profile = await db.customer_profiles.find_one(query, {"_id": 0}, sort=[("created_at", -1)])
    return deserialize_doc(profile) if profile else None


# Signature Dish endpoints
@api_router.post("/dishes", response_model=SignatureDish)
async def create_dish(input: SignatureDishCreate, request: Request, base: Optional[str] = None):
    dish_obj = SignatureDish(**input.model_dump())
    owner = owner_query(await get_current_user(request))
    refuse_if_changed(await newest("dishes", owner), base)
    await save_version("dishes", dish_obj, owner)
    return dish_obj

@api_router.get("/dishes", response_model=List[SignatureDish])
async def get_dishes(request: Request):
    user = await get_current_user(request)
    query = owner_query(user)
    dishes = await db.dishes.find(query, {"_id": 0}).to_list(100)
    return [deserialize_doc(d) for d in dishes]

@api_router.get("/dishes/latest", response_model=Optional[SignatureDish])
async def get_latest_dish(request: Request):
    user = await get_current_user(request)
    query = owner_query(user)
    dish = await db.dishes.find_one(query, {"_id": 0}, sort=[("created_at", -1)])
    return deserialize_doc(dish) if dish else None


# Assessment endpoints
@api_router.post("/assessments", response_model=Assessment)
async def create_assessment(input: AssessmentCreate, request: Request):
    assessment_obj = Assessment(**input.model_dump())
    await save_version("assessments", assessment_obj, owner_query(await get_current_user(request)))
    return assessment_obj

@api_router.get("/assessments", response_model=List[Assessment])
async def get_assessments(request: Request):
    user = await get_current_user(request)
    query = owner_query(user)
    assessments = await db.assessments.find(query, {"_id": 0}).to_list(100)
    return [deserialize_doc(a) for a in assessments]


# Break-Even endpoints
KEPT_SCENARIOS = 20


async def newest_per_name(collection: str, query: Dict[str, Any], field: str) -> List[Dict[str, Any]]:
    """Newest first, one record for each name. Older saves from before that rule are left out."""
    records = await db[collection].find(query, {"_id": 0}).sort("created_at", -1).to_list(None)
    newest: Dict[str, Dict[str, Any]] = {}
    for record in records:
        newest.setdefault(name_key(record.get(field)), record)
    return list(newest.values())


def work_out_break_even(fixed: float, price: float, cost: float, days: int, customers: int) -> tuple:
    """(plates to break even, plates sold, net profit) in whole cents, like analyzeBreakEven in
    frontend/src/lib/breakEven.mjs. Plates to break even is None when a plate makes no money."""
    def cents(value: float) -> int:
        # The screen's roundMoney: 15 digits first (1.005 * 100 is 100.49999999999999 inside the computer),
        # then halves go up. So a price typed as 37.285 counts as $37.29, which is what the screen shows.
        return int(Decimal(f"{value * 100:.15g}").quantize(Decimal(1), rounding=ROUND_HALF_UP))

    fixed_cents, margin = cents(fixed), cents(price) - cents(cost)
    sales = days * customers
    units = math.ceil(fixed_cents / margin) if margin > 0 else None
    return units, sales, (float(sales) * margin - fixed_cents) / 100


def named(records: List[Dict[str, Any]], field: str, value: Any) -> Optional[Dict[str, Any]]:
    return next((record for record in records if name_key(record.get(field)) == name_key(value)), None)


async def delete_named(collection: str, owner: Dict[str, str], field: str, value: Any, keep: Optional[str] = None) -> None:
    for record in await db[collection].find(owner).to_list(None):
        if name_key(record.get(field)) == name_key(value) and record["id"] != keep:
            await db[collection].delete_one({"id": record["id"], **owner})


@api_router.post("/break-even", response_model=BreakEvenScenario)
async def create_break_even_scenario(input: BreakEvenScenarioCreate, request: Request, base: Optional[str] = None):
    """One scenario for each name: saving a name again replaces it."""
    units, sales, profit = work_out_break_even(
        input.fixed_expenses, input.avg_menu_price, input.avg_cost_per_plate,
        input.operating_days, input.avg_customers_per_day,
    )
    scenario_obj = BreakEvenScenario(
        **{**input.model_dump(), "break_even_units": units, "projected_sales": sales, "net_profit": profit}
    )
    owner = owner_query(await get_current_user(request))
    saved = await newest_per_name("break_even_scenarios", owner, "name")
    replaced = named(saved, "name", scenario_obj.name)
    refuse_if_changed(replaced, base)
    if not replaced and len(saved) >= KEPT_SCENARIOS:
        raise HTTPException(status_code=409, detail=f"You can keep {KEPT_SCENARIOS} versions. Delete one to add another.")
    document = {**serialize_doc(scenario_obj.model_dump()), **owner}
    await db.break_even_scenarios.insert_one(document)
    await delete_named("break_even_scenarios", owner, "name", scenario_obj.name, keep=scenario_obj.id)
    return scenario_obj

@api_router.get("/break-even", response_model=List[BreakEvenScenario])
async def get_break_even_scenarios(request: Request):
    owner = owner_query(await get_current_user(request))
    return [deserialize_doc(s) for s in await newest_per_name("break_even_scenarios", owner, "name")]

@api_router.delete("/break-even/{scenario_id}")
async def delete_break_even_scenario(scenario_id: str, request: Request):
    owner = owner_query(await get_current_user(request))
    scenario = await db.break_even_scenarios.find_one({"id": scenario_id, **owner})
    if not scenario:
        raise HTTPException(status_code=404, detail="Scenario not found")
    await delete_named("break_even_scenarios", owner, "name", scenario["name"])
    return {"deleted": True}

@api_router.get("/break-even/latest", response_model=Optional[BreakEvenScenario])
async def get_latest_break_even(request: Request):
    user = await get_current_user(request)
    query = owner_query(user)
    scenario = await db.break_even_scenarios.find_one(query, {"_id": 0}, sort=[("created_at", -1)])
    return deserialize_doc(scenario) if scenario else None


# Permit endpoints
@api_router.post("/permits", response_model=Permit)
async def create_permit(input: PermitCreate, request: Request):
    permit_obj = Permit(**input.model_dump())
    owner = owner_query(await get_current_user(request))
    if await db.permits.count_documents(owner) >= MAX_SAVED_ITEMS:
        raise HTTPException(status_code=409, detail=f"You can keep {MAX_SAVED_ITEMS} permits. Remove one to add another.")
    await db.permits.insert_one({**serialize_doc(permit_obj.model_dump()), **owner})
    return permit_obj

@api_router.get("/permits", response_model=List[Permit])
async def get_permits(request: Request):
    user = await get_current_user(request)
    query = owner_query(user)
    permits = await db.permits.find(query, {"_id": 0}).sort("created_at", -1).to_list(100)
    return [deserialize_doc(p) for p in permits]

@api_router.patch("/permits/{permit_id}", response_model=Permit)
async def update_permit(
    permit_id: str, request: Request, input: Optional[PermitUpdate] = None,
    # Pages loaded before fields could be edited send only the status, in the address.
    status: Optional[Literal["pending", "in_progress", "complete"]] = None,
):
    query = {"id": permit_id, **owner_query(await get_current_user(request))}
    sent = input.model_dump(exclude_unset=True) if input else {}
    if status:
        sent["status"] = status
    # A null name, category, status or notes changes nothing. A null due date clears it.
    changes = {key: value for key, value in sent.items() if value is not None or key == "due_date"}
    result = await db.permits.update_one(query, {"$set": {**changes, "updated_at": now_iso()}})
    if not result.matched_count:
        raise HTTPException(status_code=404, detail="Permit not found")
    return deserialize_doc(await db.permits.find_one(query, {"_id": 0}))


@api_router.delete("/permits/{permit_id}")
async def delete_permit(permit_id: str, request: Request):
    user = await get_current_user(request)
    result = await db.permits.delete_one({"id": permit_id, **owner_query(user)})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Permit not found")
    return {"deleted": True}


# Kitchen Layout endpoints
@api_router.post("/kitchen-layouts", response_model=KitchenLayout)
async def create_kitchen_layout(
    input: KitchenLayoutCreate, request: Request, truck_id: Optional[str] = None, base: Optional[str] = None,
):
    layout = KitchenLayout(**input.model_dump())
    owner = owner_query(await get_current_user(request))
    fields = await check_truck(owner, truck_id)
    refuse_if_changed(await newest("kitchen_layouts", truck_query(owner, truck_id)), base)
    await save_version("kitchen_layouts", layout, fields, query=truck_query(owner, truck_id))
    return layout

@api_router.get("/kitchen-layouts/latest", response_model=Optional[KitchenLayout])
async def get_latest_kitchen_layout(request: Request, truck_id: Optional[str] = None):
    user = await get_current_user(request)
    layout = await db.kitchen_layouts.find_one(truck_query(owner_query(user), truck_id), {"_id": 0}, sort=[("created_at", -1)])
    return deserialize_doc(layout) if layout else None


# Startup budget endpoints
@api_router.post("/startup-budgets", response_model=StartupBudget)
async def create_startup_budget(
    input: StartupBudgetCreate, request: Request, truck_id: Optional[str] = None, base: Optional[str] = None,
):
    owner = await require_everything(request)
    fields = await check_truck(owner, truck_id)
    refuse_if_changed(await newest("startup_budgets", truck_query(owner, truck_id)), base)
    budget = StartupBudget(**input.model_dump())
    await save_version("startup_budgets", budget, fields, query=truck_query(owner, truck_id))
    return budget

@api_router.get("/startup-budgets/latest", response_model=Optional[StartupBudget])
async def get_latest_startup_budget(request: Request, truck_id: Optional[str] = None):
    owner = await require_everything(request)
    budget = await db.startup_budgets.find_one(truck_query(owner, truck_id), {"_id": 0}, sort=[("created_at", -1)])
    return deserialize_doc(budget) if budget else None


# Scaled Batch endpoints
KEPT_BATCHES = 20
EQUIPMENT_BUILD = "Equipment Build"  # The Equipment Showroom saves its list here under this name.


@api_router.post("/scaled-batches", response_model=ScaledBatch)
async def create_scaled_batch(input: ScaledBatchCreate, request: Request, base: Optional[str] = None):
    batch_obj = ScaledBatch(**input.model_dump())
    owner = owner_query(await get_current_user(request))
    if input.recipe_name == EQUIPMENT_BUILD:
        build = {**owner, "recipe_name": EQUIPMENT_BUILD}
        refuse_if_changed(await newest("scaled_batches", build), base)
        await save_version("scaled_batches", batch_obj, owner, query=build)
    else:
        await save_version("scaled_batches", batch_obj, owner, KEPT_BATCHES, {**owner, "recipe_name": {"$ne": EQUIPMENT_BUILD}})
    return batch_obj

@api_router.get("/scaled-batches", response_model=List[ScaledBatch])
async def get_scaled_batches(request: Request):
    user = await get_current_user(request)
    query = owner_query(user)
    batches = await db.scaled_batches.find(query, {"_id": 0}).sort("created_at", -1).to_list(100)
    return [deserialize_doc(b) for b in batches]

@api_router.get("/scaled-batches/latest", response_model=Optional[ScaledBatch])
async def get_latest_scaled_batch(request: Request):
    user = await get_current_user(request)
    query = owner_query(user)
    batch = await db.scaled_batches.find_one(query, {"_id": 0}, sort=[("created_at", -1)])
    return deserialize_doc(batch) if batch else None


@api_router.delete("/scaled-batches/{batch_id}")
async def delete_scaled_batch(batch_id: str, request: Request):
    owner = owner_query(await get_current_user(request))
    if not (await db.scaled_batches.delete_one({"id": batch_id, **owner})).deleted_count:
        raise HTTPException(status_code=404, detail="Saved batch not found")
    return {"deleted": True}


# Payroll Plan endpoints
@api_router.post("/payroll-plans", response_model=PayrollPlan)
async def create_payroll_plan(input: PayrollPlanCreate, request: Request, base: Optional[str] = None):
    owner = owner_query(await get_current_user(request))
    plan = PayrollPlan(
        location=input.location,
        crew_schedule=input.crew_schedule,
        weekly_minutes=sum(member.weekly_minutes() for member in input.crew_schedule),
        base_wages_cents=sum(member.base_wages_cents() for member in input.crew_schedule),
    )
    current = {**owner, "schema_version": PAYROLL_PLAN_VERSION}
    saved = await newest_per_name("payroll_plans", current, "location")
    replaced = named(saved, "location", plan.location)
    refuse_if_changed(replaced, base)
    if not replaced and len(saved) >= MAX_SAVED_ITEMS:
        raise HTTPException(status_code=409, detail=f"You can keep {MAX_SAVED_ITEMS} payroll plans. Delete one to add another.")
    # One plan for each truck or location. The new one is stored before the old one goes.
    await db.payroll_plans.insert_one({**serialize_doc(plan.model_dump()), **owner})
    await delete_named("payroll_plans", current, "location", plan.location, keep=plan.id)
    return plan


def payroll_plan_query(user: Optional[User]) -> Dict[str, Any]:
    # The previous UI saved sample crew and totals. Only load explicitly entered plans.
    return {**owner_query(user), "schema_version": PAYROLL_PLAN_VERSION}


@api_router.get("/payroll-plans", response_model=List[PayrollPlan])
async def get_payroll_plans(request: Request):
    query = payroll_plan_query(await get_current_user(request))
    return [deserialize_doc(p) for p in await newest_per_name("payroll_plans", query, "location")]


@api_router.get("/payroll-plans/latest", response_model=Optional[PayrollPlan])
async def get_latest_payroll_plan(request: Request):
    query = payroll_plan_query(await get_current_user(request))
    plan = await db.payroll_plans.find_one(query, {"_id": 0}, sort=[("created_at", -1)])
    return deserialize_doc(plan) if plan else None


@api_router.delete("/payroll-plans/{plan_id}")
async def delete_payroll_plan(plan_id: str, request: Request):
    query = payroll_plan_query(await get_current_user(request))
    plan = await db.payroll_plans.find_one({"id": plan_id, **query})
    if not plan:
        raise HTTPException(status_code=404, detail="Payroll plan not found")
    await delete_named("payroll_plans", query, "location", plan["location"])
    return {"deleted": True}


async def refuse_one_too_many(collection: str, owner: Dict[str, str], field: str, value: int, what: str) -> None:
    """One record is kept for each module or question, up to MAX_SAVED_ITEMS of them."""
    saved = {record.get(field) for record in await db[collection].find(owner).to_list(None)}
    if value not in saved and len(saved) >= MAX_SAVED_ITEMS:
        raise HTTPException(status_code=409, detail=f"You can keep {MAX_SAVED_ITEMS} {what}.")


# Training Progress endpoints
@api_router.post("/training-progress", response_model=TrainingProgress)
async def create_training_progress(input: TrainingProgressCreate, request: Request):
    progress_obj = TrainingProgress(**input.model_dump())
    if input.completed:
        progress_obj.completed_at = datetime.now(timezone.utc)
    owner = owner_query(await get_current_user(request))
    await refuse_one_too_many("training_progress", owner, "module_id", input.module_id, "training records")
    await save_version("training_progress", progress_obj, owner, 1, {**owner, "module_id": input.module_id})
    return progress_obj

@api_router.get("/training-progress", response_model=List[TrainingProgress])
async def get_training_progress(request: Request):
    user = await get_current_user(request)
    query = owner_query(user)
    progress = await db.training_progress.find(query, {"_id": 0}).sort("created_at", -1).to_list(100)
    return [deserialize_doc(p) for p in progress]


# Launch checklist: one per owner, replaced each time it is saved.
@api_router.get("/launch-checklist", response_model=LaunchChecklist)
async def get_launch_checklist(request: Request):
    owner = owner_query(await get_current_user(request))
    return await db.launch_checklists.find_one(owner, {"_id": 0}) or LaunchChecklist()


@api_router.put("/launch-checklist", response_model=LaunchChecklist)
async def save_launch_checklist(input: LaunchChecklist, request: Request):
    owner = owner_query(await get_current_user(request))
    await db.launch_checklists.update_one(owner, {"$set": {**input.model_dump(mode="json"), **owner}}, upsert=True)
    return input


@api_router.patch("/launch-checklist", response_model=LaunchChecklist)
async def change_launch_checklist(input: LaunchChecklistChange, request: Request):
    owner = owner_query(await get_current_user(request))
    # Someone leaving the page sends all their last ticks at once; one_write_at_a_time lines them up.
    saved = await db.launch_checklists.find_one(owner, {"_id": 0}) or {}
    done = [step for step in dict.fromkeys([*(saved.get("done") or []), *input.check]) if step not in input.uncheck]
    launch_date = input.launch_date if "launch_date" in input.model_fields_set else saved.get("launch_date")
    if len(done) > 60:
        raise HTTPException(status_code=422, detail="Done can hold at most 60 entries.")
    changed = LaunchChecklist(done=done, launch_date=launch_date)
    await db.launch_checklists.update_one(owner, {"$set": {**changed.model_dump(mode="json"), **owner}}, upsert=True)
    return changed


# Simulation Progress endpoints
@api_router.post("/simulation-progress", response_model=SimulationProgress)
async def create_simulation_progress(input: SimulationProgressCreate, request: Request):
    sim_obj = SimulationProgress(**input.model_dump())
    owner = owner_query(await get_current_user(request))
    await refuse_one_too_many("simulation_progress", owner, "scenario_id", input.scenario_id, "practice answers")
    await save_version("simulation_progress", sim_obj, owner, 1, {**owner, "scenario_id": input.scenario_id})
    return sim_obj

@api_router.get("/simulation-progress", response_model=List[SimulationProgress])
async def get_simulation_progress(request: Request):
    user = await get_current_user(request)
    query = owner_query(user)
    progress = await db.simulation_progress.find(query, {"_id": 0}).to_list(100)
    return [deserialize_doc(p) for p in progress]


@api_router.delete("/simulation-progress")
async def clear_simulation_progress(request: Request):
    """Start practice over."""
    await db.simulation_progress.delete_many(owner_query(await get_current_user(request)))
    return {"deleted": True}


# Training Document endpoints
# Every account shares one small server disk.
MAX_TRAINING_DOCUMENTS = 25
MAX_TRAINING_STORAGE = 14_000_000  # characters of base64, about 10 MB of files


@api_router.post("/training-documents", response_model=TrainingDocumentDetails)
async def create_training_document(input: TrainingDocumentCreate, request: Request):
    owner = owner_query(await get_current_user(request))
    # Limit per-document payload to ~2.5MB of base64 to prevent abuse
    if len(input.data_url) > 3_500_000:
        raise HTTPException(status_code=413, detail="File too large. Max 2MB.")
    stored = await db.training_documents.find(owner).to_list(None)
    if len(stored) >= MAX_TRAINING_DOCUMENTS or (
        sum(len(doc["data_url"]) for doc in stored) + len(input.data_url) > MAX_TRAINING_STORAGE
    ):
        raise HTTPException(status_code=413, detail="Your document space is full. Delete a file, then upload this one.")
    doc_obj = TrainingDocument(**input.model_dump())
    doc = serialize_doc(doc_obj.model_dump())
    doc.update(owner)
    await db.training_documents.insert_one(doc)
    return doc_obj

@api_router.get("/training-documents", response_model=List[TrainingDocumentDetails])
async def list_training_documents(request: Request):
    user = await get_current_user(request)
    query = owner_query(user)
    docs = await db.training_documents.find(query, {"_id": 0, "data_url": 0}).sort("created_at", -1).to_list(100)
    return [deserialize_doc(d) for d in docs]

@api_router.get("/training-documents/{doc_id}", response_model=TrainingDocument)
async def open_training_document(doc_id: str, request: Request):
    owner = owner_query(await get_current_user(request))
    doc = await db.training_documents.find_one({"id": doc_id, **owner}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    return deserialize_doc(doc)

@api_router.patch("/training-documents/{doc_id}", response_model=TrainingDocumentDetails)
async def update_training_document(doc_id: str, input: TrainingDocumentUpdate, request: Request):
    query = {"id": doc_id, **owner_query(await get_current_user(request))}
    changes = {key: value for key, value in input.model_dump().items() if value is not None}
    if changes:
        await db.training_documents.update_one(query, {"$set": changes})
    doc = await db.training_documents.find_one(query, {"_id": 0, "data_url": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    return deserialize_doc(doc)


@api_router.delete("/training-documents/{doc_id}")
async def delete_training_document(doc_id: str, request: Request):
    user = await get_current_user(request)
    query = {"id": doc_id, **owner_query(user)}
    result = await db.training_documents.delete_one(query)
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Document not found")
    return {"deleted": True}


# ==================== SUMMARY ====================

def crew_pay_counted(break_even: Dict[str, Any]) -> Optional[float]:
    """The month of crew pay inside a break-even plan. None when its bills are only a total."""
    lines = break_even.get("fixed_costs")
    if lines is None:
        return None
    return next((line.get("amount") or 0 for line in lines if name_key(line.get("label")) in ("crew pay", "crew wages")), 0)


@api_router.get("/summary")
async def read_summary(request: Request, truck_id: Optional[str] = None):
    """One small answer for the home screen: where each tool stands. Missing parts are null."""
    owner = owner_query(await get_current_user(request))
    await check_truck(owner, truck_id)
    truck = truck_query(owner, truck_id)

    async def latest(collection: str, query: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        return await db[collection].find_one(query, {"_id": 0}, sort=[("created_at", -1)])

    async def every(collection: str) -> List[Dict[str, Any]]:
        return await db[collection].find(owner, {"_id": 0}).sort("created_at", -1).to_list(None)

    design = await latest("truck_designs", truck)
    kitchen = await latest("kitchen_layouts", truck)
    equipment = await latest("scaled_batches", {**owner, "recipe_name": EQUIPMENT_BUILD})
    customers = await latest("customer_profiles", owner)
    dish = await latest("dishes", owner)
    recipes = await every("recipes")
    versions = await newest_per_name("break_even_scenarios", owner, "name")
    break_even = versions[0] if versions else None
    crew_plans = await newest_per_name("payroll_plans", {**owner, "schema_version": PAYROLL_PLAN_VERSION}, "location")
    permits = await every("permits")
    checklist = await db.launch_checklists.find_one(owner, {"_id": 0})
    training = await every("training_progress")
    practice = await every("simulation_progress")
    return {
        "design": design and {
            "vehicle": design.get("base_model"), "paint_id": design.get("paint_id"), "name": design.get("business_name"),
        },
        "kitchen": kitchen and {"pieces": len(kitchen.get("equipment") or []), "cost": kitchen.get("estimated_cost")},
        "equipment": equipment and {
            # Saved before quantities were checked, one could be anything.
            "items": sum(int(min(as_amount(item.get("quantity")) or 1, 1_000_000))
                         for item in equipment.get("ingredients") or []),
            "cost": equipment.get("total_batch_cost"),
        },
        "customers": customers and {"groups": customers.get("archetypes") or []},
        "dish": dish and {"name": dish.get("name")},
        "recipes": {
            "count": len(recipes), "name": recipes[0]["name"], "cost_per_serving": recipes[0]["cost_per_serving"],
        } if recipes else None,
        "break_even": break_even and {
            **{key: break_even.get(key) for key in ("break_even_units", "operating_days", "net_profit")},
            "crew_pay": crew_pay_counted(break_even), "name": break_even.get("name"), "versions": len(versions),
        },
        # All trucks and locations together.
        "payroll": {
            "weekly_cents": sum(weekly_pay_cents(plan["crew_schedule"]) for plan in crew_plans),
            "people": sum(len(plan["crew_schedule"]) for plan in crew_plans), "plans": len(crew_plans),
        } if crew_plans else None,
        "permits": {
            "total": len(permits),
            "approved": sum(permit["status"] == "complete" for permit in permits),
            "due_dates": sorted(p["due_date"] for p in permits if p["status"] != "complete" and p.get("due_date")),
        } if permits else None,
        "checklist": checklist and {
            "done": checklist.get("done") or [], "launch_date": checklist.get("launch_date"),
        },
        "training": {"done": sum(bool(item.get("completed")) for item in training)} if training else None,
        "practice": {
            "answered": len(practice), "right": sum(bool(item.get("is_correct")) for item in practice),
        } if practice else None,
    }


# Include the router in the main app
app.include_router(api_router)

# Assumed production frontend; override with FRONTEND_URL (no code change needed).
FRONTEND_URL = os.environ.get("FRONTEND_URL", "https://apollo.bcappz.com").strip().rstrip("/")

DEFAULT_CORS_ORIGINS = (
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    FRONTEND_URL,
)


def parse_cors_origins(raw_origins: str | None = None) -> list[str]:
    configured = raw_origins
    if configured is None:
        configured = os.environ.get("CORS_ORIGINS", "")

    origins = [origin.strip().rstrip("/") for origin in configured.split(",") if origin.strip()]
    return list(dict.fromkeys([*origins, *DEFAULT_CORS_ORIGINS]))


def allowed_origin(candidate: Any) -> Optional[str]:
    """Return the bare origin (scheme://host[:port]) if it is on the CORS allowlist, else None."""
    if not isinstance(candidate, str):
        return None
    try:
        parts = urlsplit(candidate.strip())
        port = parts.port
    except ValueError:
        return None
    if parts.scheme not in ("http", "https") or not parts.hostname or parts.username or parts.password:
        return None
    host = parts.hostname.lower()
    origin = f"{parts.scheme}://{host}" + (f":{port}" if port else "")
    return origin if origin in {o.lower() for o in cors_origins} else None


cors_origins = parse_cors_origins()

# Uploads carry files. Nothing else the app saves comes near the smaller limit.
MAX_BODY_BYTES = 512_000
MAX_UPLOAD_BYTES = 4_000_000
UPLOAD_PATHS = {"/api/training-documents", "/api/truck-designs"}


@app.exception_handler(InvalidDocument)
async def refuse_impossible_values(request: Request, error: InvalidDocument):
    if isinstance(error, InvalidText):
        detail = "Some of the text has a broken character in it. Retype it and try again."
    else:
        detail = "One of the numbers cannot be saved. Check them and try again."
    return JSONResponse({"detail": detail}, status_code=422)


FIELD_LABELS = {"new_password": "New password", "data_url": "File", "batch_yield": "Servings"}


def plain_problem(problem: Dict[str, Any]) -> str:
    """One validation problem as a sentence that names the field."""
    names = [part for part in problem.get("loc", ())[1:] if isinstance(part, str)]
    field = names[-1] if names else ""
    label = FIELD_LABELS.get(field) or field.replace("_", " ").capitalize() or "What was sent"
    kind, limits = problem.get("type", ""), problem.get("ctx") or {}
    if kind == "missing":
        return f"{label} is missing."
    if field == "email":
        return "Email: enter a full email address, like name@example.com."
    if kind == "string_too_short":
        return f"{label} is empty."
    if kind == "string_too_long":
        return f"{label} can be at most {limits.get('max_length')} characters."
    if kind == "entry_too_big":
        return f"{label}: one entry is too long."
    if kind == "bad_amount":
        return f"{label}: amounts and prices must be numbers, zero or more."
    if kind == "too_long":
        return f"{label} can hold at most {limits.get('max_length')} entries."
    if kind == "value_error" and field.endswith("password"):
        message = str(problem.get("msg", "")).removeprefix("Value error, ")
        return f"{message.replace('Password', label, 1)}."
    for key, words in (("ge", "at least"), ("gt", "more than"), ("le", "at most"), ("lt", "less than")):
        if key in limits:
            limit = limits[key]
            if isinstance(limit, float) and limit.is_integer():
                limit = int(limit)
            return f"{label} must be {words} {limit:,}."
    return f"{label} is not filled in correctly."


@app.exception_handler(RequestValidationError)
async def explain_bad_request(request: Request, error: RequestValidationError):
    problems = list(dict.fromkeys(plain_problem(problem) for problem in error.errors()))
    return JSONResponse({"detail": " ".join(problems[:3])}, status_code=422)


@app.middleware("http")
async def guard_changes(request: Request, call_next):
    """Refuse oversized requests, and changes sent from other websites with an owner's cookie."""
    if request.method in {"POST", "PUT", "PATCH", "DELETE"}:
        origin = request.headers.get("origin")
        if origin is not None and not allowed_origin(origin):
            return JSONResponse({"detail": "This website is not allowed to make changes"}, status_code=403)
        length = request.headers.get("content-length")
        if length is None and "transfer-encoding" in request.headers:
            return JSONResponse({"detail": "Content-Length required"}, status_code=411)
        limit = MAX_UPLOAD_BYTES if request.url.path in UPLOAD_PATHS else MAX_BODY_BYTES
        if length is not None and int(length) > limit:
            return JSONResponse({"detail": "That is too large to save"}, status_code=413)
    return await call_next(request)


app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)
