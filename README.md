# Foodtruck Apollo

Foodtruck Apollo is a full-stack food truck planning application. The React
frontend includes design, menu, staffing, permitting, and financial tools. The
FastAPI backend provides authentication, persistence, and Stripe subscription
endpoints.

## Repository Layout

- `frontend/`: React 19 and Vite application
- `backend/`: FastAPI application and pytest suite
- `edge/`: the Cloudflare Worker in front of the site and the API (`node --test edge/*.test.mjs`)
- `backend/Dockerfile`, `backend/fly.toml`: Fly.io backend deployment
- `.github/workflows/`: manual deploys (`fly-backend.yml`, `cloudflare.yml`)
- `docs/equipment-sources.md`: where every equipment size and price in `frontend/src/config/equipment.js` comes from
- `frontend/src/fonts/`: the app's own copies of its fonts, with their licenses. No page asks Google for fonts.
- `frontend/src/config/legal.js`: set `LEGAL_DRAFT` to `false` once a lawyer has approved the privacy policy and terms

Historical mockups, generated reports, and retired design assets are kept
outside this application repository.

## Prerequisites

- Node.js 20.19
- Python 3.11
- SQLite (bundled with Python)

## First-Time Setup

```bash
make setup
```

This installs frontend dependencies, creates `backend/.venv`, installs Python
dependencies, and creates local `.env` files from the checked-in examples.
Review both environment files before running the application.

## Run Locally

Start the API:

```bash
make backend
```

In another terminal, start the frontend:

```bash
make frontend
```

The frontend runs at `http://localhost:5173` and the API runs at
`http://localhost:8000`.

## Verify

```bash
make test
make build
```

The normal backend suite runs isolated unit tests and skips live API tests.
To run integration tests against a configured API:

```bash
RUN_API_TESTS=1 BACKEND_URL=http://localhost:8000 make test
```

Optional integration test variables:

- `TEST_SESSION_TOKEN` and `TEST_USER_ID`: session credentials for an existing
  user; the `/api/auth/me` tests are skipped without them.
- `FRONTEND_URL`: frontend deployment URL; the truck image tests are skipped
  without it because those PNGs are frontend static assets.

## Deployment

A Cloudflare Worker (`edge/worker.js`) is the front door. It serves the website and
forwards `/api` to the server named in `API_ORIGIN`, so both share one address and sign-in
works on phones without a custom domain. Until `API_ORIGIN` is set, accounts are off: people use
every free tool signed out, and their work is kept in their own browser. It is deployed one of two ways:

- With the built site bundled: the manual `Deploy to Cloudflare` workflow (`wrangler.jsonc`,
  where `API_ORIGIN` is switched on after the server is deployed).
- Through the Cloudflare API without bundled files: it reads them from KV (`SITE_KV`), filled
  on first use from `STATIC_ORIGIN` at the commit `STATIC_REF`. That commit must hold the
  built files and an `asset-manifest.json` listing them.

Preview address: https://footruck-apollo.cmoorenigeria.workers.dev

The server is the Fly.io app `bca-foodtruck-apollo-api` (org `blue-collar-appz`), deployed by
the manual `Deploy backend to Fly.io` workflow. The deploy needs only the `FLY_API_TOKEN`
repository secret.

- Leave the `VITE_BACKEND_URL` repository variable unset, so the site calls `/api` on its own address.
- A new website address must be added to `CORS_ORIGINS` in `backend/fly.toml`, or saving is refused.
- Other repository variables: `VITE_SITE_URL` and `VITE_SUPPORT_URL` (Help / Contact link,
  falls back to https://bcappz.com). For a new domain, also update `frontend/public/sitemap.xml`
  and `frontend/public/robots.txt`.

The backend runs on exactly one Fly machine and stores SQLite data on the volume mounted
at `/var/data`. Do not move `SQLITE_PATH` off the volume or user data is lost on deploy.
The machine stops when idle and wakes on the next request.

Secrets live on Fly, never in Git. The deploy workflow creates `JWT_SECRET` if it is missing.
The shop is off, so Stripe keys are not needed yet; before switching it on, set `STRIPE_API_KEY`
and `STRIPE_WEBHOOK_SECRET` with `fly secrets set --app bca-foodtruck-apollo-api`.
The one price ($12 for a year, one payment, no renewal) lives in `SHOP_ITEMS` in `backend/server.py`.
`SHOP_ENABLED=1` puts it on sale and starts the 24-hour trial, asks for an account to use the tools, and
makes saved work view-only when time runs out. Set `ANTHROPIC_API_KEY` first: the year includes panel reviews. Until then the free tools stay open. Monthly plans are no longer sold.
Stripe Managed Payments must be switched on in the Stripe Dashboard first; it adds and files the sales tax.

**Stripe webhook.** Point one endpoint at `/api/webhook/stripe`, set its API version to the one in
`stripe.api_version` for the pinned SDK, and send these events: `checkout.session.completed`,
`checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `charge.refunded`,
`charge.dispute.closed`, `customer.subscription.updated`, `customer.subscription.deleted`,
`invoice.payment_succeeded`, `invoice.payment_failed`.

**Before changing to a key from another Stripe account,** make sure nobody is still paying through the old one.
A key only sees its own account, so with the new key an old subscriber's Cancel button cannot stop their charges.
