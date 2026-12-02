# Ergane

HRIS template: employees, org, attendance, leave, payroll, and recruitment
for one company at a time, multi-tenant from day one. Bilingual EN/ID.

Copyright (c) 2026 Alzam A. MIT License, see `LICENSE`.

## Brand

- Logo is the board artwork itself: the integrated lockup
  (`public/images/ergane-lockup-light.png` /
  `ergane-lockup-dark.png`, mark + wordmark + tagline in one image),
  shown by `src/components/ErganeLockup.tsx`, which picks the variant
  from the active color scheme. The dark variant is the same lockup
  recolored (white wordmark, gold tagline), not the board's stacked
  panel, so the layout never changes between themes.
- Favicon and PWA icon are the board's navy app icon
  (`src/app/icon.png`, `public/images/ergane-app-icon-*.png`,
  `src/app/manifest.webmanifest`).

## Run

```sh
cp .env.example .env.local   # fill in the values below
npm install
npx prisma migrate deploy    # applies prisma/migrations/0001_init
npm run db:seed              # demo company "PT Contoh Sejahtera"
npm run dev
```

- App: http://localhost:3000 (sign in with Google, `/login`)
- Careers: http://localhost:3000/careers (public demo job list)

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Unit tests (vitest) |
| `npm run lint` | ESLint |
| `npm run db:seed` | Seed the demo company (`prisma/seed.ts`) |
| `npm run db:reset-demo` | Delete the demo company (requires `ERGANE_RESET_DEMO=1`) |

## Environment variables

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Neon Postgres connection string (owner role: migrations, seed, sign-in identity, cron enumeration) |
| `DATABASE_URL_APP` | Direct Neon connection string for the non-owner `ergane_app` role the app runs as (row-level security applies to it; falls back to `DATABASE_URL` when unset). Must be the direct endpoint, not the `-pooler` host: the tenant context is a session setting and does not survive PgBouncer transaction pooling. |
| `AUTH_SECRET` | Auth.js secret (`openssl rand -base64 32`) |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret |
| `NEXT_PUBLIC_APP_URL` | Public app URL, e.g. `https://ergane.bvbritton.bond` |
| `NEXT_PUBLIC_CAREERS_URL` | Public careers URL, e.g. `https://ergane-careers.bvbritton.bond` |
| `UPSTASH_REDIS_REST_URL` | Upstash Redis REST URL (login rate limiting) |
| `UPSTASH_REDIS_REST_TOKEN` | Upstash Redis REST token |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob read-write token (CV uploads; added automatically when the Blob store is created in the dashboard). If the store was connected with the `ERGANE_` prefix, the variable is `ERGANE_READ_WRITE_TOKEN` instead — the app accepts either name. |
| `CRON_SECRET` | Secret the Vercel Cron sends to the daily purge route |

Login rate limiting (10 sign-in/callback attempts per 10 minutes per
IP, sliding window) runs in `src/proxy.ts` via `src/lib/rate-limit.ts`.
Without the Upstash vars it fails open: login works, nothing is
limited.

Never commit `.env.local`. Production values live in Vercel env vars.

## Architecture (SOLID)

- Pure logic lives in small functions apart from DB writes and UI:
  `src/lib/geo.ts` (GPS radius check), `src/lib/registration.ts`
  (sign-in crosscheck), `src/lib/dashboard.ts` (counts aggregation).
  Payroll math and leave-balance calc will land as pure functions in
  `src/lib/` when those engines are built, following the same pattern.
- Data access goes through the small focused interfaces in
  `src/lib/repositories.ts` (`UserLookup`, `InvitationLookup`,
  `EmployeeStore`, `JobPostingStore`, ...). Services depend only on the
  methods they use.
- `src/lib/prisma-repositories.ts` holds the Prisma implementations;
  each receives the client by constructor injection. Any repository
  honoring an interface works the same way; the vitest fakes in
  `tests/registration.test.ts` and `tests/dashboard.test.ts` are the
  proof, and they run without a database.
- `src/lib/prisma.ts` exports only a `createPrismaClient()` factory.
  It returns one client per function instance, shared by every warm
  request (cached on `globalThis`); pages no longer build a pool and
  disconnect per render. Composition roots (`src/auth.ts`, pages,
  scripts) create the client and pass it down. Scripts
  (`prisma/seed.ts`, `scripts/reset-demo.ts`) are composition roots
  and may use the injected client directly.
- Two connections: the app runs on `createPrismaClient()`, which
  connects as the non-owner `ergane_app` role over
  `DATABASE_URL_APP` (see Companies below); the owner connection
  (`createOwnerPrismaClient()`, `DATABASE_URL`) is only for the
  Auth.js callbacks, the seed and demo reset, and the cron's
  company enumeration. Repositories never open transactions;
  transactions live at the action/service boundary, with
  transaction-backed repositories passed in.
- Extend by adding data, not by editing core flows: leave types,
  salary components, and pipeline stages are rows in `LeaveType`,
  `SalaryComponent`, and `ApplicationStage`, not code branches.

## Employees

The first working module. Everything is scoped to the signed-in
user's company, and every mutation writes an `AuditLog` row.

- List (`/app/employees`): search by name, email or code, filter by
  status and department. Managers read; the EMPLOYEE role is taken
  straight to its own record.
- Detail (`/app/employees/[id]`): code, email, department, position,
  join date, status, whether the employee has a sign-in account.
  HR, Directors and C-Level can edit and change status
  (Active / On leave / Resigned).
- New (`/app/employees/new`): the code is assigned by the server as
  the next number under the company's prefix (see below); email must
  be unique per company. The form also assigns a sign-in role
  (default Employee, or no access): creating the employee grants an
  invitation carrying that role, so the person can sign in with it
  right away. If they already belong to this company, the role
  changes that membership instead; an account in another company
  is no obstacle — the invitation brings them into this company
  as well.
- Organization (`/app/employees/organization`): departments and
  positions. Rename any time; delete only while nothing uses them.
- No employee record is ever deleted: leaving is a status change, so
  history stays in the audit log.

## Employee codes

- The prefix (`EMP`) is a company setting
  (`Company.employeeCodePrefix`), edited in Settings — never in a
  form. The server assigns the next free number at creation (and
  retries if two creates race on the same number). A code never
  changes after creation.
- Indexes are fine-grained: the employee, attendance, audit-log and
  invitation tables carry composite indexes for the filters the app
  actually runs (company + email/status/department, company +
  checked-in date, and so on), not just a company-only index.

## Access

- An employee record's email alone grants nothing. Access needs a
  User row or a valid invitation carrying a role and a company.
  Invitations are granted on the employee creation form (a role
  assigned there creates an invitation, valid 30 days) or in
  Settings (user management); the first sign-in of an invited
  person creates their User row from the invitation, marks it
  accepted, and links the matching employee record by email, so the
  EMPLOYEE role sees its own record. Employees created before the
  role field existed have no invitation and still land on
  `/not-registered` until one is granted for them.
- Without a User row or a valid invitation, Google sign-in is
  refused and the visitor lands on `/not-registered`.
- The signed-in user's role is shown as a badge next to their email
  in the app header. The email itself is masked (first two
  characters of the local part, then the full domain).

## Roles

- The hierarchy is Owner > C-Level > Director > HR > Manager >
  Employee. Assigning a role follows the hierarchy and cannot be
  reversed: HR assigns Manager and Employee; a Director also
  assigns HR; C-Level assigns Director and below; the Owner
  assigns every role, including Owner and C-Level. Changing an
  existing user's role touches both ends: the role they have now
  and the role they would get must both be roles the assigner may
  assign, so only the Owner can change an Owner's or a C-Level's
  role, in either direction.
- **Owner**: runs the whole system and is the only role that may
  assign an Owner or C-Level role, or change one. The Owner's
  account is the first account the seed creates. Only a user
  holding Owner in at least one company may create a company or
  switch between companies (see Companies below).
- **C-Level**: a segmented seat (CTO, COO, CFO are positions under
  this role, not roles of their own). Assigns Director and below.
- **Director**: powerful inside their own company only. Every read
  and write is scoped to the Director's company, so another
  company's data — including its settings — is never visible.
- **HR**: manages the human-resources scope (employees, attendance
  records, leave records) and records managers' reports and
  approvals.
- **Manager**: reads their company's people data; approves leave.
- **Employee**: sees only their own record.

## Feature access

- What a person may open is set per position, not per role: each
  position carries a level — none, view, or manage — for each of
  the six modules (Employees, Attendance, Leave, Payroll,
  Recruitment, Settings). A position row wins for its module; a
  module with no row falls back to the role template, so a
  company with no position rows behaves exactly as the roles
  above describe. A user with no linked employee record gets the
  template alone.
- The role template: Owner, C-Level, Director and HR manage every
  module; Manager views Employees, Attendance, Payroll and
  Recruitment, manages Leave, and has no Settings access;
  Employee views Employees, Attendance, Leave and Payroll (own
  records only), and has no Recruitment or Settings access.
- Leave has two tiers inside manage: deciding requests is a
  manager's job, while administering leave — recording for
  others, cancelling for others, managing leave types — is an HR
  job. The template gives managers the first tier only. A
  position row that sets LEAVE to manage grants both tiers.
- Changing a position's levels files a proposal in Settings >
  Feature access. It sits pending until a higher-level user
  approves it; only then do the levels take effect. The approver
  must be a different user whose role is strictly higher than the
  proposer's (any higher role, not just the next rung). The Owner
  applies at once with no proposal. Approving and rejecting are
  audit-logged, as are proposals and applications.
- Nobody may grant a level above their own effective level for
  that module, so a Manager with payroll view cannot give anyone
  payroll manage — while an HR Manager, whose position grants
  HR-level access, may. A Manager may change only employee-level
  positions (held solely by employees, or with no holders);
  Owner, C-Level, Director and HR may change any position.
- The level is enforced on the page and on the action, not just
  in the sidebar: a module set to none hides its menu link, and
  opening the page or calling the action directly still bounces
  the user back. The users list shows each person's position next
  to their linked employee record.

## Companies

One account may belong to many companies, with one role per
company (`CompanyMembership`: `userId`, `companyId`, `role`,
unique on the pair). A user with one membership sees no change
at all; the membership is the only thing that changed shape.

- **Current company**: the session carries only the user id. Each
  request resolves its company from the `ergane-company` cookie
  (HttpOnly, SameSite=Lax, one year), validated against the
  user's memberships, falling back to the earliest membership.
  A user with no memberships lands on `/not-registered`. The
  resolution is cached per request (`src/lib/company-context.ts`).
- **Creating a company** (`/app/companies/new`): only a user who
  holds Owner in at least one company may open the page or call
  the action. One transaction creates the company, the creator's
  Owner membership, the default pipeline (Applied, Screening,
  Interview) and the default leave types (Cuti Tahunan 12, Cuti
  Sakit 10, Izin Keperluan Pribadi 3), plus an audit
  `company.create` row. The creator becomes the new company's
  Owner at once — no separate Owner account, no employee record.
  After creation the cookie switches to the new company and the
  user lands on its dashboard. A one-time token (Upstash Redis,
  `SET NX EX 60`, fail-open when Redis is down) keeps a double
  submit from creating the company twice; the submit button is
  disabled while the action runs.
- **Switching**: the app header shows a switcher (Owner only)
  listing the user's companies plus a "New company" link. The
  switch action validates the target against the memberships,
  sets the cookie, and redirects to the dashboard. The cookie is
  only a hint — every request re-validates it, so concurrent
  switches cannot leak data.
- **Tenant isolation (database level)**: row-level security is
  enabled on every table (migration `0014`). Policies read the
  session settings `app.current_company_id` and
  `app.current_user_id`, which the app sets on every checked-out
  pool connection from the request's tenant context
  (`src/lib/prisma.ts`: a `pg` Pool subclass overrides
  `connect()`; the setting is memoized per physical connection
  and skipped when unchanged). A query with no context set sees
  zero rows. `Applicant` and `Payslip` carry a denormalized
  `companyId` (backfilled in migration `0013`) so their policies
  need no join. A Prisma Client extension (`src/lib/tenant-guard.ts`)
  refuses any company-scoped query that forgot its companyId
  filter, so a missing filter fails loudly instead of silently
  returning another company's rows. `$queryRaw`/`$executeRaw`
  are not covered by the extension; no raw queries exist in the
  app.
- **Carve-outs**: published postings are public by design (the
  `JobPosting` SELECT policy allows `status = 'PUBLISHED'`
  without context, and a company with a published posting is
  readable for its name); the public apply runs under the
  posting's company context; the cron loops per company under
  each company's context, except the orphan-CV sweep, which must
  see every company's referenced keys and runs on the owner
  connection; the seed and demo reset run as the owner and
  bypass RLS.
- **App role setup** (Neon, before migrating): the app must never
  connect as the table owner, because owners bypass RLS.
  ```sql
  CREATE ROLE ergane_app LOGIN PASSWORD '<strong random password>';
  GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ergane_app;
  GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ergane_app;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ergane_app;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO ergane_app;
  ```
  Then set `DATABASE_URL_APP` in Vercel to a direct connection
  string for `ergane_app` (not the `-pooler` host), and run
  migrations `0013`–`0014`. Verify in Neon afterwards:
  ```sql
  SET app.current_company_id = '<company A id>';
  SELECT count(*) FROM "Employee";           -- only A's employees
  SET app.current_company_id = '<company B id>';
  SELECT count(*) FROM "Employee";           -- only B's employees
  SELECT set_config('app.current_company_id', '', false);
  SELECT count(*) FROM "Employee";           -- 0 rows, no context
  SELECT count(*) FROM "JobPosting" WHERE status = 'PUBLISHED'; -- public postings only
  ```

## Attendance

- Today (`/app/attendance`): the signed-in employee checks in and
  out from the device (web) or with GPS. GPS reads the browser
  location and the server only accepts it inside the company's
  office radius (seed: Jakarta, 100 m); the distance is shown when
  it is outside. Managers see today's roster: who is in, who is
  out, who has not arrived.
- History (`/app/attendance/history`): one day's records, filterable
  by employee for managers. Employees see only their own.
- Record (`/app/attendance/record`) and edit: HR, Directors and
  C-Level can write a record by hand (employee, date, in and out
  times) and correct or delete one. Every write is audit-logged.
- A check-in opens one record; checking out closes it. A second
  check-in the same day opens a second record.
- Times are UTC wall times for now: the company has no timezone
  setting yet (that comes with Settings), and a check-in before
  07:00 WIB lands on the previous UTC day. Office hours are
  unaffected.
- GPS spoofing cannot be fully stopped from a web app: the coords
  and accuracy are recorded with the check-in for the audit trail.

## Leave

- List (`/app/leave`): the signed-in employee sees their own
  requests. Managers (Manager, HR, Director, C-Level) see all of
  the company's requests, with status and employee filters.
- Request (`/app/leave/new`): leave type, start and end dates, and
  an optional reason. Any signed-in employee with a linked Employee
  row may request for themselves; HR, Directors and C-Level may
  also record a request on behalf of an employee, and the record
  notes who recorded it and when.
- Detail (`/app/leave/[id]`): dates, type, reason, status, who
  recorded it, and who decided it and when. Managers approve or
  reject while the request is PENDING. The requester (or HR) may
  cancel a PENDING request; cancelling keeps the record as
  CANCELLED, so the history stays complete. Every write is
  audit-logged.
- Leave types (`/app/leave/types`): HR, Directors and C-Level
  create, rename and change the default days any time; a type can
  only be deleted while no request uses it. The seed provides three
  types (Cuti Tahunan 12 days, Cuti Sakit 10, Izin Keperluan
  Pribadi 3).
- Leave dates are calendar dates stored as UTC midnight, the same
  convention as joinDate and the attendance module's UTC wall
  times, until the company timezone setting lands in Settings.
- Leave balances are not tracked yet: a type's defaultDays is the
  most days one request may span (Izin Keperluan Pribadi allows at
  most 3), and a longer request is refused before it is created.
  No per-employee remaining balance is computed. Who decided a
  request is stored on the record itself (approvedById holds the
  decider, approve or reject) with updatedAt as the decision time.

## Recruitment

- Postings (`/app/recruitment`): list with a status filter
  (DRAFT / PUBLISHED / CLOSED), each with its applicant count.
  HR, Directors and C-Level create and edit postings: title,
  description, optional responsibilities and requirements, and
  an optional salary band in whole rupiah (minimum, maximum, or
  both; a posting may have no salary at all). The salary fields
  are validated — whole numbers only, and the maximum must be
  at least the minimum. A posting may also have a closing date
  (optional): the posting stays open through that day, then
  expires (see Closing dates below).
- Posting detail (`/app/recruitment/[id]`): the full content,
  and the posting's applicants grouped by pipeline stage, in
  stage order. Managers move an applicant to another stage from
  a select on the applicant row; the move is audit-logged.
- Applicant detail (`/app/recruitment/applicants/[id]`): name,
  email, the posting they applied to, current stage, editable
  notes, and a stage history read from the audit log (moves,
  hires and note edits, with who did them and when). Notes edits
  are audit-logged. When the applicant uploaded a CV, managers
  see a Download CV link: the route checks the session and the
  company scoping, then streams the file back from the private
  Blob store, so the file is never served from a public link.
- Pipeline stages are company data: the seed provides Applied,
  Screening and Interview. There is no stage management UI yet;
  stages are created in the seed or on demand (see Hire below).
- Hire (`/app/recruitment/applicants/[id]/hire`): the end of
  the pipeline. The hire form collects what employee creation
  needs and does not have yet — department, position, join date
  and role (default Employee) — while the applicant's name and
  email carry over. Hiring creates the Employee record through
  the same server-side creation as the employee form
  (`src/lib/employee-creation.ts`): the code is assigned under
  the company prefix, and the role is granted with its
  invitation exactly as a manually created employee gets it, so
  the two paths cannot drift. The applicant is then moved to
  the Hired stage; a company with no Hired stage gets one
  created at the end of its pipeline on the first hire. An
  applicant already in the Hired stage cannot be hired again.
  Hiring is audit-logged twice: `employee.create` for the new
  employee and `applicant.hire` for the move.
- Access: HR, Directors and C-Level manage recruitment;
  Managers read it; the Employee role has no recruitment access
  and is redirected to `/app`. Every write is audit-logged and
  company-scoped.
- Careers (public, `/careers` and `ergane-careers.bvbritton.bond`):
  the list shows published postings, each opening a public
  detail page with the description, responsibilities,
  requirements and salary (only what exists, formatted as IDR),
  under the prominent demo disclaimer banner. The detail page
  carries an apply form (name, email, optional message, and a
  CV upload) that creates an Applicant in the first pipeline
  stage (Applied) for that posting, with the message stored as
  the applicant's notes. The applicant then appears in the
  app-side pipeline like any other applicant. The demo banner
  now says applications only appear in the demo hiring pipeline,
  because they genuinely do reach the pipeline — the old "go
  nowhere" wording stopped being true once applying was
  possible.
- CV upload: applying requires an ATS-friendly PDF CV, at most
  5 MB ("PDF, max 5 MB" on the form). The browser rejects a
  non-PDF or an oversized file before anything leaves the page,
  and the server re-checks both the type and the size. Files
  are stored in Vercel Blob (private store), never in the
  database; the database only holds the blob pathname and the
  verified size. The upload goes straight from the browser to
  Blob with a client token the server generates for the one
  exact pathname the CV must land on (PDF only, at most 5 MB,
  10 minutes to use), so the file never passes through the
  Vercel serverless function (whose 4.5 MB request body limit
  would break a 5 MB CV). The sequence is: request an upload
  token (the server validates the name, email, posting and rate
  limit and reserves the pathname), the browser uploads the PDF
  to Blob with that token, then a confirm step creates the
  Applicant — the server first verifies the object with a HEAD
  (size and content type) and a Range GET of the first bytes
  (must start with `%PDF-`), and deletes it when verification
  fails, so no Applicant row is ever created without a verified
  CV. The same 5-application per 10 minutes per IP rate limit
  applies; one application per email per posting. When Blob is
  not configured, the apply form refuses outright instead of
  accepting an application without a CV.
- Closing dates and the purge: a posting with a closing date
  in the past is expired — it disappears from the careers list
  and refuses applications immediately at read time, without
  waiting for any job. Once a day a Vercel Cron calls
  `GET /api/cron/purge-expired-postings` (schedule
  `0 2 * * *`, 02:00 UTC = 09:00 WIB; the Hobby plan allows at
  most one cron run per day), which deletes every expired
  posting's applicants' CV blobs from the Blob store, clears the CV key
  and size on each applicant, and sets the posting CLOSED. The
  route is protected by `Authorization: Bearer CRON_SECRET`,
  the job is idempotent, it logs a summary of what it deleted,
  and a posting whose files cannot be deleted stays open for
  the next run to retry. The same run sweeps orphaned uploads
  (files that were uploaded but never confirmed), except any
  uploaded within the last 24 hours, so an application still
  in progress is never deleted.
- CV storage owner setup: create a Blob store in the Vercel
  dashboard (Storage → Create Storage → Blob, access Private,
  tick "Add a read-write token env var to this connection") —
  Vercel adds `BLOB_READ_WRITE_TOKEN` to the project
  automatically (or `ERGANE_READ_WRITE_TOKEN` when the
  store was connected with the `ERGANE_` prefix — the app
  accepts either name; the other two variables Vercel
  adds, `ERGANE_STORE_ID` and `ERGANE_WEBHOOK_PUBLIC_KEY`,
  are not needed, the token already identifies the store), and no payment method is needed. Blob on the
  Hobby plan includes 1 GB of storage, 2,000 advanced operations
  (uploads, deletes, lists) and 10 GB of data transfer a month;
  if a limit is reached Blob access is blocked until the 30-day
  window resets — it never bills. Set `CRON_SECRET` (any long
  random string) in Vercel env vars as well.
- Anti-spam posture for the public apply form: no CAPTCHA is
  wired in (the app has none). What stands instead is strict
  server-side validation (required name/email, length caps,
  email format), one application per email per posting, only
  published postings accept applications, and an IP rate limit
  of 5 applications per 10 minutes through the same Upstash
  Redis bucket family as login rate limiting (fails open when
  Redis is down or unconfigured, like login). Public
  applications are audit-logged as `applicant.apply` with the
  applicant as the actor — there is no signed-in user on a
  public application, and the audit row is the trail that it
  arrived from the outside.
- Migration 0008 adds two indexes: JobPosting
  (companyId, status) for the filtered list, and AuditLog
  (entity, entityId) for the applicant stage history. Migration
  0009 adds the posting content fields: optional
  responsibilities and requirements text, and optional integer
  salaryMin and salaryMax in rupiah. No applicant creation
  exists in the app yet and there is no public apply form
  outside the careers detail page — applicants arrive through
  the careers form or the seed. Run `npx prisma migrate deploy`
  on pull (migrations 0008–0009 join the 0002–0007 instruction).

## Payroll

- Money is integer rupiah (IDR has no cents). Every payroll
  write is audit-logged.
- Salary (`/app/payroll/salaries`): one current salary per
  employee — base salary plus named allowances, effective from
  a date. A run includes an employee only when their salary is
  in effect for that period (effectiveFrom on or before the
  last day of the period month). Employees without a salary are
  skipped and named on the run page.
- Runs (`/app/payroll`): pick a month and year; the run
  generates one payslip per active employee with a salary in
  effect. Totals are stored on the run. A run starts DRAFT and
  is finalised once; a finalised run never changes — a
  correction needs a new run. HR, Directors and C-Level create
  and finalise runs; Managers read them; employees see only
  their own payslips.
- Payslip (`/app/payroll/payslip/[id]`): gross, each deduction
  broken out, net, and a JSON breakdown that shows the working
  (biaya jabatan, pension deduction, annualised net, PTKP,
  PKP, annual tax) plus the employer contributions, which are
  a company cost and never deducted from the employee.
- Settings (`/app/payroll/settings`): the formula as data.
  HR, Directors and C-Level change the rates; a change applies
  only to runs created after it, never to an existing run.

## Settings

- Company profile (`/app/settings`): the company name, shown in
  the app header, in the settings page, and on the dashboard.
  The employee-code prefix (1–10 characters A–Z or 0–9, stored
  uppercase) applies to future employee codes only; existing
  codes never change.
- Company timezone: a hand-picked IANA zone stored under
  `Company.settings.timezone`. Attendance times are displayed in
  it; storage and check-in day boundaries stay UTC. Empty means
  UTC.
- Office location: paste a Google Maps link and the coordinates
  are parsed out of it (`?q=` / `?query=` / `?ll=`, the
  `/@lat,lng/` path segment, or the `!3dlat!4dlng` pair in
  `data=`; a `maps.app.goo.gl` short link is resolved
  server-side), or type the latitude, longitude, and radius in
  metres (default 100) by hand. Clearing the coordinates removes
  the office; GPS check-in without an office keeps returning
  `noOffice`.
- User management (`/app/settings/users`): every account in the
  company (email, linked employee, role, active state) and every
  pending invitation (email, role, expiry). Grant access to an
  employee with no account — an invitation when they have no
  account yet, a role change when they already have one in this
  company. Change a role (both the current and the new role must
  be assignable), deactivate or reactivate an account, revoke a
  pending invitation. Nobody changes their own role or
  deactivates themselves, and nobody grants a role above what
  they may assign. Every change is audit-logged. All settings
  pages need C-Level, Director, or HR.
- Audit log (`/app/settings/audit-log`): the latest 100 entries,
  newest first, with the actor's email and the time in the
  company timezone; the profile page shows the latest 5. The
  download returns the stored entries as NDJSON inside a ZIP
  (`audit-log.ndjson`, deflated at level 9). The stored log is
  capped at the latest 500 entries per company — no time-based
  expiry — enforced by the daily cron that already purges
  expired postings.
- The app version on the profile page is read from
  `package.json` at build time, never hardcoded.

### How the numbers are computed

- Gross = base salary + all allowances. The BPJS wage base is
  base salary + fixed allowances; every allowance here is
  treated as fixed.
- PPh 21, monthly, by the progressive annualised method (not
  the TER effective-average-rate method of PMK 168/2023, which
  needs a PTKP-category table the app does not track):
  biaya jabatan is 5% of gross, capped at Rp500.000/month;
  the pension deduction is the employee JHT (2%) plus the
  employee JP (1%, on the capped wage); the employee BPJS
  Kesehatan share is NOT a PPh 21 deduction. Net monthly =
  gross − biaya jabatan − pension deduction; annualised net =
  net monthly × 12; PKP = max(0, annualised net − PTKP);
  annual tax is the progressive brackets on PKP; monthly
  PPh 21 = annual tax / 12. Every amount is rounded to the
  nearest rupiah where it is computed.
- PTKP is a single company-wide figure (TK/0, Rp54.000.000
  per year) because the app does not track marital status or
  dependents; a company that needs another figure overrides
  it in Settings.
- Tax brackets (UU HPP, annual PKP): 5% to Rp60.000.000,
  15% to Rp250.000.000, 25% to Rp500.000.000, 30% to
  Rp5.000.000.000, 35% above.
- BPJS Kesehatan: 5% of the wage, capped at Rp12.000.000
  (Perpres 64/2020) — employer 4%, employee 1%.
- BPJS Ketenagakerjaan: JHT 5,7% (employer 3,7%, employee 2%,
  no cap); JKK employer-only 0,24%–1,74% by risk level; JKM
  employer-only 0,3%; JP 3% (employer 2%, employee 1%),
  capped at Rp11.086.300 (SE B/1226/022026, from 1 March 2026).
- Assumptions: the JKK default is 0,54% (risk level II)
  until the company sets its own level. The JP cap is
  re-set every March by the previous year's GDP growth, so
  it is a setting, not a constant. No THR, overtime, loans
  or other deductions exist yet: the only deductions are
  PPh 21 and the employee BPJS shares.

## Controls

- No native browser select, date or time picker is used anywhere.
  Dropdowns go through `src/components/Select.tsx` (`appearance:
  base-select` styling, so the control looks custom while the
  browser keeps keyboard navigation and form integration). Dates
  use `src/components/DatePicker.tsx` and times use
  `src/components/TimePicker.tsx` (custom popovers with a hidden
  input carrying the value). This is a standing rule for all future
  projects, not just Ergane.
- The company timezone setting (a hand-picked IANA zone, set in
  Settings) is display-only for attendance times; storage and
  check-in day boundaries stay UTC wall times.
- The app shell (`src/components/AppShell.tsx`) keeps the sidebar
  pinned while the content scrolls (sticky, full height, its own
  scroll when the nav is long) and lets the user collapse it to
  icons only for more room; the choice is kept in an
  `ergane-sidebar` cookie so the server renders the same state on
  the next visit. The content grid track is `minmax(0,1fr)` with
  `min-w-0` on the content column, so a wide table (e.g. the
  payroll run detail) scrolls inside its own card instead of
  pushing the page — and the sidebar — sideways on a tablet.
- Dropdown labels truncate with an ellipsis when the label is
  longer than the space the dropdown has (the selected value
  never wraps to several lines or spills past the dropdown's
  right edge); the open picker is at least as wide as the button
  but grows to fit its longest option, because the checked
  option is bold with a checkmark and is wider than the plain
  label the button was sized for.
- On the careers subdomain, static files are never rewritten under
  `/careers`: the proxy skips `/images/` and any path with a file
  extension, and the matcher excludes `images`, so the logo (and
  the image optimizer's source for it) loads there exactly as on
  the main domain.
- The theme toggle always shows one option, even before the theme
  script sets `data-theme`: the default light theme shows "switch
  to dark", and dark shows "switch to light". Nothing hides both
  at once, so the button can never render empty.
- Form fields that keep local state (salary allowance rows, the
  date and time pickers, the recruitment stage select) follow the
  values the server hands back after a save, so a saved field
  shows its saved value at once instead of looking blank until
  the next refresh.

## Rendering notes

- Every route reads the locale cookie or the session, so the app
  renders on demand. The root layout sets `export const instant =
  false` to opt out of instant-navigation validation; streaming the
  static shell with `<Suspense>` is a later optimization.
- `src/proxy.ts` (Next.js 16 Proxy, not Middleware) rewrites the
  `ergane-careers.*` hostname to `/careers/*` and redirects
  unauthenticated `/app/*` requests to `/login`. The app layout also
  enforces the session with `requireSession()`; Proxy is an
  optimistic check only.
- Sessions are JWTs lasting 7 days of inactivity, refreshed when
  used after 24h; an expired session redirects to `/login`.
- The theme is light by default (the system preference is never
  followed); the toggle pins an explicit scheme in `localStorage`
  (`ergane-color-scheme`). The theme is driven by a `data-theme`
  attribute on `<html>` set by a blocking inline script, so it
  applies before first paint on every browser. Brand images are
  flat (no transparency): the lockups are baked onto their page
  background, and the app icon is a solid navy tile with a white
  `e`.

## Deploy checklist (owner steps, in order)

1. Create the GitHub repo (done: `ergane-miniHRIS`) and push `main`.
2. Create a Neon Postgres database and set `DATABASE_URL`.
3. Create a Google OAuth client (Google Cloud Console > APIs &
   Services > Credentials) and set `GOOGLE_CLIENT_ID` /
   `GOOGLE_CLIENT_SECRET`. Add the app origin as an authorized
   JavaScript origin and the callback URL
   `https://ergane.bvbritton.bond/api/auth/callback/google` as an
   authorized redirect URI. Set the consent screen's privacy policy
   link to `https://ergane.bvbritton.bond/privacy` and the terms of
   service link to `https://ergane.bvbritton.bond/terms` (public
   pages in this repo, in English and Indonesian).
4. Create a Vercel project from the repo and set all env vars above.
   Functions run in `sin1` (Singapore), matching Neon, set in
   `vercel.json` — the Vercel default (`iad1`, US East) made every
   query pay a cross-region round trip.
5. Create a free Upstash Redis database and set
   `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` (login rate
   limiting; optional, login works without it).
6. Add both custom domains with CNAMEs to `cname.vercel-dns.com`:
   `ergane.bvbritton.bond` (app) and `ergane-careers.bvbritton.bond`
   (careers).
7. Run migrations: `npx prisma migrate deploy`. Deploying
   v0.10.0 needs an ordered cutover, because migration `0013`
   drops the old single `role`/`companyId` on `User`: the old
   code breaks after the migration and the new code breaks
   before it, so do the steps back to back and expect errors
   in between. First create the `ergane_app` role in Neon (see
   Companies above — migration `0014` grants to it, so the role
   must exist before migrating). Then push the code, then run
   the migration. Then flip your account to Owner on its
   membership row — the old `UPDATE "User" SET role='OWNER'`
   no longer works, the column is gone:
   ```sql
   UPDATE "CompanyMembership" SET role = 'OWNER' WHERE "userId" = (SELECT "id" FROM "User" WHERE "email" = '<owner email>');
   ```
   Then set `DATABASE_URL_APP` in Vercel to a direct
   connection string for `ergane_app` (not the `-pooler` host);
   then verify with the SQL in the Companies section.
   v0.10.1 needs no migration and no new env var: pull the code
   and redeploy. v0.10.2 is the same: pull the code and redeploy.
   v0.11.0 is the same: pull the code and redeploy. v0.12.0 is
   the same: pull the code and redeploy. v0.13.0 needs migration
   `0015`: pull the code, run `npx prisma migrate deploy`, then
   redeploy. v0.14.0 needs migration `0016`: pull the code, run
   `npx prisma migrate deploy`, then redeploy. v0.14.1 is the
   same as v0.12.0: pull the code and redeploy. v0.14.2 is the
   same: pull the code and redeploy. v0.14.3 is the same: pull
   the code and redeploy. v0.14.4 is the same: pull the code and
   redeploy.
8. Run the seed: `npm run db:seed`.
9. Create a private Vercel Blob store for CV uploads (Storage →
   Create Storage → Blob, Private, tick "Add a read-write token
   env var to this connection") and set `CRON_SECRET` in Vercel
   env vars.
