import { describe, expect, test } from "vitest";
import { applyForPosting, type ApplyDeps } from "../src/lib/recruitment";
import type {
  ApplicantRecord,
  ApplicationStageRecord,
  PublishedPosting,
} from "../src/lib/repositories";

const companyId = "company-1";
const postingId = "posting-1";

function makeDeps(overrides: {
  posting?: PublishedPosting | null;
  stages?: ApplicationStageRecord[];
  existing?: { id: string } | null;
}): { deps: ApplyDeps; created: ApplicantRecord[]; audits: unknown[] } {
  const stages: ApplicationStageRecord[] = overrides.stages ?? [
    { id: "stage-1", name: "Applied", order: 1 },
    { id: "stage-2", name: "Screening", order: 2 },
  ];
  const created: ApplicantRecord[] = [];
  const audits: unknown[] = [];
  const deps: ApplyDeps = {
    postings: {
      findPublishedById: async () =>
        overrides.posting === undefined
          ? {
              id: postingId,
              companyId,
              title: "Frontend Developer",
              description: "Build internal tools.",
              responsibilities: null,
              requirements: null,
              salaryMin: null,
              salaryMax: null,
              companyName: "PT Contoh Sejahtera",
            }
          : overrides.posting,
    },
    stages: {
      listByCompany: async () => stages,
      findById: async (id) => stages.find((s) => s.id === id) ?? null,
      findByName: async (name) => stages.find((s) => s.name === name) ?? null,
      create: async (_companyId, input) => {
        const stage = {
          id: `stage-${stages.length + 1}`,
          name: input.name,
          order: input.order,
        };
        stages.push(stage);
        return stage;
      },
    },
    applicants: {
      findByPostingAndEmail: async () => overrides.existing ?? null,
      create: async (_jobPostingId, input) => {
        const record: ApplicantRecord = {
          id: `applicant-${created.length + 1}`,
          fullName: input.fullName,
          email: input.email,
          stageId: input.stageId,
          stageName: "Applied",
          notes: input.notes,
          createdAt: new Date("2026-12-01T00:00:00Z"),
        };
        created.push(record);
        return record;
      },
    },
    audit: {
      write: async (entry) => {
        audits.push(entry);
      },
    },
  };
  return { deps, created, audits };
}

const input = {
  fullName: "Siti Rahma",
  email: "siti@example.com",
  message: "I would love to join the team.",
};

describe("applyForPosting", () => {
  test("a public application lands in the first pipeline stage with its message as notes", async () => {
    const { deps, created, audits } = makeDeps({});
    const result = await applyForPosting(deps, postingId, input);
    expect(result).toEqual({ ok: true, applicantId: "applicant-1" });
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({
      fullName: "Siti Rahma",
      email: "siti@example.com",
      stageId: "stage-1",
      notes: "I would love to join the team.",
    });
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      action: "applicant.apply",
      entity: "Applicant",
      entityId: "applicant-1",
    });
  });

  test("an unpublished or missing posting refuses the application", async () => {
    const { deps, created } = makeDeps({ posting: null });
    const result = await applyForPosting(deps, postingId, input);
    expect(result).toEqual({ ok: false, error: "notFound" });
    expect(created).toHaveLength(0);
  });

  test("the same email cannot apply twice to one posting", async () => {
    const { deps, created } = makeDeps({ existing: { id: "applicant-9" } });
    const result = await applyForPosting(deps, postingId, input);
    expect(result).toEqual({ ok: false, error: "duplicate" });
    expect(created).toHaveLength(0);
  });

  test("a company with no stages gets an Applied stage for the application", async () => {
    const { deps, created } = makeDeps({ stages: [] });
    const result = await applyForPosting(deps, postingId, input);
    expect(result.ok).toBe(true);
    expect(created[0]?.stageId).toBe("stage-1");
  });
});
