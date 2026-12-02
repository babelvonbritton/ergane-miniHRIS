// Audit-log download: the company's stored audit entries as
// NDJSON (one JSON object per line, newest first) inside a ZIP
// with a single audit-log.ndjson entry, deflated at level 9.
// Same gate as the settings pages, company-scoped.
import { auth } from "@/auth";
import { AUDIT_LOG_RETENTION } from "@/lib/audit-purge";
import { resolveCompanyContextOrNull } from "@/lib/company-context";
import { loadEffectiveAccess } from "@/lib/effective-access";
import { createPrismaClient } from "@/lib/prisma";
import { PrismaAuditLogRepository } from "@/lib/prisma-repositories";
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
  if (!permissions.has("settings.audit.view")) {
    return new Response("Forbidden", { status: 403 });
  }
  const client = createPrismaClient();
  const audit = new PrismaAuditLogRepository(client);
  const { items: entries } = await audit.listByCompany(
    companyId,
    { limit: AUDIT_LOG_RETENTION },
  );
  const ndjson = entries
    .map((entry) =>
      JSON.stringify({
        actorId: entry.actorId,
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId,
        before: entry.before,
        after: entry.after,
        createdAt: new Date(entry.createdAt).toISOString(),
      }),
    )
    .join("\n");
  const zip = createZip([
    {
      name: "audit-log.ndjson",
      data: Buffer.from(ndjson ? `${ndjson}\n` : "", "utf-8"),
    },
  ]);
  const date = new Date().toISOString().slice(0, 10);
  return new Response(new Uint8Array(zip), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="ergane-audit-log-${date}.zip"`,
      "Cache-Control": "private, no-cache",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
