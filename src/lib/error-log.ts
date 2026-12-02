// Server-side error logging: one ErrorLog row (when a writer
// and a company context are available) and always a console.error
// line, so Vercel Logs carries it too. Best-effort and never
// throws: if the write fails, the request must continue.
import { randomBytes } from "node:crypto";
import { getTenantContext } from "./tenant-context";
import type {
  ErrorLogReader,
  ErrorLogWriter,
} from "./repositories";

// The reference id shown to the user: ERR- plus 8 random hex
// characters. Random, not derived from the row id: cuid() ids
// start with a timestamp prefix, so ids created in the same
// millisecond share their first characters, and deriving the
// code from the id would need a second write to learn it first.
export function newErrorCode(): string {
  return `ERR-${randomBytes(4).toString("hex").toUpperCase()}`;
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message || error.name;
  if (typeof error === "string") return error;
  return "Unknown error";
}

function errorStack(error: unknown): string | null {
  return error instanceof Error ? (error.stack ?? null) : null;
}

// How long a boundary report of the same error digest counts as
// the same incident: reporting it again inside the window
// returns the code already stored instead of a new row.
export const ERROR_DEDUPE_WINDOW_MS = 10 * 60 * 1000;

export async function logError(
  writer: (ErrorLogWriter & Pick<ErrorLogReader, "findRecentByDigest">) | null,
  input: {
    context: string;
    error: unknown;
    // The Next.js error digest, when one exists: the boundary
    // passes it so a repeat report of the same error dedupes.
    digest?: string | null;
    actorId?: string | null;
  },
): Promise<string | null> {
  const context = getTenantContext();
  const code = newErrorCode();
  const message = errorMessage(input.error);
  const digest = input.digest ?? null;
  let stored = false;
  let writeError: string | null = null;
  if (writer && context?.companyId) {
    try {
      if (digest) {
        const recent = await writer.findRecentByDigest(
          context.companyId,
          digest,
          new Date(Date.now() - ERROR_DEDUPE_WINDOW_MS),
        );
        if (recent) {
          console.error(
            "[ergane-error]",
            JSON.stringify({
              code: recent.code,
              context: input.context,
              message,
              digest,
              stored: true,
              deduped: true,
            }),
          );
          return recent.code;
        }
      }
      await writer.write({
        companyId: context.companyId,
        actorId: input.actorId ?? (context.userId || null),
        code,
        message,
        stack: errorStack(input.error),
        context: input.context,
        digest,
      });
      stored = true;
    } catch (error) {
      writeError = errorMessage(error);
    }
  }
  console.error(
    "[ergane-error]",
    JSON.stringify({
      code,
      context: input.context,
      message,
      digest,
      stored,
      ...(writeError ? { writeError } : {}),
    }),
  );
  return stored ? code : null;
}
