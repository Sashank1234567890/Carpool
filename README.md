# CabPool

A mobile-first web application where the general public can book cabs and share rides to split fares transparently, with verified Indian college student badges and optional student-only ride filtering.

## Stack
- **Backend:** Node.js 20+, Express 5, MongoDB with Mongoose (Atlas or local), Socket.IO, Zod
- **Frontend:** React 19, Vite, React Router v7 (`react-router`), Tailwind CSS v4, Leaflet + OpenStreetMap, `lucide-react`, `embla-carousel-react`, `date-fns`
- **Auth & Security:** Email OTP (`bcryptjs`), JWT in `httpOnly` cookie, double-submit CSRF protection (`cabpool_csrf` + `x-csrf-token`), `helmet`, `express-rate-limit`, immediate suspension & socket eviction
- **Tests:** Vitest, Supertest, `mongodb-memory-server` (`MongoMemoryReplSet` for real MongoDB transaction & concurrency tests)

---

## Architecture

```
Carpool/
├── server/
│   ├── src/
│   │   ├── config/        # DB connection & role/status constants
│   │   ├── controllers/   # Auth & driver verification controllers
│   │   ├── middleware/    # JWT protect, admin guard, CSRF
│   │   ├── models/        # User, Otp, DriverProfile, Cab, Booking, Trip, JoinRequest,
│   │   │                  # Message, Notification, Block, Report, StudentVerification, CollegeDomain
│   │   ├── routes/        # Thin Express routers
│   │   ├── seeds/         # seedAdmin.js (admins are never created via signup)
│   │   ├── services/      # Business logic, matching, fare split, MongoDB transactions
│   │   ├── sockets/       # Socket.IO auth, live cab location privacy & trip chat
│   │   └── validators/    # Zod request schemas
│   └── tests/             # Unit, integration, Socket.IO & replica-set concurrency tests
└── client/
    └── src/
        ├── api/           # Cookie + CSRF-aware fetch wrapper
        ├── components/    # Navbar, CabMap (Leaflet/OSM), CabCarousel (Embla), DateTimePicker (date-fns), ChatPanel
        ├── hooks/         # useAuth, useSocket
        └── pages/         # Auth, Home, SearchResults, TripDetails, MyTrips, Driver, Notifications, Profile, Admin
```

---

## Environment Variables (`server/.env`)

Copy `server/.env.example` to `server/.env` and fill in your values (never commit `.env`):

| Variable | Description |
| --- | --- |
| `PORT` | Backend HTTP port (default `5000`) |
| `NODE_ENV` | `development` or `production` |
| `MONGO_URI` | MongoDB Atlas connection string |
| `CLIENT_URL` | Frontend origin for CORS & Socket.IO (e.g. `http://localhost:5173`) |
| `JWT_SECRET` | Long random secret for signing JWTs |
| `JWT_EXPIRES_IN` | Token lifetime (e.g. `7d`) |
| `COOKIE_NAME` | Auth cookie name (`cabpool_token`) |
| `OTP_EXPIRES_MINUTES` | OTP expiry in minutes (`10`) |
| `COLLEGE_EMAIL_DOMAIN` | Optional extra college domain (Indian `.ac.in`/`.edu.in`/`.res.in`/`.ernet.in` domains auto-verify via OTP) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | Nodemailer SMTP credentials (in `development`, emails log to server console if SMTP is unset) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | Used by `npm run seed:admin` |

---

## Local Setup

### 1. Backend
```bash
cd server
npm install
cp .env.example .env   # fill in MONGO_URI, JWT_SECRET, ADMIN_*
npm run seed:admin     # creates the initial ADMIN user
npm run dev            # starts Express + Socket.IO on :5000
```

### 2. Frontend
```bash
cd client
npm install
npm run dev            # starts Vite dev server on :5173 (proxies /api and /socket.io to :5000)
```

### 3. Tests
```bash
cd server
npx vitest run         # runs all unit, integration, Socket.IO & MongoMemoryReplSet concurrency tests
```

---

## Deployment Notes
- **Database:** MongoDB Atlas (replica set enabled, required for multi-document ACID transactions).
- **Backend:** Deploy `server/` to Render, Railway, or Fly.io with `NODE_ENV=production`, `CLIENT_URL=https://your-frontend.vercel.app`, and SMTP credentials configured.
- **Frontend:** Deploy `client/` (`npm run build` -> `dist/`) to Vercel or Netlify, configuring `/api` and `/socket.io` rewrites or pointing to your backend origin.

---

## Known v1 Limitations
- No real payment gateway integration; fare splits are calculated in whole rupees for settlement between riders/drivers.
- No external commercial cab-dispatch API; drivers onboard directly and are verified by admins.
- Driver and student ID document keys are stored as references/URLs rather than a built-in S3/Cloudinary file uploader.
- Web app only (mobile-first at `360px+` width); no native iOS/Android app in v1.
