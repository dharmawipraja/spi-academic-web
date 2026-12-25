# academic-web

The web app for the SPI Bali campus system: React 19, Vite, TanStack Router and Query, and shadcn/ui on Tailwind v4. It talks to `../academic-api`.

The rulebook for this repo is [`ARCHITECTURE.md`](ARCHITECTURE.md). Read it before changing anything. The API's rules, including the business rules the web relies on, are in [`../academic-api/ARCHITECTURE.md`](../academic-api/ARCHITECTURE.md).

## Portals

After login, each role lands in its own portal:

| Portal | Path | Who |
|---|---|---|
| Manajemen | `/manajemen` | Admin Sistem, Staf Akademik, Pimpinan |
| Dosen | `/dosen` | Lecturers: schedule, their classes, and the students they supervise on magang |
| Mahasiswa | `/mahasiswa` | Students: a home page with their programme and wisuda status, KRS and schedule |
| Pendaftaran | `/pendaftaran` | Applicants (PMB is on hold) |

Inside Manajemen, the menu groups and who sees them:

| Group | Pages | Who |
|---|---|---|
| Database | Mahasiswa | Staf Akademik |
| Database | Pegawai | Staf Akademik looks people up; Admin Sistem also adds, edits and imports |
| Akademik | Kelas, Kelas Kuliah, Mata Kuliah, Kurikulum, Semester, Jurusan | Staf Akademik |
| Kemahasiswaan | Magang, Wisuda | Staf Akademik |
| Kemitraan | Mitra | Staf Akademik |
| Pengaturan | Pengguna, Log Audit | Admin Sistem |

Pimpinan only gets the Dashboard for now. The Pimpinan dashboard is out of scope for release 1 (spec §3).

## Getting started

Get the API running first (see its README). Then:

```bash
pnpm install
pnpm dev        # http://localhost:5173
```

Vite proxies `/api` to `localhost:3000`, so the session cookie works the same way it does in production. If Vite picks a port other than 5173, set `APP_ORIGIN` in the API's `.env` to match, or saves will fail with a 403.

Log in with the admin from `pnpm seed:admin`. From there you can create Staf Akademik, Dosen and other accounts on the Pengguna page.

## Scripts

| Script | What it does |
|---|---|
| `pnpm dev` | Dev server |
| `pnpm dev:latihan` | Dev server on :5174 against the practice API (`pnpm latihan:api` in the API), for usability sessions |
| `pnpm build` | Typecheck and production build to `dist/` |
| `pnpm preview` | Serve the production build locally |
| `pnpm test` | Vitest unit tests for `src/lib/`, run in UTC |
| `pnpm lint` | oxlint with its accessibility rules. Any warning fails it |
| `pnpm gen:api` | Regenerate `src/lib/api/schema.d.ts` from `../academic-api/openapi.json` |
| `pnpm check:api` | Fails if `schema.d.ts` no longer matches `../academic-api/openapi.json`. Without that folder next to this one (as in CI) it prints a note and skips |
| `pnpm check` | `lint`, `check:rules`, `check:api`, tests, the oracles, build and the dependency audit: run it before pushing |

A task is done when `pnpm test` and `pnpm build` both pass. Student and lecturer screens also need a check in the browser at 360px wide.

## API types

The API client is `openapi-fetch`. Its types are generated from the API's `openapi.json`, so `src/lib/api/schema.d.ts` is never edited by hand. When the API changes a route, run `pnpm gen:api` here and commit the new file.

## Layout

```
src/
  routes/          file routes, paths in Indonesian (/manajemen/mahasiswa)
  features/<area>/ pages, dialogs and hooks for one area
  components/      shared layout; components/ui/ comes from shadcn, but some files carry our changes, named in a
                   comment at their top. Compare before re-adding one with `shadcn add --overwrite`
  lib/             API client, auth, portals, guards, formatting, labels
```

UI text is in Bahasa Indonesia. API error messages arrive in Bahasa Indonesia already and are shown as they come.

## Sentry

Set `VITE_SENTRY_DSN` at build time to turn on error reporting, tracing and error-only session replay in the browser (`ARCHITECTURE.md` §8.4). Leave it unset in dev, or set `VITE_SENTRY_ENVIRONMENT=development` with it so the events stay apart from production (unset, it follows the Vite mode). The browser sends its events to `/lapor` on our own origin, which Caddy (or the dev server) passes on to Sentry, so ad blockers can't drop them. `.env.example` lists every variable the web reads. With `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` and `SENTRY_PROJECT` also set, `pnpm build` uploads source maps to Sentry and leaves none in `dist`, and `SOURCE_COMMIT` names the release (`vite.config.ts`).

## Deploying

Coolify builds the `Dockerfile` from a release, a tagged commit on `main`, when the Release or Deploy workflow on GitHub deploys it; a push alone deploys nothing. The image serves the app with Caddy (`Caddyfile`), which adds the security headers and passes `/api` to the API container named in `API_UPSTREAM`. Set `VITE_SENTRY_DSN` as a build variable there. See [`../academic-api/deploy/README.md`](../academic-api/deploy/README.md).
