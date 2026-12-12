# EventHive API

A REST API for an event booking platform. Organizers create and manage events; attendees (and organizers, for other people's events) browse, search and book tickets, view their bookings and cancel them.

Built with Node.js, TypeScript (strict mode), Express 5 and PostgreSQL through the native `pg` driver, with no ORM. Every query is parameterized.

## Links

- **Live API:** https://eventhive-api-0fup.onrender.com (base path: `/api/v1`)
- **Interview video:** https://drive.google.com/drive/folders/1omjLDu5AtD0o-O5d1stI2d87FD3CuHIV

## Tech stack

| Area | Choice |
| --- | --- |
| Runtime | Node.js 22 |
| Language | TypeScript (`strict: true`) |
| Framework | Express 5 |
| Database | PostgreSQL (NeonDB) via `pg` `Pool` |
| Auth | JSON Web Tokens (`jsonwebtoken`), passwords hashed with `bcrypt` (11 salt rounds) |

## Project structure

```
src/
├── app.ts                   # Express app, routes, 404 and error handlers
├── server.ts                # Creates tables, then starts the server
├── config/
│   ├── env.ts               # Loads environment variables
│   └── db.ts                # pg Pool and table creation (InitDB)
├── middleware/
│   ├── auth.middleware.ts   # JWT verification and role checks
│   ├── error.middleware.ts  # Centralized error handler
│   └── index.d.ts           # Adds req.user to the Express Request type
├── modules/
│   ├── auth/                # signup, login
│   ├── event/               # event CRUD and search
│   └── booking/             # book, list, cancel
├── types/                   # Shared types (user roles)
└── utils/                   # AppError, sendResponse, validateId, limits
```

Each module is split into `route` → `controller` → `service`.

## Getting started

### Requirements

- Node.js 22 or later
- A PostgreSQL database (for example a free NeonDB project)

### Setup

```bash
git clone https://github.com/Bayzeedsakib/eventhive-api.git
cd eventhive-api
npm install
cp .env.example .env   # then fill in your own values
npm run dev
```

The tables (`users`, `events`, `bookings`) are created automatically on startup, so you don't need to run any SQL by hand.

### Environment variables

See [`.env.example`](.env.example).

| Variable | Description |
| --- | --- |
| `PORT` | Port the server listens on |
| `DATABASE_URL` | PostgreSQL connection string (add `?sslmode=require` for hosted databases) |
| `JWT_SECRET` | Secret used to sign and verify tokens |
| `JWT_EXPIRES_IN` | Token lifetime, for example `7d` |

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the dev server with auto-reload (`tsx watch`) |
| `npm run build` | Compiles TypeScript to `dist/` |
| `npm start` | Runs the compiled server |

## Database schema

**users:** `id`, `name`, `email` (unique), `password` (hashed, never returned), `role` (`attendee` or `organizer`, default `attendee`), `created_at`, `updated_at`

**events:** `id`, `title`, `description`, `category`, `date`, `location`, `total_seats` (> 0), `available_seats` (between 0 and `total_seats`), `price` (≥ 0, 2 decimals), `organizer_id` → users, `created_at`, `updated_at`

**bookings:** `id`, `event_id` → events (`ON DELETE CASCADE`), `attendee_id` → users, `tickets_booked` (> 0), `total_price` (2 decimals), `status` (`confirmed` or `cancelled`, default `confirmed`), `created_at`, `updated_at`

The same rules are enforced in the database with `NOT NULL`, `UNIQUE`, `CHECK` and foreign key constraints.

## Authentication

Log in to get a token, then send it in the `Authorization` header. Both forms are accepted:

```
Authorization: Bearer <token>
Authorization: <token>
```

The token payload is `{ "id": <user id>, "role": "<role>" }`.

| Role | Can do |
| --- | --- |
| `attendee` | Browse and search events, book tickets, view and cancel own bookings |
| `organizer` | Everything an attendee can (except booking their own events), plus create, update and delete their own events |

## Response format

Success:

```json
{ "success": true, "message": "...", "data": { } }
```

Error:

```json
{ "success": false, "message": "..." }
```

Stack traces and raw database errors are never returned.

| Status | Meaning |
| --- | --- |
| 200 | Successful GET, PATCH or DELETE |
| 201 | Resource created |
| 400 | Validation error, invalid id, or a broken business rule |
| 401 | Missing, invalid or expired token; wrong login credentials |
| 403 | Wrong role, or acting on someone else's resource |
| 404 | Event or booking not found |
| 409 | Email already registered, or booking already cancelled |
| 500 | Unexpected server error |

## API endpoints

Base URL: `/api/v1`

| # | Method | Path | Access |
| --- | --- | --- | --- |
| 1 | POST | `/auth/signup` | Public |
| 2 | POST | `/auth/login` | Public |
| 3 | POST | `/events` | Organizer |
| 4 | GET | `/events` | Public |
| 5 | GET | `/events/:id` | Public |
| 6 | PATCH | `/events/:id` | Organizer (owner) |
| 7 | DELETE | `/events/:id` | Organizer (owner) |
| 8 | POST | `/bookings` | Attendee or organizer |
| 9 | GET | `/bookings` | Any logged-in user |
| 10 | PATCH | `/bookings/:id/cancel` | Booking owner |

---

### 1. Sign up

`POST /api/v1/auth/signup`

`role` is optional and defaults to `attendee`. Only `attendee` and `organizer` are accepted.

```json
{
  "name": "Jane Doe",
  "email": "jane@example.com",
  "password": "secret123",
  "role": "organizer"
}
```

**201 Created**

```json
{
  "success": true,
  "message": "User registered successfully",
  "data": {
    "id": 1,
    "name": "Jane Doe",
    "email": "jane@example.com",
    "role": "organizer",
    "created_at": "2026-12-10T10:00:00.000Z",
    "updated_at": "2026-12-10T10:00:00.000Z"
  }
}
```

**Errors:** `400` missing or invalid fields · `409` email already registered

---

### 2. Log in

`POST /api/v1/auth/login`

```json
{
  "email": "jane@example.com",
  "password": "secret123"
}
```

**200 OK**

```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "token": "<jwt>",
    "user": {
      "id": 1,
      "name": "Jane Doe",
      "email": "jane@example.com",
      "role": "organizer"
    }
  }
}
```

**Errors:** `400` missing fields · `401` "Invalid email or password" (the same message for a wrong email and a wrong password)

---

### 3. Create an event

`POST /api/v1/events` · Organizer only

`organizer_id` comes from the token, and `available_seats` starts equal to `total_seats`.

```json
{
  "title": "Node.js Workshop",
  "description": "Hands-on backend workshop",
  "category": "workshop",
  "date": "2027-01-20T10:00:00.000Z",
  "location": "Dhaka",
  "total_seats": 50,
  "price": 1500
}
```

**201 Created**

```json
{
  "success": true,
  "message": "Event created successfully",
  "data": {
    "id": 1,
    "title": "Node.js Workshop",
    "description": "Hands-on backend workshop",
    "category": "workshop",
    "date": "2027-01-20T10:00:00.000Z",
    "location": "Dhaka",
    "total_seats": 50,
    "available_seats": 50,
    "price": "1500.00",
    "organizer_id": 1,
    "created_at": "2026-12-10T10:00:00.000Z",
    "updated_at": "2026-12-10T10:00:00.000Z"
  }
}
```

**Errors:** `400` validation · `401` no or invalid token · `403` not an organizer

---

### 4. Get all events

`GET /api/v1/events` · Public

Optional query parameter `search`: a case-insensitive partial match on the title or description. Results are ordered newest first.

```
GET /api/v1/events?search=node
```

**200 OK**

```json
{
  "success": true,
  "message": "Events retrieved successfully",
  "data": [
    {
      "id": 1,
      "title": "Node.js Workshop",
      "description": "Hands-on backend workshop",
      "category": "workshop",
      "date": "2027-01-20T10:00:00.000Z",
      "location": "Dhaka",
      "total_seats": 50,
      "available_seats": 50,
      "price": "1500.00",
      "organizer_id": 1,
      "created_at": "2026-12-10T10:00:00.000Z",
      "updated_at": "2026-12-10T10:00:00.000Z"
    }
  ]
}
```

If nothing matches, `data` is `[]`.

---

### 5. Get one event

`GET /api/v1/events/:id` · Public

**200 OK:** `"message": "Event retrieved successfully"`. `data` has the same fields as above, plus the organizer:

```json
"organizer": { "id": 1, "name": "Jane Doe", "email": "jane@example.com" }
```

**Errors:** `400` invalid id · `404` event not found

---

### 6. Update an event

`PATCH /api/v1/events/:id` · Organizer who owns the event

Send at least one of `title`, `description`, `category`, `date`, `location`, `total_seats` or `price`. Only the fields you send are changed.

When `total_seats` changes, `available_seats` is recalculated as the new `total_seats` minus the tickets in confirmed bookings. For example, with 10 tickets sold, changing 50 seats to 60 gives `available_seats` of 50. A price change only affects future bookings.

```json
{ "total_seats": 60, "price": 1800 }
```

**200 OK:** `"message": "Event updated successfully"`, with the full updated event in `data`.

**Errors:** `400` empty body, validation error, or `total_seats` below the tickets already sold · `401` · `403` not the owner · `404` event not found

---

### 7. Delete an event

`DELETE /api/v1/events/:id` · Organizer who owns the event

An event with confirmed bookings can't be deleted. Its cancelled bookings are deleted along with it.

**200 OK**

```json
{ "success": true, "message": "Event deleted successfully", "data": null }
```

**Errors:** `400` the event has confirmed bookings · `401` · `403` not the owner · `404` event not found

---

### 8. Book tickets

`POST /api/v1/bookings` · Attendee or organizer

```json
{ "event_id": 1, "tickets_booked": 2 }
```

Checks run in this order:

1. The event must exist (`404`).
2. Organizers can't book their own event (`403`).
3. The event date must not have passed (`400`).
4. There must be enough seats (`400` "Insufficient available seats for this event").

`total_price` is `price × tickets_booked`. The seat decrement and the booking insert run in one transaction, with the event row locked, so seats can't be oversold.

**201 Created**

```json
{
  "success": true,
  "message": "Tickets booked successfully",
  "data": {
    "id": 1,
    "event_id": 1,
    "attendee_id": 2,
    "tickets_booked": 2,
    "total_price": "3000.00",
    "status": "confirmed",
    "created_at": "2026-12-10T10:00:00.000Z",
    "updated_at": "2026-12-10T10:00:00.000Z"
  }
}
```

**Errors:** `400` validation, past event or not enough seats · `401` · `403` own event · `404` event not found

---

### 9. Get my bookings

`GET /api/v1/bookings` · Any logged-in user

Returns only your own bookings, newest first.

**200 OK**

```json
{
  "success": true,
  "message": "Bookings retrieved successfully",
  "data": [
    {
      "id": 1,
      "event": {
        "id": 1,
        "title": "Node.js Workshop",
        "date": "2027-01-20T10:00:00.000Z",
        "location": "Dhaka"
      },
      "tickets_booked": 2,
      "total_price": "3000.00",
      "status": "confirmed",
      "created_at": "2026-12-10T10:00:00.000Z"
    }
  ]
}
```

If you have no bookings, `data` is `[]`.

**Errors:** `401`

---

### 10. Cancel a booking

`PATCH /api/v1/bookings/:id/cancel` · The user who made the booking

Sets the status to `cancelled` and gives the tickets back to the event's `available_seats`, in one transaction.

**200 OK**

```json
{
  "success": true,
  "message": "Booking cancelled successfully",
  "data": {
    "id": 1,
    "event_id": 1,
    "attendee_id": 2,
    "tickets_booked": 2,
    "total_price": "3000.00",
    "status": "cancelled",
    "created_at": "2026-12-10T10:00:00.000Z",
    "updated_at": "2026-12-10T11:00:00.000Z"
  }
}
```

**Errors:** `400` invalid id or the event has already started · `401` · `403` not your booking · `404` booking not found · `409` already cancelled
