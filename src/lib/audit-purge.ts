// Audit-log retention: the stored log is capped at the newest
// entries per company, with no time-based expiry — 500 entries
// at this volume is weeks of history. The daily cron enforces
// the cap, so the card (latest 5), the audit page (latest 100),
// and the NDJSON download all read from what is stored.
import type { AuditLogWriter, CompanyStore } from "./repositories";

export const AUDIT_LOG_RETENTION = 500;

export type AuditPurgeDeps = {
  companies: Pick<CompanyStore, "listIds">;
  audit: AuditLogWriter;
};

export type AuditPurgeSummary = {
  companiesChecked: number;
  entriesDeleted: number;
};

export async function purgeAuditLogs(
  deps: AuditPurgeDeps,
  keep: number = AUDIT_LOG_RETENTION,
  // Runs the purge for one company. The cron passes a runner
  // that enters that company's tenant context first, so the
  // delete only ever sees its own rows; the default runs the
  // work directly (the existing tests use it).
  runInCompany: <T>(
    companyId: string,
    fn: () => Promise<T>,
  ) => Promise<T> = async (_companyId, fn) => fn(),
): Promise<AuditPurgeSummary> {
  const summary: AuditPurgeSummary = {
    companiesChecked: 0,
    entriesDeleted: 0,
  };
  for (const companyId of await deps.companies.listIds()) {
    summary.companiesChecked += 1;
    summary.entriesDeleted += await runInCompany(companyId, () =>
      deps.audit.purgeBeyondLimit(companyId, keep),
    );
  }
  return summary;
}
