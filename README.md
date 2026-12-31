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

Public address: https://foodtruckapollo.pages.dev (Cloudflare Pages project `foodtruckapollo`, with
`edge/worker.js` uploaded as `_worker.js`). The first address,
https://footruck-apollo.cmoorenigeria.workers.dev, still works. Both read the same built files, so
change `STATIC_REF` in both. They share accounts, but work saved without an account stays on the
address where it was made.

The server is the Fly.io app `bca-foodtruck-apollo-api` (org `blue-collar-appz`), deployed by
the manual `Deploy backend to Fly.io` workflow. The deploy needs only the `FLY_API_TOKEN`
repository secret.

- Leave the `VITE_BACKEND_URL` repository variable unset, so the site calls `/api` on its own address.
- A new website address must be added to `CORS_ORIGINS` in `backend/fly.toml`, or saving is refused.
- Work saved without an account lives in the browser, under the one website address it was made at.
  It does not follow the site to a new address (for example from the preview address to `apollo.bcappz.com`).
  Before a move, tell people: open **On this device** at the old address, press **Download a copy**, then at
  the new address open it again and press **Restore from a copy**. Keep the old address up until they have.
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
`checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.refunded`,
`charge.dispute.closed`, `customer.subscription.updated`, `customer.subscription.deleted`,
`invoice.payment_succeeded`, `invoice.payment_failed`.

**Before changing to a key from another Stripe account,** make sure nobody is still paying through the old one.
A key only sees its own account, so with the new key an old subscriber's Cancel button cannot stop their charges.

## Back up and restore

Everything customers saved is in one file on the server: `/var/data/footruck_apollo.sqlite3`.
**Never copy that file by hand while the app is running.** The copy can be damaged and look fine.
Use `scripts/backup_database.py`, which makes a whole copy even while people are saving.

**The easy way:** GitHub, Actions, **Back up Foodtruck Apollo**, Run workflow. It copies the live data,
proves the copy opens and saves in a fresh server (`scripts/restore_drill.py`), and keeps the newest
three copies in `/var/data/backups` on the server. They share a disk with the live data, so they do
not help if that disk is lost; Fly's own daily snapshots, listed at the end of the run, are for that.
For a copy kept somewhere else, use the steps below.

The Fly commands below have **not been run by hand** yet. Correct these steps if a command differs.
You need the `fly` tool, signed in, and a terminal open in this project's folder.

### Make a backup

1. Wake the server: open the website's address followed by `/api/` in a browser.
2. Send the script to the server. Run `fly ssh sftp shell --app bca-foodtruck-apollo-api`, type
   `put scripts/backup_database.py /tmp/backup_database.py`, then press Ctrl+D.
3. Make the copy:
   `fly ssh console --app bca-foodtruck-apollo-api -C "python /tmp/backup_database.py /var/data/footruck_apollo.sqlite3 --dir /var/data/backups"`
   It prints the new file's name, the number of rows, and a long code (SHA-256). Keep all three.
4. Copy it off the server, putting the real file name in place of `NAME`:
   `fly ssh sftp get /var/data/backups/NAME NAME --app bca-foodtruck-apollo-api`
5. Prove the copy: `python3 scripts/backup_database.py --check NAME`.
   It must say `integrity ok`, with the same row count and code as step 3.
6. Remove the copy from the server, so it does not fill the disk:
   `fly ssh console --app bca-foodtruck-apollo-api -C "rm /var/data/backups/NAME"`

The file holds customers' personal details. Keep it somewhere private, never in this project or on GitHub.

### Restore a backup

Anything saved after the backup was made will be gone. Accounts deleted since then come back and
must be deleted again, and password changes since then are undone.

**A year bought after the backup is forgotten too, and Stripe keeps the money.** The app has no way yet
to give that year back (see `docs/work-orders.md`). Before you invite customers back, open Stripe, list the
payments made since the backup, and refund each one so the buyer can buy again.

1. Check the backup first: `python3 scripts/backup_database.py --check NAME`. Stop if it fails.
2. Make a backup of the server as it is now (above), in case you need to go back.
3. Find the machine's ID: `fly machine list --app bca-foodtruck-apollo-api`. There is only one.
4. Stop the app but leave the machine on, putting the ID in place of `ID`:
   `fly machine update ID --command "sleep 3600" --skip-health-checks --app bca-foodtruck-apollo-api`
   The website cannot save or sign in until step 7. If the machine stops on its own, run
   `fly machine start ID --app bca-foodtruck-apollo-api`.
5. Send the backup: run `fly ssh sftp shell --app bca-foodtruck-apollo-api`, type
   `put NAME /var/data/restore.sqlite3`, then press Ctrl+D.
6. Open a terminal on the server with `fly ssh console --app bca-foodtruck-apollo-api`, run these
   one at a time, then type `exit`. The old files are set aside, not deleted.
   - `cd /var/data`
   - `mv footruck_apollo.sqlite3 before-restore.sqlite3`
   - `mv footruck_apollo.sqlite3-journal before-restore.sqlite3-journal` (saying there is no such
     file is fine. If there is one, it must be moved, or it will damage the restored copy.)
   - `mv restore.sqlite3 footruck_apollo.sqlite3`
7. Start the app again: in GitHub, run the **Deploy backend to Fly.io** workflow.
8. Sign in on the website and check that saved work is there. Once it is, remove the
   `before-restore` files.

