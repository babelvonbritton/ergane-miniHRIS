import { test, expect } from "vitest";
import { purgeAuditLogs } from "../src/lib/audit-purge";
import type { AuditEntry } from "../src/lib/repositories";

type StoredEntry = AuditEntry & { id: string; createdAt: Date };

function makeDeps() {
  const stored: StoredEntry[] = [];
  let counter = 0;
  const deps = {
    companies: {
      listIds: async () => ["c1", "c2"],
    },
    audit: {
      write: async (entry: AuditEntry) => {
        counter += 1;
        stored.push({
          ...entry,
          id: `a${counter}`,
          createdAt: new Date(),
        });
      },
      purgeBeyondLimit: async (companyId: string, keep: number) => {
        const rows = stored
          .filter((row) => row.companyId === companyId)
          .sort(
            (a, b) =>
              b.createdAt.getTime() - a.createdAt.getTime() ||
              b.id.localeCompare(a.id),
          );
        const keepIds = new Set(rows.slice(0, keep).map((row) => row.id));
        const before = stored.length;
        for (let i = stored.length - 1; i >= 0; i--) {
          if (
            stored[i].companyId === companyId &&
            !keepIds.has(stored[i].id)
          ) {
            stored.splice(i, 1);
          }
        }
        return before - stored.length;
      },
    },
  };
  return { deps, stored };
}

test("purging keeps only the newest entries per company", async () => {
  const { deps, stored } = makeDeps();
  for (let i = 0; i < 7; i++) {
    await deps.audit.write({
      actorId: "u1",
      companyId: "c1",
      action: `c1.action.${i}`,
      entity: "Employee",
      entityId: `e${i}`,
    });
    // Newest first needs distinct timestamps: rewrite them in order.
    stored[stored.length - 1].createdAt = new Date(
      Date.now() + i * 1000,
    );
  }
  for (let i = 0; i < 2; i++) {
    await deps.audit.write({
      actorId: "u1",
      companyId: "c2",
      action: `c2.action.${i}`,
      entity: "Employee",
      entityId: `e${i}`,
    });
  }
  const summary = await purgeAuditLogs(deps, 3);
  expect(summary).toEqual({ companiesChecked: 2, entriesDeleted: 4 });
  const remainingC1 = stored
    .filter((row) => row.companyId === "c1")
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .map((row) => row.action);
  expect(remainingC1).toEqual([
    "c1.action.6",
    "c1.action.5",
    "c1.action.4",
  ]);
  const remainingC2 = stored
    .filter((row) => row.companyId === "c2")
    .map((row) => row.action);
  expect(remainingC2).toEqual(["c2.action.0", "c2.action.1"]);
});

test("a second purge under the cap deletes nothing", async () => {
  const { deps, stored } = makeDeps();
  await deps.audit.write({
    actorId: "u1",
    companyId: "c1",
    action: "only.one",
    entity: "Employee",
    entityId: "e1",
  });
  const summary = await purgeAuditLogs(deps, 3);
  expect(summary).toEqual({ companiesChecked: 2, entriesDeleted: 0 });
  expect(stored).toHaveLength(1);
});
