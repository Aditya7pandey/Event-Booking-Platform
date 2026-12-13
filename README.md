# Evently — Event Ticket Booking System

**Live Application:** [https://event.adishji.shop](https://event.adishji.shop)

A full-stack Event Ticket Booking System built as a **Turborepo** TypeScript monorepo with an **Express + Prisma + PostgreSQL** REST API and a **React + Vite + Zustand** single-page application.

Attendees can browse and filter upcoming events, reserve tickets with real-time seat validation, and manage or cancel their bookings. Admins manage the platform catalog—creating, editing, deleting events, and adding seats—without access to personal ticket booking flows.

---

## Architecture & Tech Stack

| Layer | Technologies | Location |
| --- | --- | --- |
| **Backend API** | Node.js, Express 5, TypeScript, Zod, JWT (`jsonwebtoken`), `bcrypt` | `apps/api-server` |
| **Database & ORM** | PostgreSQL 16, Prisma ORM (`@repo/db`) | `packages/db` |
| **Frontend SPA** | React 19, Vite, React Router v7, Zustand, Axios, `lucide-react`, CSS3 | `apps/web` |
| **Testing** | Vitest, Supertest, React Testing Library, MSW | `apps/api-server/src/__tests__`, `apps/web/src/__tests__` |
| **Tooling** | Turborepo, pnpm workspaces, ESLint, TypeScript | Root workspace |

---

## Core Features & Business Rules

### Authentication & Role Separation
- **User Registration & Login**: `POST /api/auth/register` (always creates a `USER`) and `POST /api/auth/login` return a signed JWT and public user profile (`user` or `admin`).
- **Role-Based Access**:
  - **Members (`USER`)** can view upcoming events, search/filter events, book tickets, view their booking history, and cancel eligible bookings.
  - **Admins (`ADMIN`)** can create, update, delete events, and add seats. Admins are blocked (`403 Forbidden`) from booking tickets, viewing personal bookings, or cancelling personal bookings, and are redirected away from member-only booking routes in the UI.

### API Endpoints

| Method & Path | Access | Description |
| --- | --- | --- |
| `POST /api/auth/register` | Public | Register a new member account |
| `POST /api/auth/login` | Public | Authenticate user and receive JWT |
| `GET /api/events/public` | Public | List upcoming events for unauthenticated discovery |
| `GET /api/events` | Auth | List upcoming events sorted ascending by date |
| `GET /api/events/all` | Admin | List all events (upcoming and past) |
| `GET /api/events/search` | Auth | Filter by `name`, `venue`, `category`, `from`, `to`, `minPrice`, `maxPrice` |
| `GET /api/events/:id` | Auth | Fetch single event details |
| `POST /api/events` | Admin | Create a new event (`{ code, name, venue, category, date, price, seats }`) |
| `PUT /api/events/:id` | Admin | Update event fields (`409` on duplicate code) |
| `DELETE /api/events/:id` | Admin | Delete an event (`409` if bookings exist) |
| `POST /api/events/:id/add-seats` | Admin | Increment `seatsAvailable` by `{ seats }` |
| `POST /api/events/:id/book` | Member (`USER`) | Book `{ tickets }` atomically inside a Prisma transaction |
| `GET /api/bookings/me` | Member (`USER`) | Retrieve the logged-in user's bookings with event metadata |
| `POST /api/bookings/:id/cancel` | Owner (`USER`) | Cancel a confirmed booking before event start and restore seats |

### Enforced Business Rules
- **Unique Event Codes**: Creating or updating an event with an existing `code` returns `409 Conflict`.
- **Atomic Seat Decrements**: Booking runs inside `prisma.$transaction`, verifying `tickets` is a positive integer `<= seatsAvailable` and the event has not already started (`date > now`), then decrements `seatsAvailable` and snapshots `totalPrice = event.price * tickets`.
- **Safe Cancellation**: Only the booking owner can cancel, only while `status === "confirmed"`, and only before `event.date`. Cancelling flips `status` to `"cancelled"` and restores `tickets` to `seatsAvailable`.

---

## Local Setup & Running Instructions

### Prerequisites
- **Node.js** `>= 24`
- **pnpm** `11.x` (`npm install -g pnpm` or Corepack)
- **PostgreSQL 16** (local installation or Docker)

### 1. Install Dependencies

```bash
pnpm install
```

### 2. Start PostgreSQL & Configure Environment Variables

Start a local PostgreSQL 16 container (example on port `5434` so it does not conflict with default `5432` or test DB `5433`):

```bash
docker run -d --name evently-postgres-local \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=evently_dev \
  -p 5434:5432 \
  postgres:16-alpine
```

Create/configure `.env` files for `@repo/db` and `api-server`:

- **`packages/db/.env`**:
  ```env
  DATABASE_URL="postgresql://postgres:postgres@localhost:5434/evently_dev?schema=public"
  ```
- **`apps/api-server/.env`**:
  ```env
  PORT=3000
  JWT_SECRET=secret
  DATABASE_URL="postgresql://postgres:postgres@localhost:5434/evently_dev?schema=public"
  ```
- **`apps/web/.env`** (optional, defaults to `http://localhost:3000`):
  ```env
  VITE_API_URL=http://localhost:3000
  ```

### 3. Push Schema, Build Workspace Packages & Seed Database

```bash
pnpm --filter @repo/db exec prisma db push
pnpm --filter @repo/db generate
pnpm --filter @repo/db build
pnpm --filter api-server seed
```

#### Seeded Accounts
| Role | Email | Password |
| --- | --- | --- |
| **Admin** | `admin@evently.dev` | `admin123` |
| **Member** | `ada@evently.dev` | `user123` |

The seed script also populates 8 upcoming events across `tech`, `concert`, `business`, `art`, and `sport` (including 1 sold-out event) and sample bookings for `ada@evently.dev`.

### 4. Run Backend & Frontend Locally

Run both apps together from the repository root:

```bash
pnpm dev
```

Or run them individually in separate terminals:

```bash
# Terminal 1 — Backend API (http://localhost:3000)
pnpm --filter api-server dev

# Terminal 2 — Frontend SPA (http://localhost:5173)
pnpm --filter web dev
```

---

## Screenshots

### 1. Events Discovery (`/`)
![Events Discovery](./docs/screenshots/01-events-discovery.png)

### 2. Search & Filter Panel (`/events`)
![Events Filters](./docs/screenshots/02-events-filters.png)

### 3. Event Details & Ticket Booking (`/events/:id/book`)
![Event Details and Booking](./docs/screenshots/03-event-booking.png)

### 4. My Bookings & Cancellation (`/bookings`)
![My Bookings](./docs/screenshots/04-my-bookings.png)

### 5. Admin Dashboard (`/admin`)
![Admin Dashboard](./docs/screenshots/05-admin-dashboard.png)

---

## Test Report

Both the backend integration suite (real PostgreSQL via `docker-compose.test.yml`) and the frontend component/integration suite (Vitest + React Testing Library + MSW) pass completely:

### Backend Test Suite (`apps/api-server`)
To run against the test PostgreSQL database:

```bash
# Copy apps/api-server/.env.test.example to apps/api-server/.env.test.local first
pnpm --filter api-server test:db:up
pnpm --filter api-server test
```

Latest verified run:
- **Test Files**: `5 passed (5)`
- **Total Tests**: `80 passed (80)` (Duration: `19.02s`)
  - `src/__tests__/events.test.ts`: `36 passed` (event creation, validation, unique codes, updates, deletes, seat increments, auth/admin guards)
  - `src/__tests__/auth.test.ts`: `14 passed` (registration, duplicate email `409`, login, password verification, JWT claims)
  - `src/__tests__/bookings.test.ts`: `15 passed` (atomic ticket booking, seat decrements, oversell rejection, past-event rejection, price snapshot, `GET /api/bookings/me`)
  - `src/__tests__/events-search.test.ts`: `8 passed` (partial case-insensitive search, date & price range bounds, combined `AND` filters)
  - `src/__tests__/cancellations.test.ts`: `7 passed` (owner-only cancellation, seat restoration, double-cancel `409`, started-event `400`)

### Frontend Test Suite, Lint & Production Build (`apps/web`)
Run without needing a running backend (uses MSW handlers):

```bash
pnpm --filter web test
pnpm --filter web lint
pnpm --filter web build
```

Latest verified run:
- **Test Files**: `7 passed (7)`
- **Total Tests**: `64 passed (64)` (Duration: `5.84s`)
  - `src/__tests__/landing.test.tsx`: `5 passed`
  - `src/__tests__/auth.test.tsx`: `12 passed`
  - `src/__tests__/events-dashboard.test.tsx`: `12 passed`
  - `src/__tests__/events-search.test.tsx`: `6 passed`
  - `src/__tests__/booking.test.tsx`: `8 passed`
  - `src/__tests__/bookings.test.tsx`: `8 passed`
  - `src/__tests__/admin.test.tsx`: `13 passed`
- **ESLint (`eslint .`)**: `0 errors, 0 warnings`
- **Build (`tsc -b && vite build`)**: Succeeded cleanly (`dist/index.html`, CSS + JS bundles generated)

---

## My AI Usage

### AI Tools Used
1. **OpenCode** — Used during the initial TDD setup, backend API implementation, Prisma schema migrations, and baseline frontend test suite.
2. **Google Antigravity (Gemini 4 Hydrogen)** — Used for UI/UX design exploration, full frontend revamp, backend-frontend alignment, database seeding, debugging, and documentation.

### How I Used Them
- **Test-Driven Development (Red-Green-Refactor)**:
  - Used **OpenCode** to author failing Vitest integration test specs first (`auth.test.ts`, `events.test.ts`, `bookings.test.ts`, `events-search.test.ts`, `cancellations.test.ts`, and RTL/MSW frontend test suites), then implement the Express controllers, Prisma transactions, JWT middlewares, and initial React pages to make the tests pass.
- **UI/UX Exploration & End-to-End Frontend Build**:
  - Used **Antigravity** to prototype multiple aesthetic directions in standalone HTML previews, refine the layout around Luma, Linear, Cal.com, and Notion patterns plus visual reference screenshots, and implement the modular React + TypeScript frontend (`services/apiClient.ts`, `types/api.ts`, `RouteGuards.tsx`, `EventArt.tsx`, `EventCard.tsx`, `Modal.tsx`, `ConfirmDialog.tsx`, `Toaster.tsx`, and all route pages).
- **Backend Alignment, Role Guards & Seeding**:
  - Used **Antigravity** to audit the backend controllers against the frontend, add `GET /api/events/public`, `GET /api/events/all`, `GET /api/events/:id`, friendly `409` foreign-key delete errors, enforce `403` restrictions preventing admins from booking/holding personal tickets, and build `apps/api-server/src/seed.ts` against a local PostgreSQL container.
- **Debugging & Verification**:
  - Diagnosed CSS grid input overflow bugs in the Events filter sidebar, unified inconsistent `{ message }` vs `{ error }` error shapes from controllers/middlewares, resolved React 19 ESLint hook purity rules, and verified all 144 backend + frontend tests along with live browser screenshots.

### Reflection on AI Impact
Using AI tools accelerated boilerplate setup, comprehensive edge-case test generation, and iterative UI design exploration, allowing me to compare visual concepts before committing code to the repository. Reviewing generated diffs, running live browser checks, and executing real PostgreSQL integration tests remained essential—catching subtle issues such as CSS grid intrinsic input widths, stale background server processes, and admin-vs-member role boundaries.

Raw exported AI conversation transcripts are preserved in [`prompts/`](./prompts).
