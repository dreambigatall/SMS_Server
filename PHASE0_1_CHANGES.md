# Phase 0 + 1 — Security hardening & student accounts

Branch: `feature/phase0-1-hardening-student-accounts` (cut from `phase02`).

## Setup after pulling

```bash
npm install                 # adds helmet, dotenv
npm run migration:run       # AddRefreshTokens, AddStudentAccounts
npm run seed:permissions    # optional, keeps permission descriptions in sync
```

New `.env` keys (see `.env.example`):

| Key | Default | Notes |
|-----|---------|-------|
| `JWT_ACCESS_TOKEN_TTL_SECONDS` | `900` (15 min) | was hard-coded 12h |
| `REFRESH_TOKEN_TTL_DAYS` | `30` | |
| `CORS_ORIGINS` | – | comma-separated; **required when `NODE_ENV=production`**. Unset in dev = any origin. |
| `TRUST_PROXY_HOPS` | `0` | set to `1` behind one Nginx/load balancer so rate limits see the real IP |

---

## ⚠️ Breaking changes for the frontend

### 1. Login now returns a refresh token; access tokens last 15 minutes

`POST /api/auth/login` (and the new `/auth/student-login`) respond with:

```json
{
  "accessToken": "…",
  "accessTokenExpiresIn": 900,
  "refreshToken": "…opaque…",
  "refreshTokenExpiresAt": "2026-12-28T…Z",
  "user": { "...": "...", "mustChangePassword": false, "profileType": "STAFF|PARENT|STUDENT", "student": null },
  "onboarding": { }
}
```

Store `refreshToken` securely. It's never shown again.

### 2. `POST /api/auth/refresh` changed

| Before | Now |
|--------|-----|
| Needed `Authorization: Bearer <access>`; worked even after the session was revoked (security bug) | **No Authorization header.** Body: `{ "refreshToken": "…" }` |
| Returned a new access token | Returns a new **access + refresh** pair. The old refresh token is now dead (rotation). |

Recommended client logic:
1. API returns `401` with `error.code` = `SESSION_INVALIDATED`, or the access token has expired. Call `/auth/refresh` **once** (single-flight: queue other requests while it runs), then retry.
2. If refresh returns `INVALID_REFRESH_TOKEN` or `REFRESH_TOKEN_REUSED`, clear storage and send the user to login.
3. A role change still works without re-login: the old access token gets `SESSION_INVALIDATED`, refresh gives a token with the new permissions.

### 3. Error codes on login
Wrong email/password now returns `error.code = INVALID_CREDENTIALS` (the message is unchanged).

### 4. Unexpected server errors
They now always return `{ message: "Internal server error", error.code: "INTERNAL_ERROR" }`. Details are only in the server log.

---

## New endpoints

### Auth
| Method | Path | Auth | Body |
|--------|------|------|------|
| POST | `/api/auth/student-login` | – | `{ schoolCode, admissionNumber, password }` |
| POST | `/api/auth/refresh` | – | `{ refreshToken }` |
| POST | `/api/auth/logout` | – | `{ refreshToken }` → ends that device's session |
| POST | `/api/auth/logout-all` | Bearer | → ends every session for the user |
| POST | `/api/auth/change-password` | Bearer | `{ currentPassword, newPassword }` (8–72 chars, a letter + a number). Returns a fresh session and signs out other devices. |

If `user.mustChangePassword` is `true` after login, show a "set your password" screen before anything else.

### Student accounts (staff, permission `manage_student_accounts`)
| Method | Path | Body / result |
|--------|------|---------------|
| POST | `/api/students/:id/account` | `{ email?, password?, mustChangePassword? }` → `{ account, temporaryPassword }`. `temporaryPassword` is only set when the server generated one. |
| GET | `/api/students/:id/account` | account summary (also allowed with `view_students`) |
| POST | `/api/students/:id/account/reset-password` | → `{ account, temporaryPassword }`, signs the student out everywhere |
| PATCH | `/api/students/:id/account/status` | `{ status: ACTIVE\|SUSPENDED\|REVOKED }` |
| POST | `/api/students/accounts/bulk` | `{ studentIds: [...] }` **or** `{ sectionId }` (max 100) → `{ created: [{…, temporaryPassword}], skipped: [{studentId, reason}], summary }` |

Responses that contain temporary passwords are sent with `Cache-Control: no-store`. Show them once (e.g. a printable credential slip) and don't persist them.

Students sign in with **school code + admission number + password**. Email is optional for student accounts.

### Student portal (permission `view_student_portal`, granted to the new **Student** role)
| GET | `/api/student-portal/me` | `{ student, currentEnrollment, enrollments }` |

---

## What changed under the hood

- `refresh_tokens` table: only SHA-256 hashes are stored. Tokens rotate on every refresh. Replaying an already-used token revokes that whole login session (a short grace window covers two tabs refreshing at once).
- Suspending, revoking or deleting a user, resetting or changing a password, and deleting a student all revoke refresh tokens.
- `student_profiles` table links `users` ↔ `students` (one active account per student).
- `users.email` is now nullable; `users.mustChangePassword` was added.
- New permissions `manage_student_accounts` (Super Admin, Principal, Academic Admin, Registrar) and `view_student_portal` (Student role). Every existing school gets a `Student` role.
- `helmet` security headers; CORS allow-list; `trust proxy` setting. The rate limiter no longer trusts a raw `X-Forwarded-For`.
- Platform admin key is compared in constant time. Login takes the same time whether or not the email exists.
- Fixed the 5 failing tests; all spec files typecheck; added tests for rotation, student accounts, passwords and CORS (80 tests).
- `dotenv` is now an explicit dependency (the migration CLI imported it but it wasn't installed at the top level).

## Known limits / next
- The rate limiter is still in-memory (per instance). Move it to Redis before running more than one API instance.
- Refresh tokens travel in JSON. An httpOnly cookie would be safer against XSS if the frontend can use credentialed CORS.
- `mustChangePassword` is reported to the client but not enforced server-side yet.
