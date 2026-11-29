# Phase 5 — Question bank

Branch `feature/phase5-question-bank` in both repos (on top of Phase 4).

```bash
npm run migration:run   # AddQuestionBank
```

## What it does

- **Academics → Question bank:** reusable questions per subject, with optional grade, difficulty (easy / medium / hard) and tags. You can filter by subject, type, difficulty and tag, search the text, or show only your own questions.
- **Who sees what:** managers (`manage_online_exams`) see every subject. Teachers (`author_online_exams`) see and add questions for the subjects they teach. Only the question's author or a manager can edit or delete it.
- **In a draft exam:**
  - **Add from question bank** appends picked questions of the exam's subject; selection is kept across pages.
  - **Save questions to bank** copies the exam's questions into the bank, so other teachers of the subject can reuse them. If all of the exam's classes are the same grade, that grade is set on the saved questions.
- **No duplicates:** a question is fingerprinted by its type, wording, options, correct answers and accepted answers. Case, spacing and option order are ignored, and points don't count. The same question can't be saved twice for a subject; saving an exam reports how many were already there.
- **Usage:** each bank question shows how often it was added to exams.
- Exams keep their **own copy** of each question. Editing or deleting a bank question never changes an existing exam, and published exams stay locked as before.
- Bank questions go through exactly the same validation as exam questions: the shared `prepareQuestionInput` in `online-exams/services/question-input.ts`.

## API

| Method | Path | |
|---|---|---|
| GET | `/api/question-bank?subjectId&classLevelId&type&difficulty&tag&search&mine=true&page&limit` | paginated list |
| GET | `/api/question-bank/tags?subjectId` | distinct tags |
| POST | `/api/question-bank` | `{ subjectId, classLevelId?, difficulty?, tags?, type, prompt, options?, correctOptionIds?, acceptedAnswers?, points, explanation? }` |
| PATCH | `/api/question-bank/:id` | same fields except subject |
| DELETE | `/api/question-bank/:id` | soft delete |
| POST | `/api/online-exams/:id/questions/import` | `{ bankItemIds: [...] }`; draft exams, same subject, ≤ 200 questions total |
| POST | `/api/online-exams/:id/questions/save-to-bank` | `{ questionIds?, tags?, difficulty? }` → `{ saved, duplicates }` |

## Verified here

- 152 backend unit tests pass. The new ones cover: tag normalisation; the fingerprint ignoring option order, spacing and points; teachers kept to their subjects; duplicate detection; author-only edits; import order, subject and draft rules; saving to the bank with duplicates skipped and the grade inferred.
- Both builds pass.
- Not yet run against a real database.
