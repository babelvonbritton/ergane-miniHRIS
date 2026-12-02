// Error-log retention: the stored log is capped at the newest
// entries per company, with no time-based expiry — 500 entries
// at this volume is weeks of history. The daily cron enforces
// the cap alongside the audit-log cap, so the card (latest 5),
// the error page (latest 100), and the NDJSON download all read
// from what is stored.
import type { CompanyStore, ErrorLogWriter } from "./repositories";

export const ERROR_LOG_RETENTION = 500;

export type ErrorPurgeDeps = {
  companies: Pick<CompanyStore, "listIds">;
  errors: ErrorLogWriter;
};

export type ErrorPurgeSummary = {
  companiesChecked: number;
  entriesDeleted: number;
};

export async function purgeErrorLogs(
  deps: ErrorPurgeDeps,
  keep: number = ERROR_LOG_RETENTION,
  // Runs the purge for one company. The cron passes a runner
  // that enters that company's tenant context first, so the
  // delete only ever sees its own rows; the default runs the
  // work directly (the existing tests use it).
  runInCompany: <T>(
    companyId: string,
    fn: () => Promise<T>,
  ) => Promise<T> = async (_companyId, fn) => fn(),
): Promise<ErrorPurgeSummary> {
  const summary: ErrorPurgeSummary = {
    companiesChecked: 0,
    entriesDeleted: 0,
  };
  for (const companyId of await deps.companies.listIds()) {
    summary.companiesChecked += 1;
    summary.entriesDeleted += await runInCompany(companyId, () =>
      deps.errors.purgeBeyondLimit(companyId, keep),
    );
  }
  return summary;
}
