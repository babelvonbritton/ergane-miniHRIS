import { describe, expect, test } from "vitest";
import {
  applyForPosting,
  prepareCvUpload,
  type ApplyDeps,
} from "../src/lib/recruitment";
import type { CvStorage } from "../src/lib/cv-storage";
import type {
  ApplicantRecord,
  ApplicationStageRecord,
  PublishedPosting,
} from "../src/lib/repositories";

const companyId = "company-1";
const postingId = "posting-1";
const cvKey = `cvs/${postingId}/upload-1.pdf`;

const PDF_BYTES = new Uint8Array([
  0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0x0a,
]);

function makeStorage(): {
  storage: CvStorage;
  objects: Map<string, { size: number; contentType: string; bytes: Uint8Array }>;
  deleted: string[];
} {
  const objects = new Map<
    string,
    { size: number; contentType: string; bytes: Uint8Array }
  >();
  const deleted: string[] = [];
  const storage: CvStorage = {
    createUploadToken: async (key) => ({
      token: `client-token-for-${key}`,
      expiresIn: 600,
    }),
    head: async (key) => {
      const object = objects.get(key);
      return object
        ? {
            size: object.size,
            contentType: object.contentType,
            lastModified: new Date("2026-12-01T00:00:00Z"),
          }
        : null;
    },
    getRange: async (key, start, end) => {
      const object = objects.get(key);
      if (!object) throw new Error("not found");
      return object.bytes.slice(start, end + 1);
    },
    list: async () => [],
    delete: async (key) => {
      objects.delete(key);
      deleted.push(key);
    },
    download: async () => null,
  };
  return { storage, objects, deleted };
}

function makeDeps(overrides: {
  posting?: PublishedPosting | null;
  stages?: ApplicationStageRecord[];
  existing?: { id: string } | null;
  storage?: CvStorage | null;
  seedCv?: boolean;
}): {
  deps: ApplyDeps;
  created: ApplicantRecord[];
  audits: unknown[];
  objects: Map<string, { size: number; contentType: string; bytes: Uint8Array }>;
  deleted: string[];
} {
  const stages: ApplicationStageRecord[] = overrides.stages ?? [
    { id: "stage-1", name: "Applied", order: 1 },
    { id: "stage-2", name: "Screening", order: 2 },
  ];
  const created: ApplicantRecord[] = [];
  const audits: unknown[] = [];
  const { storage, objects, deleted } = makeStorage();
  if (overrides.seedCv !== false) {
    objects.set(cvKey, {
      size: 120000,
      contentType: "application/pdf",
      bytes: PDF_BYTES,
    });
  }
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
              closesAt: null,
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
      create: async (_companyId, _jobPostingId, input) => {
        const record: ApplicantRecord = {
          id: `applicant-${created.length + 1}`,
          fullName: input.fullName,
          email: input.email,
          stageId: input.stageId,
          stageName: "Applied",
          notes: input.notes,
          cvKey: input.cvKey,
          cvSize: input.cvSize,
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
      purgeBeyondLimit: async () => 0,
    },
    storage: overrides.storage === undefined ? storage : overrides.storage,
  };
  return { deps, created, audits, objects, deleted };
}

const input = {
  fullName: "Siti Rahma",
  email: "siti@example.com",
  message: "I would love to join the team.",
  cvKey,
};

describe("prepareCvUpload", () => {
  test("a valid application gets a client token and a key", async () => {
    const { deps } = makeDeps({});
    const result = await prepareCvUpload(deps, postingId, "siti@example.com");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.key).toMatch(new RegExp(`^cvs/${postingId}/.+\\.pdf$`));
      expect(result.clientToken).toContain(result.key);
    }
  });

  test("an unpublished posting gets no upload URL", async () => {
    const { deps } = makeDeps({ posting: null });
    const result = await prepareCvUpload(deps, postingId, "siti@example.com");
    expect(result).toEqual({ ok: false, error: "notFound" });
  });

  test("a duplicate email gets no upload URL", async () => {
    const { deps } = makeDeps({ existing: { id: "applicant-9" } });
    const result = await prepareCvUpload(deps, postingId, "siti@example.com");
    expect(result).toEqual({ ok: false, error: "duplicate" });
  });

  test("unconfigured storage refuses the upload", async () => {
    const { deps } = makeDeps({ storage: null });
    const result = await prepareCvUpload(deps, postingId, "siti@example.com");
    expect(result).toEqual({ ok: false, error: "storageUnavailable" });
  });
});

describe("applyForPosting", () => {
  test("a public application lands in the first pipeline stage with its CV recorded", async () => {
    const { deps, created, audits } = makeDeps({});
    const result = await applyForPosting(deps, postingId, input);
    expect(result).toEqual({ ok: true, applicantId: "applicant-1" });
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({
      fullName: "Siti Rahma",
      email: "siti@example.com",
      stageId: "stage-1",
      notes: "I would love to join the team.",
      cvKey,
      cvSize: 120000,
    });
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      action: "applicant.apply",
      entity: "Applicant",
      entityId: "applicant-1",
    });
  });

  test("an unpublished or missing posting refuses the application and deletes the upload", async () => {
    const { deps, created, deleted } = makeDeps({ posting: null });
    const result = await applyForPosting(deps, postingId, input);
    expect(result).toEqual({ ok: false, error: "notFound" });
    expect(created).toHaveLength(0);
    expect(deleted).toEqual([cvKey]);
  });

  test("the same email cannot apply twice to one posting, and the upload is deleted", async () => {
    const { deps, created, deleted } = makeDeps({
      existing: { id: "applicant-9" },
    });
    const result = await applyForPosting(deps, postingId, input);
    expect(result).toEqual({ ok: false, error: "duplicate" });
    expect(created).toHaveLength(0);
    expect(deleted).toEqual([cvKey]);
  });

  test("a file that is not a real PDF is deleted and no applicant is created", async () => {
    const { deps, created, objects, deleted } = makeDeps({});
    objects.set(cvKey, {
      size: 120000,
      contentType: "application/pdf",
      bytes: new Uint8Array([0x50, 0x4b, 0x03, 0x04]),
    });
    const result = await applyForPosting(deps, postingId, input);
    expect(result).toEqual({ ok: false, error: "invalidCv" });
    expect(created).toHaveLength(0);
    expect(deleted).toEqual([cvKey]);
  });

  test("an oversized file is deleted and no applicant is created", async () => {
    const { deps, created, objects, deleted } = makeDeps({});
    objects.set(cvKey, {
      size: 6 * 1024 * 1024,
      contentType: "application/pdf",
      bytes: PDF_BYTES,
    });
    const result = await applyForPosting(deps, postingId, input);
    expect(result).toEqual({ ok: false, error: "invalidCv" });
    expect(created).toHaveLength(0);
    expect(deleted).toEqual([cvKey]);
  });

  test("a missing upload is refused without creating an applicant", async () => {
    const { deps, created } = makeDeps({ seedCv: false });
    const result = await applyForPosting(deps, postingId, input);
    expect(result).toEqual({ ok: false, error: "invalidCv" });
    expect(created).toHaveLength(0);
  });

  test("unconfigured storage refuses the application", async () => {
    const { deps, created } = makeDeps({ storage: null });
    const result = await applyForPosting(deps, postingId, input);
    expect(result).toEqual({ ok: false, error: "storageUnavailable" });
    expect(created).toHaveLength(0);
  });

  test("a company with no stages gets an Applied stage for the application", async () => {
    const { deps, created } = makeDeps({ stages: [] });
    const result = await applyForPosting(deps, postingId, input);
    expect(result.ok).toBe(true);
    expect(created[0]?.stageId).toBe("stage-1");
  });

  test("two applications racing on the same email get the duplicate error, and the loser's CV is deleted", async () => {
    const { deps, created, deleted } = makeDeps({});
    // The code-level duplicate check passes (no row yet), then
    // the unique index rejects the second create.
    const raceError = Object.assign(new Error("unique constraint"), {
      code: "P2002",
    });
    deps.applicants.create = async () => {
      throw raceError;
    };
    const result = await applyForPosting(deps, postingId, input);
    expect(result).toEqual({ ok: false, error: "duplicate" });
    expect(created).toHaveLength(0);
    expect(deleted).toEqual([cvKey]);
  });
});
