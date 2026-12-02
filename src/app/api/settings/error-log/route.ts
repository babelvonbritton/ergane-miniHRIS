// Error-log download: the company's stored error entries as
// NDJSON (one JSON object per line, newest first) inside a ZIP
// with a single error-log.ndjson entry, deflated at level 9.
// Same gate as the settings pages, company-scoped. The audit
// log has its own download; the two are never mixed.
import { auth } from "@/auth";
import { ERROR_LOG_RETENTION } from "@/lib/error-purge";
import { resolveCompanyContextOrNull } from "@/lib/company-context";
import { loadEffectiveAccess } from "@/lib/effective-access";
import { createPrismaClient } from "@/lib/prisma";
import { PrismaErrorLogRepository } from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";
import { createZip } from "@/lib/zip";

export async function GET(): Promise<Response> {
  const session = await auth();
  if (!session) return new Response("Unauthorized", { status: 401 });
  const context = await resolveCompanyContextOrNull(session.user.id);
  if (!context) return new Response("Unauthorized", { status: 401 });
  enterTenantContext({ userId: context.userId, companyId: context.companyId });
  const companyId = context.companyId;
  const { permissions } = await loadEffectiveAccess(
    context.userId,
    context.role,
    companyId,
  );
  if (!permissions.has("settings.errorLog.view")) {
    return new Response("Forbidden", { status: 403 });
  }
  const client = createPrismaClient();
  const errors = new PrismaErrorLogRepository(client);
  const { items: entries } = await errors.listByCompany(
    companyId,
    { limit: ERROR_LOG_RETENTION },
  );
  const ndjson = entries
    .map((entry) =>
      JSON.stringify({
        code: entry.code,
        actorId: entry.actorId,
        message: entry.message,
        stack: entry.stack,
        context: entry.context,
        digest: entry.digest,
        createdAt: new Date(entry.createdAt).toISOString(),
      }),
    )
    .join("\n");
  const zip = createZip([
    {
      name: "error-log.ndjson",
      data: Buffer.from(ndjson ? `${ndjson}\n` : "", "utf-8"),
    },
  ]);
  const date = new Date().toISOString().slice(0, 10);
  return new Response(new Uint8Array(zip), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="ergane-error-log-${date}.zip"`,
      "Cache-Control": "private, no-cache",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
