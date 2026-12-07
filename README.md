<div align="center">

<img src="client/public/favicon.svg" width="72" alt="SupplyBridge logo" />

# SupplyBridge

**Smart supplier evaluation and procurement management for small and medium-sized businesses in Nepal**

Multi-business · Multi-supplier · Weighted supplier scoring · Full purchase-order lifecycle

![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Express](https://img.shields.io/badge/Express-4-000000?logo=express)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-blue)

<img src="docs/screenshots/landing.png" alt="SupplyBridge landing page" width="100%" />

</div>

---

## About the project

Many SMEs in Nepal still manage purchasing through phone calls, messaging apps, spreadsheets and paper records. That makes it hard to compare supplier quotations, track orders and know which suppliers are reliable.

**SupplyBridge** is a web platform where many **businesses (buyers)** and many **suppliers** work together:

1. A buyer creates a **purchase request** and invites connected suppliers to quote before a deadline.
2. Suppliers submit **structured quotations** (unit prices, lead time, validity, payment terms).
3. SupplyBridge **scores and ranks** every quotation on **price, quality and delivery** and explains its recommendation.
4. The buyer awards a quotation, which creates a **purchase order** that goes through **approval → dispatch → receipt → evaluation**.
5. Each evaluation improves future supplier scores, and **reports** show spend, rankings, price trends and savings.

> Final-year capstone project (CAP 490) by **Ashutosh Karki**. All demo organisations, people and figures are fictional.

## Features

| Area | What it does |
|---|---|
| 🔐 **Authentication & roles** | JWT login, registration as *buyer*, *supplier* or *both*; roles: **Owner**, **Procurement officer**, **Supplier staff**, **Platform admin** |
| 🏢 **Multi-tenant organisations** | Users can belong to several organisations and switch between them; every query is scoped to a verified membership |
| 🔎 **Supplier directory** | Search suppliers by name, city, industry and category; view profiles, catalogues and platform ratings |
| 🤝 **Supplier relationships** | Buyers send connection requests; suppliers accept or decline; only connected suppliers can be invited |
| 📝 **Purchase requests (RFQ)** | Multi-item requests with specs, deadline, needed-by date and delivery location; drafts, publish, close, cancel |
| 💬 **Quotations** | Suppliers quote every item, revise before the deadline or withdraw; expired quotations are excluded |
| ⚖️ **Comparison & scoring engine** | Weighted score per quotation, item-by-item price matrix, recommendation with plain-language reasons, *what-if* weight sliders |
| 📦 **Purchase orders** | Award → owner approval → supplier dispatch → buyer receipt (with received quantities) → evaluation; cancel before dispatch |
| ⭐ **Supplier evaluation** | Quality rating plus delivery score suggested from expected vs. received date (−10 points per day late) |
| 📊 **Reports & analytics** | Monthly spend, spend by supplier, order status, supplier ranking, on-time rate, price trend per item, estimated savings, CSV export |
| 🔔 **Notifications** | In-app notifications for invitations, quotations, approvals, dispatch, receipt, ratings and connections |
| 🧾 **Audit log** | Owners see a record of important actions (publish, award, approve, evaluate, member changes…) |
| 🛡️ **Admin console** | Platform statistics, organisations and users; suspend or reactivate organisations |
| 🇳🇵 **Localisation** | Nepalese Rupees with South Asian digit grouping (NPR 1,25,000) and Nepal Standard Time |
| 📱 **Responsive UI** | Modern design that works on desktop, tablet and mobile; print-friendly purchase orders |

## Screenshots

| Buyer dashboard | Quotation comparison |
|---|---|
| ![Buyer dashboard](docs/screenshots/buyer-dashboard.png) | ![Comparison](docs/screenshots/quotation-comparison.png) |
| **Reports & analytics** | **Purchase order lifecycle** |
| ![Reports](docs/screenshots/reports.png) | ![Purchase order](docs/screenshots/purchase-order.png) |
| **Supplier dashboard** | **Supplier submitting a quotation** |
| ![Supplier dashboard](docs/screenshots/supplier-dashboard.png) | ![Submit quotation](docs/screenshots/submit-quotation.png) |
| **Supplier directory** | **Sign in with demo accounts** |
| ![Suppliers](docs/screenshots/supplier-directory.png) | ![Login](docs/screenshots/login.png) |

## The supplier scoring model

```
Supplier Score = (P × 0.40) + (Q × 0.35) + (D × 0.25)        default weights, configurable per organisation
```

| Criterion | How it is calculated |
|---|---|
| **P – Price** | `lowest valid quotation total ÷ this quotation total × 100` (the cheapest offer scores 100) |
| **Q – Quality** | Average quality rating from completed orders: the buyer's own evaluations first, otherwise the platform average, otherwise a neutral 70 |
| **D – Delivery** | `60 % × delivery history + 40 % × lead-time score`, where lead-time score = `fastest promised days ÷ this quotation's days × 100` |

Example from the project proposal: P = 95, Q = 85, D = 90 → 38.00 + 29.75 + 22.50 = **90.25** (covered by an automated test).

Recommendations are **advisory**: the buyer can award any valid quotation, and choosing a lower-ranked one is recorded in the audit log.

## Architecture

```mermaid
flowchart LR
  subgraph Presentation["Presentation layer"]
    UI["React 19 + Tailwind CSS<br/>(Vite)"]
  end
  subgraph Application["Application layer – Node.js / Express"]
    AUTH["JWT auth<br/>+ tenant guard"]
    API["REST routes<br/>requests · quotations · orders<br/>suppliers · reports · admin"]
    SCORE["Scoring engine"]
    NOTIFY["Notifications<br/>+ audit log"]
  end
  subgraph Data["Data layer"]
    DB[("PostgreSQL")]
  end
  UI -- "HTTPS / JSON<br/>Bearer token + X-Org-Id" --> AUTH --> API
  API --> SCORE
  API --> NOTIFY
  API --> DB
  NOTIFY --> DB
```

**Tenant isolation.** The browser sends the selected organisation in an `X-Org-Id` header, but the API only trusts it after confirming a membership row for the signed-in user. Every tenant-owned query filters by that organisation, so guessing another business's record ID returns `404`, and suppliers only ever see requests they were invited to. Tests cover these cases.

### Database (17 tables)

`organizations` · `users` · `memberships` · `product_categories` · `supplier_categories` · `products` · `supplier_relationships` · `purchase_requests` · `purchase_request_items` · `request_invitations` · `quotations` · `quotation_items` · `purchase_orders` · `purchase_order_items` · `supplier_evaluations` · `notifications` · `audit_logs`

See [`server/db/schema.sql`](server/db/schema.sql) for columns, constraints and indexes.

## Getting started

### Prerequisites

- **Node.js 18+** (20 LTS recommended)
- **PostgreSQL 14+**: either installed locally or started with Docker

### 1. Clone and install

```bash
git clone https://github.com/ashut000sh/supplybridge.git
cd supplybridge
npm run install:all
```

### 2. Start PostgreSQL

With Docker:

```bash
docker compose up -d
```

Or create the database yourself:

```sql
CREATE ROLE supplybridge LOGIN PASSWORD 'supplybridge';
CREATE DATABASE supplybridge OWNER supplybridge;
```

### 3. Configure the API

```bash
cp server/.env.example server/.env      # Windows: copy server\.env.example server\.env
```

Adjust `DATABASE_URL` if your database credentials differ and set a long random `JWT_SECRET`.

### 4. Create tables and demo data

```bash
npm run db:setup
```

### 5. Run the app

```bash
npm run dev
```

- Web app: **http://localhost:5173**
- API: **http://localhost:4000/api/health**

## Demo accounts

All demo accounts use the password **`Password@123`**. The login page also has one-click demo buttons.

| Role | Email | Try this |
|---|---|---|
| Buyer – owner | `owner@himalayanmart.test` | Approve PO awaiting approval, change scoring weights, view audit log |
| Buyer – procurement officer | `officer@himalayanmart.test` | Compare the 3 quotations on *Monthly rice, oil and lentil restock*, award one |
| Supplier | `sales@annapurnatraders.test` | Quote on *Cleaning and hygiene supplies – Q1*, dispatch the approved tea order |
| Supplier | `sales@ktmwholesale.test` | See your rating and quotation history |
| Supplier | `sales@bagmatipack.test` | Packaging supplier with completed orders |
| Buyer + supplier | `owner@lumbiniagro.test` | Switch between the *Buying* and *Selling* dashboards |
| Supplier (pending connection) | `sales@ganeshhardware.test` | Accept Himalayan Mart's connection request |
| Buyer | `owner@everestcafe.test` | A second business: its data is fully separate |
| Platform admin | `admin@supplybridge.test` | Admin console, suspend or reactivate organisations |

## Testing

```bash
npm run db:setup   # tests expect the demo data
npm test
```

The suite (Node's built-in test runner) covers:

- the scoring formulas, including the 90.25 proposal example
- authentication and registration
- **tenant isolation** (cross-organisation access, uninvited suppliers, role restrictions)
- the **full workflow**: request → quotation → revision → comparison → award → approval → dispatch → receipt → evaluation → notifications
- supplier connections, catalogue ownership, members, audit log, reports and admin access

GitHub Actions runs the tests and the frontend build on every push (`.github/workflows/ci.yml`).

## Project structure

```
supplybridge/
├── client/                    React frontend (Vite + Tailwind CSS)
│   └── src/
│       ├── components/        UI kit, charts, app layout
│       ├── lib/               API client, auth context, router, formatting
│       └── pages/             Dashboard, requests, comparison, orders, reports…
├── server/                    Express REST API
│   ├── db/                    schema.sql, migrate.js, seed.js
│   ├── src/
│   │   ├── middleware/        authentication, tenant & role guards
│   │   ├── routes/            auth, organization, suppliers, catalog, requests,
│   │   │                      quotations, orders, reports, notifications, admin
│   │   ├── services/          scoring engine, notifications, audit, comparisons
│   │   └── utils/             validation and error handling
│   └── tests/                 unit + end-to-end API tests
├── docs/screenshots/
├── docker-compose.yml         local PostgreSQL
└── render.yaml                one-click deployment
```

## API overview

All routes are under `/api`. Tenant routes need `Authorization: Bearer <token>` and `X-Org-Id: <organisation id>`.

| Method & path | Purpose |
|---|---|
| `POST /auth/register` · `POST /auth/login` · `GET /auth/me` | Accounts and sessions |
| `GET/PUT /organization` · `PUT /organization/weights` · `/organization/members` · `GET /organization/audit` | Organisation settings, team, audit log |
| `GET /suppliers/directory` · `GET /suppliers/profile/:id` | Supplier search and profiles |
| `GET/POST /suppliers/relationships` · `PATCH /suppliers/relationships/:id` | Connections (request, accept, decline, end) |
| `GET/POST/PUT/DELETE /catalog/products` · `GET /catalog/categories` | Supplier catalogue |
| `GET/POST /requests` · `GET/PUT /requests/:id` · `POST /requests/:id/{publish,close,cancel}` | Purchase requests |
| `GET /requests/:id/comparison` · `POST /requests/:id/award` | Scoring, recommendation, award |
| `GET /quotations/inbox` · `GET /quotations/inbox/:id` · `POST /quotations/inbox/:id/quotation` · `POST /quotations/:id/withdraw` | Supplier quoting |
| `GET /orders` · `GET /orders/:id` · `POST /orders/:id/{approve,cancel,dispatch,receive,evaluate}` | Purchase-order lifecycle |
| `GET /reports/buyer` · `GET /reports/supplier` · `GET /reports/price-trend` | Analytics |
| `GET /notifications` · `POST /notifications/:id/read` · `POST /notifications/read-all` | Notifications |
| `GET /admin/overview` · `PATCH /admin/organizations/:id` | Platform administration |

## Deployment

**Single service (recommended).** `render.yaml` deploys the API and the built React app as one Render web service with a PostgreSQL database. In production the Express server serves `client/dist`. Migrations run on start, and demo data is seeded only when the database is empty.

**Separate frontend.** You can also host `client/` on Vercel or Netlify with `VITE_API_URL=https://your-api.example.com` and set `CLIENT_ORIGIN` on the API to the frontend URL.

## Scope and future work

The proposal kept these out of the initial version: online payments, accounting and ERP integration, AI demand forecasting, logistics automation, native mobile apps and e-signatures. Natural next steps are email/SMS notifications, file attachments on quotations, PDF purchase orders and PostgreSQL row-level security as an extra isolation layer.

## Research foundation

- Thagurathi, R. K. (2007). A study on procurement function of supply chain management in SMEs in Pokhara Valley. *The Journal of Nepalese Business Studies, 4*(1), 88–95.
- Imeri, S., et al. (2015). Evaluation and selection process of suppliers through analytical framework. *Management and Production Engineering Review, 6*(3), 10–20.
- Akcan, S., & Güldeş, M. (2019). Integrated multicriteria decision-making methods to solve supplier selection problem. *Journal of Healthcare Engineering, 2019*, 5614892.

## License

[MIT](LICENSE) © 2026 Ashutosh Karki
