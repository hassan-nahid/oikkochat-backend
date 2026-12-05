# Oikko.me — Backend API & Realtime Server

> Modular Clean Architecture Node.js backend powering **Oikko.me** — providing JWT & Google OAuth authentication, zero-knowledge E2EE key exchange & backup storage, real-time direct & group messaging, WebRTC signaling with Cloudflare Realtime TURN credentials, Cloudinary media uploads, and Web Push notifications.

---

## Key Features

- **Modular Clean Architecture** (`src/app/modules/<domain>/*`) with strict separation of routes, controllers, services, models, interfaces, and Zod validation schemas.
- **Authentication & Security**
  - Email/Password auth + **Google OAuth 2.0** (Passport.js) with auto-generated unique usernames and seamless provider linking.
  - Access + Refresh JWT tokens with HTTP-only cookie and mobile PWA `body.refreshToken` fallback.
  - `helmet`, `compression`, `express-rate-limit`, structured **Winston** logging, and centralized error handling.
- **Zero-Knowledge E2EE Support**
  - Public key registry (`PUT /api/v1/user/e2ee/public-key`, `GET /api/v1/user/e2ee/public-key/:userId`).
  - Encrypted PIN key backup storage (`PUT/GET /api/v1/user/e2ee/backup`) — server only stores ciphertext, IV, and salt.
  - Per-member wrapped group encryption keys on `Conversation`.
- **Direct & Group Conversations**
  - Direct 1-on-1 chats, Group creation, admin controls (update info, add/remove members, leave), shareable group invite codes, and per-conversation disappearing message TTL (`expiresAt` MongoDB TTL index).
- **Rich Realtime Messaging & Presence (Socket.IO)**
  - Multi-device presence tracking (`Map<userId, Set<socketId>>`), room-based delivery (`conversation:<id>`), typing indicators, read receipts, reactions, replies, edits, pins, unsend, and real-time friend request events.
- **HD Calls & Media**
  - Dynamic 24-hour **Cloudflare Realtime TURN** ICE credentials endpoint (`GET /api/v1/auth/ice-servers`).
  - Automatic 1-on-1 call history logging (`completed`, `missed`, `declined`).
  - **Cloudinary** media/file/voice uploads via Multer (`resource_type: "auto"`, 25MB limit).
- **Background Web Push**
  - VAPID Web Push subscription management (`POST /api/v1/user/push/subscribe`) for offline PWA notifications.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Runtime & Framework | Node.js 20+, Express 5, TypeScript 5 |
| Database & Cache | MongoDB (Mongoose 9), Redis 6 |
| Realtime | Socket.IO 4 |
| Auth & Validation | Passport.js (Google OAuth 2.0), JWT, bcryptjs, Zod |
| Media & Relay | Cloudinary, Multer, Cloudflare Realtime TURN, Web Push (VAPID) |
| Deployment | Render |

---

## Getting Started

### Prerequisites

- Node.js `>= 20`
- MongoDB Atlas / local MongoDB URI
- Redis instance (optional/recommended for OTP & caching)
- Cloudinary account (for image, video, audio & file uploads)

### Installation

```bash
git clone https://github.com/hassan-nahid/oikkochat-backend.git
cd oikkochat-backend
npm install
```

### Environment Variables

Create a `.env` file in `backend/` with the following variables:

```env
PORT=5000
NODE_ENV=development
DB_URL=mongodb+srv://<user>:<password>@<cluster>/<db>
FRONTEND_URL=http://localhost:5173

# JWT Secrets
JWT_ACCESS_SECRET=your_access_secret
JWT_ACCESS_EXPIRES=1d
JWT_REFRESH_SECRET=your_refresh_secret
JWT_REFRESH_EXPIRES=30d
BCRYPT_SALT_ROUND=10
EXPRESS_SESSION_SECRET=your_session_secret

# Google OAuth 2.0
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
GOOGLE_CALLBACK_URL=http://localhost:5000/api/v1/auth/google/callback

# Cloudinary
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_USERNAME=default
REDIS_PASSWORD=

# SMTP (Email OTP)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_USER=
SMTP_PASS=
SMTP_FROM=

# Cloudflare Realtime TURN (Optional — enables global HD WebRTC relay)
CLOUDFLARE_TURN_TOKEN_ID=
CLOUDFLARE_TURN_API_TOKEN=

# Web Push VAPID Keys (Optional — run `npx web-push generate-vapid-keys`)
VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_SUBJECT=mailto:support@oikko.me

# Firebase Cloud Messaging (FCM) — for Capacitor Android/iOS Push Notifications
FIREBASE_PROJECT_ID=
FIREBASE_CLIENT_EMAIL=
FIREBASE_PRIVATE_KEY=
```

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start dev server with `tsx watch` |
| `npm run build` | Compile TypeScript (`tsc`) to `dist/` |
| `npm start` | Run compiled production server (`node dist/server.js`) |
| `npm run lint` | Run ESLint across `src/` |

---

## API Overview

Base URL: `/api/v1`

| Module | Base Route | Highlights |
| --- | --- | --- |
| Health | `GET /health` | Server & DB uptime check |
| Auth | `/auth` | Login, Refresh Token, Logout, Change/Set Password, Google OAuth, `GET /ice-servers` |
| User | `/user` | Register, Me, Profile Update, Friend Search/Requests/Block, E2EE Public Key & Backup, Push Subscribe |
| Conversation | `/conversation` | Direct & Group Conversations, Admin Controls, Invite Links, Disappearing Timers |
| Message | `/message` | Send Text/File, History Pagination, Edit, React, Pin, Unsend, Read Receipts |
| OTP | `/otp` | Send & Verify Email OTP |

---

## Project Structure

```text
backend/
└── src/
    ├── app.ts                      # Express app setup, CORS, security, routes
    ├── server.ts                   # HTTP + Socket.IO server bootstrap & graceful shutdown
    └── app/
        ├── config/                 # env, cloudinary, multer, passport, redis
        ├── errorHelpers/           # AppError
        ├── helpers/                # Mongoose/Zod error normalizers
        ├── middlewares/            # checkAuth, validateRequest, security, requestLogger, globalErrorHandler
        ├── modules/
        │   ├── auth/
        │   ├── conversation/
        │   ├── message/
        │   ├── otp/
        │   └── user/
        ├── routes/                 # Central v1 router
        ├── socket/                 # Socket.IO messaging, presence & WebRTC signaling
        └── utils/                  # logger, catchAsync, sendResponse, queryBuilder, webPush, userTokens
```

---

## License

MIT © Oikko.me
