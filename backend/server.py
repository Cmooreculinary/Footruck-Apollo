from fastapi import FastAPI, APIRouter, HTTPException, Request, Response
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from sqlite_motor import AsyncSQLiteClient
from contextlib import asynccontextmanager
import asyncio
import os
import logging
import re
import time
from pathlib import Path
from pydantic import BaseModel, EmailStr, Field, ConfigDict, StringConstraints, field_validator
from typing import Annotated, List, Literal, Optional, Dict, Any
import uuid
from urllib.parse import urlsplit
from datetime import datetime, timezone, timedelta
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

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")


# ==================== AUTH MODELS ====================

class User(BaseModel):
    model_config = ConfigDict(extra="ignore")
    user_id: str
    email: str
    name: str
    picture: Optional[str] = None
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


async def get_current_user(request: Request) -> Optional[User]:
    """Get current user by decoding the JWT session token."""
    session_token = request.cookies.get("session_token")

    if not session_token:
        auth_header = request.headers.get("Authorization")
        if auth_header and auth_header.startswith("Bearer "):
            session_token = auth_header[7:]

    if not session_token:
        return None

    try:
        from jose import jwt, JWTError
        secret = jwt_secret()
        payload = jwt.decode(session_token, secret, algorithms=["HS256"])
        user_id: str = payload.get("user_id")
        if not user_id:
            return None
    except Exception:
        return None

    user_doc = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    if not user_doc:
        return None

    return User(**user_doc)


# ==================== STRIPE SUBSCRIPTION MODELS ====================

# Subscription plans - NEVER accept prices from frontend
SUBSCRIPTION_PLANS = {
    "standard": {
        "name": "Standard",
        "first_month_price": 10.00,
        "regular_price": 14.00,
        "stripe_price_id": os.environ.get("FOODTRUCK_STANDARD_PRICE_ID", "price_1TEEq1HAM0vSVVVHrdIhHNWE"),
        "features": ["All 14 Apollo modules", "Equipment Showroom", "Recipe Builder with PDF export"]
    },
    "pro": {
        "name": "Pro", 
        "first_month_price": 15.00,
        "regular_price": 20.00,
        "stripe_price_id": os.environ.get("FOODTRUCK_PRO_PRICE_ID", "price_1TEErmHAM0vSVVVHp1OvOsGx"),
        "features": ["Everything in Standard", "Kitchen Builder Pro", "Paint Shop premium wraps", "Priority support"]
    }
}

class SubscriptionRequest(BaseModel):
    plan_id: str
    origin_url: str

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
    primary_color: str
    accent_color: str
    finish_type: str
    texture_type: Optional[str] = None
    business_name: str
    base_model: Optional[str] = None
    paint_id: Optional[int] = Field(default=None, ge=1, le=30)
    split_pattern: Optional[str] = None
    wrap_id: Optional[str] = None
    wrap_opacity: Optional[float] = None
    lettering_font: Optional[str] = None
    lettering_color: Optional[str] = None
    lettering_size: Optional[int] = None
    lettering_x: Optional[float] = None
    lettering_y: Optional[float] = None
    lettering_outline: Optional[str] = None
    letter_spacing: Optional[str] = None
    awning: Optional[str] = None
    awning_color: Optional[str] = None
    lights_color: Optional[str] = None
    signage_illuminated: Optional[bool] = None
    racing_stripe_color: Optional[str] = None
    racing_stripe_width: Optional[str] = None
    accessories: Optional[List[str]] = None
    logo_url: Optional[str] = None
    logo_x: Optional[float] = None
    logo_y: Optional[float] = None
    logo_scale: Optional[float] = None
    logo_rotation: Optional[float] = None
    serving_window: Optional[str] = None
    wheels: Optional[str] = None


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
    name: str
    prep_time: int = Field(ge=0)
    cook_time: int = Field(ge=0)
    batch_yield: int = Field(ge=1)
    cost_per_serving: float = Field(ge=0)
    ingredients: List[Dict[str, Any]]
    steps: List[Dict[str, Any]]
    waste_percent: float = Field(default=5, ge=0, le=100)


class CustomerProfile(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    archetypes: List[str]
    age_range: List[int]
    income_level: int
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class CustomerProfileCreate(BaseModel):
    archetypes: List[str]
    age_range: List[int]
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
    name: Optional[str] = ""
    narrative: str
    primary_component: str
    x_factor: str
    flavor_profiles: List[str]
    status: Literal["draft", "published"] = "draft"


class Assessment(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    progress: int = 0
    answers: Dict[str, Any] = {}
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class AssessmentCreate(BaseModel):
    progress: int
    answers: Dict[str, Any] = {}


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
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class BreakEvenScenarioCreate(BaseModel):
    name: str = "Untitled Scenario"
    fixed_expenses: float
    avg_menu_price: float
    avg_cost_per_plate: float
    operating_days: int
    avg_customers_per_day: int
    break_even_units: Optional[int] = None  # None: price does not cover plate cost
    projected_sales: int
    net_profit: float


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
    name: str
    category: Literal["federal", "state", "health", "fire", "city", "county"]
    status: Literal["pending", "in_progress", "complete"] = "pending"
    due_date: Optional[str] = None
    notes: str = ""


class PlacedEquipment(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(max_length=120)
    equipmentId: str = Field(max_length=80)
    x: float
    y: float
    rotation: int = 0


class KitchenLayoutCreate(BaseModel):
    truck_model: str = Field(min_length=1, max_length=80)
    equipment: List[PlacedEquipment] = Field(max_length=200)


class KitchenLayout(KitchenLayoutCreate):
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
    recipe_name: str
    target_servings: int
    total_batch_cost: float
    cost_per_unit: float
    prep_time_hours: float
    ingredients: List[Dict[str, Any]]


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
    module_title: str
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
    selected_answer: str
    is_correct: bool
    progress_percent: int
    revenue: float = 0
    satisfaction: int = 0


class TrainingDocument(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    category: str = "general"  # safety, service, emergency, general
    file_type: str  # mime type, e.g. application/pdf
    size: int  # bytes
    data_url: str  # base64 data URL (kept small: <2MB validated client side)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class TrainingDocumentCreate(BaseModel):
    name: str
    category: str = "general"
    file_type: str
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
    return {"message": "Foodtruck Apollo API v1.0", "status": "healthy"}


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
        or await db.users.find_one({"email": normalize_email(email)}, {"_id": 0})
        or await db.users.find_one(
            {"email": {"$regex": f"^{re.escape(normalize_email(email))}$", "$options": "i"}}, {"_id": 0}
        )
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


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str
    name: str = Field(max_length=120)

    @field_validator("password")
    @classmethod
    def check_password(cls, value: str) -> str:
        if len(value) < MIN_PASSWORD_LENGTH:
            raise ValueError(f"Password must be at least {MIN_PASSWORD_LENGTH} characters")
        if len(value.encode("utf-8")) > MAX_PASSWORD_BYTES:
            raise ValueError("Password is too long")
        return value

class LoginRequest(BaseModel):
    email: str
    password: str

def create_session_token(user_id: str) -> str:
    from jose import jwt
    secret = jwt_secret()
    payload = {
        "user_id": user_id,
        "exp": datetime.now(timezone.utc) + timedelta(days=7)
    }
    return jwt.encode(payload, secret, algorithm="HS256")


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
        max_age=7 * 24 * 60 * 60,
    )


@api_router.post("/auth/register")
async def register(body: RegisterRequest, response: Response):
    """Register a new user with email and password"""
    from passlib.hash import bcrypt
    email = normalize_email(body.email)
    if await find_user_by_email(email):
        raise HTTPException(status_code=400, detail="Email already registered")
    user_id = f"user_{uuid.uuid4().hex[:12]}"
    await db.users.insert_one({
        "user_id": user_id,
        "email": email,
        "name": body.name,
        "password_hash": bcrypt.hash(body.password),
        "created_at": datetime.now(timezone.utc).isoformat()
    })
    session_token = create_session_token(user_id)
    set_session_cookie(response, session_token)
    return {"user_id": user_id, "email": email, "name": body.name}

@api_router.post("/auth/login")
async def login(body: LoginRequest, response: Response):
    """Login with email and password"""
    from passlib.hash import bcrypt
    email = normalize_email(body.email)
    if len(recent_failed_logins(email)) >= MAX_FAILED_LOGINS:
        raise HTTPException(status_code=429, detail="Too many failed sign-ins. Wait 15 minutes and try again.")
    user = await find_user_by_email(body.email)
    password_hash = (user or {}).get("password_hash")
    if not password_hash or not bcrypt.verify(body.password, password_hash):
        record_failed_login(email)
        raise HTTPException(status_code=401, detail="Invalid email or password")
    _failed_logins.pop(email, None)
    session_token = create_session_token(user["user_id"])
    set_session_cookie(response, session_token)
    return {"user_id": user["user_id"], "email": user["email"], "name": user.get("name")}

@api_router.get("/auth/me")
async def get_current_user_endpoint(request: Request):
    """Get current authenticated user"""
    user = await get_current_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated")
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


# ==================== SUBSCRIPTION ENDPOINTS ====================

@api_router.get("/subscription/plans")
async def get_subscription_plans():
    """Get available subscription plans"""
    return {"plans": SUBSCRIPTION_PLANS}


@api_router.post("/subscription/start-trial")
async def start_trial(request: Request):
    """Start a 24-hour free trial"""
    user = await get_current_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Login required to start trial")
    
    body = await request.json()
    plan_id = body.get("plan_id")
    
    if plan_id not in SUBSCRIPTION_PLANS:
        raise HTTPException(status_code=400, detail="Invalid plan")
    
    # Check if user already has a subscription or trial
    existing = await db.subscriptions.find_one({"user_id": user.user_id}, {"_id": 0})
    if existing:
        return {
            "message": "Trial already started or subscription exists",
            "subscription": existing
        }
    
    # Create trial subscription
    now = datetime.now(timezone.utc)
    trial_ends = now + timedelta(hours=24)
    
    subscription = {
        "user_id": user.user_id,
        "email": user.email,
        "plan_id": plan_id,
        "status": "trial",
        "trial_started_at": now.isoformat(),
        "trial_ends_at": trial_ends.isoformat(),
        "created_at": now.isoformat(),
        "updated_at": now.isoformat()
    }
    
    await db.subscriptions.insert_one(subscription)
    subscription.pop("_id", None)
    
    return {
        "message": f"24-hour trial started for {SUBSCRIPTION_PLANS[plan_id]['name']} plan",
        "subscription": subscription
    }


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


@api_router.post("/subscription/checkout")
async def create_checkout_session(request: Request):
    """Create Stripe checkout session for subscription"""
    
    user = await get_current_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Login required")
    
    body = await request.json()
    plan_id = body.get("plan_id")
    origin_url = body.get("origin_url")
    
    if plan_id not in SUBSCRIPTION_PLANS:
        raise HTTPException(status_code=400, detail="Invalid plan")
    
    if not origin_url:
        raise HTTPException(status_code=400, detail="Origin URL required")

    # Never build Stripe redirect URLs from an unchecked, caller-supplied origin.
    origin_url = allowed_origin(origin_url)
    if not origin_url:
        raise HTTPException(status_code=400, detail="Origin URL not allowed")
    
    plan = SUBSCRIPTION_PLANS[plan_id]
    price_id = plan.get("stripe_price_id")
    
    if not price_id:
        raise HTTPException(status_code=500, detail="Price ID not configured for this plan")
    
    configure_stripe()
    await refuse_second_subscription(user.user_id)

    # Create checkout session with subscription mode
    success_url = f"{origin_url}/pricing?session_id={{CHECKOUT_SESSION_ID}}&success=true"
    cancel_url = f"{origin_url}/pricing?cancelled=true"
    
    try:
        session = await asyncio.to_thread(
            stripe.checkout.Session.create,
            mode="subscription",
            payment_method_types=["card"],
            line_items=[{
                "price": price_id,
                "quantity": 1
            }],
            success_url=success_url,
            cancel_url=cancel_url,
            customer_email=user.email,
            metadata={
                "user_id": user.user_id,
                "email": user.email,
                "plan_id": plan_id
            },
            subscription_data={
                "metadata": {
                    "user_id": user.user_id,
                    "plan_id": plan_id
                }
            }
        )
        
        # Create payment transaction record
        transaction = {
            "id": str(uuid.uuid4()),
            "user_id": user.user_id,
            "email": user.email,
            "plan_id": plan_id,
            "amount": plan["regular_price"],
            "currency": "usd",
            "session_id": session.id,
            "payment_status": "pending",
            "metadata": {"price_id": price_id},
            "created_at": datetime.now(timezone.utc).isoformat(),
            "updated_at": datetime.now(timezone.utc).isoformat()
        }
        await db.payment_transactions.insert_one(transaction)
        
        return {"url": session.url, "session_id": session.id}
        
    except stripe.error.StripeError as e:
        raise HTTPException(status_code=400, detail=str(e))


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


async def refuse_second_subscription(user_id: str) -> None:
    try:
        live = await live_stripe_subscriptions(user_id, expire_open_checkouts=True)
    except stripe.error.StripeError as e:
        logging.error(f"Could not check existing subscriptions for user {user_id}: {e}")
        raise HTTPException(status_code=502, detail="We could not reach the payment service. You were not charged. Please try again.")
    if live:
        raise HTTPException(
            status_code=409,
            detail="You already have a paid plan, so we did not start a second one. Contact support to change plans.",
        )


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
    await db.subscriptions.update_one(
        {"stripe_subscription_id": subscription_id, "ended_at": None},
        {"$set": {**changes, "updated_at": now_iso()}}
    )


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
    "customer.subscription.canceled": _handle_subscription_cancelled,
}


@api_router.post("/webhook/stripe")
async def stripe_webhook(request: Request):
    """Handle Stripe webhooks for subscriptions"""
    
    api_key = os.environ.get("STRIPE_API_KEY")
    if not api_key:
        return {"status": "error", "message": "Stripe not configured"}
    
    stripe.api_key = api_key
    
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


# Truck Design endpoints
@api_router.post("/truck-designs", response_model=TruckDesign)
async def create_truck_design(input: TruckDesignCreate, request: Request):
    design_obj = TruckDesign(**input.model_dump())
    doc = serialize_doc(design_obj.model_dump())
    
    # One design per account: update it, or create it on the first save.
    owner = owner_query(await get_current_user(request))
    await db.truck_designs.update_one(owner, {"$set": {**doc, **owner}}, upsert=True)
    
    return design_obj

@api_router.get("/truck-designs", response_model=List[TruckDesign])
async def get_truck_designs(request: Request):
    # If authenticated, get user's designs; otherwise get all
    user = await get_current_user(request)
    query = owner_query(user)
    designs = await db.truck_designs.find(query, {"_id": 0}).to_list(100)
    return [deserialize_doc(d) for d in designs]

@api_router.get("/truck-designs/latest", response_model=Optional[TruckDesign])
async def get_latest_truck_design(request: Request):
    user = await get_current_user(request)
    query = owner_query(user)
    design = await db.truck_designs.find_one(query, {"_id": 0}, sort=[("created_at", -1)])
    return deserialize_doc(design) if design else None


# Recipe endpoints
@api_router.post("/recipes", response_model=Recipe)
async def create_recipe(input: RecipeCreate, request: Request):
    recipe_obj = Recipe(**input.model_dump())
    doc = serialize_doc(recipe_obj.model_dump())
    doc.update(owner_query(await get_current_user(request)))
    await db.recipes.insert_one(doc)
    return recipe_obj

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
async def create_customer_profile(input: CustomerProfileCreate, request: Request):
    profile_obj = CustomerProfile(**input.model_dump())
    doc = serialize_doc(profile_obj.model_dump())
    doc.update(owner_query(await get_current_user(request)))
    await db.customer_profiles.insert_one(doc)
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
async def create_dish(input: SignatureDishCreate, request: Request):
    dish_obj = SignatureDish(**input.model_dump())
    doc = serialize_doc(dish_obj.model_dump())
    doc.update(owner_query(await get_current_user(request)))
    await db.dishes.insert_one(doc)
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
    doc = serialize_doc(assessment_obj.model_dump())
    doc.update(owner_query(await get_current_user(request)))
    await db.assessments.insert_one(doc)
    return assessment_obj

@api_router.get("/assessments", response_model=List[Assessment])
async def get_assessments(request: Request):
    user = await get_current_user(request)
    query = owner_query(user)
    assessments = await db.assessments.find(query, {"_id": 0}).to_list(100)
    return [deserialize_doc(a) for a in assessments]


# Break-Even endpoints
@api_router.post("/break-even", response_model=BreakEvenScenario)
async def create_break_even_scenario(input: BreakEvenScenarioCreate, request: Request):
    scenario_obj = BreakEvenScenario(**input.model_dump())
    doc = serialize_doc(scenario_obj.model_dump())
    doc.update(owner_query(await get_current_user(request)))
    await db.break_even_scenarios.insert_one(doc)
    return scenario_obj

@api_router.get("/break-even", response_model=List[BreakEvenScenario])
async def get_break_even_scenarios(request: Request):
    user = await get_current_user(request)
    query = owner_query(user)
    scenarios = await db.break_even_scenarios.find(query, {"_id": 0}).sort("created_at", -1).to_list(100)
    return [deserialize_doc(s) for s in scenarios]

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
    doc = serialize_doc(permit_obj.model_dump())
    doc.update(owner_query(await get_current_user(request)))
    await db.permits.insert_one(doc)
    return permit_obj

@api_router.get("/permits", response_model=List[Permit])
async def get_permits(request: Request):
    user = await get_current_user(request)
    query = owner_query(user)
    permits = await db.permits.find(query, {"_id": 0}).sort("created_at", -1).to_list(100)
    return [deserialize_doc(p) for p in permits]

@api_router.patch("/permits/{permit_id}")
async def update_permit(permit_id: str, status: Literal["pending", "in_progress", "complete"], request: Request):
    user = await get_current_user(request)
    query = {"id": permit_id, **owner_query(user)}
    result = await db.permits.update_one(
        query,
        {"$set": {"status": status, "updated_at": datetime.now(timezone.utc).isoformat()}}
    )
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Permit not found")
    return {"message": "Permit updated"}


@api_router.delete("/permits/{permit_id}")
async def delete_permit(permit_id: str, request: Request):
    user = await get_current_user(request)
    result = await db.permits.delete_one({"id": permit_id, **owner_query(user)})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Permit not found")
    return {"deleted": True}


# Kitchen Layout endpoints
@api_router.post("/kitchen-layouts", response_model=KitchenLayout)
async def create_kitchen_layout(input: KitchenLayoutCreate, request: Request):
    layout = KitchenLayout(**input.model_dump())
    doc = serialize_doc(layout.model_dump())
    doc.update(owner_query(await get_current_user(request)))
    await db.kitchen_layouts.insert_one(doc)
    return layout

@api_router.get("/kitchen-layouts/latest", response_model=Optional[KitchenLayout])
async def get_latest_kitchen_layout(request: Request):
    user = await get_current_user(request)
    layout = await db.kitchen_layouts.find_one(owner_query(user), {"_id": 0}, sort=[("created_at", -1)])
    return deserialize_doc(layout) if layout else None


# Scaled Batch endpoints
@api_router.post("/scaled-batches", response_model=ScaledBatch)
async def create_scaled_batch(input: ScaledBatchCreate, request: Request):
    batch_obj = ScaledBatch(**input.model_dump())
    doc = serialize_doc(batch_obj.model_dump())
    doc.update(owner_query(await get_current_user(request)))
    await db.scaled_batches.insert_one(doc)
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


# Payroll Plan endpoints
@api_router.post("/payroll-plans", response_model=PayrollPlan)
async def create_payroll_plan(input: PayrollPlanCreate, request: Request):
    owner = owner_query(await get_current_user(request))
    plan = PayrollPlan(
        location=input.location,
        crew_schedule=input.crew_schedule,
        weekly_minutes=sum(member.weekly_minutes() for member in input.crew_schedule),
        base_wages_cents=sum(member.base_wages_cents() for member in input.crew_schedule),
    )
    await db.payroll_plans.insert_one({**serialize_doc(plan.model_dump()), **owner})
    return plan


def payroll_plan_query(user: Optional[User]) -> Dict[str, Any]:
    # The previous UI saved sample crew and totals. Only load explicitly entered plans.
    return {**owner_query(user), "schema_version": PAYROLL_PLAN_VERSION}


@api_router.get("/payroll-plans", response_model=List[PayrollPlan])
async def get_payroll_plans(request: Request):
    query = payroll_plan_query(await get_current_user(request))
    plans = await db.payroll_plans.find(query, {"_id": 0}).to_list(100)
    return [deserialize_doc(p) for p in plans]


@api_router.get("/payroll-plans/latest", response_model=Optional[PayrollPlan])
async def get_latest_payroll_plan(request: Request):
    query = payroll_plan_query(await get_current_user(request))
    plan = await db.payroll_plans.find_one(query, {"_id": 0}, sort=[("created_at", -1)])
    return deserialize_doc(plan) if plan else None


# Training Progress endpoints
@api_router.post("/training-progress", response_model=TrainingProgress)
async def create_training_progress(input: TrainingProgressCreate, request: Request):
    progress_obj = TrainingProgress(**input.model_dump())
    if input.completed:
        progress_obj.completed_at = datetime.now(timezone.utc)
    doc = serialize_doc(progress_obj.model_dump())
    doc.update(owner_query(await get_current_user(request)))
    await db.training_progress.insert_one(doc)
    return progress_obj

@api_router.get("/training-progress", response_model=List[TrainingProgress])
async def get_training_progress(request: Request):
    user = await get_current_user(request)
    query = owner_query(user)
    progress = await db.training_progress.find(query, {"_id": 0}).sort("created_at", -1).to_list(100)
    return [deserialize_doc(p) for p in progress]


# Simulation Progress endpoints
@api_router.post("/simulation-progress", response_model=SimulationProgress)
async def create_simulation_progress(input: SimulationProgressCreate, request: Request):
    sim_obj = SimulationProgress(**input.model_dump())
    doc = serialize_doc(sim_obj.model_dump())
    doc.update(owner_query(await get_current_user(request)))
    await db.simulation_progress.insert_one(doc)
    return sim_obj

@api_router.get("/simulation-progress", response_model=List[SimulationProgress])
async def get_simulation_progress(request: Request):
    user = await get_current_user(request)
    query = owner_query(user)
    progress = await db.simulation_progress.find(query, {"_id": 0}).to_list(100)
    return [deserialize_doc(p) for p in progress]


# Training Document endpoints
@api_router.post("/training-documents", response_model=TrainingDocument)
async def create_training_document(input: TrainingDocumentCreate, request: Request):
    # Limit per-document payload to ~2.5MB of base64 to prevent abuse
    if len(input.data_url) > 3_500_000:
        raise HTTPException(status_code=413, detail="File too large. Max 2MB.")
    doc_obj = TrainingDocument(**input.model_dump())
    doc = serialize_doc(doc_obj.model_dump())
    doc.update(owner_query(await get_current_user(request)))
    await db.training_documents.insert_one(doc)
    return doc_obj

@api_router.get("/training-documents", response_model=List[TrainingDocument])
async def list_training_documents(request: Request):
    user = await get_current_user(request)
    query = owner_query(user)
    docs = await db.training_documents.find(query, {"_id": 0}).sort("created_at", -1).to_list(100)
    return [deserialize_doc(d) for d in docs]

@api_router.delete("/training-documents/{doc_id}")
async def delete_training_document(doc_id: str, request: Request):
    user = await get_current_user(request)
    query = {"id": doc_id, **owner_query(user)}
    result = await db.training_documents.delete_one(query)
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Document not found")
    return {"deleted": True}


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
