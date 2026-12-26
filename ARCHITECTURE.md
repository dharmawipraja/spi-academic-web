# Architecture: academic-web

This file is the rulebook for anyone (person or agent) writing code for `academic-web`, the web app (React, served by Caddy) of the SPI Bali campus system. `academic-api` has its own. What the system does is in the design spec; how it's built is here.

Both files use the same section numbers. A section that belongs to the other repo is a one-line pointer to it. Rules that hold for both repos are copied word for word into both files and marked *Shared*: change both copies in the same piece of work. `pnpm check` fails when the two copies differ (`check:rules`), and skips the comparison when the other repo isn't checked out next to this one, as on GitHub Actions.

## 1. How to use this file

*Shared: the same in `academic-api/ARCHITECTURE.md`. Change both copies together.*

- Read it before starting any task. The task plan tells you what to build; this file tells you what to build it with.
- If the code, the plan and this file disagree, stop and ask the owner. Don't pick one quietly.
- Only the libraries listed here are allowed. To add one, add it to the right table in the same commit with one line on why, and only when the job takes more than about 20 lines without it.
- "Not used" (section 10) lists choices that were considered and turned down. Don't bring them back without asking.

## 2. System picture

*Shared: the same in `academic-api/ARCHITECTURE.md`. Change both copies together.*

```
            Browser (staff, lecturers, students, applicants)
                               │ HTTPS, one domain
                    ┌──────────▼──────────┐
                    │ Coolify's proxy     │  HTTPS certificate
                    └──────────┬──────────┘
                    ┌──────────▼──────────┐
                    │ web: Caddy 2        │  security headers
                    │  /       → web build│  (static files, SPA fallback)
                    │  /api/*  → api      │  (academic-api:3000 on Coolify's network)
                    └──────────┬──────────┘
                    ┌──────────▼──────────┐
                    │ api (Hono, Node 24) │──► Sentry (errors, personal data stripped)
                    └───┬─────────────┬───┘──► Google Drive (laporan akhir and MoU PDFs)
                        │             │   ──► Gmail (temporary passwords, notice of a changed email)
                        │             │   ──► Kasir SPI (read-only: NIM, Total bayar, Sudah bayar)
                        │             │
            ┌───────────▼───┐   ┌─────▼──────────────┐
            │ PostgreSQL 18 │   │ uploads volume     │
            └───────────────┘   └────────────────────┘
   All of the above: Coolify on one Hostinger VPS. Nightly backups to the VPS and to S3 storage off it.
   Outside: UptimeRobot checks /api/health; Coolify alerts on failed deploys and backups.
```

There is one API process and one database. There are no queues, no caches and no background workers. The 15-minute sync with Kasir SPI runs inside the API process, started from `src/index.ts` like the 6-hour timers. Scale is a few hundred students, and one modest VPS handles that.

## 3. Runtime and tooling

| Tool | Version | Notes |
|---|---|---|
| Node.js | 24 LTS | Runs Vite, the tests and the production build. The site itself is static files that Caddy serves. |
| pnpm | 12 | Pinned with `packageManager` in each `package.json`. |
| Caddy | 2 | `caddy:2-alpine` image, the base of the web image (`academic-web/Dockerfile`). |
| Coolify | 4 | Runs production on the VPS: builds a release (a tagged commit on GitHub's `main`) when GitHub Actions deploys it, HTTPS, database and volume backups. Hostinger installs it with the VPS. |
| gitleaks | 8 | Finds committed secrets. The pre-commit hook (`.githooks/pre-commit`) scans staged changes; `pnpm scan:secrets` and CI scan the whole history. Its rules are in `.gitleaks.toml`. Install it with `brew install gitleaks`. A fresh `pnpm install` points git at the hook; in a checkout that already has `node_modules`, run `pnpm run prepare` once. |

Library versions are whatever is latest stable when a repo is scaffolded, and `pnpm-lock.yaml` is the record. Major upgrades are their own commit with the tests passing.

## 4. API stack (`academic-api`)

In `academic-api/ARCHITECTURE.md`.

## 5. Web stack (`academic-web`)

| Need | Library | How it's used |
|---|---|---|
| UI | `react` | Function components only. |
| Build and dev server | `vite` | Dev proxy sends `/api` to `localhost:3000`, so cookies work the same as in production. |
| Routing | `@tanstack/react-router` with `@tanstack/router-plugin` | File-based routes in `src/routes/`. Access checks run in `beforeLoad` through `resolveAccess`. |
| Server state | `@tanstack/react-query` | All API data goes through queries and mutations. No other state library. |
| API client | `openapi-fetch`, `openapi-typescript` | Types are generated from `../academic-api/openapi.json` with `pnpm gen:api`. Nothing is hand-typed. |
| Components | shadcn/ui on Tailwind CSS v4 with Radix primitives (`shadcn init --base radix`), `lucide-react` icons, `sonner` toasts | Use a shadcn component before writing your own. Radix is the most widely documented base, so agents get it wrong less often. Base UI and React Aria aren't used, which means composition uses `asChild`, never `render`. |
| Searchable pickers | `cmdk` through shadcn's Command | Tempat magang, pembimbing and student search. Keyboard navigation, filtering and listbox roles would take well over 20 lines by hand. |
| Forms | `react-hook-form`, `@hookform/resolvers`, `zod` | Through shadcn's `Field` components, wired with react-hook-form's `Controller` (shadcn's current pattern; its old `form` component is gone). |
| Tables | shadcn Table | Server-side pagination. |
| Charts | shadcn charts (Recharts) | Only the Pimpinan dashboard. |
| Dates | `Intl.DateTimeFormat` | Shown in `Asia/Makassar`. No date library until a task needs date arithmetic, and then `date-fns`. |
| Error tracking, tracing, replay | `@sentry/react` | Only when `VITE_SENTRY_DSN` is set. See section 8.4. |
| Tests | `vitest`; `@playwright/test` with the installed Chrome; `@tanstack/oracles` with `fast-check` | Unit tests for logic in `src/lib/`; one end-to-end test through the spine (`e2e/spine.e2e.ts`, section 9.2): generate classes, the lecturer enters nilai for a kelas kuliah, the student sees them. There is no publish step. Oracle files (`src/**/*.oracle.ts`, `pnpm test:oracles`, checked for gaps with `oracle-gaps`) state the jadwal helpers' laws and test them against generated weeks: the generator, shrinking and mutant check would be far more than 20 lines by hand. |

### Layout

```
src/
  routes/                file routes; paths in Indonesian (/manajemen/pengguna)
  features/<area>/       pages, dialogs and hooks for one area (users, audit, krs, ...)
  components/            shared layout pieces; components/ui/ is shadcn's
  hooks/                 hooks with no area of their own (useDebounced, useCanChange); use-mobile is shadcn's
  lib/                   api client, auth, portals, guards, formatting, roles; logic with unit tests
```

- Screens show API error messages as they come (`error.message`, already in Bahasa Indonesia) in a toast or under the form. A request that gets no answer at all (a dropped connection) becomes an `ApiError` with status 0 and a Bahasa Indonesia message in the API client (`networkError` in `academic-web/src/lib/api/client.ts`), so no screen shows the browser's English text.
- Every student and lecturer screen must work at 360px wide. Check it in the browser before calling a task done.

## 6. Conventions

### Naming and language

*Shared: the same in `academic-api/ARCHITECTURE.md`. Change both copies together.*

- Code identifiers are English and use the entity names from spec §6 (`ClassOffering`, `Bill`, `GraduationPeriod`). Domain terms with no clean English word stay as they are: `krs`, `khs`, `ips`, `ipk`, `jurusan`, `dispensasi`, `predikat`, `wisuda`.
- UI text and API error messages are in Bahasa Indonesia. Code comments and commit messages are in English.

### Database

In `academic-api/ARCHITECTURE.md`. It holds the business rules the API enforces, and the web relies on several of them: a save that sends `before` is refused with `NILAI_BERUBAH` when someone else changed the value meanwhile, each grader of the ujian laporan magang scores only their role's aspects of SPI's form (the Pembimbing three, each penguji five; another role's aspect is refused with `ASPEK_SALAH`), a newer row of a course with no nilai at all doesn't replace a passed one, the student page and the dashboard read the same checks as Luluskan, and `src/lib/labels.ts` mirrors its status values and semester tables.

### Time

*Shared: the same in `academic-api/ARCHITECTURE.md`. Change both copies together.*

- Containers, Postgres and tests all run in UTC. Nothing sets `TZ`, and code must never depend on the process or database timezone. The Vitest config sets `TZ=UTC` so a hidden dependency shows up as a failing test.
- Anything that depends on the WITA calendar goes through `src/lib/time.ts` (API) or `src/lib/format.ts` (web), which always pass `Asia/Makassar` explicitly. That covers "today", "is it past the deadline", the year in a NIM or letter number, and grouping by day.
- In SQL, convert explicitly (`created_at AT TIME ZONE 'Asia/Makassar'`) when grouping or comparing by WITA day.

### API

*Shared: the same in `academic-api/ARCHITECTURE.md`. Change both copies together.*

- Paths are `/api/<plural-kebab-case>` (`/api/users`, `/api/class-offerings/{id}/grades`).
- JSON fields are camelCase. Timestamps are ISO 8601 strings in UTC. Calendar dates (birth date, filter days) are `YYYY-MM-DD` and mean a WITA day.
- Lists take `page` and `pageSize` (default 20, max 100) and return `{ items, page, pageSize, total }`.
- Errors always look like `{ "error": { "code": "SNAKE_CASE_CODE", "message": "Pesan dalam Bahasa Indonesia", "details"?: ... } }`, thrown as `AppError`.

| Status | Use |
|---|---|
| 400 | A business rule says no (`CANNOT_DEACTIVATE_SELF`, `KRS_UNPAID`). |
| 401 | Not logged in, or the session expired. |
| 403 | Logged in but the role isn't allowed, or the password must be changed first. |
| 404 | Not found, and also when the record exists but belongs to someone else, so existence isn't leaked. |
| 409 | Conflicts with existing data (`EMAIL_TAKEN`). |
| 413 / 415 | Upload too large or wrong type. |
| 422 | Request failed Zod validation (`VALIDATION_ERROR`). |
| 429 | Too many attempts. |
| 503 | The API is overloaded and turns the request away at once (`SERVER_BUSY`, with `Retry-After`). The web shows its message like any other error, and a page that fails to load with it asks the user to wait a few seconds and reload, not to call Admin Sistem. |

- Named response shapes are registered as OpenAPI components (`.openapi('UserSummary')`) so the web gets readable type names.
- Every import route takes `?dryRun=1`: all checks run, nothing is written, and the answer is the number of rows that would go in. An import can't be undone, so the web import dialog always checks first and sends the same bytes again when staff confirm.
- After changing any route, run `pnpm openapi:export` and commit `openapi.json`. A test fails if it's out of date. Then run `pnpm gen:api` in `academic-web`.

### Student portal and staff recaps

*Shared: the same in `academic-api/ARCHITECTURE.md`. Change both copies together.*

- The student portal's routes sit under `/api/me`, allow `mahasiswa` only, and find the signed-in student by their user id alone, never by an id in the request. Each shows what the staff page shows for the same student, so a rule changed on the staff side has to hold here too.
- Data diri (`GET` and `PATCH /api/me/data-diri`, SAK-10) reads the student's newest program entry. The GET returns what Bagian Akademik keeps (nama, NIM, NIK, jenis kelamin, tempat and tanggal lahir, email, jurusan, program, kelas) and what the student keeps (No HP, Alamat, kontak darurat). A Lulus student's kelas is the one they graduated from, marked "(sampai Lulus)". An account with no student data gets 404 `STUDENT_NOT_FOUND` on both routes. The PATCH:
  - takes only No HP, Alamat and the three kontak darurat fields, and refuses anything else with 422 (the body is strict). An Alamat sent as null means no Alamat.
  - must send the `version` the page opened with. When Bagian Akademik changed the record since, it gets 409 `STUDENT_CHANGED` and saves nothing; the web then reloads what is stored and tells the student.
  - saves through the staff edit (`updateStudent` with `self: true`), so the checks and the audit log are the same, with the student as the actor.
- Kontak darurat (nama, hubungan, No HP) is optional: the three together or none, on the staff edit too (422 `KONTAK_DARURAT_TIDAK_LENGKAP`, and a database check). A save that sends one part keeps the other two. It is in the Excel export. The Beranda reminds the student while it is empty.
- Nilai saya (`GET /api/me/nilai-saya`, SAK-6) returns the student's nilai over every program entry, as the staff student page's Nilai section has them: each started semester's mata kuliah with its final (null until complete) and which attempt counts, the nilai sebelum sistem, and per program the ujian laporan magang and tugas akhir averages once their three dosen are done. A magang shows once it came back (Kembali), a tugas akhir once its document is in. It never returns a component or aspect score. Each nilai carries `scoredAt`, the latest of its graders' saves.
- A pertemuan's Materi Pokok and Metode Pembelajaran are required, and its Catatan is optional (owner, 2026-12-26). They are filled on the absensi page, and the API refuses a save that would leave a status or any of the three texts without both required ones (`MATERI_METODE_REQUIRED`, `saveAttendance`); the page asks first (`missingNotes`). A save that leaves no status and no text goes through, so absensi filled on the wrong pertemuan can be emptied and the pertemuan then deleted. Absensi filled before that date may have neither, and asks for both at its next change. Students see Materi Pokok on Absensi saya, not Metode Pembelajaran or Catatan.
- Absensi saya (`GET /api/me/absensi`, SAK-7) is a record only, and nothing is calculated from it. The semester is `termId` when it is one of the student's, else the active one, else their newest started one, else their newest. Per mata kuliah it gives the dosen's Rekap absensi counts summed over the student's program entries, and each meeting up to today, newest first, with its Pertemuan number, its status or none yet, the materi, and a cancelled one as cancelled. A class shows when the student is still in it, was on a meeting that has happened, or has a status in it. A semester is offered when one of its classes shows.
- The Beranda's meetings (`GET /api/me/meetings-ahead`, SAK-8) are every meeting from today up to and including the next class day (the first later day with a meeting held), cancelled ones with the reason, each with its room, that meeting's dosen and what changed from the jadwal. The Beranda shows them all, whether or not today has a class (SAK-77, owner 2026-12-13). `movedAway` lists the meetings moved off one of those days, which the Beranda shows on the day they left, with their new day, because Jadwal still names that day. Only the classes of the active semester the student is still in count, as on the KRS, until Tutup semester. A prepared next semester's meetings don't, because they can still change before Mulai. On the web, Nilai baru lists the nilai whose `scoredAt` falls in the 14 days up to today in WITA (`NEW_DAYS`), and each Beranda card reads its own page's data.
- The Beranda's Magang card (`GET /api/me/magang`, SAK-109, owner 2026-12-13) shows each program entry the Magang page has as Sedang magang or Menunggu laporan (`magangStateSql`): the tempat magang and its day, Mulai magang, Kembali, and the dosen pembimbing, read only. Any other state, Cuti included, shows no card.
- Rekap absensi kelas (`GET /api/cohorts/{id}/attendance-summary?termId=`, and `/export` as .xlsx, SAK-13) is Staf Akademik's alone, as the Kelas page is. Pimpinan reads each kelas kuliah's own rekap instead (`GET /api/class-offerings/{id}/attendance-summary`, Staf Akademik and Pimpinan; SAK-105). It covers the kelas's classes of that semester that aren't cancelled, with one row per student summing their program entries, and the totals. Like every list of a class's students, on the pages and in the Excel files, it is in NIM order (`byNim`, `offerings/attendance.ts` in the API). A student with no row left on any of its class lists is marked as gone and counts only the meetings they were listed on. So a Cuti or Keluar student is marked, and a retake from another kelas or a seat kept for a later program is not.
- Progres nilai is on the Kelas kuliah list (`GET /api/class-offerings`, Staf Akademik and Pimpinan; SAK-14). `sort=nilai` orders the classes by the share of rows still on the class list that have a final (a class with no such rows counts as complete), then by the most missing. `incomplete=1` keeps only the classes Tutup semester warns about: not cancelled, with a row on the class list that has no final. The Excel (`/export`, Staf Akademik only) follows both.

### Motion (web)

Motion in academic-web only shows where something came from or where it went. Staff repeat the same actions all day, so anything that makes them wait costs more than it adds.

- Use what's already there before writing anything new: shadcn's enter and exit on dialogs, sheets, menus, popovers, selects and tooltips (`tw-animate-css`), Sonner's toasts, the bulk bar coming up (`row-selection.tsx`), a course fading in where a move on the Kurikulum board put it (`curriculum-board.tsx`), a chevron turning when a section opens, and colour changes on hover and focus.
- New motion takes 100 ms for things that follow the pointer (a menu, a hover) and 200 ms for a bar, panel or sheet coming in, with `ease-out`. Nothing takes longer than 300 ms. shadcn's components keep their own timing.
- Only `opacity` and `transform` animate, never width, height, top or left. New code doesn't use `transition-all`.
- Nothing moves on its own. The skeleton's pulse and the spinner on a loading toast are the only loops.
- A loading list keeps its search and filters and shows skeleton rows where the table will be (`students-page.tsx`), so nothing jumps when the data arrives.
- After a save, the new value shows where it was and a success toast confirms it (top right, 6 s; errors stay until closed, see `sonner.tsx`). The row stays where it is, with no flash or highlight.
- An item that changes place shows where it went, as a course moved to another semester on the Kurikulum board does: the view jumps to it (a smooth scroll's length is the browser's, so it can't keep to 300 ms), it fades in (opacity, 200 ms, `ease-out`), and it takes focus once the menu that moved it has finished closing, since until then the menu hides the rest of the page from screen readers. A move that fails puts focus back on the item where it stayed, without the fade.
- Route changes swap the page at once, with no transition. The View Transitions API isn't used: staff gain nothing from a crossfade between lists, and every route would need its own focus handling, since a view transition leaves focus where it was.
- Every movement has a reduced form for people who turn on Reduce motion. `src/index.css` already keeps tw-animate's fade and drops its zoom, slide and blur, and stops the sidebar slide and the skeleton's pulse. New motion puts its reduced form next to it in the same rule: movement goes, colour and opacity changes stay, and the element still ends in its final state (shown, focus ring visible).
- A new motion is checked by hand at 360px and with Reduce motion on (Chrome DevTools can emulate it).

### Git and docs

*Shared: the same in `academic-api/ARCHITECTURE.md`. Change both copies together.*

- One branch per phase (`phase-1-foundation`), merged to `main` when the phase is done. Commit messages use `feat:`, `fix:`, `chore:`, `test:` and `docs:`.
- `docs/superpowers/` is gitignored and never committed.
- Any doc written for the owner (READMEs, this file) goes through the `humanizer:humanizer` skill before it's committed.

## 7. Security rules

### 7.1 Both repos

*Shared: the same in `academic-api/ARCHITECTURE.md`. Change both copies together.*

- Never log or send to Sentry: passwords, temporary passwords, session tokens, cookies, request bodies or query strings. The one exception is the page URL in a browser session replay (`academic-web/ARCHITECTURE.md` §8.4).
- Secrets live in `.env` (dev) and in each Coolify resource's environment variables (production). None of them is ever committed. The database owner's URL goes only to the `backup` and `migrate` containers; the API container's environment never has it.
- Before each production deploy, `pnpm audit --prod` must show no high or critical issues, or each one needs a written reason. `pnpm check` runs it: run it before pushing, and GitHub Actions runs the audit again before every release.

### 7.2 academic-web

- The API reads the client's address from the first entry of `X-Forwarded-For`. Caddy replaces that header with the client address it reads from Coolify's proxy, right to left and trusting only private addresses (`Caddyfile`), so a client can't fake it. Caddy also sends `PROXY_SECRET`, and the API trusts the header only on requests that carry it. A CDN proxy in front (Cloudflare's orange cloud) would make every visitor share its addresses, so the DNS record stays DNS-only. The rest of the login limits are in `academic-api/ARCHITECTURE.md` §7.
- Caddy sends a Content-Security-Policy (`academic-web/Caddyfile`). Only our own scripts run: no inline scripts and no `eval`. The browser only talks to our own origin (`connect-src 'self'`), even for Sentry, and no other site can frame the app. `worker-src 'self' blob:` lets Sentry's session replay compress its recording in a worker. Styles allow inline because sonner and Radix's scroll lock add `<style>` tags at runtime. Loading anything from another site (a script, font, image or API) means adding it to the policy and walking the app in a browser to check for violations.
- gitleaks checks that no secret is committed (§7.1). The pre-commit hook scans what is staged and stops the commit when it finds one, or when gitleaks isn't installed. `.gitleaks.toml` adds two rules to gitleaks' own: a URL with a password in it, and any `.env` file other than an example. On a push to `main` and on every pull request, CI scans every commit of every branch again, so a commit made with `--no-verify` is caught there. A false alarm goes in `.gitleaksignore` by its fingerprint, in the same commit. A real secret that reached a commit is rotated first: GitHub and every clone keep the old commits, so rewriting history doesn't make it safe.

## 8. Infrastructure and operations

### 8.1 Environments

*Shared: the same in `academic-api/ARCHITECTURE.md`. Change both copies together.*

| Environment | What runs |
|---|---|
| Dev | `docker compose up -d` runs Postgres with two databases: `academic_dev` for the app and `academic_test` with its copies `academic_test_1` to `_4`, which only the tests use. Production's database is `academic_prod`, in its own Postgres on the VPS. The API and web run on the host with `pnpm dev`. |
| Production | Coolify on one Hostinger VPS: a PostgreSQL resource, the API stack (`compose.coolify.yml`: `backup`, `migrate`, `academic-api`) and the web image (`academic-web/Dockerfile`). Only Coolify's proxy is public; the API and the database have no domain or published port. |

There is no staging server. `pnpm check` in both repos is the gate before pushing `main`, and GitHub Actions runs it again on every push. Releasing and deploying are a separate step, done by hand (section 8.6).

### 8.2 Environment variables

| Variable | Where | Default | Purpose |
|---|---|---|---|
| `SENTRY_ENVIRONMENT` | api, web | `production` | Tags events |
| `VITE_SENTRY_DSN` | web (build time) | unset | Turns Sentry on in the browser |
| `API_UPSTREAM` | web (Caddy) | none | The API on Coolify's network: `academic-api:3000`, its compose service name, which stays the same across deploys |
| `PROXY_SECRET` | api, web (Caddy) | unset | The same random value on both; only requests carrying it may set the client address. Unset in dev and tests, required in production |

### 8.3 Logging

In `academic-api/ARCHITECTURE.md`.

### 8.4 Error tracking (Sentry)

- Web: `@sentry/react` with the same `beforeSend` rules as the API's (`src/lib/sentry.ts`), in `src/main.tsx`. Route error boundaries report to Sentry.
  - Tunnel: the browser sends its events to `/lapor` on our own origin (`tunnel` in `src/main.tsx`), and Caddy passes them on to Sentry. Ad blockers drop requests to `*.sentry.io`, so without it a staff member with a blocker would send nothing. Caddy sends them only to the project in the image's own DSN (`start.sh` reads it from `VITE_SENTRY_DSN`), and Sentry refuses an envelope whose key belongs to another project, so nobody can use `/lapor` to reach anyone else. Nothing about the visitor goes with them: Caddy drops the cookies, `Authorization`, the `Referer` (the page URL with its `?q=`) and every header that can carry their address (`X-Real-Ip`, `X-Forwarded-*`, `Forwarded` and the like), and the dev proxy keeps only the content headers and `User-Agent`. `pnpm dev` does the same through its proxy (`vite.config.ts`) when `VITE_SENTRY_DSN` is set.
  - Tracing: a fifth of page loads and navigations (`tracesSampleRate: 0.2`) send their page loads, navigations and Web Vitals, named by route (`/_auth/manajemen/mahasiswa/$id`) through the TanStack Router integration. Each `/api` request carries `sentry-trace` and `baggage`, so the API's trace of it is part of the same trace. The API client looks `fetch` up per request (`src/lib/api/client.ts`); kept from import time, it would miss Sentry's wrapper and send no trace headers. `beforeSendSpan` strips query strings and fragments, headers, addresses and user attributes, and the `aria-label`, `title` and `alt` from the element selectors of Web Vitals.
  - Session replay: only for a session that hits an error (`replaysSessionSampleRate: 0`, `replaysOnErrorSampleRate: 1`), the last minute before it. It loads as its own chunk after `Sentry.init` (`src/lib/sentry-replay.ts`). All text, inputs and media are masked, and so are the `title`, `placeholder`, `aria-label` and `data-value` attributes (cmdk puts option text there). `beforeAddRecordingEvent` strips query strings from replay's own events, and an event processor strips them from the replay's URL list and its headers as `beforeSend` does.
  - The one exception to the query-string rule (2026-12-10): a replay's page snapshots keep the page URL, and the links that keep the list search (the Mahasiswa rows), whole, so a list search (`?q=`) typed before an error reaches Sentry with that replay. Sentry offers no hook for them, and the recorder makes `href` and `src` absolute before any masking. The owner accepted this exception, a typed NIM or name included (2026-12-11). Don't widen it.
  - A failed request: `ApiError` (`src/lib/api/client.ts`) keeps the API's request id (its `X-Request-Id` answer) and the endpoint (`GET /api/students/:id`: each id as `:id`, never the query string). On a 5xx the API answered, the message ends with "(kode " and the id's first 8 characters, so a toast or the error page shows staff a code to pass on; the API's logs and Sentry find the request by it (`academic-api/deploy/README.md`, Debugging a failed request). `reportServerError` (`src/lib/sentry.ts`), called from the query and mutation caches, sends each unexpected 5xx to Sentry once (the API's `INTERNAL_ERROR`, or a proxy answer with no API body, such as Caddy's 502 while the API restarts), tagged with `requestId`, `status`, `code` and `endpoint`, so the issue has the replay of what the user did and joins the API's trace of the same request. A 4xx, a dropped connection and a 5xx the API answers on purpose (`DRIVE_UNAVAILABLE`, `MAIL_UNREACHABLE` and the like, which the API logs itself) are not sent. The root error boundary sends what the caches haven't (`reportPageError`).
  - Breadcrumbs: fetch and navigation ones lose their query strings, and a fetch one names its request's `request_id`, so a browser error leads to the API requests before it.
- Web source maps: the production build uploads them with `@sentry/bundler-plugins` when `SENTRY_AUTH_TOKEN` is set, and writes none to `dist`, so the site never serves our source.

**Both repos.** *Shared: the same in `academic-api/ARCHITECTURE.md`. Change both copies together.*

- Releases: each event carries the deployed commit, `APP_VERSION` on the API and the build's `SOURCE_COMMIT` on the web (injected by the Sentry Vite plugin). After a deploy, `deploy.yml` gives that release its commit and a production deploy through Sentry's API, so issues show suspect commits and the charts show when each release went live.
- Sentry's free tier is enough. If the quota fills up, fix the errors filling it before paying for more.

### 8.5 Uptime and backups

In `academic-api/ARCHITECTURE.md`.

### 8.6 Deploying

*Shared: the same in `academic-api/ARCHITECTURE.md`. Change both copies together.*

- Phase 1 delivers a stack that's ready to deploy and has been checked locally. The first real deploy needs a VPS and a domain, which SPI provides (Phase 0 checklist), and it has to happen before go-live.
- The VPS comes from Hostinger with Coolify installed. SSH takes keys only (root too, with a key, because Coolify manages the server as root over SSH). Hostinger's firewall, which sits outside the server so Docker can't publish past it, lets in only 22, 80 and 443 once Coolify's dashboard has its own domain. Setup steps are in `deploy/README.md`.
- Releases and deploys are manual, and each repo has its own versions (`v1.4.0`). Auto Deploy is off on both Coolify resources, so a push to `main` deploys nothing. The repo's Release workflow, run by hand with patch, minor or major picked, makes sure main's latest commit passed its checks, tags it with the next version and writes a GitHub Release. With **deploy** ticked it then runs the Deploy workflow, which sets the resource's commit to the tag's through Coolify's API, asks Coolify to deploy, and waits until the deploy ends. Coolify builds that commit (the API stack or the web image) and swaps it in; the run fails if Coolify built any other commit, or if the site doesn't answer within a minute (for the API, `/api/health` with the release's commit). Rolling back is a deploy of an older tag; for the API only the previous release is safe (the migration rules above). Neither touches the database.
- GitHub Actions in each repo: `ci.yml` runs `pnpm check`, actionlint on the workflow files (with ShellCheck on their scripts) and a build of the production image on every push and pull request. `release.yml` doesn't run it again for a commit whose push passed: it waits for checks still running, stops if they failed, and runs them only when the commit has none. It always runs the dependency audit. The API runs it as two jobs side by side, each with its own Postgres 18 for the tests: `pnpm check:except-oracles` with the image build, and `pnpm test:oracles`. `deploy.yml` deploys a tag that `release.yml` made, after a release or by hand. Coolify's own Deploy and Redeploy buttons rebuild the release Coolify is set to: they're for building it again after an environment change, a fixed failed deploy or a restore.
- Coolify has no rolling updates for Docker Compose, so the API is down for a few seconds on every deploy, and stays down if its backup or migrate step fails. The web resource (Dockerfile) swaps containers only once the new one passes its health check.

## 9. Testing rules

### 9.1 Both repos

*Shared: the same in `academic-api/ARCHITECTURE.md`. Change both copies together.*

- Work test-first, as the plans lay out: write the failing test, watch it fail, implement, then watch it pass.
- No snapshot tests.
- Usability sessions with staff run on a practice copy: `pnpm latihan:reset` and `pnpm latihan:api` (API), `pnpm dev:latihan` (web); the reset writes the kit for that day's semester to `academic-api/.tmp/latihan/kit.md`, from `docs/usability/kit.md`.
- A task is done when `pnpm test` and `pnpm typecheck` (API), or `pnpm test` and `pnpm build` (web), pass.

### 9.2 academic-web

- Web unit tests cover the logic in `src/lib/`. Screens are checked by hand against the steps in each task, at 360px for student and lecturer screens.
- `pnpm test:e2e` runs the one end-to-end test (`e2e/spine.e2e.ts`, SAK-12) through the real screens. Staf Akademik prepares and starts the semester running today, runs Buat kelas kuliah, picks the dosen and sets the jadwal. The dosen fills the absensi of the newest held meeting and every nilai component. The student then sees both on Absensi and Nilai. `playwright.config.ts` starts its own API from `../academic-api/test/e2e-server.ts` on port 3200, which makes a fresh `academic_e2e` database with test accounts of its own, and its own vite on 5200, so the dev servers on 3000 and 5173 are left alone. `e2e/teardown.ts` drops the database afterwards. It needs academic-api checked out next to this repo, its `.env` and its Postgres running, and the installed Chrome (`channel: 'chrome'`, no browser download). Test files end in `.e2e.ts`, so vitest never picks them up.
- The end-to-end test stays out of `pnpm check` and CI for now: web CI checks out only this repo and has no Postgres. Run it before a release and after a change to any screen on its path.

## 10. Not used, and why

### 10.1 Both repos

*Shared: the same in `academic-api/ARCHITECTURE.md`. Change both copies together.*

| Turned down | Reason |
|---|---|
| Prometheus and Grafana | Two extra services on a small VPS for a few hundred users. Uptime checks, Sentry and logs answer the questions that come up. If metrics are ever needed, add `@hono/prometheus` with Grafana Cloud's free tier. |
| Redis, queues, background workers | Nothing in the spec needs them at this scale. |
| axios | `openapi-fetch` (web) and `fetch` (API) cover it. |
| Moment, Day.js, Luxon | `Intl` for display, and `date-fns` only if date arithmetic shows up. |
| Microservices or a separate auth service | One API process is enough and simpler to run. |

### 10.2 academic-web

| Turned down | Reason |
|---|---|
| Redux, Zustand or other global state | Server state lives in TanStack Query. The little UI state there is lives in components. |
| TanStack Table | Not until a screen needs client-side sorting or column features. |
| Motion (Framer Motion), GSAP or other animation libraries | CSS and `tw-animate-css` cover the dialogs, menus, toasts and bulk bar. Staff screens need little motion (section 6, Motion), and a library would add to every page's download for that little. |
