# Phase 2 — Online exam engine

Backend branch: `feature/phase2-online-exams` (built on `feature/phase0-1-hardening-student-accounts`).
Frontend branch: `feature/phase0-2-auth-student-exams` (in `Front_end_schhol_mangent_real/school-mgmt`).

Safe Exam Browser enforcement is **Phase 3**. This phase builds everything SEB will protect.

## Setup

```bash
npm run migration:run   # adds AddOnlineExams (after the Phase 0/1 migrations)
```

New permissions (seeded by the migration and added to the default role templates):

| Permission | Granted to | Allows |
|---|---|---|
| `manage_online_exams` | Super Admin, Principal, Academic Admin | every online exam in the school |
| `author_online_exams` | Teacher | exams you create, for sections where you teach that subject |
| `take_online_exams` | Student | sitting exams assigned to your class |

## How it works

- A teacher creates a **draft**, adds questions, then **publishes** it. Each exam has a subject, an academic year and one or more sections.
- Question types:
  - **single choice**, **multiple choice** (exact set required, no partial credit) and **true/false** are marked automatically;
  - **short answer** is marked automatically when accepted answers are given (case and spacing ignored), otherwise by the teacher.
- Questions are **locked once published**. A published exam can only go back to draft while nobody has started it.
- A student can start any time inside the open → close window.
  - Deadline = `min(start + time limit, closing time)`, always computed by the server.
  - Answers save individually (autosave). After the deadline (+30 s grace) the server rejects answers and submits the attempt itself.
  - A background sweep every minute auto-submits attempts that ran out while the student was away.
- Each student gets at most one running attempt per exam (enforced by a partial unique index). The attempt limit is configurable (1–10).
- Questions and options can be shuffled per attempt (seeded, so the order is stable on reload).
- **Answer keys never reach students during the exam.** Results follow the exam's setting:
  - `HIDDEN` — never shown;
  - `AFTER_SUBMIT` — score right away, correct answers only after the exam closes;
  - `AFTER_CLOSE` (default) — everything after the exam closes.
- The exam client reports focus loss, exiting fullscreen, blocked copy/paste and reconnects. Teachers see these as flags and in each attempt's activity log, along with start, submit, auto-submit and late-answer events.
- Closing an exam early submits everyone still writing.

## API

Staff (`manage_online_exams` or `author_online_exams`; authors only see their own exams):

| Method | Path | |
|---|---|---|
| GET | `/api/online-exams?academicYearId&subjectId&status` | list |
| POST | `/api/online-exams` | create draft |
| GET | `/api/online-exams/:id` | detail with answer keys |
| PATCH | `/api/online-exams/:id` | settings (limited fields once published/closed) |
| PUT | `/api/online-exams/:id/questions` | replace all questions (draft only) |
| PATCH | `/api/online-exams/:id/status` | `DRAFT ⇄ PUBLISHED → CLOSED → ARCHIVED`, `CLOSED → PUBLISHED` |
| DELETE | `/api/online-exams/:id` | drafts without attempts |
| GET | `/api/online-exams/:id/attempts` | results table |
| GET | `/api/online-exams/:id/attempts/:attemptId` | answers + activity log |
| PATCH | `/api/online-exams/:id/attempts/:attemptId/grades` | `{ grades: [{ questionId, awardedPoints, feedback? }] }` |

Student (`take_online_exams`):

| Method | Path | |
|---|---|---|
| GET | `/api/student/online-exams` | exams for my class, with my attempt status |
| POST | `/api/student/online-exams/:examId/attempts` | start (or resume) |
| GET | `/api/student/exam-attempts/:attemptId` | questions (no answers), saved answers, deadline, server time |
| PUT | `/api/student/exam-attempts/:attemptId/answers/:questionId` | `{ answer: { optionId } \| { optionIds } \| { text } }` |
| POST | `/api/student/exam-attempts/:attemptId/submit` | grade and finish |
| POST | `/api/student/exam-attempts/:attemptId/events` | `{ type: FOCUS_LOST \| FOCUS_RETURNED \| FULLSCREEN_EXIT \| COPY_PASTE_BLOCKED \| RECONNECTED }` |
| GET | `/api/student/exam-attempts/:attemptId/result` | score / review per visibility rules |

## Frontend screens

- **Login:** new *Student* tab (school code + admission number). A temporary password forces the *Password & sessions* page before anything else.
- **Students page:** a *Login* action per student (create / reset password / suspend) and *Create logins for a section*. Temporary passwords are shown once, with copy and print.
- **Academics → Online exams:** list, create, a question builder, publish/close, and a results tab with manual marking and activity logs.
- **Student portal:** *My dashboard* and *My exams*, plus the exam runner. The runner has a server-synced countdown, autosave with offline retry, a question palette, auto-submit at zero and a review page.
- **API client:** now uses rotating refresh tokens (`POST /auth/refresh { refreshToken }`). It refreshes on expired or invalidated access tokens, and logs out on the server.

## Not done yet

- Safe Exam Browser checks (Phase 3).
- Pushing scores into `ExamScore` / gradebook (Phase 4).
- Per-student extra time; a question bank shared across exams.
- Migrations haven't been run against a real database here, and nothing was tested end-to-end in a browser against a live API.
