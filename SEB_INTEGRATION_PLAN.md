# Backend Review + Safe Exam Browser (SEB) Integration Plan

Scope reviewed: `src/` (NestJS 11 + TypeORM 0.3 + PostgreSQL), 29 migrations, 13 unit-test suites.
Checks run: `npx jest` → **46 passed / 5 failed** (3 suites). `tsc -p tsconfig.build.json` → production code compiles cleanly; spec files do not typecheck.

---

## Part 1 — Strong points

| # | Strength | Where |
|---|----------|-------|
| 1 | Clean feature-module layout (schools, auth, roles, users, students, academics/*, parent-portal), one folder per domain with `dto/`, `entities/`, `enums/`. | `src/modules/**` |
| 2 | Strict input validation globally: `whitelist` + `forbidNonWhitelisted` + `transform`. Unknown fields are rejected, not silently ignored. | `src/main.ts:14` |
| 3 | Env validated at boot with Joi; secrets (`JWT_SECRET`, `PLATFORM_ADMIN_KEY`) required with min length. | `src/config/env.validation.ts` |
| 4 | Migrations only, `synchronize` defaults to false. Incremental, well-named migrations including partial unique indexes for soft-delete. | `src/database/migrations/` |
| 5 | Multi-tenancy: every query is scoped by `schoolId` taken from the JWT, never from the request body. | e.g. `students.service.ts:88` |
| 6 | Real RBAC: permission catalog, multi-role users, role templates, `RequirePermissions` (all) and `RequireAnyPermissions` (any). | `modules/roles/`, `permissions.guard.ts` |
| 7 | Session invalidation via `tokenVersion`, bumped on role/permission/status changes. | `roles.service.ts:253`, `user-management.service.ts:42` |
| 8 | Audit logs for attendance, assessment scores and exam scores — important for grade integrity. | `entities/*-audit-log.entity.ts` |
| 9 | Multi-step writes wrapped in DB transactions (≈22 call sites). | `exams.service.ts:63` etc. |
| 10 | Parent portal checks parent↔child linkage before returning data (prevents IDOR). | `parent-portal.service.ts:422` |
| 11 | Consistent API envelope (`success/message/data/meta/error.code`) + typed `AppErrorCodes` — easy for a frontend to handle. | `common/http/`, `common/errors/` |
| 12 | Crypto-random invite codes; rate limits on login, register and school creation. | `invite-codes.service.ts:258`, `auth.controller.ts` |
| 13 | Domain workflows are modelled explicitly: exam period status, report-card publishing, attendance locking, result formulas & grading scales. | `academics/*` |

---

## Part 2 — Weak points (ordered by severity)

### Security

1. **`/auth/refresh` bypasses the `tokenVersion` check.** `jwt.strategy.ts:48` skips the version comparison when the path ends with `/auth/refresh`. So after you bump `tokenVersion` (role change, "log out everywhere"), an *old or stolen* token can still call refresh and get a brand-new valid token. Deactivated users are still blocked (the status check still runs), but revocation is otherwise ineffective. Fix: add real refresh tokens (rotating, stored hashed in DB), and make the access-token path always check the version.
2. **CORS open to every origin.** `app.enableCors()` with no options (`main.ts:28`). Use an allow-list from env (`CORS_ORIGINS`).
3. **No security headers.** No `helmet`.
4. **Rate limiter can be bypassed and doesn't scale.** It trusts the raw `X-Forwarded-For` header (`rate-limit.guard.ts:73`), so a client can send a new fake IP every request. It's also an in-memory `Map`, so it resets on restart and isn't shared across instances. Use `@nestjs/throttler` with a Redis store and `app.set('trust proxy', <your proxy count>)`.
5. **Internal error messages leak to clients.** For non-HTTP exceptions the filter returns `exception.message` (`api-exception.filter.ts:55`). That can expose SQL/constraint text. 500s are also never logged. Return a generic message, and log the error with a request ID.
6. **Platform admin = one shared static key**, compared with `!==` (not constant-time) and with no record of *who* acted (`platform-admin.guard.ts:35`). Use `crypto.timingSafeEqual` short-term; real platform-admin accounts long-term.
7. **Long-lived 12h access tokens** with permissions baked in, and no refresh-token pair (`auth.module.ts:28`). For exams you'll want short-lived tokens.
8. Login runs bcrypt only when the email exists, so response timing reveals which emails are registered (minor). Login errors also skip `AppErrorCodes`, unlike everywhere else.

### Domain gaps (these block SEB)

9. **Students cannot log in.** `ProfileType` is only `STAFF | PARENT` (`profile-type.enum.ts`). `Student` has no link to `User`. Students can't take an online exam without an identity.
10. **"Exams" today is only score entry.** `ExamPeriod`/`ExamScore` record marks typed in by teachers. There is no question bank, no exam attempt, no answer storage and no timer.
11. Notifications module is a stub (`notification-dispatch.service.ts`) — no exam reminders or result alerts yet.

### Quality & maintainability

12. **5 failing unit tests** (login-session, user-management, users specs). The mocks are out of date with the services, and spec files fail `tsc`. The e2e test is the Nest boilerplate (`expects "Hello World!"`).
13. **`.env.example` is missing `JWT_SECRET` and `PLATFORM_ADMIN_KEY`.** A fresh clone fails Joi validation on boot. The PORT default also differs: `3000` in Joi/env vs `3001` in `main.ts`.
14. README is the stock Nest template. Twenty planning `.md` files clutter the repo root (move them to `docs/`).
15. "God services": `student-attendance.service.ts` (857 lines), `exams.service.ts` (709), `report-cards.service.ts` (693), `gradebook.service.ts` (677). Split them into query, command and policy services.
16. Magic strings instead of `PermissionKeys` (`exams.service.ts:137,226,406` use `'manage_exams'`).
17. No OpenAPI/Swagger (the frontend depends on hand-written POSTMAN docs). No health endpoint, structured logging, request IDs or CI pipeline.
18. Global email uniqueness (`user.entity.ts:17`): one person can't have accounts in two schools. Fine if that's intended — just be aware of it.

---

## Part 3 — How Safe Exam Browser integration works

SEB is a locked-down kiosk browser (Windows/macOS/iOS). It starts from a **config file (`.seb`)** that defines the start URL, the quit URL, allowed URLs and what's blocked (other apps, copy/paste, screenshots, VMs, etc.).

The server can prove a request really comes from SEB **with the right config** using two keys:

| Key | What it represents | Stability |
|-----|--------------------|-----------|
| **Config Key (CK)** | Hash of the exam's SEB settings | Same across SEB versions/platforms → **use as primary check** |
| **Browser Exam Key (BEK)** | Hash of settings + SEB binary/version | Changes per SEB version → optional allow-list |

When "Send Browser Exam Key / Config Key" is enabled in the config, SEB adds to **every request**:

```
X-SafeExamBrowser-ConfigKeyHash: sha256( absoluteRequestUrl + ConfigKey )   // hex, lowercase
X-SafeExamBrowser-RequestHash:   sha256( absoluteRequestUrl + BrowserExamKey )
```

The URL is the full absolute URL **without the `#fragment`**. Because the hash is bound to the URL, a header captured on one endpoint can't be replayed on another. Newer SEB versions also expose a JS API (`SafeExamBrowser.security.configKey` / `browserExamKey`, `updateKeys()`) that a SPA can use as a fallback.

> The User-Agent contains `SEB/…` but is trivially spoofable — only use it for UX hints ("please open in SEB"), never for security.

---

## Part 4 — Target architecture

```
 Normal browser                       Safe Exam Browser
 ┌──────────────────┐  sebs:// link   ┌──────────────────────────────┐
 │ Student portal   │ ─────────────▶  │ downloads .seb config         │
 │ "Start exam" btn │                 │ opens startURL (frontend)     │
 └──────────────────┘                 │  /exam/:examId/launch         │
                                      │ student logs in (SEB has its  │
                                      │ own cookie store)             │
                                      └──────────────┬───────────────┘
                                                     │ every API call carries
                                                     │ X-SafeExamBrowser-* headers
                                      ┌──────────────▼───────────────┐
                                      │ NestJS                        │
                                      │ JwtAuthGuard → PermissionsGuard│
                                      │ → SebGuard (verifies hashes)  │
                                      │ → AttemptGuard (attempt token)│
                                      │ OnlineExamsModule             │
                                      └──────────────┬───────────────┘
                                                     │ on submit / auto-grade
                                                     ▼
                                      existing ExamScore / AssessmentScore
                                      → result formulas → report cards
```

### 4.1 Prerequisite: student accounts
- Add `ProfileType.STUDENT` and a `student_profiles` table (`userId` unique → `studentId` unique, `schoolId`).
- Invite-code flow already supports profile types: add a student invite, or bulk-generate credentials per section (admission number + one-time password, forced change on first login).
- New permissions: `take_online_exams` (student role), `manage_online_exams`, `monitor_online_exams`, `view_online_exam_results`.
- Add a `Student` default role template.

### 4.2 New module `academics/online-exams`

| Entity | Key columns |
|--------|-------------|
| `online_exams` | `schoolId, subjectId, examPeriodId?` (to feed `ExamScore`)`, assessmentId?, title, instructions, opensAt, closesAt, durationMinutes, maxAttempts, shuffleQuestions, shuffleOptions, showResultsMode, examStatus (DRAFT/PUBLISHED/CLOSED/ARCHIVED), sebRequired, sebConfigKeys text[], sebBrowserExamKeys text[], sebConfigFile bytea/path, sebQuitUrl` |
| `online_exam_sections` | which sections may sit the exam |
| `question_bank_items` | `schoolId, subjectId, type (SINGLE/MULTI/TRUE_FALSE/SHORT/ESSAY), stem, options jsonb, correctAnswer jsonb, points, tags` — **`correctAnswer` never leaves the server** |
| `online_exam_questions` | `examId, questionId, order, points` (snapshot points so editing the bank can't change past results) |
| `exam_attempts` | `examId, studentId, attemptNo, startedAt, deadlineAt (server-computed), submittedAt, status (IN_PROGRESS/SUBMITTED/AUTO_SUBMITTED/VOIDED), questionOrderSeed, score, sebVerified, ip, userAgent`; unique `(examId, studentId, attemptNo)` + partial unique "one IN_PROGRESS per student per exam" |
| `exam_attempt_answers` | `attemptId, questionId, answer jsonb, savedAt, isCorrect?, awardedPoints?, gradedById?` unique `(attemptId, questionId)` |
| `exam_attempt_events` | proctoring/audit log: `SEB_CHECK_FAILED, STARTED, ANSWER_SAVED, RECONNECTED, FOCUS_LOST, SUBMITTED, TIME_EXTENDED, VOIDED` |
| `exam_accommodations` | per-student extra time |

### 4.3 The SEB guard (core piece)

```ts
// src/modules/academics/online-exams/guards/seb.guard.ts
@Injectable()
export class SebGuard implements CanActivate {
  constructor(private readonly exams: OnlineExamsLookupService,
              private readonly config: ConfigService) {}

  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<Request & { user: CurrentUser }>();
    const exam = await this.exams.forRequest(req); // resolves by :examId or :attemptId, scoped by schoolId
    if (!exam.sebRequired) return true;

    // Must equal the URL SEB actually requested (public URL behind proxies).
    const url = new URL(req.originalUrl, this.config.getOrThrow('PUBLIC_API_BASE_URL'));
    url.hash = '';
    const absoluteUrl = url.toString();

    const ok =
      this.matches(req.header('x-safeexambrowser-configkeyhash'), absoluteUrl, exam.sebConfigKeys) ||
      this.matches(req.header('x-safeexambrowser-requesthash'), absoluteUrl, exam.sebBrowserExamKeys);

    if (!ok) {
      await this.exams.logEvent(exam.id, req.user, 'SEB_CHECK_FAILED', { url: absoluteUrl });
      throw new ForbiddenException({ code: AppErrorCodes.SEB_REQUIRED,
        message: 'This exam must be taken in Safe Exam Browser with the official configuration.' });
    }
    return true;
  }

  private matches(header: string | undefined, url: string, keys: string[]) {
    if (!header || !keys?.length) return false;
    const got = Buffer.from(header.toLowerCase(), 'hex');
    return keys.some((k) => {
      const want = createHash('sha256').update(url + k).digest();
      return got.length === want.length && timingSafeEqual(got, want);
    });
  }
}
```

Notes:
- Put `SebGuard` on **every** attempt endpoint (start, questions, answers, submit), not just "start". Otherwise a student starts in SEB, then copies the token into Chrome.
- Add env `PUBLIC_API_BASE_URL` (e.g. `https://api.school.com`). Set `app.set('trust proxy', 1)` when behind Nginx. A URL mismatch is the #1 reason SEB checks fail.
- Keep the guard order `JwtAuthGuard → PermissionsGuard → SebGuard → AttemptGuard`.

### 4.4 Endpoints

Teacher/admin (`manage_online_exams`):
```
POST   /api/online-exams                         create (DRAFT)
PATCH  /api/online-exams/:id
POST   /api/online-exams/:id/questions           attach bank items
POST   /api/online-exams/:id/seb-config          upload .seb + Config Key(s) (multipart)
PATCH  /api/online-exams/:id/status              publish / close
GET    /api/online-exams/:id/attempts            live monitor (monitor_online_exams)
POST   /api/online-exams/:id/attempts/:aid/extend | void | regrade
POST   /api/online-exams/:id/push-scores         write into ExamScore/AssessmentScore
CRUD   /api/question-bank
```

Student (`take_online_exams`):
```
GET    /api/student/online-exams                 list available (normal browser OK)
GET    /api/online-exams/:id/seb-config.seb      serves config, Content-Type: application/seb
                                                 (public, rate-limited; contains no secrets/PII)
POST   /api/online-exams/:id/attempts            [SebGuard] start → returns attemptId + attempt token
GET    /api/exam-attempts/:aid                   [SebGuard+AttemptGuard] questions WITHOUT answers, server time, deadline
PUT    /api/exam-attempts/:aid/answers/:qid      [SebGuard+AttemptGuard] autosave (idempotent)
POST   /api/exam-attempts/:aid/submit            [SebGuard+AttemptGuard]
POST   /api/exam-attempts/:aid/events            [SebGuard+AttemptGuard] client telemetry (focus lost, reconnect)
GET    /api/student/exam-results/:aid            per showResultsMode
```

### 4.5 Server-side rules (SEB alone is not enough)
- **Time is server-authoritative.** `deadlineAt = min(startedAt + duration + accommodation, closesAt)`. Reject answer saves after `deadlineAt + 30s grace`. Auto-submit expired attempts with a scheduled job (`@nestjs/schedule`), and also lazily on next read.
- **Attempt token:** a short-lived JWT (`aud: 'exam-attempt'`, `attemptId`, `studentId`, exp = deadline). `AttemptGuard` requires it together with the normal token, so a leaked general token can't reach questions.
- One `IN_PROGRESS` attempt per student per exam (partial unique index). Enforce `maxAttempts`.
- Per-attempt shuffle from `questionOrderSeed`. Never send `correctAnswer`. Grade on the server.
- Lock the row when submitting (`SELECT … FOR UPDATE` in a transaction) so a double submit can't double-grade.
- Log every SEB failure and every state change to `exam_attempt_events`. Teachers see these in the live monitor.
- Raise `RateLimit` on answer autosave so a script can't brute-force answers.

### 4.6 Hooking into what already exists
- `online_exams.examPeriodId + subjectId` → on `push-scores`, upsert `ExamScore` (with an `ExamScoreAuditLog` entry, `gradedById` = teacher who pushed). Result formulas and report cards then work unchanged.
- Alternatively link to an `Assessment` (quiz type) for continuous assessment.
- Notifications: "exam opens in 1h", "results published" (once the dispatch service is real).

---

## Part 5 — Frontend work

1. **Student exam list** (normal browser): shows exams with an **"Open in Safe Exam Browser"** button.
   - Link: `sebs://api.school.com/api/online-exams/<id>/seb-config.seb` (`sebs://` = HTTPS download).
   - Show a "Download Safe Exam Browser" link (safeexambrowser.org) for first-time users.
   - If `navigator.userAgent` lacks `SEB`, show guidance only. The backend still enforces.
2. **Launch page** (`/exam/:id/launch`, this is the `.seb` startURL): login form, then the exam rules, then "Start" → `POST /attempts`.
3. **Exam runner:** one question per page or a scrollable list; autosave on change (debounced) plus `navigator.onLine` retry queue; countdown driven by **server** `deadlineAt` (resync every minute); a "Submit" confirmation.
4. **Quit:** after submit, navigate to the quit URL set in the `.seb` (e.g. `https://app.school.com/exam/finished`). SEB closes itself.
5. **Teacher UI:** question bank editor, exam builder, SEB config upload (paste Config Key from SEB Config Tool), live monitor (who's in, SEB failures, time left, extend/void), results and "push to gradebook".
6. If your SPA's API calls don't carry the headers on some SEB platform, use the JS API: read `SafeExamBrowser.security.configKey` after `updateKeys()`. Send it in a custom header together with the page URL, and verify it server-side against the page URL (allow-listed origin).

### Creating the `.seb` file (teacher/admin, one per exam or per exam template)
Use **SEB Config Tool** (Windows) or SEB macOS preferences:
- Start URL: `https://app.school.com/exam/<id>/launch`
- Quit URL: `https://app.school.com/exam/finished` (+ quit password for invigilators)
- Exam → **"Use Browser Exam Key and Config Key (send in HTTP header)" = ON**
- URL filter: allow only `app.school.com` and `api.school.com`
- Disable: other apps, clipboard sharing, printing, screen capture, spell check; detect/deny VMs
- Save as "Configure a client: No" (i.e. starting an exam), then copy the shown **Config Key** into the exam settings.

(Later: generate the `.seb` plist server-side from a template, and compute the Config Key yourself. This removes the manual step but needs careful implementation of SEB's key algorithm.)

---

## Part 6 — Delivery phases

| Phase | Work | Size |
|-------|------|------|
| **0. Hardening** | Fix refresh bypass, CORS allow-list, helmet, trust proxy + throttler, safe 500s, fix 5 failing tests, complete `.env.example`. | 1–2 days |
| **1. Student identity** | `ProfileType.STUDENT`, `student_profiles`, student role + permissions, bulk credentials per section, student login in frontend. | 2–3 days |
| **2. Online exam engine (no SEB yet)** | Question bank, exams, attempts, autosave, server timer, auto-submit, auto-grading, teacher monitor. | 1–2 weeks |
| **3. SEB enforcement** | `SebGuard`, config upload/serve endpoint, `sebs://` launch, quit URL, event logging, `PUBLIC_API_BASE_URL`. | 3–4 days |
| **4. Integration** | Push scores to `ExamScore`/`Assessment`, notifications, accommodations, essay manual grading. | 3–5 days |
| **5. Optional** | Server-generated `.seb` files; SEB Server integration for large proctored sessions. | — |

**Test plan for Phase 3:** unit-test `SebGuard` with a known key, URL and hash; check that a wrong URL, missing header or Config Key from another exam is rejected. Then test manually with SEB on Windows: valid config succeeds; Chrome with copied tokens gets `SEB_REQUIRED`; editing the `.seb` (which changes the Config Key) gets rejected.
