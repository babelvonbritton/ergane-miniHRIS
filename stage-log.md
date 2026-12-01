# Ergane v0.1.0 — Stage Log

Project: Ergane HRIS template. Work dir: `~/workspace/projects/ergane`.
Package name `ergane`, version `0.1.0`. Fresh project, no remote repo yet.

## Stack (locked)

- Next.js 16 App Router + React 19 + TypeScript strict + Tailwind CSS 4
- Prisma (PostgreSQL) + Auth.js v5 (NextAuth) Google provider + next-intl EN/ID
- Node v24.22.1, npm 10.9.4

## Deployment route (locked)

- Host: Vercel free hobby, custom domains `ergane.bvbritton.bond` (app) and
  `ergane-careers.bvbritton.bond` (careers), CNAME to `cname.vercel-dns.com`.
- Database: Neon free Postgres 0.5 GB.
- Credentials live in Vercel env vars + `.env.local` (never committed).
  Owner steps (repo, Neon, Google OAuth client, Vercel, DNS) are pending and
  listed in the README deploy checklist, not done in this scaffold.

## Services in scope

- Next.js app, Prisma schema + migration SQL + seed + demo reset, Auth.js
  Google + registration crosscheck, next-intl, brand tokens + dark mode,
  multi-domain middleware, careers page with demo banner, app shell +
  dashboard placeholder, login page, GitHub Actions CI, README.

## Explicitly out of scope for v0.1.0 (do not build)

- No GitHub repo creation, no Vercel deploy, no Neon provisioning.
- No real Google OAuth client (login flow stays UNPROVEN).
- No live database (no local Postgres on this VM; migration SQL generated
  with `prisma migrate diff`, applying it needs the Neon DATABASE_URL).
- No payroll calculation engine, no recruitment workflow logic beyond the
  data model and careers list skeleton.

## SOLID shape (owner instruction, 2026-12-01)

- Single responsibility: one job per module. Pure logic lives in small
  functions apart from DB writes and UI (`src/lib/geo.ts` GPS radius,
  `src/lib/registration.ts` sign-in crosscheck,
  `src/lib/dashboard.ts` counts aggregation).
- Open/closed: extend by adding data, not editing core flows. Leave
  types, salary components, and pipeline stages are rows in
  `LeaveType` / `SalaryComponent` / `ApplicationStage`, not code branches.
- Liskov: any repository honoring an interface in
  `src/lib/repositories.ts` works the same way; the vitest fakes in
  `tests/registration.test.ts` and `tests/dashboard.test.ts` are the proof.
- Interface segregation: small focused interfaces (`UserLookup`,
  `InvitationLookup`, `EmployeeStore`, `JobPostingStore`, ...); each
  service depends only on the methods it uses.
- Dependency inversion: services depend on the interfaces in
  `src/lib/repositories.ts`; Prisma implementations live in
  `src/lib/prisma-repositories.ts` and receive the client by constructor
  injection. `src/lib/prisma.ts` exports only a `createPrismaClient()`
  factory; no module imports a global client singleton. Composition roots
  (`src/auth.ts`, pages, scripts) create the client and pass it down.
  Scripts (`prisma/seed.ts`, `scripts/reset-demo.ts`) are composition
  roots and may use the injected client directly. Payroll math and
  leave-balance calc will land as pure functions in `src/lib/` when
  those engines are built, following the `geo.ts` pattern.

## Stages

| # | Stage | Status |
|---|-------|--------|
| 1 | Stage log + Modern Web Guidance lookup | complete |
| 2 | Scaffold Next.js app | complete |
| 3 | Install deps (prisma, next-auth, next-intl) | complete |
| 4 | Prisma schema + migration SQL + seed + reset | complete |
| 5 | Auth.js + registration crosscheck + role gate | complete |
| 6 | next-intl EN/ID + language switcher | complete |
| 7 | Brand tokens, fonts, e-mark SVG, dark mode | complete |
| 8 | Multi-domain middleware + careers page + demo banner | complete |
| 9 | App shell + dashboard + login page | complete |
| 10 | GitHub Actions CI + README | complete |
| 11 | Typecheck + tests + production build | complete |
| 12 | Browser smoke check + mockups | complete |
| 13 | Git init + commit + zip package | complete |

## Verification record

- Typecheck (`tsc --noEmit`): exit 0, zero errors (2026-12-01, after data-layer
  integration; includes auth, i18n, layout, globals)
- Tests: 12 passed, 0 failed (`vitest run`: geo 7, registration 4,
  dashboard 1; vitest 3.2.7). Registration + dashboard tests use
  in-memory fake repositories, no database.
- `npm ci`: exit 0 (2026-12-01, after the `.sha256` fix below)
- Prisma validate: valid (2026-12-01)
- Prisma generate: exit 0, client regenerated into `src/generated`
- Migration SQL: `prisma/migrations/0001_init/migration.sql`, 454 lines,
  17 CREATE TABLE, 7 CREATE TYPE (generated 2026-12-01 with
  `prisma migrate diff --from-empty --to-schema prisma/schema.prisma
  --script`; `--exit-code` 2 = diff present, as expected). Unapplied by
  design: no live database on this VM.
- Production build: exit 0 (2026-12-01, 14/14 routes; all pages dynamic
  except `/icon.svg`). Fonts (Playfair Display + Inter) downloaded at
  build time with no errors.
- Browser smoke: 16/16 checks passed (2026-12-01, production build on
  :3100, headless Chromium, puppeteer-core). Login desktop + mobile,
  careers desktop + mobile (demo banner + 2 fallback postings + fallback
  note), /app without session 307s to /login, app shell with a forged
  session cookie (dashboard empty state, nav, footer copyright),
  mobile nav popover opens, theme toggle flips the color-scheme meta
  (`light dark` -> `dark`), language switch renders ID. Supplementary
  4/4 (2026-12-01, after the tagline fix): tagline computed color is
  navy `rgb(11, 34, 57)` in light mode, nav Employees link lands on
  `/app/employees` with the placeholder text, sign out lands on /login.
  Mockups in `~/workspace/ergane/ergane-*.png`, all visually checked.
- Google redirect: POST /api/auth/signin/google with a valid CSRF token
  302s to accounts.google.com with the dummy client id (verified by
  curl). Full login stays UNPROVEN (needs a real Google client).
- Careers-domain rewrite: `Host: ergane-careers.localhost` on `/`
  serves the careers page (verified by curl).
- Root `/` returns 200 with a postponed `NEXT_REDIRECT;replace;/login;307;`
  digest: with cacheComponents + PPR the redirect streams in the flight
  payload and the browser navigates. Correct Next 16 behavior, not a bug.

## Delivery

- Commit `320afc3` on local `main` (62 files). Remote
  `https://github.com/babelvonbritton/ergane-miniHRIS` re-checked
  2026-12-01 (`git fetch origin` ok, `git ls-remote origin` empty).
  NOTHING PUSHED. Owner push command:
  `git -c credential.helper='!/usr/bin/gh auth git-credential' push -u origin main`
- Zip: `~/workspace/ergane-v010.zip` (git archive of HEAD, 89 entries,
  no node_modules/.next).

## UNPROVEN (stays unproven in v0.1.0)

- Full Google login (no real GOOGLE_CLIENT_ID/SECRET)
- Live database (no Neon DATABASE_URL yet)
- Vercel deploy + custom domains

## Notes

- Remote repo `https://github.com/babelvonbritton/ergane-miniHRIS` verified empty
  on 2026-12-01 (`git fetch origin` ok, `git ls-remote origin` returns
  nothing, no remote branches). Local main only; DO NOT push without the
  owner's explicit go-ahead.
- Prisma pinned to stable 7.10.1 (CLI + client). The `prisma@latest`
  8.0.0-rc.36 was rejected as an RC. The `@prisma/engines` postinstall
  download fails on this VM (ECONNRESET from Node's https; curl works), so
  the schema engine binary was fetched with curl into
  `~/.cache/prisma/master/d1b3f377ca835d73fd50954a5e22128b9ebdd6b8/debian-openssl-3.0.x/schema-engine`
  and the postinstall then exits 0. No query-engine binary exists in
  Prisma 7 (client engine is npm-bundled). Re-running `npm ci` on a fresh
  machine re-runs the postinstall, which downloads the engine normally.
- Next.js 16.4.6 calls it Proxy, not Middleware: use `src/proxy.ts`
  (see `node_modules/next/dist/docs/01-app/01-getting-started/16-proxy.md`).
- Prisma 7 needs `prisma.config.ts` for migrate commands: without it
  `prisma migrate diff` fails with an empty "Error in Schema engine:"
  message. `prisma.config.ts` (defineConfig, datasource URL from
  `DATABASE_URL`) fixed it. The schema datasource block carries no `url`
  (Prisma 7 rejects `url` in schema files, P1012); the client connects
  via the `@prisma/adapter-pg` Pool in `src/lib/prisma.ts`.
- Prisma 7.10's `migrate diff` flag is `--to-schema`, not
  `--to-schema-datamodel` (removed).
- `migrate diff` on this VM needs the cached schema-engine binary:
  `PRISMA_SCHEMA_ENGINE_BINARY=$HOME/.cache/prisma/master/d1b3f377ca835d73fd50954a5e22128b9ebdd6b8/debian-openssl-3.0.x/schema-engine`
  (without it the CLI tries to download the engine over Node https and
  fails with ECONNRESET).
- Prisma 7 requires an `output` on the generator: schema sets
  `output = "../src/generated"`; client import is `@/generated/client`.
- Prisma 7.10 requires a driver adapter: bare `new PrismaClient()`
  fails typecheck (TS2554). `src/lib/prisma.ts` wires `@prisma/adapter-pg`.
- Tests run on vitest 3.2.7 (not node:test: Node 24 type-stripping needs
  a `.ts` import specifier that tsc rejects; vitest 5.x conflicts with
  the pinned `@types/node ^20`). Test script: `vitest run`.
- `prisma/migrations/migration_lock.toml` (`provider = "postgresql"`)
  written by hand; `migrate dev` normally creates it on first apply.
- `npm ci` on this VM needs the Prisma engine checksum: the
  `@prisma/engines` postinstall downloads the schema engine unless the
  cached binary has a matching `.sha256` file. The curl-fetched binary
  in `~/.cache/prisma/master/d1b3f377ca835d73fd50954a5e22128b9ebdd6b8/debian-openssl-3.0.x/`
  had no `.sha256`, so the postinstall hit the network and crashed with
  an uncaught ECONNRESET. Fix: write the digest with no trailing
  newline (`sha256sum schema-engine | awk '{print $1}' | tr -d '\n' >
  schema-engine.sha256`). After that, `npm ci` exits 0 and the
  postinstall copies the cached binary to
  `node_modules/@prisma/engines/schema-engine-debian-openssl-3.0.x`
  with no network. (On a normal machine the postinstall downloads it.)
- Next.js 16 `cacheComponents`: every route reads the locale cookie or
  the session, so prerendering fails with "blocking-prerender-dynamic"
  (`/_not-found`, then `/app/*` pages). The root layout sets
  `export const instant = false` to opt the app out of
  instant-navigation validation; all routes render on demand.
  Streaming the static shell with `<Suspense>` is a later optimization.
- Auth.js route handler: `export { handlers as GET }` exports the whole
  handlers object, not the GET function; the route file must use
  `export const { GET, POST } = handlers;` (fixed 2026-12-01).
- `next/font/google` downloads Playfair Display + Inter at build time;
  it worked on this VM (egress allows it).
- Smoke-test server needs `AUTH_TRUST_HOST=true` in production mode
  (`next start` on localhost:3100); without it Auth.js refuses the
  session with UntrustedHost. Local `next dev` trusts localhost
  automatically; Vercel sets the host from the deployment.
- Server log noise, not a bug: `crypto.getRandomValues() while
  prerendering` on `/` comes from Auth.js generating its CSRF token per
  request; the route renders correctly.
- Anti-slop Delivery Gate: PASS (2026-12-01). Dials declared for this
  scaffold: ENERGY 1 / RHYTHM 2 / MOTION 1 (quiet admin tool; rhythm
  from the sidebar/main structure; no motion by design). One real
  finding fixed before delivery: the gold tagline on ivory in light
  mode measured ~2.3:1, below WCAG AA 4.5:1 (R-25). The tagline is now
  a token, navy in light mode and gold in dark mode (gold on panel
  navy is ~5.3:1); the e-mark itself is a logo and exempt. The
  language switcher and theme toggle were added to the login page and
  the switcher to the careers page as well as the app shell, so the
  public pages are usable in both languages and themes before sign-in.

## Logo fix (2026-12-01, owner feedback: "the logo seems off")

- The recreated inline-SVG e-mark (`ErganeMark.tsx`) was replaced by
  the board artwork itself: the integrated lockup (mark + "ergane" +
  divider + tagline) cropped from the brand board, transparent PNGs
  `public/images/ergane-lockup-light.png` /
  `ergane-lockup-dark.png` (854x319). The dark variant is the light
  lockup recolored (navy -> white, tagline navy -> gold), not the
  board's stacked dark panel, so both variants share one layout and
  the swap never moves anything.
- `src/components/ErganeLockup.tsx` renders both `next/image`
  variants (Next.js 16 theme-image pattern: two `<Image>`s, CSS
  reveals the right one; `fetchPriority="high"`, default lazy so
  only the visible variant downloads). The CSS follows the app's own
  theme signal (`meta[name="color-scheme"]` + `prefers-color-scheme`
  fallback), the same four cases as the theme toggle — the docs'
  media-query-only pattern would ignore an explicit user toggle.
- Login, app sidebar, and careers header all use `ErganeLockup`;
  `ErganeMark.tsx` deleted. The login `tagline` translation key is
  now unused (the tagline is baked into the image, in English, as a
  logo should be); the key was left in the messages file.
- Favicon is now the board's navy app icon (`src/app/icon.png`,
  512x512); `src/app/icon.svg` and the template `public/favicon.svg`
  deleted. PWA manifest `src/app/manifest.webmanifest` (192/512 +
  maskable icons under `public/images/`).

## Theme-meta duplicate fix (2026-12-01, found during logo verification)

- The login dark-mode mockup showed BOTH theme-toggle options. Cause:
  the inline theme script mutates the server-rendered
  `<meta name="color-scheme">` before React hydrates; React sees the
  mismatch and inserts a second meta with the JSX value ("light
  dark"), so `:root:has(meta[content="light dark"])` matched even
  with an explicit dark choice and the dark option showed too.
- Fix: `suppressHydrationWarning` on the color-scheme meta did NOT
  stop the duplicate — React still inserted a second meta. The real
  fix was removing the `<meta name="color-scheme">` from the JSX
  head entirely and letting the inline theme script create it when
  missing, so React has nothing to duplicate. Verified after the
  change: exactly one meta in fresh, dark, and light states, and the
  toggle shows one option in each.

## Login lockup alignment (2026-12-01, Rein)

- Deleted the "Ergane HRIS Solutions" line under the login lockup.
- Lockup is now left-aligned: its left edge equals the sign-in card's
  left edge (wrapper `w-full items-start`). Width `w-[77%]` — the
  tagline sits at 65% across the cropped image, so 77% of the card
  width puts the tagline's center on the card's center line at any
  viewport (verified: tagline center 640.3 vs card center 640.0 at
  1280px). Also removed the now-unused `login.tagline` key from
  messages/en.json and messages/id.json (tagline is baked into the
  image).

## Login rate limiting (2026-12-01, Rein)

- `src/lib/rate-limit.ts`: `RateLimiter` interface, Upstash adapter
  (sliding window, 10 sign-in/callback attempts per 10 minutes per
  IP, prefix `ergane:auth`), `AllowAllRateLimiter` fallback, and
  `authRateLimitResponse` returning 429 + Retry-After when denied.
- `src/proxy.ts`: the limiter guards `/api/auth/signin/*` and
  `/api/auth/callback/*`; the matcher now also covers `/api/auth/*`
  (session and other Auth.js routes pass through untouched). The
  limiter only runs on those two paths, so normal pages pay nothing.
- Fail open twice: no Upstash vars configured, or Redis unreachable,
  and login works normally with nothing limited. Needs a free
  Upstash Redis database + `UPSTASH_REDIS_REST_URL` /
  `UPSTASH_REDIS_REST_TOKEN` in Vercel to activate.
- Tests: 6 new in `tests/rate-limit.test.ts` (18 total). README env
  table + deploy checklist updated; `.env.example` updated.

## Session shortened to 7 days (2026-12-01, Rein)

- `src/auth.ts`: session `maxAge` 7 days, `updateAge` 24h (was the
  Auth.js 30-day default). Active users stay signed in; idle for 7
  days returns to login. README rendering notes updated.

## postinstall prisma generate (2026-12-01, Rein)

- `src/generated` is gitignored and there was no step regenerating
  it, so a fresh Vercel install would build code importing a client
  that isn't there. Added `"postinstall": "prisma generate"` to
  package.json. Proved by `rm -rf node_modules src/generated &&
  npm ci` (exit 0, client regenerated, no DATABASE_URL set),
  then typecheck/tests/lint/build all green.

## LayoutProps typecheck fix (2026-12-01, Rein)

- `src/app/layout.tsx` typed the root layout props as
  `LayoutProps<"/">`, a type Next.js only generates into `.next/`
  during a build. CI runs typecheck before build on a fresh runner,
  so it failed with `Cannot find name 'LayoutProps'` (exit 2);
  local runs passed only because `.next/` already existed. Fixed
  with an explicit `Readonly<{ children: ReactNode }>` prop type.
  Proved by `rm -rf .next && npm run typecheck` (exit 0), then
  tests/lint/build green.

## Privacy + Terms pages (2026-12-01, Rein)

- Google OAuth consent screen needs public privacy policy and terms
  links; they did not exist. Added public `/privacy` and `/terms`
  routes (no locale prefix; content follows the `ergane-locale`
  cookie, EN/ID), a shared `LegalPage` component (one `<main>`,
  `<article>`, single h1, h2 sections), and the legal copy in
  `src/lib/legal-content.ts` (typed, locale-keyed) instead of the
  minified messages JSON, where long-form copy would be
  unmaintainable. New `legal` namespace in messages JSON holds only
  the link labels; the sign-in page now links to both pages. README
  deploy checklist and the Vercel vars sheet carry the two URLs.
  Verified: typecheck/tests/lint/build green; browser smoke 18/18
  (EN + ID for both pages, login links, zero console errors).

## Owner admin seed (2026-12-01, Rein)

- The seed created no users, so nobody could sign in. It now
  upserts `alzamakbar2510@gmail.com` as PLATFORM_ADMIN linked to the
  demo company: the top role, with the company link so the dashboard
  and company features work on sign-in (a platform admin with no
  company would open to an empty dashboard). Idempotent by email.
  The row is created when `npm run db:seed` runs against Neon
  (checklist step 8); the seed could not be run from this VM (no
  live database here), so the change is verified by typecheck
  (tsconfig covers prisma/**) plus tests/lint/build, not by a seed
  run. Note: `db:reset-demo` deletes users, so a reset wipes this
  admin and the next seed restores it.
