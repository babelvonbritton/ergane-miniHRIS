import { test, expect } from "vitest";
import {
  purgeExpiredPostingsForCompany,
  sweepOrphanCvs,
  type OrphanSweepDeps,
  type PurgeDeps,
} from "../src/lib/cv-purge";
import type { CvStorage } from "../src/lib/cv-storage";
import type { ExpiredPosting } from "../src/lib/repositories";

const NOW = new Date("2026-12-01T10:00:00Z");

function makeDeps(overrides: {
  expired?: ExpiredPosting[];
  objects?: { key: string; lastModified: Date }[];
  deleteFails?: string[];
}): {
  deps: PurgeDeps;
  sweepDeps: OrphanSweepDeps;
  deleted: string[];
  cleared: { id: string; companyId: string }[];
  closed: { id: string; companyId: string }[];
  audits: unknown[];
} {
  const deleted: string[] = [];
  const cleared: { id: string; companyId: string }[] = [];
  const closed: { id: string; companyId: string }[] = [];
  const audits: unknown[] = [];
  const objects = overrides.objects ?? [];
  const failKeys = new Set(overrides.deleteFails ?? []);
  const storage: CvStorage = {
    createUploadToken: async (key) => ({
      token: `client-token-for-${key}`,
      expiresIn: 600,
    }),
    head: async () => null,
    getRange: async () => new Uint8Array(),
    list: async () => [...objects],
    delete: async (key) => {
      if (failKeys.has(key)) throw new Error("Blob unavailable");
      deleted.push(key);
      const index = objects.findIndex((o) => o.key === key);
      if (index !== -1) objects.splice(index, 1);
    },
    download: async () => null,
  };
  const deps: PurgeDeps = {
    postings: {
      listExpired: async (companyId) =>
        (overrides.expired ?? []).filter((p) => p.companyId === companyId),
      close: async (id, companyId) => {
        closed.push({ id, companyId });
      },
    },
    applicants: {
      clearCv: async (id, companyId) => {
        cleared.push({ id, companyId });
      },
    },
    audit: {
      write: async (entry) => {
        audits.push(entry);
      },
      purgeBeyondLimit: async () => 0,
    },
    storage,
  };
  const sweepDeps: OrphanSweepDeps = {
    applicants: {
      listCvKeys: async () =>
        (overrides.expired ?? []).flatMap((p) =>
          p.applicants
            .map((a) => a.cvKey)
            .filter((k): k is string => k !== null),
        ),
    },
    storage,
  };
  return { deps, sweepDeps, deleted, cleared, closed, audits };
}

const expiredPosting: ExpiredPosting = {
  id: "posting-1",
  companyId: "company-1",
  applicants: [
    { id: "a1", cvKey: "cvs/posting-1/a.pdf" },
    { id: "a2", cvKey: "cvs/posting-1/b.pdf" },
    { id: "a3", cvKey: null },
  ],
};

test("an expired posting has its CVs deleted, keys cleared, and is closed", async () => {
  const { deps, deleted, cleared, closed, audits } = makeDeps({
    expired: [expiredPosting],
    objects: [
      { key: "cvs/posting-1/a.pdf", lastModified: new Date("2026-11-01T00:00:00Z") },
      { key: "cvs/posting-1/b.pdf", lastModified: new Date("2026-11-01T00:00:00Z") },
    ],
  });
  const summary = await purgeExpiredPostingsForCompany(
    deps,
    "company-1",
    NOW,
  );
  expect(summary).toMatchObject({
    closedPostings: 1,
    applicantsCleared: 2,
    objectsDeleted: 2,
    orphansDeleted: 0,
    failures: [],
  });
  expect(deleted).toEqual(["cvs/posting-1/a.pdf", "cvs/posting-1/b.pdf"]);
  expect(cleared).toEqual([
    { id: "a1", companyId: "company-1" },
    { id: "a2", companyId: "company-1" },
  ]);
  expect(closed).toEqual([{ id: "posting-1", companyId: "company-1" }]);
  expect(audits).toHaveLength(1);
  expect(audits[0]).toMatchObject({
    action: "posting.expired",
    entity: "JobPosting",
    entityId: "posting-1",
  });
});

test("the per-company purge only touches its own company's postings", async () => {
  const other: ExpiredPosting = {
    id: "posting-2",
    companyId: "company-2",
    applicants: [{ id: "a9", cvKey: "cvs/posting-2/x.pdf" }],
  };
  const { deps, deleted, closed } = makeDeps({
    expired: [expiredPosting, other],
    objects: [
      { key: "cvs/posting-1/a.pdf", lastModified: new Date("2026-11-01T00:00:00Z") },
      { key: "cvs/posting-1/b.pdf", lastModified: new Date("2026-11-01T00:00:00Z") },
      { key: "cvs/posting-2/x.pdf", lastModified: new Date("2026-11-01T00:00:00Z") },
    ],
  });
  const summary = await purgeExpiredPostingsForCompany(
    deps,
    "company-1",
    NOW,
  );
  expect(summary.closedPostings).toBe(1);
  expect(closed).toEqual([{ id: "posting-1", companyId: "company-1" }]);
  expect(deleted).not.toContain("cvs/posting-2/x.pdf");
});

test("nothing expired means nothing is deleted or closed", async () => {
  const { deps, deleted, cleared, closed, audits } = makeDeps({
    expired: [],
    objects: [
      // An unconfirmed upload from an hour ago: still in the grace
      // period, so even the orphan sweep leaves it alone.
      { key: "cvs/posting-1/a.pdf", lastModified: new Date("2026-12-01T09:00:00Z") },
    ],
  });
  const summary = await purgeExpiredPostingsForCompany(
    deps,
    "company-1",
    NOW,
  );
  expect(summary).toMatchObject({
    closedPostings: 0,
    applicantsCleared: 0,
    objectsDeleted: 0,
    orphansDeleted: 0,
  });
  expect(deleted).toEqual([]);
  expect(cleared).toEqual([]);
  expect(closed).toEqual([]);
  expect(audits).toEqual([]);
});

test("an old unreferenced upload is swept, a referenced or recent one is kept", async () => {
  const { sweepDeps, deleted } = makeDeps({
    expired: [expiredPosting],
    objects: [
      { key: "cvs/posting-1/a.pdf", lastModified: new Date("2026-11-01T00:00:00Z") },
      { key: "cvs/posting-1/b.pdf", lastModified: new Date("2026-11-01T00:00:00Z") },
      // Never confirmed, uploaded a month ago.
      { key: "cvs/posting-2/orphan.pdf", lastModified: new Date("2026-11-01T00:00:00Z") },
      // Never confirmed, uploaded an hour ago: still in grace.
      { key: "cvs/posting-2/fresh.pdf", lastModified: new Date("2026-12-01T09:00:00Z") },
    ],
  });
  const summary = await sweepOrphanCvs(sweepDeps, NOW);
  expect(summary.orphansDeleted).toBe(1);
  expect(deleted).toContain("cvs/posting-2/orphan.pdf");
  expect(deleted).not.toContain("cvs/posting-2/fresh.pdf");
});

test("a posting whose CVs cannot be deleted stays open for the next run", async () => {
  const { deps, deleted, cleared, closed } = makeDeps({
    expired: [expiredPosting],
    objects: [
      { key: "cvs/posting-1/a.pdf", lastModified: new Date("2026-11-01T00:00:00Z") },
      { key: "cvs/posting-1/b.pdf", lastModified: new Date("2026-11-01T00:00:00Z") },
    ],
    deleteFails: ["cvs/posting-1/b.pdf"],
  });
  const summary = await purgeExpiredPostingsForCompany(
    deps,
    "company-1",
    NOW,
  );
  expect(summary.closedPostings).toBe(0);
  expect(summary.failures).toHaveLength(1);
  expect(deleted).toEqual(["cvs/posting-1/a.pdf"]);
  expect(cleared).toEqual([{ id: "a1", companyId: "company-1" }]);
  expect(closed).toEqual([]);
});

test("a second run after a successful purge is a no-op", async () => {
  const first = makeDeps({
    expired: [expiredPosting],
    objects: [
      { key: "cvs/posting-1/a.pdf", lastModified: new Date("2026-11-01T00:00:00Z") },
      { key: "cvs/posting-1/b.pdf", lastModified: new Date("2026-11-01T00:00:00Z") },
    ],
  });
  await purgeExpiredPostingsForCompany(first.deps, "company-1", NOW);
  const second = makeDeps({ expired: [], objects: [] });
  const summary = await purgeExpiredPostingsForCompany(
    second.deps,
    "company-1",
    NOW,
  );
  expect(summary).toEqual({
    closedPostings: 0,
    applicantsCleared: 0,
    objectsDeleted: 0,
    orphansDeleted: 0,
    failures: [],
  });
});
