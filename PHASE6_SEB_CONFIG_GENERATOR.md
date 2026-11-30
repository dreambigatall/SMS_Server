# Phase 6 — Auto-generated `.seb` files

Branch `feature/phase6-seb-config-generator` in both repos (on top of Phase 5).

```bash
npm run migration:run   # AddGeneratedSebConfigs
```

Requires `PUBLIC_APP_URL` on the API (the file points SEB at the app). Set `PUBLIC_API_URL` too when the API is behind a proxy.

## What teachers do now

On an exam's **Safe Exam Browser** tab: **Create .seb file**, which by default also switches on "Require Safe Exam Browser". That's it, no SEB Config Tool. The server:

1. Builds the exam's SEB settings.
2. Writes the `.seb` file.
3. Computes its **Config Key** and adds it to the keys the API accepts.

Students then use **Start in SEB** exactly as in Phase 3.

Options:
- only allow the school app and API to load (SEB URL filter; off by default, test first);
- allow spell check;
- allow page reload.

**Create again** rebuilds the file. The old generated key is removed and the new one added; keys you pasted by hand are kept. Uploading your own file also removes the generated key. The manual path from Phase 3 still works for anything the generator doesn't offer (quit password, encrypted files).

## What the generated file contains

Only well-established settings; everything else stays at SEB's secure defaults (kiosk mode, no other apps, no address bar).

| Key | Value |
|---|---|
| `sebConfigPurpose` | `0` (starting an exam; never reconfigures the student's SEB) |
| `startURL` | `<PUBLIC_APP_URL>/seb/start?exam=<id>` |
| `quitURL` | `<PUBLIC_APP_URL>/seb/finished` |
| `sendBrowserExamKey` | `true`, so SEB sends the hash headers we verify |
| `allowQuit` | `true`. There's no quit password; see the note below. |
| `allowVirtualMachine` | `false` |
| `allowSpellCheck`, `browserWindowAllowReload` | from the options |
| `URLFilterEnable`, `URLFilterEnableContentFilter`, `URLFilterRules` | only when "only allow the school app" is on: allow rules for the app and API hosts |
| `originatorVersion` | metadata (excluded from the Config Key) |

## How the Config Key is computed

`src/modules/academics/online-exams/seb/seb-config-generator.ts` follows the SEB developer docs (seb-config-key.html, seb-file-format.html):

- **SEB hashes only the keys present in the file**, so a file we generate gives a key we can compute ourselves.
- Steps:
  1. remove `originatorVersion`;
  2. convert to "SEB-JSON": no whitespace, **no character escaping**, dictionary keys sorted case-insensitively (recursively), empty dictionaries removed, data as Base64;
  3. SHA-256;
  4. lowercase hex.
- File layout: `gzip("plnd" + gzip(XML plist))`, the documented unencrypted format.

## Be aware

- **Not yet checked against a real SEB install** (none available here). The docs leave a few details unstated, like the exact sort comparator and the number formats. The generator avoids them by using only ASCII camelCase keys, booleans, integers and plain strings.
- **Do a one-time check:** download the generated file (*Download file* button), open it in SEB Config Tool, and compare the Config Key on its Exam tab with the one shown in the app. Then do a short test exam in SEB. If the keys differ, keep using the manual setup and report it.
- **No quit password:** a student can quit SEB at any time. Doing so doesn't help them cheat:
  - outside SEB the API refuses their answers, and the timer keeps running;
  - re-opening shows as `RESUMED` in the activity log.

  If you need an invigilator quit password, use the manual Config Tool file.
- The URL filter option uses simple host rules (`host` and `host/*`). Test it once, because SEB blocks everything else, including any external images or fonts.

## API

| Method | Path | |
|---|---|---|
| POST | `/api/online-exams/:id/seb/generate` | `{ restrictUrls?, allowSpellCheck?, allowReload?, requireSeb? }`, returns SEB settings (incl. `configFile.generated`, `configFile.configKey`) |
| GET | `/api/online-exams/:id/seb/config-file` | staff download of the current `.seb` file |

## Verified here

- 163 backend unit tests pass. The new ones cover: SEB-JSON ordering, pruning, no-escaping, Base64 and number rules; Config Key hashing and `originatorVersion` exclusion; plist output and escaping; the `plnd` gzip layout round-trip; URL filter rules; the generate flow (app URL required, key replacement, require-SEB).
- Both builds pass.
