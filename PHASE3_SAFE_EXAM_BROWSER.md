# Phase 3 — Safe Exam Browser (SEB)

Backend branch `feature/phase3-safe-exam-browser` (on top of Phase 2). Frontend branch `feature/phase3-safe-exam-browser` in `SMS_Client`.

## What it does

When a teacher turns on **Require Safe Exam Browser** for an online exam, the API refuses these requests unless they come from SEB running that exam's configuration:
- start an attempt
- load questions
- save an answer
- submit
- report events

The check runs on every request, so a student can't start in SEB and continue in Chrome with a copied token. Each refusal is logged on the attempt as `SEB_CHECK_FAILED`, with the reason and the user agent. Teachers see attempts as **SEB** or **Browser** in the results table.

How a request is verified (`src/modules/academics/online-exams/seb/seb-verification.ts`):

1. **Header, Config Key:** `X-SafeExamBrowser-ConfigKeyHash == sha256(requestUrl + ConfigKey)`.
2. **Header, Browser Exam Key:** `X-SafeExamBrowser-RequestHash == sha256(requestUrl + BEK)` (optional allow-list).
3. **JavaScript fallback:** the frontend forwards `SafeExamBrowser.security.configKey` / `browserExamKey` plus the page URL. The API recomputes the hash for that page URL, and only accepts page URLs on the app's own origins (`PUBLIC_APP_URL`, `CORS_ORIGINS`).

Comparisons are constant-time. An exam with no keys fails closed.

## Server setup

```bash
npm install            # adds @types/multer (dev)
npm run migration:run  # AddSafeExamBrowser
```

`.env`:

| Key | Why |
|---|---|
| `PUBLIC_API_URL=https://api.school.com` | SEB hashes the exact URL it requested. If the API is behind Nginx or a different host name, the server must rebuild that URL. **This is the #1 cause of "must be taken in SEB" while inside SEB.** |
| `PUBLIC_APP_URL=https://app.school.com` | Used to show teachers the Start and Quit URLs, and to limit the JS fallback to your own pages. |
| `TRUST_PROXY_HOPS=1` | Behind one proxy, so `req.protocol`/IP are right when `PUBLIC_API_URL` is unset. |
| `SEB_LINK_TTL_SECONDS=600` | How long a "Open in SEB" link works. |

## Teacher workflow (shown step by step in the exam's *Safe Exam Browser* tab)

1. Install SEB and open the **SEB Config Tool**.
2. **General → Start URL:** `https://app.school.com/seb/start` (or `…/seb/start?exam=<id>` to open one exam directly).
3. **Exam → Quit URL:** `https://app.school.com/seb/finished`. SEB closes itself when the student reaches it after submitting.
4. **Exam:** tick *Use Browser Exam Key and Config Key (send in HTTP header)*.
5. **Network → URL filter:** allow only the app and API hosts.
6. Save as *Starting an exam*, copy the **Config Key**.
7. In the app, upload the `.seb` file and paste the Config Key. Optionally add Browser Exam Keys to pin SEB versions. Then switch on **Require Safe Exam Browser**.

You can't publish an exam that requires SEB until both the file and a key are present. Settings lock once the exam is closed.

## Student flow

1. In a normal browser, *My exams* shows **Start in SEB**. The dialog links to the SEB download and fetches a short-lived signed `sebs://…/api/seb/config/<token>.seb` link.
2. SEB downloads the config (no login needed; the signed token is the permission) and opens the Start URL.
3. The student signs in on the Student tab. SEB has its own storage, so this happens again inside SEB. They pick the exam and take it in a distraction-free page (`/seb/attempt/:id`, no dashboard menu).
4. After submitting: **Finish and exit Safe Exam Browser** goes to the Quit URL.
5. If a student opens a running SEB exam in a normal browser, they get "Continue in Safe Exam Browser" instead of the questions.

## New API

| Method | Path | Who |
|---|---|---|
| GET / PATCH | `/api/online-exams/:id/seb` | staff: `{ sebRequired?, configKeys?, browserExamKeys? }` |
| POST | `/api/online-exams/:id/seb/config-file` | staff, multipart field `file` (`.seb`, ≤ 1 MB) |
| DELETE | `/api/online-exams/:id/seb/config-file` | staff |
| POST | `/api/student/online-exams/:examId/seb-launch` | student → `{ sebUrl, downloadUrl, expiresAt }` |
| GET | `/api/seb/config/:token.seb` | public, signed token, rate-limited |

## Per-attempt SEB pass (fix for stale keys mid-exam)

SEB's key hashes are tied to the page URL. In this single-page app the page can change (for example `/seb/start` → `/seb/attempt/…`) without a reload, and SEB then sends hashes for the wrong URL. Real tests showed the start passing and every answer save afterwards refused with `KEY_MISMATCH`.

The fix has two parts:

- **The pass:** when a request for an attempt passes the real key check (the start, or loading the attempt), the response includes `sebSessionToken`. The token is an HMAC over the attempt id, the student and a hash of the browser's user agent, signed with `JWT_SECRET:seb-attempt`.
- **Sending it back:** the frontend keeps the token in `sessionStorage` (in SEB's own tab only) and sends it as `X-SEB-Attempt-Token` on that attempt's later requests. The server accepts a valid pass in place of fresh hashes, and only while the attempt is in progress.

Inside SEB, opening an attempt is also a full page load, so SEB computes fresh hashes for the exam page.

What this changes for security: a student would have to copy the pass *and* their access token out of SEB's locked-down window into another browser that sends the same user agent. That is the same bar as stealing the login session itself. Every real check failure is still logged.

## Security notes — be honest with your school

- SEB locks down the student's computer: no other apps, copy/paste, screenshots, and VMs are detected if configured. The server makes sure answers can only come from SEB.
- **A Config Key alone is not secret against a determined student.** Anyone who gets the `.seb` file can compute the Config Key, and so forge the header in a normal browser with custom tooling. Mitigations already in place:
  - the `.seb` file is only served through short-lived signed links;
  - every check is URL-bound and logged.

  For higher stakes:
  - add **Browser Exam Keys**: they include the SEB binary, so they're much harder to fake;
  - password-encrypt the `.seb` file in the Config Tool and give the password to invigilators;
  - keep human invigilation;
  - for large proctored sessions, consider **SEB Server**.
- Time limits, attempt limits, answer keys and grading are all enforced on the server regardless of SEB.

## Test checklist (do this once per environment)

- [ ] Normal browser, SEB-required exam → the *Start in SEB* dialog. Calling the API directly returns `403 SEB_REQUIRED`.
- [ ] SEB with the uploaded config → the exam starts. The teacher's results show **SEB**.
- [ ] Change one setting in the Config Tool and re-save without updating the key → refused with `KEY_MISMATCH` in the activity log.
- [ ] Inside SEB, answers save (no "not saved yet") and the activity log has no `SEB_CHECK_FAILED` after `STARTED`.
- [ ] Submit inside SEB → *Finish and exit* closes SEB via the Quit URL.
- [ ] Behind the production proxy: if SEB is refused with `KEY_MISMATCH`, set `PUBLIC_API_URL` to the exact public origin.

## Verified here

- 131 backend unit tests pass, including hash verification, the JS fallback origin check, launch-token tamper/expiry, and SEB enforcement on start/answer.
- Both builds pass.
- **Not yet tested with a real SEB client or a real database** (local DB credentials were rejected). The checklist above is the next step.
