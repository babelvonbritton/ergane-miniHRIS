// CV storage on Vercel Blob (private store). Files never go in
// the database and never pass through a serverless function: the
// browser uploads straight to Blob with a client token the
// server generates for one exact pathname, and the server only
// verifies the object afterwards. Everything behind this
// interface is testable with a fake; the Blob implementation
// below is the only part that touches the store.
//
// Env: BLOB_READ_WRITE_TOKEN, added automatically when the Blob
// store is created in the Vercel dashboard — or
// ERGANE_READ_WRITE_TOKEN, when the store was connected with
// the ERGANE_ prefix (Vercel drops the BLOB_ part: the three
// variables it adds are ERGANE_READ_WRITE_TOKEN,
// ERGANE_STORE_ID and ERGANE_WEBHOOK_PUBLIC_KEY; only the
// token is needed here, it already identifies the store).
// Either token name works; the standard one wins if both are
// set. Without a token, storage is unavailable and the apply
// form refuses instead of accepting applications with no CV.
import { randomUUID } from "node:crypto";
import {
  BlobNotFoundError,
  del,
  get,
  head,
  list,
} from "@vercel/blob";
import { generateClientTokenFromReadWriteToken } from "@vercel/blob/client";
import { logError } from "./error-log";
import { CV_MAX_BYTES } from "./recruitment-validation";

export const CV_CONTENT_TYPE = "application/pdf";
const PDF_MAGIC = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]);
const UPLOAD_TOKEN_TTL_MS = 10 * 60 * 1000;

export type CvObjectHead = {
  size: number;
  contentType: string;
  lastModified: Date;
};

export type CvObjectSummary = {
  key: string;
  lastModified: Date;
};

export type CvDownload = {
  stream: ReadableStream<Uint8Array>;
  contentType: string;
  size: number;
};

export interface CvStorage {
  createUploadToken(key: string): Promise<{ token: string; expiresIn: number }>;
  head(key: string): Promise<CvObjectHead | null>;
  getRange(key: string, start: number, end: number): Promise<Uint8Array>;
  list(prefix: string): Promise<CvObjectSummary[]>;
  delete(key: string): Promise<void>;
  download(key: string): Promise<CvDownload | null>;
}

export function cvKeyFor(postingId: string): string {
  return `cvs/${postingId}/${randomUUID()}.pdf`;
}

function readBlobToken(): string | undefined {
  return (
    process.env.BLOB_READ_WRITE_TOKEN ??
    process.env.ERGANE_READ_WRITE_TOKEN
  );
}

export function isCvStorageConfigured(): boolean {
  return Boolean(readBlobToken());
}

export function createCvStorage(): CvStorage | null {
  const token = readBlobToken();
  if (!token) return null;
  return new BlobCvStorage(token);
}

class BlobCvStorage implements CvStorage {
  constructor(private readonly token: string) {}

  async createUploadToken(
    key: string,
  ): Promise<{ token: string; expiresIn: number }> {
    const token = await generateClientTokenFromReadWriteToken({
      token: this.token,
      pathname: key,
      allowedContentTypes: [CV_CONTENT_TYPE],
      maximumSizeInBytes: CV_MAX_BYTES,
      validUntil: Date.now() + UPLOAD_TOKEN_TTL_MS,
    });
    return { token, expiresIn: UPLOAD_TOKEN_TTL_MS / 1000 };
  }

  async head(key: string): Promise<CvObjectHead | null> {
    try {
      const result = await head(key, { token: this.token });
      return {
        size: result.size,
        contentType: result.contentType,
        lastModified: result.uploadedAt,
      };
    } catch (error) {
      // A storage failure reads as "missing" to the caller; the
      // trace is kept in the console instead.
      await logError(null, { context: "cv-storage.head", error });
      return null;
    }
  }

  async getRange(
    key: string,
    start: number,
    end: number,
  ): Promise<Uint8Array> {
    const result = await get(key, {
      access: "private",
      token: this.token,
    });
    if (!result || result.statusCode !== 200 || !result.stream) {
      throw new Error("not found");
    }
    // Read only the bytes asked for, then cancel the stream so
    // the rest of the file is never downloaded.
    const wanted = end + 1;
    const reader = result.stream.getReader();
    const chunks: Uint8Array[] = [];
    let got = 0;
    try {
      while (got < wanted) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        got += value.length;
      }
    } finally {
      await reader.cancel();
    }
    const all = new Uint8Array(got);
    let offset = 0;
    for (const chunk of chunks) {
      all.set(chunk, offset);
      offset += chunk.length;
    }
    return all.slice(start, end + 1);
  }

  async list(prefix: string): Promise<CvObjectSummary[]> {
    const summaries: CvObjectSummary[] = [];
    let cursor: string | undefined;
    do {
      const result = await list({
        prefix,
        token: this.token,
        cursor,
      });
      for (const blob of result.blobs) {
        summaries.push({
          key: blob.pathname,
          lastModified: blob.uploadedAt,
        });
      }
      cursor = result.hasMore ? result.cursor : undefined;
    } while (cursor);
    return summaries;
  }

  async delete(key: string): Promise<void> {
    try {
      await del(key, { token: this.token });
    } catch (error) {
      // Deleting an already-gone object is a no-op.
      if (error instanceof BlobNotFoundError) return;
      await logError(null, { context: "cv-storage.delete", error });
      throw error;
    }
  }

  async download(key: string): Promise<CvDownload | null> {
    const result = await get(key, {
      access: "private",
      token: this.token,
    });
    if (!result || result.statusCode !== 200 || !result.stream) {
      return null;
    }
    return {
      stream: result.stream,
      contentType: result.blob.contentType,
      size: result.blob.size,
    };
  }
}

// Verify an uploaded CV after the browser upload: it must exist,
// fit the size limit, be stored as a PDF, and start with the
// %PDF- magic bytes. The caller deletes the object when this
// fails.
export type CvVerification =
  | { ok: true; size: number }
  | { ok: false; reason: "missing" | "tooLarge" | "wrongType" };

export async function verifyCvUpload(
  storage: CvStorage,
  key: string,
): Promise<CvVerification> {
  const head = await storage.head(key);
  if (!head) return { ok: false, reason: "missing" };
  if (head.size > CV_MAX_BYTES) return { ok: false, reason: "tooLarge" };
  if (head.contentType !== CV_CONTENT_TYPE)
    return { ok: false, reason: "wrongType" };
  let magic: Uint8Array;
  try {
    magic = await storage.getRange(key, 0, 4);
  } catch (error) {
    // A storage failure reads as "wrong type" to the caller; the
    // trace is kept in the console instead.
    await logError(null, { context: "cv-storage.verify", error });
    return { ok: false, reason: "wrongType" };
  }
  if (
    magic.length < PDF_MAGIC.length ||
    !PDF_MAGIC.every((byte, index) => magic[index] === byte)
  ) {
    return { ok: false, reason: "wrongType" };
  }
  return { ok: true, size: head.size };
}
