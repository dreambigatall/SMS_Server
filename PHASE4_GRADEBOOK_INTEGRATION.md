# Phase 4 — Gradebook integration & extra time

Branch `feature/phase4-gradebook-integration` in both repos (on top of Phase 3).

```bash
npm run migration:run   # AddOnlineExamIntegration
```

## 1. Send online exam scores to the gradebook

On an exam's **Results** tab, once the exam is closed: **Send scores to gradebook**.

| Option | Choices |
|---|---|
| Record scores as | **A gradebook quiz in each class.** Created automatically on the first send (type `QUIZ`, out of the exam's total points). Later sends update the same quiz. **Or scores in a formal exam period:** pick an open period of the same academic year; scores are scaled to the period's max (e.g. 16/20 → 80/100). |
| Multiple attempts | Best attempt (default) or latest attempt |
| Didn't take it | Leave blank (default) or record 0 |

Rules:
- The exam must be closed, with nobody still writing. Expired attempts are auto-submitted first.
- Students with an attempt still **needing manual marking** are skipped and reported. Mark them, then send again.
- Writes go through the existing `GradebookService.saveScores` / `ExamsService.saveScores`. The same permission checks apply: teachers only write to their assigned subject sections, locked or published exam periods are refused, and only enrolled students are accepted. Every change lands in the existing **score audit logs**.
- Each class is saved separately. One class failing (e.g. not part of the exam period) is reported without undoing the others.
- `online_exam_score_links` remembers where each class's scores went, so re-sending updates the same entries.

Because the scores now live in the gradebook or exam period, existing **result formulas and report cards** pick them up with no further work.

## 2. Extra time

- **Per student, before the exam** (*Students & extra time* tab): add 1–600 extra minutes, with an optional reason. It applies when the student starts: their time limit grows by that amount, and so does their personal closing time, so a late start doesn't eat it.
- **During the exam** (Results tab → **Extend time** on a running attempt): add 1–240 minutes, e.g. after a power cut. It's logged as `TIME_EXTENDED` with the teacher and reason. The student's countdown picks it up within 30 seconds; the runner now polls `GET /student/exam-attempts/:id/status`.

The *Students & extra time* tab also lists everyone assigned, with progress (not started / writing / attempts / needs marking) and best score.

## New API

| Method | Path | |
|---|---|---|
| GET | `/api/online-exams/:id/roster` | assigned students, extra time, progress |
| PUT | `/api/online-exams/:id/accommodations` | `{ studentId, extraMinutes (0 removes), note? }` |
| POST | `/api/online-exams/:id/attempts/:attemptId/extend` | `{ minutes, reason? }` |
| POST | `/api/online-exams/:id/push-scores` | `{ target: ASSESSMENT \| EXAM_PERIOD, examPeriodId?, attemptPolicy?: BEST \| LATEST, missingAs?: SKIP \| ZERO }` |
| GET | `/api/online-exams/:id/score-links` | history of where scores were sent |
| GET | `/api/student/exam-attempts/:id/status` | `{ status, deadlineAt, serverTime }` (SEB-checked) |

## Notes

- Re-sending overwrites gradebook values that a teacher edited by hand in the gradebook. The audit log keeps both values.
- Notifications ("exam opens soon", "results published") are still not possible: the notification service is a stub with no email/SMS/push delivery yet.

## Verified here

- 143 backend unit tests pass. The new ones cover: closed-exam and still-writing guards; best/latest policy; skipping unmarked attempts; quiz reuse; scaling and skipping classes outside the period; locked periods; per-class failure isolation; time extension; accommodation scope; accommodation applied at start.
- Both builds pass.
- Not run against a real database (the migrations from Phases 0–4 still need `npm run migration:run` once the `.env` DB password is fixed).
