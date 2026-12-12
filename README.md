# Yumuri Backend

[Español](README.es.md)

REST API for the **Campamento Yumuri** reservation system. Churches book the camp for a range of dates, choose
rooms and a meal plan, and the camp staff approve, reject, cancel or close those bookings. The web panel lives in
[JosueML/yumuri-frontend](https://github.com/JosueML/yumuri-frontend).

Built with NestJS 11, TypeScript and TypeORM. It runs on SQLite for local development and on PostgreSQL in
production.

## Features

- **Rooms and menu:** rooms with capacity and a nightly price; breakfast (`D`), lunch (`M`) and dinner (`C`)
  dishes with a per-person price. Items in use are deactivated instead of deleted.
- **Reservations:** church and contact details, dates, number of people (minimum 80), rooms and a day-by-day
  meal plan. States: pending `P`, approved `A`, rejected `R`, cancelled `C`, finished `F`.
- **One approved reservation per date:** several churches may request overlapping dates, but only one approved
  booking can hold each day. On PostgreSQL an exclusion constraint enforces this even under concurrent approvals.
- **Price traceability:** each reservation keeps the price an item had when it was added. When a price changes,
  staff decide which open reservations take the new one; closed reservations never change.
- **Audit trail:** every create, update and delete stores the before and after values, who made the change, when
  and why. Deletes are soft.
- **Users and roles:** JWT login with `admin`, `staff` and `viewer` roles, plus rate limiting.
- **Public endpoints:** churches can check availability and send a booking request without an account, with
  per-IP limits, a honeypot field and an optional CAPTCHA (Cloudflare Turnstile, Google reCAPTCHA v2/v3 or hCaptcha).
- **Email notifications (optional):** over SMTP, off until configured. Churches get an email when their request
  is received, approved, rejected or cancelled; staff get one for each new public request.
- **Swagger** docs at `/docs` and a `/health` endpoint for Docker and load balancers.

## Requirements

- Node.js 22
- pnpm
- Docker (optional, only to run PostgreSQL locally)

## Getting started (local development)

```bash
git clone https://github.com/JosueML/yumuri-backend
```

```bash
cd yumuri-backend && pnpm install && cp .env.example .env
```

Edit `.env` and set at least:

- `JWT_SECRET`: a long random string. The app refuses to start without it.
- `ADMIN_EMAIL` and `ADMIN_PASSWORD` (8+ characters): the first admin is created on startup when there are no
  users.

Then start the API:

```bash
pnpm run start:dev
```

The API listens on `http://localhost:3000` and Swagger is at `http://localhost:3000/docs`. In development it uses
SQLite: the database file (`./data/dev.sqlite` by default) is created on first start and is not tracked by git.

To develop against PostgreSQL instead, start the bundled container (database `campamento`, user and password
`postgres`) and set `DB_TYPE=postgres` plus the `DB_*` variables in `.env`:

```bash
docker compose up -d
```

## Configuration

All settings come from environment variables (`.env` in development). `.env.example` lists every one with comments.

### Runtime and database

| Variable | Description |
|---|---|
| `NODE_ENV` | `development` uses SQLite; `production` uses PostgreSQL |
| `DB_TYPE` | `sqlite` or `postgres`. Overrides the choice made by `NODE_ENV` |
| `DB_FILE` | SQLite file path (default `./data/dev.sqlite`) |
| `DATABASE_URL` | PostgreSQL connection URL, `postgresql://user:password@host:5432/db`. Takes precedence over the `DB_*` variables below |
| `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_NAME` | PostgreSQL connection, when `DATABASE_URL` is not set |
| `DB_SSL` | `true` to connect to PostgreSQL over SSL |
| `DB_SYNCHRONIZE` | Automatic schema sync. Defaults to `true` in development and `false` in production |
| `DB_MIGRATIONS_RUN` | Apply pending migrations on startup (PostgreSQL only). On by default when `DB_SYNCHRONIZE` is off |
| `PORT` | HTTP port (default `3000`) |
| `TZ` | Server time zone. **Must be the camp's time zone** (for example `America/Havana`): the API uses it to decide what "today" is |
| `FINALIZAR_RESERVAS_AUTOMATICO` | Automatic finishing of approved reservations whose stay is over (see below). Default `true`; `false` turns it off |

### Security

| Variable | Description |
|---|---|
| `JWT_SECRET` | Required. Secret used to sign tokens (they expire after 8 hours) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NOMBRE` | First admin, created on startup when there are no users |
| `CORS_ORIGINS` | Comma-separated allowed origins. Unset: any origin in development, none in production |
| `TRUST_PROXY` | Set to `1` behind a reverse proxy so rate limits use the real client IP |
| `SWAGGER_ENABLED` | `/docs` is on by default in development and off in production |

### Camp settings

These override the defaults in `src/config/config.yaml`. Invalid values stop the app on startup with a message
listing the accepted values.

| Variable | Default | Description |
|---|---|---|
| `CAMPAMENTO_NOMBRE`, `CAMPAMENTO_DIRECCION`, `CAMPAMENTO_TELEFONO`, `CAMPAMENTO_EMAIL` | from `config.yaml` | Camp name and contact details, shown on the public pages |
| `RESERVAS_COINCIDENCIAS` | `permitir` | What to do when a request overlaps other bookings: `permitir` (accept), `bloquear_aprobadas` (409 if it overlaps an approved or finished one) or `bloquear_todas` (409 if it overlaps any pending, approved or finished one) |
| `SOLICITUD_PUBLICA_HABILITADA` | `true` | Allow booking requests without an account |
| `DISPONIBILIDAD_PUBLICA` | `true` | Allow checking availability without an account |
| `PRECIOS_PUBLICOS` | `true` | Show prices in the public catalog |
| `CAPTCHA_PROVEEDOR` | empty (no CAPTCHA) | CAPTCHA for public requests: `turnstile`, `recaptcha` or `hcaptcha`. See `src/publico/captcha/README.md` |
| `CAPTCHA_SECRETO` | — | Provider secret key. Required when a provider is set; only used server-side, never returned |
| `CAPTCHA_CLAVE_PUBLICA` | — | Widget site key. Required when a provider is set; returned in `GET /publico/configuracion` |
| `CAPTCHA_PUNTUACION_MINIMA` | `0.5` | reCAPTCHA v3 only: minimum score (0 to 1) to accept a request |
| `PUBLICO_SOLICITUDES_LIMITE`, `PUBLICO_SOLICITUDES_VENTANA_MINUTOS` | `5`, `60` | Public requests allowed per IP per window |
| `PUBLICO_CONSULTAS_LIMITE`, `PUBLICO_CONSULTAS_VENTANA_MINUTOS` | `60`, `1` | Public queries allowed per IP and endpoint per window |

### Automatic finishing of reservations

On startup and then every hour, every approved reservation (`A`) whose stay is over moves to finished (`F`),
just like `POST /reservaciones/:id/finalizar`. Stays are the half-open interval `[fechaInicio, fechaFin)`, so a
stay is over when today (in the server's `TZ`) is on or after `fechaFin`: the checkout day already counts as
finished. Pending, rejected, cancelled, deleted and ongoing or future approved reservations are never touched.

Each change is recorded in `historial_cambio` with no user (`actorId` and `actorEmail` empty) and the reason
`Finalización automática`, which tells it apart from a manual finish (`Reserva: finalizar`). It is safe with
several instances or overlapping runs: each reservation is finished in its own transaction after re-checking its
state (with the row locked on PostgreSQL), so none is finished twice, and a failure on one is logged without
stopping the rest. Set `FINALIZAR_RESERVAS_AUTOMATICO=false` to finish reservations by hand only. The interval is
`INTERVALO_FINALIZACION_MS` in `src/reservaciones/finalizacion-automatica.service.ts`.

### Email (SMTP)

Email is off while `SMTP_HOST` is empty: the app logs a warning on startup and sends nothing. Once `SMTP_HOST` is
set, a missing or invalid required value stops the app on startup with a message naming the variable. The password
is never logged.

| Variable | Default | Description |
|---|---|---|
| `SMTP_HOST` | empty (email off) | SMTP server |
| `SMTP_PORT` | `587` | SMTP port |
| `SMTP_SECURE` | `true` on port 465, otherwise `false` | `true` for direct TLS (465); `false` uses STARTTLS when the server offers it (587) |
| `SMTP_USER`, `SMTP_PASSWORD` | empty | Credentials. Set both, or neither for a server that needs no login |
| `EMAIL_REMITENTE` | required with `SMTP_HOST` | "From" address, e.g. `Campamento Yumuri <reservas@example.com>` |
| `EMAIL_AVISOS_PERSONAL` | empty | Staff addresses, comma-separated, that are told about new public requests |

What gets sent, in Spanish, as plain text and simple HTML, signed with the camp's name and contact details
(`CAMPAMENTO_*`; `CAMPAMENTO_EMAIL` is used as the Reply-To address):

- To the church, only if the reservation has `emailContacto`: public request received, approved, rejected (with the
  reason) and cancelled (with the reason). Pending requests rejected while approving another one are notified too.
  Reservations entered by staff get no "received" email.
- To staff (`EMAIL_AVISOS_PERSONAL`): each new public request.

Emails go out after the change is saved, in the background. A failed send is logged and never fails or delays the
request.

Example with Gmail: turn on 2-Step Verification and create an
[app password](https://myaccount.google.com/apppasswords); use it as `SMTP_PASSWORD`, not your normal password.

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=camp.bookings@gmail.com
SMTP_PASSWORD=your-16-char-app-password
EMAIL_REMITENTE="Campamento Yumuri <camp.bookings@gmail.com>"
EMAIL_AVISOS_PERSONAL=frontdesk@example.com,pastor@example.com
```

Other providers work the same way: Outlook/Microsoft 365 uses `smtp.office365.com` on port 587; transactional
services such as Brevo, Mailgun or SendGrid give you a host, port, user and key to put in the same variables.

## Deployment

### Docker

The multi-stage `Dockerfile` (`node:22-alpine`) builds the app and ships only production dependencies, runs as
the non-root `node` user, exposes port 3000 and includes a `HEALTHCHECK` against `/health`.

```bash
docker build -t yumuri-backend .
```

`docker-compose.prod.yml` runs the API with PostgreSQL 16 (persistent volume, database not exposed). Create a
`.env` next to it with `DB_USERNAME`, `DB_PASSWORD`, `DB_NAME`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`
and `CORS_ORIGINS`, then:

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

Migrations run automatically on startup, so a new database needs no manual steps.

### Platforms that provide the database (Dokploy and similar)

Build from the `Dockerfile` and set these variables:

```env
NODE_ENV=production
TZ=America/Havana
DATABASE_URL=postgresql://user:password@host:5432/db
JWT_SECRET=a-long-random-string
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=a-strong-password
CORS_ORIGINS=https://your-frontend.example.com
TRUST_PROXY=1
```

In Dokploy, copy the PostgreSQL service's **Internal Connection URL** into `DATABASE_URL`. Special characters in
the password must be URL-encoded (`@` → `%40`). Check that the deployment works with `GET /health`, which
returns `{"status":"ok","db":"ok"}`.

## Database migrations

Production uses TypeORM migrations (`src/migrations/`), which are PostgreSQL SQL. SQLite in development uses
`synchronize`. The commands read `DATABASE_URL` or the `DB_*` variables.

| Command | Description |
|---|---|
| `pnpm migration:generate src/migrations/Name` | Generate a migration from entity changes |
| `pnpm migration:create src/migrations/Name` | Create an empty migration |
| `pnpm migration:run` | Apply pending migrations |
| `pnpm migration:revert` | Revert the last migration |
| `pnpm migration:show` | List migrations and their status |
| `pnpm migration:run:prod` | Same as `migration:run`, using the compiled code in `dist/` |

## Demo data

To try the system on an empty database, `pnpm datos:demo` (or `DATOS_DEMO=true` on startup) loads sample rooms,
meals, users and 21 reservations. It only runs when the database has no rooms, meals or reservations (deleted ones
included), so it is safe to leave on; with `DATOS_DEMO` unset or `false` it does nothing.

- Reservation dates are computed from the day of the load (server time zone, `TZ`) and spread over about six months
  before and after it: finished stays (`F`) in the past, one approved stay in progress, approved and pending ones
  in the future (some pending ones overlap each other and an approved one), plus rejected and cancelled ones.
  All have rooms, a meal plan and history, and one room has a price change with decisions on open reservations.
- Everything goes through the same services as the API, so the "one approved reservation per date" rule (an
  exclusion constraint in PostgreSQL) and `RESERVAS_COINCIDENCIAS` are respected. With `bloquear_todas`, the
  overlapping requests are skipped (logged) and the rest is loaded.
- Past reservations are already `F`: they do not depend on any automatic finishing job.
- Example users (`recepcion@campamento.local`, `staff`; `consulta@campamento.local`, `viewer`) get the password from
  `DATOS_DEMO_PASSWORD`; there are no hard-coded passwords. Without it, everything else is still loaded and the
  log warns that the users were skipped.

In the production container (no pnpm in the image) run `node dist/datos-demo/cli`. See
[README.es.md](README.es.md#datos-de-demostración) for details.

## Roles

All routes except `/`, `GET /health`, `POST /auth/login` and `/publico/*` require `Authorization: Bearer <token>`.

| Action | admin | staff | viewer |
|---|:-:|:-:|:-:|
| View meals, rooms and reservations | ✅ | ✅ | ✅ |
| Create and edit reservations; approve, reject, cancel and finish them | ✅ | ✅ | ❌ |
| View a reservation's history and the reservations affected by a price change | ✅ | ✅ | ❌ |
| Delete reservations | ✅ | ❌ | ❌ |
| Manage meals, rooms and users; view the global audit log | ✅ | ❌ | ❌ |
| View own profile and change own password | ✅ | ✅ | ✅ |

Rate limits per IP: 100 requests per minute, 5 login attempts per minute, plus the public limits above. Exceeding
them returns `429`.

## API

The full endpoint reference (in Spanish) is in [ENDPOINTS.md](ENDPOINTS.md), and the interactive version in
Swagger at `/docs`. Main groups: `/auth`, `/usuarios`, `/comidas`, `/habitaciones`, `/reservaciones`,
`/historial` and `/publico`.

## Development commands

| Command | Description |
|---|---|
| `pnpm run start:dev` | Start in watch mode |
| `pnpm run build` / `pnpm run start:prod` | Build and run the compiled app |
| `pnpm exec jest --runInBand` | Unit and integration tests |
| `pnpm run test:e2e` | End-to-end tests |
| `pnpm exec eslint .` | Lint |
| `pnpm exec tsc --noEmit` | Type check |

## Project structure

```text
src/
  auth/           login, JWT and roles
  usuarios/       user management
  comidas/        meals (menu)
  habitaciones/   rooms
  reservaciones/  reservations, states and price decisions
  publico/        public endpoints for churches
  historial/      change history (before/after values)
  auditoria/      request audit log
  config/         camp settings (config.yaml + environment)
  correo/         SMTP email notifications
  database/       TypeORM data source and connection options
  migrations/     PostgreSQL migrations
  datos-demo/     demo data
  health/         /health endpoint
```

## License

[MIT](LICENSE) © JosueML
