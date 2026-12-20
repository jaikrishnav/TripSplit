# TripSplit — A smarter way to travel together.

TripSplit is a full-stack group trip expense splitter built for the **CodeChef VIT Chennai Web Dev recruitment task**. It splits shared costs to the exact paisa, supports equal, subset and itemized bills with GST, tracks partial repayments, and finds a minimum-transfer settlement plan with UPI links and QR codes.

All money is stored and calculated as **integer paise** from PostgreSQL to the React UI. There are no floating-point money calculations anywhere.

**Live links (replace after deployment):**

| Part | URL |
| --- | --- |
| Frontend (Vercel) | `https://<your-vercel-project>.vercel.app` |
| Backend API (Render) | `https://<your-render-service>.onrender.com` |
| API health check | `https://<your-render-service>.onrender.com/api/health` |
| Database | Supabase PostgreSQL project (private; only `DATABASE_URL` on Render has access) |

> These links are placeholders. Nothing has been deployed, pushed to GitHub, or created in Supabase by the coding agent. The exact manual steps are in [Deployment](#deployment).

---

## Overview

TripSplit answers one question: **who owes what, exactly?**

- Create a trip and add people, with optional UPI IDs.
- Add an expense as **Equal** (everyone), **Subset** (chosen people) or **Itemized** (bill rows with base price, GST rate and assignees).
- See a **server-backed live per-person preview** while typing. The preview uses the same functions as a saved expense, so it cannot disagree with the result.
- Record full or partial repayments. Outstanding balances, the settlement plan and tracker update immediately, and repayments can be undone.
- Get a **minimum-transfer settlement plan** with a progress tracker, repayment history, UPI deep links and QR codes.
- Load the **official Arunachal worked example** with one button from the landing page or dashboard.

The UI is mobile-first at 360, 768 and 1280 px, with a navy/indigo/emerald/rose palette, Inter and Plus Jakarta Sans, tabular numbers, accessible labels, 44 px tap targets, loading skeletons, error retry states, toasts and empty states.

### Features

| Area | What it does |
| --- | --- |
| Landing page | Product overview, live example trip preview with official numbers, how it works, CTA to open the app or load the demo |
| Dashboard | Trip totals, trip cards, combined recent activity, create-trip modal, load demo |
| Trip workspace | URL-addressable tabs: Overview, Expenses, Settle up, People |
| Overview | Total spent, still to settle, repayments recorded, balances table with badges, Recharts paid-vs-share and diverging net charts, activity feed |
| Expenses | Mobile cards / desktop table, detail dialog with shares and itemized GST breakdown, add/edit side panel (full-screen on mobile), delete with confirmation |
| Split modes | Equal, Subset, Itemized with 0/5/12/18/28% or custom GST per item, assignee chips, "Everyone"/"Clear" shortcuts |
| Settle up | Suggested transfers, Mark as paid (prefilled, editable for partial payments), UPI/QR dialog (prompts for a missing UPI ID), settlement tracker, repayment history with Undo, all-settled state |
| People | Add, rename, set/clear UPI ID, remove unused people; in-use people are protected with a clear explanation |
| Trip settings | Rename/update description, delete trip with confirmation |
| Resilience | Loading skeletons, error state with Retry, stale-refresh banner, success toasts, "Waking up the server..." notice if the first API call takes longer than 4 seconds |

---

## Tech stack

- **Client:** React 18, Vite 6, JavaScript (JSX, no TypeScript), Tailwind CSS 3, React Router 6, lucide-react, Recharts, qrcode.
- **Server:** Node.js 20+ (ESM), Express 4, pg, zod, cors, helmet, express-rate-limit, dotenv.
- **Database:** PostgreSQL (Supabase in production), raw SQL migration, no ORM.
- **Tests:** Node's built-in `node:test` runner (pure unit tests + real-PostgreSQL API tests with supertest). No native test binaries are required.
- **Hosting:** Vercel (client), Render (API), Supabase (database).

---

## Architecture

```text
                         +----------------------------------+
                         |  Browser (React 18 + Vite SPA)   |
                         |  client/  ->  Vercel             |
                         |                                  |
                         |  Routes: /  /app  /trips/:id     |
                         |  State from API only; shares are |
                         |  previewed/displayed, never      |
                         |  calculated as final values      |
                         +----------------+-----------------+
                                          |
                         HTTPS JSON, CORS allowlist (CLIENT_ORIGIN)
                         VITE_API_URL = https://<render>/api
                                          |
                                          v
                         +----------------------------------+
                         |  Express REST API (Node ESM)     |
                         |  server/  ->  Render             |
                         |                                  |
                         |  helmet, CORS, rate limit,       |
                         |  100 kb JSON cap, zod validation |
                         |  routes -> services -> SQL       |
                         |  all errors: { error: {...} }    |
                         +----------------+-----------------+
                                          |
                         pg Pool (max 5), DATABASE_URL only
                         SSL for non-localhost hosts
                                          |
                                          v
                         +----------------------------------+
                         |  PostgreSQL (Supabase)           |
                         |                                  |
                         |  trips, participants, expenses,  |
                         |  expense_shares, expense_items,  |
                         |  expense_item_assignees,         |
                         |  settlements                     |
                         |                                  |
                         |  Money: BIGINT paise             |
                         |  Shares stored as a snapshot;    |
                         |  balances rebuilt on every read  |
                         +----------------------------------+
```

**Request flow**

1. Browser calls the API through `client/src/lib/api.js`. It never connects to PostgreSQL and never sees `DATABASE_URL`.
2. Routes validate params and bodies with zod (`.strict()`, so unknown fields are rejected) and call a service.
3. Services compute shares in pure functions (`server/src/lib/splits.js`), then save the expense, its share snapshot, item rows and item assignees inside a single PostgreSQL transaction.
4. Balances and the settlement plan are always rebuilt from the database on request. Nothing is cached.
5. Demo trips (`POST /api/demo/arunachal`) go through the same validation and services as normal requests.

### Project structure

```text
.
├── client/
│   ├── public/favicon.svg
│   ├── src/
│   │   ├── components/        # Modal, ConfirmDialog, ExpensePanel, UpiModal, ...
│   │   ├── components/trip/   # OverviewTab, ExpensesTab, SettleTab, PeopleTab
│   │   ├── context/           # ToastContext
│   │   ├── hooks/             # useApiResource, useTripData
│   │   ├── lib/               # api, money, format, upi (display/input only)
│   │   ├── pages/             # LandingPage, DashboardPage, TripPage, NotFoundPage
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── tailwind.config.js
│   ├── vite.config.js
│   └── vercel.json            # SPA rewrite to /index.html
├── server/
│   ├── db/migrations/001_init.sql
│   ├── scripts/migrate.js
│   ├── scripts/seed.js
│   ├── src/
│   │   ├── lib/               # money, splits, balances, settle, validation
│   │   ├── routes/            # trips, expenses, ledger, demo
│   │   ├── services/          # trips, expenses, ledger, demo
│   │   ├── app.js
│   │   ├── db.js
│   │   ├── errors.js
│   │   └── index.js
│   ├── tests/                 # money, splits, balances, settle, arunachal, api
│   ├── .env.example
│   └── package.json
├── README.md
├── render.yaml                # Render Blueprint for the API
└── .gitignore
```

---

## Database schema

The full idempotent migration is in [`server/db/migrations/001_init.sql`](server/db/migrations/001_init.sql). It is safe to run again in the Supabase SQL editor.

| Table | Columns | Notes |
| --- | --- | --- |
| `trips` | `id uuid pk`, `name text`, `description text`, `created_at timestamptz` | Name cannot be blank |
| `participants` | `id uuid pk`, `trip_id uuid -> trips on delete cascade`, `name text`, `upi_id text`, `position integer`, `created_at` | Unique `(trip_id, lower(name))`; `position` defines canonical order |
| `expenses` | `id uuid pk`, `trip_id -> trips`, `description`, `amount_paise bigint > 0`, `paid_by -> participants`, `split_type` (`equal`/`subset`/`itemized`), `expense_date date`, `created_at`, `updated_at` | `paid_by` FK is `DEFERRABLE INITIALLY DEFERRED` so a trip delete can cascade cleanly |
| `expense_shares` | `expense_id -> expenses`, `participant_id -> participants`, `share_paise bigint >= 0`, PK `(expense_id, participant_id)` | One row per person in the chosen split, **including zero shares**, so editing restores the exact group (e.g. 1 paisa among 3 people) |
| `expense_items` | `id uuid pk`, `expense_id -> expenses`, `name`, `base_paise bigint > 0`, `gst_bps integer 0..10000`, `tax_paise bigint >= 0`, `total_paise bigint`, `position integer` | Check `total_paise = base_paise + tax_paise`; `position` keeps the entered bill order |
| `expense_item_assignees` | `item_id -> expense_items`, `participant_id -> participants`, `share_paise bigint >= 0`, PK `(item_id, participant_id)` | Snapshot of each item's assignees and their share of that item (tax included) |
| `settlements` | `id uuid pk`, `trip_id -> trips`, `from_participant -> participants`, `to_participant -> participants`, `amount_paise bigint > 0`, `note text`, `paid_at timestamptz` | Check `from_participant <> to_participant`; repayments may be partial or larger than the outstanding amount |

**Rules enforced**

- Every money column and API field is an integer number of paise (`BIGINT` in PostgreSQL).
- Multi-table writes (create/update/delete expense, trip creation, demo creation) run in a transaction.
- Deleting a trip removes its participants, expenses, shares, items, assignees and repayments via cascades.
- Deleting a participant who is used in any expense, share, item assignment or repayment is rejected with HTTP **409** and code `PARTICIPANT_IN_USE` plus usage counts. Renaming and updating the UPI ID are allowed.
- Stored shares are verified at runtime: shares must sum to the expense amount, item total equals base plus tax, and all balance sums must be zero.

---

## API

Base URL locally: `http://localhost:5000/api`. All request and response bodies are JSON. Route IDs must be UUIDs.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Returns `{ status: "ok", database: "connected" }` or 503 `DATABASE_UNAVAILABLE` |
| `GET` | `/trips` | List trips with people count, expense count and total spent |
| `POST` | `/trips` | Create a trip, optionally with initial participants |
| `GET` | `/trips/:tripId` | Trip details with participants and total spent |
| `PATCH` | `/trips/:tripId` | Update trip name and/or description |
| `DELETE` | `/trips/:tripId` | Delete a trip and all related data (204) |
| `POST` | `/trips/:tripId/participants` | Add a person (`name`, optional `upi_id`) |
| `PATCH` | `/trips/:tripId/participants/:participantId` | Rename a person or set/clear `upi_id` |
| `DELETE` | `/trips/:tripId/participants/:participantId` | Remove an unused person (204) or 409 `PARTICIPANT_IN_USE` |
| `GET` | `/trips/:tripId/expenses` | List expenses, newest first, with shares and items |
| `POST` | `/trips/:tripId/expenses/preview` | Compute shares for a draft expense without saving |
| `POST` | `/trips/:tripId/expenses` | Create an expense and its share snapshot (201) |
| `GET` | `/trips/:tripId/expenses/:expenseId` | Get one expense with shares and items |
| `PUT` | `/trips/:tripId/expenses/:expenseId` | Replace an expense (same body as create); shares and items are rebuilt |
| `DELETE` | `/trips/:tripId/expenses/:expenseId` | Delete an expense and its shares/items (204) |
| `GET` | `/trips/:tripId/balances` | Rebuild paid, share, net, settledSoFar and outstanding for every person |
| `GET` | `/trips/:tripId/settlement-plan` | Transfers for the **outstanding** balances plus the repayment tracker for the original plan |
| `GET` | `/trips/:tripId/settlements` | Repayment history, newest first |
| `POST` | `/trips/:tripId/settlements` | Record a repayment (`from_participant`, `to_participant`, `amount_paise`, optional `note`) (201) |
| `DELETE` | `/trips/:tripId/settlements/:settlementId` | Undo a repayment (204) |
| `GET` | `/trips/:tripId/activity` | Recent expenses and repayments in this trip (up to 20, newest first) |
| `POST` | `/demo/arunachal` | Create the official worked-example trip through normal services (201) |

### Expense request bodies

**Equal** (all participants; the client sends every participant ID in canonical order):

```json
{
  "description": "Roadside Momos",
  "paid_by": "<participant uuid>",
  "expense_date": "2026-12-20",
  "split_type": "equal",
  "amount_paise": 40000,
  "participant_ids": ["<uuid>", "<uuid>", "<uuid>", "<uuid>"]
}
```

**Subset** (only the chosen people; the payer does not need to be in the list):

```json
{
  "description": "Shared Sumo Cab",
  "paid_by": "<participant uuid>",
  "expense_date": "2026-12-20",
  "split_type": "subset",
  "amount_paise": 90000,
  "participant_ids": ["<bhavya>", "<charan>", "<diya>"]
}
```

**Itemized** (`amount_paise` and `participant_ids` must be omitted; the server adds up the items):

```json
{
  "description": "Bomdila Restaurant",
  "paid_by": "<participant uuid>",
  "expense_date": "2026-12-20",
  "split_type": "itemized",
  "items": [
    { "name": "Thukpa", "base_paise": 60000, "gst_bps": 500, "assignee_ids": ["<aarav>", "<bhavya>", "<charan>"] },
    { "name": "Special Platter", "base_paise": 40000, "gst_bps": 1800, "assignee_ids": ["<diya>"] },
    { "name": "Bottled Water", "base_paise": 800, "gst_bps": 0, "assignee_ids": ["<aarav>", "<bhavya>", "<charan>", "<diya>"] }
  ]
}
```

`expense_date` is optional (defaults to today in PostgreSQL). Preview accepts only the split fields (`split_type`, `amount_paise`, `participant_ids`, `items`) and returns `{ amount_paise, shares: [{ participant_id, share_paise }] }` computed by the same functions.

### Validation and security

- Zod schemas are `.strict()` for every object; unknown properties and wrong types are rejected with 400.
- Limits: trip name 100 chars, description 200 chars, item name 100 chars, up to 50 initial participants, 100 items, 100 participants per split, amounts up to 100,000,000,000 paise (₹100 crore), GST 0–100% in whole basis points (100 bps = 1%), UPI IDs matching `name@bank` style, real ISO dates only.
- `helmet` security headers; CORS allowlist from `CLIENT_ORIGIN` (comma-separated; default localhost origins when unset).
- Rate limit: 600 requests per IP per 15 minutes (health check excluded; disabled when `NODE_ENV=test`).
- JSON body limit: 100 kb; `413 PAYLOAD_TOO_LARGE` when exceeded.
- All SQL uses parameterized queries (`$1`, `$2`, ...). No user string is concatenated into SQL.
- Errors always use `{ "error": { "code", "message", "details"? } }`. Codes include `VALIDATION_ERROR`, `NOT_FOUND`, `INVALID_PARTICIPANT`, `PARTICIPANT_IN_USE`, `INVALID_JSON`, `PAYLOAD_TOO_LARGE`, `RATE_LIMITED`, `CONFLICT`, `DATABASE_UNAVAILABLE`, `INTERNAL_ERROR`. Stack traces are never sent to clients.

---

## Formulas and money rules

### 1. Integer paise

- All amounts in the API, database and logic are integers in paise. `₹1 = 100 paise`.
- Client input parsing (`parseRupeesToPaise`): accepts only `/^\d+(\.\d{1,2})?$/` after trimming; splits on `.`, pads the fraction to 2 digits, rejects empty input, zero, negatives, more than 2 decimals and values above ₹100 crore. No `parseFloat` is used for money.
- Display formatting (`formatPaise`): integer division and `Intl.NumberFormat('en-IN')`; whole rupees show no decimals (`₹1,110`), otherwise exactly two paise digits (`₹1,110.50`), negatives keep a leading minus (`-₹874`).
- UPI amount: `paiseToUpiAmount` always uses exactly two decimal places (`8800 -> "88.00"`), integer math only.
- GST basis points: `5% = 500 bps`, `18% = 1800 bps`; presets are 0, 5, 12, 18, 28 plus custom 0–100% with up to 2 decimals (250 bps = 2.5%).

### 2. Largest-remainder equal split

For a total `T` paise and `n` people in canonical order:

```text
base      = floor(T / n)
remainder = T % n
first `remainder` people get base + 1 paise; the rest get base paise
```

Canonical order is participant `position`, then `id`. Shares always sum exactly to `T`. Example: ₹100 among 3 people = `3334, 3333, 3333` paise. Example: ₹1 among 3 people = `34, 33, 33` paise.

### 3. GST and itemized bills

For each item:

```text
tax_paise   = floor((base_paise * gst_bps + 5000) / 10000)   // round half up, integer math
total_paise = base_paise + tax_paise
```

- `tax_paise` is computed per item, not on the bill sum.
- `total_paise` is split among the item's assignees with the largest-remainder method.
- A person's expense share is the sum of their shares across all items.
- The expense amount is the sum of item totals. Sums and invariants are checked before saving.
- GST display on each item row in the client uses the identical integer formula; saved totals and preview shares still come from the server.

Examples: `60000` paise at `5%` -> `3000` tax, `63000` total. `40000` at `18%` -> `7200` tax, `47200` total. `800` at `0%` -> `0` tax, `800` total.

### 4. Balances and repayments

For each participant:

```text
paid         = sum of amounts of expenses where paid_by = participant
share        = sum of their expense share rows
net          = paid - share                // > 0 should receive, < 0 owes, 0 even
settledSoFar = repayments sent - repayments received
outstanding  = net + settledSoFar          // what is still owed now
```

- `totalSpentPaise` is the sum of all expense amounts; `totalSettledPaise` is the sum of all recorded repayments.
- Invariants checked on every rebuild: total paid = total shares = total spent; sum of nets = 0; sum of outstanding = 0.
- Repayments never change `paid`, `share` or `net`; they only change `outstanding`.
- The settlement plan (`transfers`) is computed on **outstanding** balances. If a repayment is larger than what was owed, `outstanding` flips sign and the plan shows a reverse transfer.
- The tracker is built from the original suggested plan (the plan before repayments), matched directionally by `from -> to` against recorded payments. Statuses: **Pending** (paid 0), **Partially paid** (0 < paid < total), **Settled** (paid >= total). Progress is capped at 100% for display while extra amounts still flow through the outstanding balances.

### 5. Minimum-transfer settlement algorithm

Input: balances with `net > 0` (creditor, should receive) and `net < 0` (debtor, owes). Zeros are ignored. All ids are compared as strings for deterministic ordering.

1. **Exact debtor/creditor pairs.** Sort creditors largest first; for each, look for a debtor who owes exactly the same amount. Settle that pair directly and remove both.
2. **Bitmask DP for up to 12 remaining people.**
   - `sum[mask]` = sum of the balances selected by `mask`.
   - `groups[mask]` = maximum number of disjoint zero-sum groups formable from `mask`.
   - Recurrence: `groups[mask] = max(groups[mask without bit i]) + (sum[mask] === 0 ? 1 : 0)`.
   - Complexity `O(n * 2^n)` (about 49,000 steps for `n = 12`).
   - Reconstruct the groups, then settle each group greedily: largest debtor pays largest creditor repeatedly. A zero-sum group of `k` people needs at most `k - 1` transfers. Maximizing the number of groups minimizes this upper bound; it strictly beats pure greedy on cases tested in `settle.test.js` (6 transfers instead of 7).
3. **Fallback for more than 12 remaining people.** Pure greedy: largest debtor pays largest creditor repeatedly.
4. Final transfers are sorted by sender id, then receiver id for a stable order. Before returning, every transfer is replayed and the function throws if any balance is not exactly zero.

The plan is deterministic for the same set of balances regardless of input order. (For a large number of people the fallback is greedy and not guaranteed to be the global minimum; the DP step is exact for up to 12 remaining people.)

### 6. UPI link and QR

```text
upi://pay?pa=<upi id>&pn=<name>&am=<rupees.2dp>&cu=INR&tn=TripSplit
```

- `pa` keeps `@` literal (for example `aarav@demo`) and escapes other special characters; `pn` is URL-encoded; `am` always has two decimals; `cu=INR`; `tn=TripSplit`.
- The QR code is generated client-side with the `qrcode` package as a data URL.
- If the receiver has no UPI ID, the dialog asks for one, saves it to their profile, and immediately creates the link and QR.
- TripSplit does not process payments. Users pay in any UPI app and then use **Mark as paid** to update the ledger.

---

## Official Arunachal worked example

This is the mandatory acceptance case and is available with one click (**Try the Arunachal example** / **Load the Arunachal demo**) or via `POST /api/demo/arunachal`.

**Trip:** Arunachal Road Trip (Demo) — Aarav, Bhavya, Charan, Diya (placeholder UPI IDs `name@demo`).

### Expenses

| # | Description | Paid by | Split | Details |
| --- | --- | --- | --- | --- |
| 1 | Roadside Momos | Aarav | Equal, all 4 | ₹400 -> ₹100 each |
| 2 | Shared Sumo Cab | Bhavya | Subset: Bhavya, Charan, Diya | ₹900 -> ₹300 each |
| 3 | Bomdila Restaurant | Charan | Itemized | See below |

**Bomdila Restaurant items**

| Item | Base | GST | Tax | Item total | Assignees |
| --- | --- | --- | --- | --- | --- |
| Thukpa | ₹600 | 5% (500 bps) | ₹30 | ₹630 | Aarav, Bhavya, Charan -> ₹210 each |
| Special Platter | ₹400 | 18% (1800 bps) | ₹72 | ₹472 | Diya -> ₹472 |
| Bottled Water | ₹8 | 0% | ₹0 | ₹8 | All 4 -> ₹2 each |

Bill total = ₹630 + ₹472 + ₹8 = **₹1,110** (includes ₹102 GST).

### Balances

| Person | Paid | Share | Net = Paid − Share | Settlement position |
| --- | ---: | ---: | ---: | --- |
| Aarav | ₹400 | ₹312 | **+₹88** | Gets back ₹88 |
| Bhavya | ₹900 | ₹612 | **+₹288** | Gets back ₹288 |
| Charan | ₹1,110 | ₹612 | **+₹498** | Gets back ₹498 |
| Diya | ₹0 | ₹874 | **−₹874** | Owes ₹874 |
| **Total** | **₹2,410** | **₹2,410** | **₹0** | |

In paise:

| Person | Paid | Share | Net |
| --- | ---: | ---: | ---: |
| Aarav | 40000 | 31200 | +8800 |
| Bhavya | 90000 | 61200 | +28800 |
| Charan | 111000 | 61200 | +49800 |
| Diya | 0 | 87400 | −87400 |
| **Total** | **241000** | **241000** | **0** |

### Minimum-transfer plan (exactly 3 transfers)

| From | To | Amount |
| --- | --- | ---: |
| Diya | Aarav | **₹88** (8800 paise) |
| Diya | Bhavya | **₹288** (28800 paise) |
| Diya | Charan | **₹498** (49800 paise) |

After recording all three repayments, every outstanding balance is zero; the tracker shows **Settled** for all three and the UI shows the all-settled state.

---

## Edge cases handled

- **Odd paise:** largest-remainder splits give spare paise in canonical order; shares always sum exactly to the total.
- **₹1 split three ways:** `34, 33, 33` paise; stored zero-share rows preserve the exact subset when editing.
- **Payer not in split:** allowed for subset and itemized expenses; the payer still gets or owes the full difference.
- **GST rounding:** round half up per item using integer math (for example `base * bps` ending in 5000 rounds up).
- **Custom GST:** 0–100% with up to 2 decimals, stored in basis points; 100% allowed, negative and >100% rejected.
- **Itemized bill total:** the server computes it; sending `amount_paise` or `participant_ids` for itemized is rejected.
- **Empty states:** a trip with no people cannot add an expense; a trip with no expenses shows empty states on Expenses and Settle up.
- **Deleting people:** in-use participants return 409 `PARTICIPANT_IN_USE` with usage counts and a clear message; renaming and UPI updates work. Duplicate names on one trip (case-insensitive) return 409.
- **Deleting a trip:** cascades through all related rows; direct participant FKs remain protected.
- **Partial repayments:** outstanding balances drop, tracker becomes **Partially paid**, history lists the payment; Undo removes it and restores balances.
- **Overpayment:** outstanding flips sign; the next plan may reverse direction; the tracker caps display progress at 100% while the paid amount is tracked.
- **Already settled:** when every outstanding balance is zero, the plan has no transfers and the UI shows **Everyone is settled up**.
- **Editing or deleting expenses:** shares and item rows are rebuilt or removed in a transaction; balances and plan always reflect current data.
- **Invalid input:** malformed UUIDs, bad dates like 2026-02-31, unknown JSON fields, bad JSON, oversized bodies and missing fields return clean 400/413 errors.
- **Chain debts and DP advantage:** A owes B, B owes C settles as one transfer A -> C; a tested case uses 6 transfers with DP versus 7 with pure greedy.
- **More than 12 remaining people:** DP limit falls back to greedy and still zeroes all balances; verified in tests.
- **Unbalanced/corrupt data:** pure functions throw on invariant failures; health endpoint reports database status; API never leaks stacks.
- **Server cold start:** the client shows "Waking up the server..." if the first request takes longer than 4 seconds.

---

## Limitations and notes

- **No authentication or accounts.** Anyone who can reach the app can view and edit all trips. Links are not private. This is intentional for the recruitment task demo; adding auth (for example Supabase Auth) is the next step for real use.
- **No real payment processing or verification.** UPI links and QR codes are generated for convenience only; "Mark as paid" is a manual ledger entry. UPI IDs are validated only by shape, not verified with a bank or PSP.
- **Demo UPI IDs are placeholders.** `aarav@demo`, `bhavya@demo`, `charan@demo` and `diya@demo` will not work in real UPI apps; update them in **People** or the UPI dialog before testing a real payment.
- **Free-tier cold starts.** Render's free web service spins down after inactivity, so the first request can take up to about a minute. The client shows the slow-start notice after 4 seconds; the database on Supabase's free tier can also pause. Data remains safe.
- **Single currency (INR).** All amounts are in Indian rupees and paise; there is no currency conversion.
- **No real-time multi-user sync.** Changes refresh after each action in the current browser; another open tab or user must refresh to see them. Concurrent edits follow last-write-wins.
- **Settlement optimality.** Step 2 is exact for grouping up to 12 remaining people into the maximum number of zero-sum groups; with more than 12 remaining people the fallback is greedy and may not find the global minimum (the problem is NP-hard in general).
- **Amounts are capped** at ₹100 crore per expense and 100 items per bill to keep JSON and integer math safe.
- **No automated browser/E2E suite.** Verification is through 37 pure unit tests, 6 API integration tests against PostgreSQL, a production build, and manual browser checks; the manual checklist is below.
- **Expense dates** are date-only values (`YYYY-MM-DD`); timestamps such as created/paid times are shown in the viewer's local timezone.

---

## Local setup

**Prerequisites:** Node.js 20 or newer, npm, and a PostgreSQL 13+ database (local PostgreSQL or a free Supabase project). `gen_random_uuid()` must be available (built into PostgreSQL 13+).

### 1. Database

Create a local database, for example:

```bash
createdb tripsplit
```

Or create a Supabase project and use its connection string. For local PostgreSQL with a password, use a URL such as `postgresql://postgres:postgres@localhost:5432/tripsplit`; SSL is disabled automatically for `localhost`/`127.0.0.1` and enabled for hosted hosts.

### 2. Server

```bash
cd server
cp .env.example .env
# edit server/.env:
#   DATABASE_URL=postgresql://postgres:postgres@localhost:5432/tripsplit
#   PORT=5000
#   CLIENT_ORIGIN=http://localhost:5173,http://127.0.0.1:5173
npm install
npm run migrate     # applies db/migrations/001_init.sql (idempotent)
npm run seed        # optional: creates the official Arunachal demo trip
npm run dev         # starts the API on http://localhost:5000
```

Check `http://localhost:5000/api/health`; it should return `{"status":"ok","database":"connected"}`.

### 3. Client

In a second terminal:

```bash
cd client
cp .env.example .env
# edit client/.env if the API is not on localhost:5000:
#   VITE_API_URL=http://localhost:5000/api
npm install
npm run dev         # starts Vite on http://localhost:5173
```

Open `http://localhost:5173`, click **Try the Arunachal example** (or **Open app → Load Arunachal demo trip**), and check the exact numbers in the [worked example](#official-arunachal-worked-example).

Production build check:

```bash
cd client
npm run build       # outputs client/dist
npm run preview     # serves the built SPA locally (default port 4173)
```

> If `npm run preview` is used, make sure `CLIENT_ORIGIN` on the API includes `http://localhost:4173` (the default local allowlist already includes it). A local client `.env` is read at build time for Vite.

---

## Tests

The server uses Node's built-in test runner: no Vitest, Jest or native binaries are needed.

```bash
cd server

# Pure math and algorithm tests (no database needed)
npm test

# Full suite including real-PostgreSQL API tests
TEST_DATABASE_URL="postgresql://postgres:postgres@localhost:5432/tripsplit_test" npm test
```

- **43 tests total** when `TEST_DATABASE_URL` is set: 37 pure tests + 6 API integration tests. Without `TEST_DATABASE_URL`, the API suite is skipped and the pure tests still run.
- Create the test database first (`createdb tripsplit_test`). The API tests apply the migration SQL themselves.
- The API tests use supertest against the Express app and a real PostgreSQL database. They verify the official Arunachal example end-to-end, partial/full/undo/overpayment repayments, trip and participant CRUD, validation failures, odd paise, preview, a subset whose payer is not in the split, expense edit/delete recalculation, and consistent JSON errors.
- Tests only modify trips they create (unique name prefix) and clean up after themselves; they never touch unrelated trips.
- Test files: `server/tests/money.test.js`, `splits.test.js`, `balances.test.js`, `settle.test.js`, `arunachal.test.js`, `api.test.js`.

---

## Deployment

The coding agent did **not** create Supabase resources, deploy to Render/Vercel, or push to GitHub. Follow these steps to go live. Nothing below needs code changes; only environment values and dashboard settings.

### Step 1 — Create the Supabase project and schema

1. Go to [supabase.com](https://supabase.com), sign in, and create a new project (choose a region near you and save the database password).
2. In the Supabase dashboard, open **SQL Editor**, create a new query, and paste the full contents of `server/db/migrations/001_init.sql`. Click **Run**. It creates all tables, constraints and indexes. The SQL is idempotent, so running it again is safe.
3. Open **Project Settings → Database → Connection string** and copy the **Transaction pooler** URI (port `6543`), for example:
   `postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres?sslmode=require`
   Replace `<password>` with your database password. Keep this value private; it is the server's `DATABASE_URL`.

### Step 2 — Push the repository to GitHub

From the project root (no `.env` files are committed because `.gitignore` excludes them):

```bash
git init
git add .
git commit -m "Build TripSplit: exact-paisa trip expense splitter"
git branch -M main
git remote add origin https://github.com/<your-username>/tripsplit.git
git push -u origin main
```

Create the empty public repository `tripsplit` on GitHub first if it does not exist. Confirm that `server/.env` and `client/.env` are not in the repository (only `.env.example` files should be tracked).

### Step 3 — Deploy the API on Render

**Option A — Blueprint (recommended):** In Render, choose **New → Blueprint**, connect the GitHub repository, and apply the root `render.yaml`. It defines a free Node web service named `tripsplit-api` with:

- Root directory: `server`
- Build command: `npm install`
- Start command: `node src/index.js`
- Health check path: `/api/health`
- `NODE_VERSION=20.18.1`

Set these environment variables in the Render dashboard when prompted (or after creation under **Environment**):

| Key | Value |
| --- | --- |
| `DATABASE_URL` | Supabase Transaction pooler connection string from Step 1 |
| `CLIENT_ORIGIN` | `https://<your-vercel-project>.vercel.app` (the exact Vercel production URL; comma-separate any extra origins). You can set a temporary value, then update it after Step 4. |

**Option B — Manual Web Service:** **New → Web Service**, connect the repository, and set:

- Root Directory: `server`
- Runtime: Node
- Build Command: `npm install`
- Start Command: `node src/index.js`
- Health Check Path: `/api/health`
- Environment: `DATABASE_URL`, `CLIENT_ORIGIN`, and optionally `NODE_VERSION=20.18.1`

Do **not** set `PORT` manually; Render provides it and `src/index.js` reads it.

After deploy, open `https://<your-render-service>.onrender.com/api/health`. It should return `{"status":"ok","database":"connected"}`. The migration is not run automatically on Render; it was already applied in Supabase in Step 1. To seed the demo in production, click **Load Arunachal demo trip** in the deployed app or run:

```bash
curl -X POST https://<your-render-service>.onrender.com/api/demo/arunachal -H "Content-Type: application/json" -d "{}"
```

### Step 4 — Deploy the client on Vercel

1. In [Vercel](https://vercel.com), choose **Add New → Project** and import the same GitHub repository.
2. Set **Root Directory** to `client`. Vercel detects Vite; `client/vercel.json` sets the build command `npm run build`, output `dist`, and an SPA rewrite so routes like `/app` and `/trips/:id` open correctly on refresh.
3. Add the environment variable for Production (and Preview if wanted):

   | Key | Value |
   | --- | --- |
   | `VITE_API_URL` | `https://<your-render-service>.onrender.com/api` |

4. Deploy. Vercel gives you a production URL such as `https://tripsplit-yourname.vercel.app`.

### Step 5 — Connect the two (CORS)

1. In Render → `tripsplit-api` → **Environment**, set `CLIENT_ORIGIN` to the exact Vercel production URL, for example `https://tripsplit-yourname.vercel.app`.
2. Save and let Render redeploy the service (a manual deploy is fine if it does not restart automatically).
3. Open the Vercel URL, load the Arunachal demo, and confirm the API calls succeed with no CORS errors in the browser console.

If you use Vercel preview deployments, add each preview origin to `CLIENT_ORIGIN` as a comma-separated list or test against the production URL.

### Deployment notes

- Free-tier Render services sleep after inactivity; the first request can take up to a minute. The client's "Waking up the server..." notice appears after 4 seconds.
- Never put `DATABASE_URL` in the client or in `VITE_*` variables. Only Render needs it.
- `client/package.json` includes an `overrides` entry that maps Rollup to `@rollup/wasm-node@4.71.1`. This keeps builds working in environments where native optional binaries are blocked, and also works on Vercel. Keep the lockfile (`client/package-lock.json`) committed so installs are reproducible.
- The database connection uses SSL automatically for non-localhost hosts. Supabase's certificate chain may not be in a local trust store, so certificate verification is relaxed while encryption stays on.

---

## Manual QA checklist

Use this after local setup and again against the deployed URLs. Check at 360 px, 768 px and 1280 px widths.

- [ ] Landing page loads with the official example preview numbers (₹2,410 total, 3 transfers, nets +₹88/+₹288/+₹498/−₹874).
- [ ] **Try the Arunachal example** / **Load the Arunachal demo trip** creates the demo and opens the trip.
- [ ] Overview shows Total spent ₹2,410, Still to settle ₹874, Repayments recorded ₹0; balances table shows ₹400/₹312/+₹88, ₹900/₹612/+₹288, ₹1,110/₹612/+₹498, ₹0/₹874/−₹874; charts render.
- [ ] Settle up shows exactly Diya → Aarav ₹88, Diya → Bhavya ₹288, Diya → Charan ₹498; tracker shows three Pending payments.
- [ ] Add an equal expense (e.g. ₹100) -> live preview shows ₹25 each -> save -> balances, plan and totals update and a toast appears.
- [ ] Add a subset expense -> only selected people are charged; the payer can be outside the subset.
- [ ] Add an itemized expense with 5%, 18% and 0% items -> row totals and grand total include GST; live preview shows each person's exact share; custom GST accepts 2.5 and rejects 101 or negative.
- [ ] Edit an expense -> items, GST, assignees and split mode are restored; saving updates balances. Delete an expense -> confirmation -> balances recalculate.
- [ ] Expense detail shows the GST breakdown per item and that shares sum exactly to the total.
- [ ] **Mark as paid** is prefilled with the full amount; enter a partial amount (e.g. ₹40) -> outstanding drops by ₹40, the suggested transfer changes to ₹48, tracker shows Partially paid and the history entry appears; **Undo** restores ₹88/₹288/₹498 and Pending.
- [ ] Record all three transfers -> all-settled state appears, outstanding total ₹0.
- [ ] UPI / QR shows a link of the form `upi://pay?pa=...&pn=...&am=88.00&cu=INR&tn=TripSplit` and a scannable QR image; a receiver without a UPI ID is prompted to add one and then the QR is generated.
- [ ] People: add a person, rename them, update/clear UPI ID; trying to remove an in-use person shows the clear explanation (API returns 409 `PARTICIPANT_IN_USE`); removing an unused person succeeds.
- [ ] Create a new trip from the dashboard and from **New trip**; it opens with empty states and prompts to add people before adding an expense.
- [ ] Trip settings: rename trip and description; delete trip removes it and returns to the dashboard.
- [ ] Refresh on `/app`, `/trips/:id` and `/trips/:id?tab=settle` works (no 404 from the host); data persists.
- [ ] Tabs are shareable by URL and keyboard arrow keys/Home/End move between tabs.
- [ ] No horizontal page scroll at 360, 768, 1280 px; tap targets are at least 44 px; focus outlines are visible; dialogs close on Escape and overlay click.
- [ ] Stop the API and reload -> error state with Retry appears; start the API and click Retry -> data loads. Unknown trip URL shows the not-found screen.
- [ ] Slow API simulation (throttle network) -> "Waking up the server..." notice appears after 4 seconds.
- [ ] Unknown routes show the custom 404 page; malformed API input returns `{ "error": { "code", "message", ... } }`.

---

## Scripts reference

| Location | Command | What it does |
| --- | --- | --- |
| `server/` | `npm run dev` | Start API with Node watch mode on `PORT` (default 5000) |
| `server/` | `npm start` | Start API for production (`node src/index.js`) |
| `server/` | `npm test` | Run `node --test` (API suite needs `TEST_DATABASE_URL`) |
| `server/` | `npm run migrate` | Apply `db/migrations/001_init.sql` using `DATABASE_URL` |
| `server/` | `npm run seed` | Create the official Arunachal demo trip via normal services |
| `client/` | `npm run dev` | Start Vite dev server on port 5173 |
| `client/` | `npm run build` | Production build to `client/dist` |
| `client/` | `npm run preview` | Preview the production build on port 4173 |

**Built for the CodeChef VIT Chennai Web Dev recruitment task · The Arunachal Trip Expense Splitter.**
