# PrivacyLens

**Private analytics for personal data. Raw records never leave your browser.**

---

## Table of contents
1. [Features](#features)
2. [Tech stack](#tech-stack)
3. [Getting started](#getting-started)
4. [Demo walkthrough](#demo-walkthrough)
5. [Privacy design](#privacy-design)
6. [API reference](#api-reference)
7. [Project structure](#project-structure)
8. [Deployment](#deployment)
9. [Requirement mapping](#requirement-mapping)
10. [Known limitations](#known-limitations)
11. [Dataset and credits](#dataset-and-credits)

---

## Features

| Area | What it does |
|---|---|
| **Dataset upload** | Upload a CSV (up to 5 MB), validate it, preview rows, see size and column count, and remove it at any time. Parsed in the browser with Papa Parse. |
| **Sensitive data scanner** | Classifies each column as personal, identifier, financial, potentially sensitive or non-sensitive, using column names and value patterns. Every classification can be corrected by hand. |
| **Local analytics** | Count, total, average, minimum, maximum, share of total, group by, and filters, calculated in a Web Worker so the page stays responsive. |
| **Privacy execution router** | Decides for every request whether it runs **locally**, **remotely** (aggregates only) or is **blocked**, and shows the reason. |
| **Data minimization** | Removes personal and unused columns, reduces data to aggregates, and merges groups smaller than 3 people before anything is sent. |
| **Privacy audit** | Shows what ran where, what was sent, and which fields were excluded. Server-side audit log keeps operation and column names only. |
| **Offline mode** | The dataset is stored in IndexedDB. Loading, filtering and local calculations work with no connection. Audit events queue and sync when you reconnect. |
| **Dashboard** | Dataset size, sensitive column count, privacy risk score, local, remote and blocked operations, privacy alerts, recent activity and a preview. |
| **Extras** | Download results as CSV, masked preview of personal values, risk score from column classifications. |


## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite |
| Styling | Tailwind CSS |
| Charts | Recharts |
| CSV parsing | Papa Parse |
| Local processing | JavaScript with Web Workers |
| Local storage | IndexedDB |
| Backend | Node.js, Express |
| Database | MongoDB with Mongoose (falls back to an in-memory store if no database is configured) |

## Getting started

**Requirements:** Node.js 18 or newer.

Open two terminals in the project folder.

**Terminal 1: API**
```bash
cd server
npm install
npm start
```
The API runs at http://localhost:4000. With no `MONGODB_URI` set it uses an in-memory store, and audit data resets when the server restarts.

**Terminal 2: web app**
```bash
cd client
npm install
npm run dev
```
Open http://localhost:5173.

> **Windows PowerShell:** if you see "running scripts is disabled", use `npm.cmd` instead of `npm` (for example `npm.cmd start`), or run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once.

**Using MongoDB (optional)**
1. Copy `server/.env.example` to `server/.env`.
2. Set `MONGODB_URI` to a local MongoDB (`mongodb://127.0.0.1:27017/privacylens`) or a MongoDB Atlas connection string.
3. Restart the server. It prints `MongoDB connected`.

Collections: `audit_logs`, `user_settings`, `dataset_metadata`. They hold operation names, column names and counts only, never row values.

**Environment variables**

| Variable | Where | Purpose |
|---|---|---|
| `PORT` | server | API port (default 4000) |
| `MONGODB_URI` | server | MongoDB connection string (optional) |
| `CLIENT_ORIGIN` | server | Allowed web origin in production. If empty, any origin is allowed. |
| `VITE_API_URL` | client | API address in production, without a trailing slash |

## Demo walkthrough

The steps below use a real dataset (see [Dataset and credits](#dataset-and-credits)).

1. **Upload.** Dataset Workspace, choose the CSV. The scan flags the sensitive columns (surname, customer ID, row number, age, gender, balance, salary and credit score). Change one classification by hand to show manual correction.
2. **Dashboard.** Show the record count, the sensitive column count and the privacy risk score.
3. **Local analysis.** Analytics: average `Balance` grouped by `Geography`. The result appears with **local** and "Nothing sent".
4. **Remote, aggregates only.** Same question with "Where to run" set to **Prefer the server**. The panel shows the exact payload: one row of totals per country, with no names, IDs or rows.
5. **Small-group protection.** Count grouped by `Age` with "Prefer the server". Any age with fewer than 3 customers is merged into "Other (small groups)" before sending.
6. **Blocked.** Group by `Surname`. The request is blocked, with the reason.
7. **Minimum and maximum.** Maximum `Balance` with "Prefer the server". It runs locally and sends nothing.
8. **Offline.** Settings, turn on Offline mode. Local analysis keeps working and the audit queue holds events until you reconnect.
9. **Audit.** Privacy Audit shows each run, where it executed, and which fields were excluded.

## Privacy design

**What leaves the browser:** only aggregate-shaped payloads such as `{ op, group_by, value_field, groups: [{ g, sum, nv }] }`.

**What never leaves the browser:** raw rows, personal and identifier columns, and the uploaded file.

Three independent layers protect this:

1. **Router and minimizer (browser).** Blocks risky requests, keeps minimum and maximum local, strips unused columns, and merges groups under 3.
2. **Send guard (`client/src/api.js`).** Before any request, the payload is checked again. Anything that is not aggregate-shaped, has extra fields, non-numeric values, or a group label that looks like an email or phone number is refused and never sent.
3. **Server validation (`server/index.js`).** Accepts only the aggregate schema, rejects PII-looking labels, rejects minimum and maximum, and limits request bodies to 100 KB so a dataset cannot be uploaded even by mistake.

The audit log stores operation names and column names only. Event fields containing `@` are dropped.

## API reference

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Server status and whether MongoDB is in use |
| POST | `/api/analyze` | Validates an aggregate payload and returns the result |
| POST | `/api/audit` | Records an audit event (`LOCAL_ANALYSIS`, `REMOTE_ANALYSIS`, `BLOCKED`) |
| GET | `/api/audit?sessionId=...` | Lists audit events for a session (`sessionId` is required) |
| GET / PUT | `/api/settings/:userId` | Reads or saves privacy settings |
| POST / GET | `/api/datasets` | Records or lists dataset metadata (name, counts only) |

## Project structure

```
privacylens/
  client/
    src/
      App.jsx               layout, navigation, dashboard, dataset loading
      api.js                API calls, send guard, offline audit queue
      db.js                 IndexedDB storage
      ui.js                 shared styles
      engine/
        scanner.js          sensitive-column detection and risk score
        analytics.js        grouping and aggregation functions
        router.js           local / remote / blocked decisions and minimizer
      workers/
        agg.worker.js       Web Worker for calculations
      views/                Workspace, Analytics, Audit, Settings
      components/           Preview (masked data preview)
  server/
    index.js                Express API, validation, audit storage
    .env.example
  README.md
```

## Deployment

- **API on Render:** New Web Service, root directory `server`, build command `npm install`, start command `npm start`. Set `MONGODB_URI` and `CLIENT_ORIGIN` (your frontend URL).
- **Web app on Vercel:** root directory `client`, framework preset Vite. Set `VITE_API_URL` to your Render URL.

## Requirement mapping

| SNH-WD-03 expected output | Where it is shown |
|---|---|
| Sensitive-data classification | Scanner, Workspace scan table, dashboard alerts |
| Local computation | Web Worker analytics, "local" result with "Nothing sent" |
| Remote computation | `/api/analyze` with the "Prefer the server" option |
| Automatic execution decisions | Router, with a reason for every run |
| Data minimization | Minimizer, small-group merging, "Data sent to the server" panel |
| Functional results without unnecessary raw-data transmission | Results and charts in Analytics, audit log |
| Maintaining functionality under restricted connectivity | IndexedDB dataset, offline mode, audit queue |

## Known limitations

- **No user accounts.** Settings use a shared demo user, so this is a single-user demo.
- **Rule-based scanner.** Classification uses column names and value patterns, so unusual names can be misjudged. Use the dropdown to correct them.
- **Aggregates are not a guarantee of anonymity.** Small-group merging reduces, but does not eliminate, re-identification risk.
- **Minimum and maximum stay local** by design.
- **Not built:** natural-language queries and encrypted local storage (Web Crypto).
- **No automated test suite** yet. The privacy rules were checked manually and with ad hoc scripts.
- **No rate limiting** on the API.

## Dataset and credits

Tested on the Kaggle **Bank Customer Churn** dataset (10,000 rows, 18 columns) by Radheshyam Kollipara. The CSV is not included in this repository. Download it from Kaggle and upload it in Dataset Workspace. Any comma-separated file with a header row works.

Built by Shelly ([@shellymittal673](https://github.com/shellymittal673)).