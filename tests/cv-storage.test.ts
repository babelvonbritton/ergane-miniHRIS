import { test, expect } from "vitest";
import {
  createCvStorage,
  cvKeyFor,
  isCvStorageConfigured,
  verifyCvUpload,
  type CvStorage,
} from "../src/lib/cv-storage";

const PDF_BYTES = new Uint8Array([
  0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0x0a,
]);

function makeStorage(
  objects: Record<string, { size: number; contentType: string; bytes: Uint8Array }>,
): CvStorage {
  return {
    createUploadToken: async (key) => ({
      token: `client-token-for-${key}`,
      expiresIn: 600,
    }),
    head: async (key) => {
      const object = objects[key];
      return object
        ? {
            size: object.size,
            contentType: object.contentType,
            lastModified: new Date("2026-12-01T00:00:00Z"),
          }
        : null;
    },
    getRange: async (key, start, end) => {
      const object = objects[key];
      if (!object) throw new Error("not found");
      return object.bytes.slice(start, end + 1);
    },
    list: async () => [],
    delete: async () => {},
    download: async () => null,
  };
}

test("a real PDF under the limit verifies with its size", async () => {
  const storage = makeStorage({
    "cvs/p1/a.pdf": {
      size: 120000,
      contentType: "application/pdf",
      bytes: PDF_BYTES,
    },
  });
  expect(await verifyCvUpload(storage, "cvs/p1/a.pdf")).toEqual({
    ok: true,
    size: 120000,
  });
});

test("a missing object fails verification", async () => {
  const storage = makeStorage({});
  expect(await verifyCvUpload(storage, "cvs/p1/a.pdf")).toEqual({
    ok: false,
    reason: "missing",
  });
});

test("an oversized object fails verification", async () => {
  const storage = makeStorage({
    "cvs/p1/a.pdf": {
      size: 6 * 1024 * 1024,
      contentType: "application/pdf",
      bytes: PDF_BYTES,
    },
  });
  expect(await verifyCvUpload(storage, "cvs/p1/a.pdf")).toEqual({
    ok: false,
    reason: "tooLarge",
  });
});

test("a stored non-PDF content type fails verification", async () => {
  const storage = makeStorage({
    "cvs/p1/a.pdf": {
      size: 120000,
      contentType: "image/png",
      bytes: PDF_BYTES,
    },
  });
  expect(await verifyCvUpload(storage, "cvs/p1/a.pdf")).toEqual({
    ok: false,
    reason: "wrongType",
  });
});

test("bytes that are not a PDF fail verification even with a PDF type", async () => {
  const storage = makeStorage({
    "cvs/p1/a.pdf": {
      size: 120000,
      contentType: "application/pdf",
      bytes: new Uint8Array([0x50, 0x4b, 0x03, 0x04]),
    },
  });
  expect(await verifyCvUpload(storage, "cvs/p1/a.pdf")).toEqual({
    ok: false,
    reason: "wrongType",
  });
});

test("upload keys are namespaced per posting and unique", () => {
  const first = cvKeyFor("posting-1");
  const second = cvKeyFor("posting-1");
  expect(first).toMatch(/^cvs\/posting-1\/.+\.pdf$/);
  expect(first).not.toBe(second);
  expect(cvKeyFor("posting-2")).toMatch(/^cvs\/posting-2\//);
});

test("storage is configured only when the Blob token is set", () => {
  const previous = process.env.BLOB_READ_WRITE_TOKEN;
  try {
    delete process.env.BLOB_READ_WRITE_TOKEN;
    expect(isCvStorageConfigured()).toBe(false);
    expect(createCvStorage()).toBeNull();
    process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_test";
    expect(isCvStorageConfigured()).toBe(true);
    expect(createCvStorage()).not.toBeNull();
  } finally {
    if (previous === undefined) delete process.env.BLOB_READ_WRITE_TOKEN;
    else process.env.BLOB_READ_WRITE_TOKEN = previous;
  }
});

test("the ERGANE_-prefixed token name works too", () => {
  const previousStandard = process.env.BLOB_READ_WRITE_TOKEN;
  const previousPrefixed = process.env.ERGANE_BLOB_READ_WRITE_TOKEN;
  try {
    delete process.env.BLOB_READ_WRITE_TOKEN;
    delete process.env.ERGANE_BLOB_READ_WRITE_TOKEN;
    expect(isCvStorageConfigured()).toBe(false);
    process.env.ERGANE_BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_test";
    expect(isCvStorageConfigured()).toBe(true);
    expect(createCvStorage()).not.toBeNull();
  } finally {
    if (previousStandard === undefined) delete process.env.BLOB_READ_WRITE_TOKEN;
    else process.env.BLOB_READ_WRITE_TOKEN = previousStandard;
    if (previousPrefixed === undefined)
      delete process.env.ERGANE_BLOB_READ_WRITE_TOKEN;
    else process.env.ERGANE_BLOB_READ_WRITE_TOKEN = previousPrefixed;
  }
});
