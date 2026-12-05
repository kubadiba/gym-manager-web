# Fitness Club IS — shared API contract (backend ⇄ frontend)

Base URL: `http://localhost:8000/api` (frontend dev server: `http://localhost:5173`, CORS allowed).
All JSON. Dates `YYYY-MM-DD`, datetimes ISO 8601 without timezone (local club time), times `HH:MM`.
Money: number (UAH, 2 decimals). IDs: integers.
Errors: `{"detail": "<message in Ukrainian>"}` with proper HTTP code (400/401/403/404/409/422).
List endpoints return plain arrays (no pagination) unless stated; they accept `?search=` where noted.

## Auth & roles
Roles: `admin`, `trainer`, `client`. JWT Bearer token in `Authorization: Bearer <token>`.

- `POST /auth/login` body `{email, password}` → `{access_token, token_type:"bearer", user: User}`
- `POST /auth/register` body `{email, password, full_name, phone, birth_date}` → same as login (creates role `client` + linked Client record)
- `GET /auth/me` → `User`

`User = {id, email, role, full_name, client_id: int|null, trainer_id: int|null}`

Seed users (created by `python -m app.seed`):
- `admin@club.ua` / `admin123` (admin)
- `trainer@club.ua` / `trainer123` (trainer, linked to a Trainer)
- `client@club.ua` / `client123` (client, linked to a Client with an active membership)
Plus ~15 clients, 4 trainers, 3 halls, 5 tariff plans, sessions for the current and next 2 weeks, ~3 months of visits & payments so reports look alive.

Access: `admin` — everything. `trainer` — read own profile/schedule/sessions/clients, mark booking attendance for own sessions. `client` — own data under `/me/*`, read public catalog (tariffs, trainers, sessions).

## Entities (response shapes)
```
Client      {id, full_name, birth_date, age, phone, email, notes, created_at,
             active_membership: Membership|null, last_visit_at: datetime|null}
Trainer     {id, full_name, specialization, phone, email, bio, is_active,
             schedule: WorkSlot[]}
WorkSlot    {id, weekday (0=Mon..6=Sun), start_time, end_time}
Hall        {id, name, capacity, description, is_active}
TariffPlan  {id, name, kind: "single"|"visit_pack"|"monthly"|"yearly"|"custom",
             duration_days: int, visits_limit: int|null, price, description, is_active}
Membership  {id, client_id, client_name, tariff_plan_id, tariff_name, kind,
             start_date, end_date, visits_left: int|null, price_paid,
             status: "active"|"expired"|"frozen"|"cancelled", days_left: int}
Visit       {id, client_id, client_name, membership_id, check_in_at, check_out_at|null}
Session     {id, title, kind: "group"|"individual", trainer_id, trainer_name,
             hall_id, hall_name, start_at, end_at, capacity, booked_count, price,
             status: "scheduled"|"cancelled"|"completed"}
Booking     {id, session_id, session_title, session_start_at, trainer_name, hall_name,
             client_id, client_name, status: "booked"|"cancelled"|"attended"|"missed", created_at}
Payment     {id, client_id, client_name, membership_id|null, booking_id|null, amount,
             method: "cash"|"card"|"online", purpose, paid_at}
Notification{id, client_id, client_name, kind: "membership_expiring"|"membership_expired"|"booking"|"info",
             message, channel: "in_app"|"email"|"sms", is_read, created_at}
Settings    {club_name, notify_days_before: int, open_time, close_time,
             notification_channels: string[]}
```

## Endpoints
Clients (admin; trainer read-only):
- `GET /clients?search=&status=active|expired|none` → Client[]
- `POST /clients` `{full_name, birth_date, phone, email, notes}` → Client
- `GET /clients/{id}` → Client ; `PUT /clients/{id}` ; `DELETE /clients/{id}` → 204
- `GET /clients/{id}/memberships` → Membership[]
- `GET /clients/{id}/visits` → Visit[]
- `GET /clients/{id}/bookings` → Booking[]

Trainers (read: any authenticated; write: admin):
- `GET /trainers` → Trainer[] ; `POST /trainers` `{full_name, specialization, phone, email, bio, password?}` (if password given, creates a trainer login with that email)
- `GET /trainers/{id}` ; `PUT /trainers/{id}` ; `DELETE /trainers/{id}` (soft: is_active=false)
- `PUT /trainers/{id}/schedule` body `WorkSlot[]` without ids → Trainer (replaces work schedule)
- `GET /trainers/{id}/clients` → Client[] (clients who booked this trainer's sessions)
- `GET /trainers/{id}/sessions?date_from=&date_to=` → Session[]

Halls: `GET /halls`, `POST /halls`, `PUT /halls/{id}`, `DELETE /halls/{id}` (admin writes).

Tariff plans: `GET /tariffs?active_only=true|false` (any, incl. anonymous), `POST /tariffs`, `PUT /tariffs/{id}`, `DELETE /tariffs/{id}` (soft) (admin).

Memberships (admin):
- `GET /memberships?status=&client_id=` → Membership[]
- `POST /memberships` `{client_id, tariff_plan_id, start_date?, method}` → Membership (created by factory from tariff kind; also creates a Payment)
- `POST /memberships/{id}/freeze` `{days}` → Membership ; `POST /memberships/{id}/unfreeze` ; `POST /memberships/{id}/cancel`

Visits (admin):
- `GET /visits?date=YYYY-MM-DD&client_id=` → Visit[] (default today)
- `POST /visits/check-in` `{client_id}` → Visit (validation chain: client exists → has active membership → not expired → visits left → not already inside; 409 with reason otherwise)
- `POST /visits/{id}/check-out` → Visit

Sessions:
- `GET /sessions?date_from=&date_to=&trainer_id=&hall_id=&kind=` → Session[] (any authenticated)
- `POST /sessions` `{title, kind, trainer_id, hall_id, start_at, end_at, capacity, price}` (admin; 409 if hall or trainer is busy, or outside trainer work schedule)
- `PUT /sessions/{id}` ; `POST /sessions/{id}/cancel` (admin) — cancelling notifies booked clients
- `GET /sessions/{id}/bookings` → Booking[] (admin, or the session's trainer)
- `POST /sessions/{id}/book` `{client_id?}` → Booking (client books self; admin may pass client_id). 409 if full / already booked / no active membership for group sessions. Individual sessions create a Payment of `price`.
- `POST /bookings/{id}/cancel` → Booking (owner client or admin)
- `POST /bookings/{id}/attendance` `{status: "attended"|"missed"}` → Booking (admin or session trainer)

Payments (admin): `GET /payments?date_from=&date_to=` → Payment[]

Notifications:
- `GET /notifications?client_id=` (admin) → Notification[]
- `POST /notifications/run-expiry-check` (admin) → `{created: int}` — runs the expiry check now (also runs automatically on startup and every hour)

Me (client role):
- `GET /me/client` → Client ; `PUT /me/client` `{full_name, phone, birth_date}`
- `GET /me/memberships` → Membership[] ; `POST /me/memberships` `{tariff_plan_id}` → Membership (online purchase, method "online")
- `GET /me/visits` → Visit[]
- `GET /me/bookings` → Booking[]
- `GET /me/notifications` → Notification[] ; `POST /me/notifications/{id}/read`

Reports (admin):
- `GET /reports/dashboard` → `{clients_total, active_memberships, visits_today, inside_now, income_month, expiring_soon: Membership[], upcoming_sessions: Session[]}`
- `GET /reports/client-activity?date_from=&date_to=` → `[{client_id, client_name, phone, membership_status, tariff_name|null, end_date|null, visits_count, bookings_count, last_visit_at|null, activity: "high"|"medium"|"low"|"none"}]`
- `GET /reports/income?period=month|year&year=2026&month=12` → `{period, total, by_day_or_month: [{label, amount}], by_tariff: [{tariff_name, amount, count}], by_method: [{method, amount}]}` (month → by day; year → by month)
- `GET /reports/trainer-load?date_from=&date_to=` → `[{trainer_id, trainer_name, sessions_count, hours, booked_total, by_weekday: [7 numbers of hours]}]`
- `GET /reports/hall-load?date_from=&date_to=` → `[{hall_id, hall_name, sessions_count, hours, occupancy_percent, by_weekday: [7 numbers of hours]}]`

Settings (admin): `GET /settings` → Settings ; `PUT /settings` → Settings
