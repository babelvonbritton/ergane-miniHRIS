# Ergane permission matrix (v0.14.0)

Feature access is granular: every module is split into sections, and
every section into actions. Each action is one permission key. A
position carries one row per permission (`PositionPermission`,
granted true/false) that overrides the role template for that
permission; no row means the role template decides.

## The catalog

| Module | Section | Permission | What it allows |
|---|---|---|---|
| Employees | Directory | `employees.directory.view` | View the employee list and detail pages |
| Employees | Directory | `employees.directory.create` | Add an employee |
| Employees | Directory | `employees.directory.edit` | Edit an employee |
| Employees | Directory | `employees.directory.setStatus` | Change an employment status |
| Employees | Organization | `employees.organization.view` | View departments and positions |
| Employees | Organization | `employees.organization.manage` | Create, rename, and delete departments and positions |
| Attendance | Self | `attendance.self.view` | View own attendance and history |
| Attendance | Self | `attendance.self.checkIn` | Check in |
| Attendance | Self | `attendance.self.checkOut` | Check out |
| Attendance | Roster | `attendance.roster.view` | View all employees' attendance and filters |
| Attendance | Records | `attendance.records.create` | Record attendance for others |
| Attendance | Records | `attendance.records.edit` | Edit an attendance record |
| Attendance | Records | `attendance.records.delete` | Delete an attendance record |
| Leave | Requests | `leave.requests.view` | View the leave list and detail pages |
| Leave | Requests | `leave.requests.request` | Request leave for self |
| Leave | Requests | `leave.requests.requestForOthers` | Record leave for others |
| Leave | Requests | `leave.requests.decide` | Approve or reject a request |
| Leave | Requests | `leave.requests.cancelOwn` | Cancel own pending request |
| Leave | Requests | `leave.requests.cancelOthers` | Cancel someone else's request |
| Leave | Leave types | `leave.types.view` | View the leave types page |
| Leave | Leave types | `leave.types.manage` | Create, rename, and delete leave types |
| Payroll | Runs | `payroll.runs.view` | View the runs list and run detail |
| Payroll | Runs | `payroll.runs.create` | Create a run |
| Payroll | Runs | `payroll.runs.finalize` | Finalize a run |
| Payroll | Payslips | `payroll.payslips.view` | View payslips (own only for employees) |
| Payroll | Paychecks | `payroll.paychecks.view` | Preview and download the paycheck PDF |
| Payroll | Salaries | `payroll.salaries.view` | View salaries and a salary page |
| Payroll | Salaries | `payroll.salaries.edit` | Save a salary |
| Payroll | Settings | `payroll.settings.view` | View the payroll formula settings |
| Payroll | Settings | `payroll.settings.edit` | Save the payroll formula settings |
| Recruitment | Postings | `recruitment.postings.view` | View the postings list and detail |
| Recruitment | Postings | `recruitment.postings.create` | Create a posting |
| Recruitment | Postings | `recruitment.postings.edit` | Edit a posting |
| Recruitment | Applicants | `recruitment.applicants.view` | View an applicant's detail page |
| Recruitment | Applicants | `recruitment.applicants.move` | Move an applicant between stages |
| Recruitment | Applicants | `recruitment.applicants.hire` | Hire an applicant |
| Recruitment | Applicants | `recruitment.applicants.downloadCv` | Download an applicant's CV |
| Settings | Profile | `settings.profile.view` | View the company profile page |
| Settings | Profile | `settings.profile.edit` | Save the company profile |
| Settings | Users | `settings.users.view` | View users and invitations |
| Settings | Users | `settings.users.grant` | Grant access / invite a user |
| Settings | Users | `settings.users.changeRole` | Change a user's role |
| Settings | Users | `settings.users.setActive` | Activate or deactivate a user |
| Settings | Users | `settings.users.revokeInvitation` | Revoke an invitation |
| Settings | Audit log | `settings.audit.view` | View the audit log and download the export |
| Settings | Error log | `settings.errorLog.view` | View the error log and download the export |
| Settings | Feature access | `settings.featureAccess.view` | View the feature access page |
| Settings | Feature access | `settings.featureAccess.propose` | Save a position's permissions (propose, or apply at once for the Owner) |

48 permissions in total.

## Role template

- **Owner, C-Level, Director, HR:** all 48 permissions.
- **Manager** (16): `employees.directory.view`;
  `attendance.self.view`, `attendance.self.checkIn`,
  `attendance.self.checkOut`; `leave.requests.view`,
  `leave.requests.request`, `leave.requests.cancelOwn`,
  `leave.requests.decide`; `payroll.runs.view`,
  `payroll.payslips.view`, `payroll.paychecks.view`;
  `recruitment.postings.view`, `recruitment.applicants.view`,
  `recruitment.applicants.downloadCv`; `settings.featureAccess.view`,
  `settings.featureAccess.propose`.
- **Employee** (9): `employees.directory.view`;
  `attendance.self.view`, `attendance.self.checkIn`,
  `attendance.self.checkOut`; `leave.requests.view`,
  `leave.requests.request`, `leave.requests.cancelOwn`;
  `payroll.payslips.view`, `payroll.paychecks.view`.

With no position rows, behavior is identical to the old
none/view/manage model: the manager set is the old template's
VIEW permissions plus leave decide, and the employee set is the
old template's VIEW permissions. The one deliberate carry-over:
managers can open the feature access page (as before, by role),
but the sidebar only shows Settings when a settings permission
other than feature access is held.

## Backfill (migration 0015)

The old per-module level maps to permissions like this. VIEW
grants the module's read permissions and explicitly denies the
rest, so a downgrade survives the move; MANAGE grants every
permission of the module; NONE explicitly denies every
permission of the module.

- EMPLOYEES VIEW: `employees.directory.view`.
- ATTENDANCE VIEW: `attendance.self.view`, `attendance.self.checkIn`,
  `attendance.self.checkOut`.
- LEAVE VIEW: `leave.requests.view`, `leave.requests.request`,
  `leave.requests.cancelOwn`.
- PAYROLL VIEW: `payroll.runs.view`, `payroll.payslips.view`,
  `payroll.paychecks.view`.
- RECRUITMENT VIEW: `recruitment.postings.view`,
  `recruitment.applicants.view`, `recruitment.applicants.downloadCv`.
- SETTINGS VIEW: `settings.profile.view`, `settings.users.view`,
  `settings.audit.view`, `settings.featureAccess.view`.

## Error-log backfill (migration 0016)

The error log is new in v0.14.0, so no old row maps to it
directly. Migration 0016 grants `settings.errorLog.view` to
every position whose rows already grant `settings.audit.view`:
the error log has the same audience as the audit log. A
position with no audit row, or an explicit denial of audit
view, falls back to the role template, which grants the error
log to Owner, C-Level, Director and HR only.

## Dashboard visibility

Sections are decided from the effective permission set plus the
role rules, in `src/lib/dashboard-visibility.ts`:

- Employee: personal view only (own attendance and leave).
- HR: everything except payroll.
- Manager: attendance always; any other section only when a
  position row grants one of that module's manage-tier
  permissions; payroll only on a payroll manage-tier grant.
- Owner / C-Level / Director: every section.
- A section never renders when the user holds no permission in
  that module at all.

## Granting rules

- Nobody may grant a permission they do not hold themselves;
  the check is per permission, evaluated when saving.
- The Owner applies a position's permissions at once; anyone
  else files a proposal that a different user with a strictly
  higher role approves.
- A manager may propose only for positions held solely by
  employees (or with no holders); an employee may propose for
  nothing.
- The grant form shows modules as collapsible groups, collapsed
  by default; a toggle is disabled and greyed out when the
  granter does not hold that permission.
