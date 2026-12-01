// CV storage on Cloudflare R2 (S3-compatible). Files never go in
// the database and never pass through a serverless function: the
// browser uploads straight to R2 with a presigned PUT URL, and the
// server only verifies the object afterwards. Everything behind
// this interface is testable with a fake; the S3 implementation
// below is the only part that touches R2.
//
// Env: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY,
// R2_BUCKET. Without all four, storage is unavailable and the
// apply form refuses instead of accepting applications with no CV.
import { randomUUID } from "node:crypto";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { CV_MAX_BYTES } from "./recruitment-validation";

export const CV_CONTENT_TYPE = "application/pdf";
const PDF_MAGIC = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]);

export type CvObjectHead = {
  size: number;
  contentType: string;
  lastModified: Date;
};

export type CvObjectSummary = {
  key: string;
  lastModified: Date;
};

export interface CvStorage {
  createUploadUrl(key: string): Promise<{ url: string; expiresIn: number }>;
  head(key: string): Promise<CvObjectHead | null>;
  getRange(key: string, start: number, end: number): Promise<Uint8Array>;
  list(prefix: string): Promise<CvObjectSummary[]>;
  delete(key: string): Promise<void>;
  createDownloadUrl(key: string, filename: string): Promise<string>;
}

export function cvKeyFor(postingId: string): string {
  return `cvs/${postingId}/${randomUUID()}.pdf`;
}

export function isCvStorageConfigured(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_BUCKET,
  );
}

export function createCvStorage(): CvStorage | null {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucket = process.env.R2_BUCKET;
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) return null;
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });
  return new S3CvStorage(client, bucket);
}

class S3CvStorage implements CvStorage {
  constructor(
    private readonly client: S3Client,
    private readonly bucket: string,
  ) {}

  async createUploadUrl(key: string): Promise<{ url: string; expiresIn: number }> {
    const expiresIn = 600;
    const url = await getSignedUrl(
      this.client,
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ContentType: CV_CONTENT_TYPE,
      }),
      { expiresIn },
    );
    return { url, expiresIn };
  }

  async head(key: string): Promise<CvObjectHead | null> {
    try {
      const result = await this.client.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
      );
      return {
        size: result.ContentLength ?? 0,
        contentType: result.ContentType ?? "",
        lastModified: result.LastModified ?? new Date(0),
      };
    } catch {
      return null;
    }
  }

  async getRange(
    key: string,
    start: number,
    end: number,
  ): Promise<Uint8Array> {
    const result = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Range: `bytes=${start}-${end}`,
      }),
    );
    if (!result.Body) return new Uint8Array();
    return new Uint8Array(await result.Body.transformToByteArray());
  }

  async list(prefix: string): Promise<CvObjectSummary[]> {
    const summaries: CvObjectSummary[] = [];
    let token: string | undefined;
    do {
      const result = await this.client.send(
        new ListObjectsV2Command({
          Bucket: this.bucket,
          Prefix: prefix,
          ContinuationToken: token,
        }),
      );
      for (const item of result.Contents ?? []) {
        if (item.Key) {
          summaries.push({
            key: item.Key,
            lastModified: item.LastModified ?? new Date(0),
          });
        }
      }
      token = result.IsTruncated ? result.NextContinuationToken : undefined;
    } while (token);
    return summaries;
  }

  async delete(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
    );
  }

  async createDownloadUrl(key: string, filename: string): Promise<string> {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ResponseContentDisposition: `attachment; filename="${filename}"`,
      }),
      { expiresIn: 900 },
    );
  }
}

// Verify an uploaded CV after the browser PUT: it must exist, fit
// the size limit, be stored as a PDF, and start with the %PDF-
// magic bytes. The caller deletes the object when this fails.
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
  } catch {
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
