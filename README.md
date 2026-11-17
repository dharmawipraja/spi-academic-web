# academic-web

The web app for the SPI Bali campus system: React 19, Vite, TanStack Router and Query, and shadcn/ui on Tailwind v4. It talks to `../academic-api`.

The rulebook for this repo is [`../academic-api/ARCHITECTURE.md`](../academic-api/ARCHITECTURE.md). Read it before changing anything.

## Portals

After login, each role lands in its own portal:

| Portal | Path | Who |
|---|---|---|
| Manajemen | `/manajemen` | Admin Sistem, Staf Akademik, Pimpinan |
| Dosen | `/dosen` | Lecturers: schedule and their classes |
| Mahasiswa | `/mahasiswa` | Students: KRS and schedule |
| Pendaftaran | `/pendaftaran` | Applicants (PMB is on hold) |

Inside Manajemen, the Akademik menu (Mahasiswa, Kelas, Kelas Kuliah, Mata Kuliah, Kurikulum, Semester, Jurusan) is for Staf Akademik. Pegawai, Pengguna and Log Audit are for Admin Sistem.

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
| `pnpm build` | Typecheck and production build to `dist/` |
| `pnpm test` | Vitest unit tests for `src/lib/` |
| `pnpm lint` | oxlint |
| `pnpm gen:api` | Regenerate `src/lib/api/schema.d.ts` from `../academic-api/openapi.json` |

A task is done when `pnpm test` and `pnpm build` both pass. Student and lecturer screens also need a check in the browser at 360px wide.

## API types

The API client is `openapi-fetch`. Its types are generated from the API's `openapi.json`, so `src/lib/api/schema.d.ts` is never edited by hand. When the API changes a route, run `pnpm gen:api` here and commit the new file.

## Layout

```
src/
  routes/          file routes, paths in Indonesian (/manajemen/mahasiswa)
  features/<area>/ pages, dialogs and hooks for one area
  components/      shared layout; components/ui/ belongs to shadcn
  lib/             API client, auth, portals, guards, formatting, labels
```

UI text is in Bahasa Indonesia. API error messages arrive in Bahasa Indonesia already and are shown as they come.

## Sentry

Set `VITE_SENTRY_DSN` at build time to turn on error reporting in the browser. Leave it unset in dev.

## Deploying

Coolify builds the `Dockerfile` from `main` when someone presses Deploy on the resource; a push alone deploys nothing. The image serves the app with Caddy (`Caddyfile`), which adds the security headers and passes `/api` to the API container named in `API_UPSTREAM`. Set `VITE_SENTRY_DSN` as a build variable there. See [`../academic-api/deploy/README.md`](../academic-api/deploy/README.md).
