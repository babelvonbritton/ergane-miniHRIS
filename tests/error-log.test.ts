// The server-side error log: the logger writes a row and a
// console line, never throws, and dedupes boundary reports by
// digest; the retention purge mirrors the audit-log one.
import { describe, expect, it, vi } from "vitest";
import { logError, newErrorCode } from "../src/lib/error-log";
import { purgeErrorLogs } from "../src/lib/error-purge";
import type {
  ErrorLogEntry,
  ErrorLogReader,
  ErrorLogWriter,
  NewErrorLogEntry,
} from "../src/lib/repositories";
import { withTenantContext } from "../src/lib/tenant-context";

function makeWriter() {
  const stored: ErrorLogEntry[] = [];
  let counter = 0;
  const writer: (ErrorLogWriter &
    Pick<ErrorLogReader, "findRecentByDigest">) & {
    stored: ErrorLogEntry[];
  } = {
    stored,
    write: async (entry: NewErrorLogEntry) => {
      counter += 1;
      const row: ErrorLogEntry = {
        ...entry,
        id: `e${counter}`,
        createdAt: new Date(),
      };
      stored.push(row);
      return row;
    },
    findRecentByDigest: async (
      companyId: string,
      digest: string,
      since: Date,
    ) => {
      const rows = stored
        .filter(
          (row) =>
            row.companyId === companyId &&
            row.digest === digest &&
            row.createdAt >= since,
        )
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            b.id.localeCompare(a.id),
        );
      return rows[0] ?? null;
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
  };
  return writer;
}

describe("newErrorCode", () => {
  it("is ERR- plus eight hex characters", () => {
    expect(newErrorCode()).toMatch(/^ERR-[0-9A-F]{8}$/);
    const codes = new Set(Array.from({ length: 100 }, () => newErrorCode()));
    expect(codes.size).toBe(100);
  });
});

describe("logError", () => {
  it("writes a row and a console line, and returns the code", async () => {
    const writer = makeWriter();
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const code = await withTenantContext(
        { userId: "u1", companyId: "c1" },
        () =>
          logError(writer, {
            context: "dashboard.counts",
            error: new Error("boom"),
          }),
      );
      expect(code).toMatch(/^ERR-[0-9A-F]{8}$/);
      expect(writer.stored).toHaveLength(1);
      expect(writer.stored[0]).toMatchObject({
        companyId: "c1",
        actorId: "u1",
        code,
        message: "boom",
        context: "dashboard.counts",
        digest: null,
      });
      expect(writer.stored[0].stack).toContain("Error: boom");
      expect(spy).toHaveBeenCalled();
      const line = JSON.parse(String(spy.mock.calls[0][1]));
      expect(line).toMatchObject({ code, stored: true });
    } finally {
      spy.mockRestore();
    }
  });

  it("logs to the console only with no writer, and returns null", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const code = await withTenantContext(
        { userId: "u1", companyId: "c1" },
        () => logError(null, { context: "careers.list", error: "oops" }),
      );
      expect(code).toBeNull();
      const line = JSON.parse(String(spy.mock.calls[0][1]));
      expect(line).toMatchObject({
        context: "careers.list",
        message: "oops",
        stored: false,
      });
    } finally {
      spy.mockRestore();
    }
  });

  it("logs to the console only with no company context", async () => {
    const writer = makeWriter();
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const code = await logError(writer, {
        context: "careers.list",
        error: new Error("boom"),
      });
      expect(code).toBeNull();
      expect(writer.stored).toHaveLength(0);
      const line = JSON.parse(String(spy.mock.calls[0][1]));
      expect(line.stored).toBe(false);
    } finally {
      spy.mockRestore();
    }
  });

  it("never throws when the write fails", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const failing: ErrorLogWriter &
        Pick<ErrorLogReader, "findRecentByDigest"> = {
        write: async () => {
          throw new Error("db down");
        },
        findRecentByDigest: async () => null,
        purgeBeyondLimit: async () => 0,
      };
      const code = await withTenantContext(
        { userId: "u1", companyId: "c1" },
        () => logError(failing, { context: "dashboard.counts", error: "x" }),
      );
      expect(code).toBeNull();
      const line = JSON.parse(String(spy.mock.calls[0][1]));
      expect(line).toMatchObject({ stored: false, writeError: "db down" });
    } finally {
      spy.mockRestore();
    }
  });

  it("dedupes a repeat boundary report of the same digest", async () => {
    const writer = makeWriter();
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const report = () =>
        withTenantContext({ userId: "u1", companyId: "c1" }, () =>
          logError(writer, {
            context: "error-boundary",
            error: new Error("render failed"),
            digest: "abc123",
          }),
        );
      const first = await report();
      const second = await report();
      expect(second).toBe(first);
      expect(writer.stored).toHaveLength(1);
      const line = JSON.parse(String(spy.mock.calls[1][1]));
      expect(line).toMatchObject({ code: first, deduped: true });
    } finally {
      spy.mockRestore();
    }
  });

  it("stores a null actor for an empty user id", async () => {
    const writer = makeWriter();
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await withTenantContext({ userId: "", companyId: "c1" }, () =>
        logError(writer, { context: "recruitment.apply", error: "x" }),
      );
      expect(writer.stored[0].actorId).toBeNull();
    } finally {
      spy.mockRestore();
    }
  });
});

describe("purgeErrorLogs", () => {
  it("keeps only the newest entries per company", async () => {
    const writer = makeWriter();
    const deps = {
      companies: { listIds: async () => ["c1", "c2"] },
      errors: writer,
    };
    for (let i = 0; i < 7; i++) {
      await writer.write({
        companyId: "c1",
        actorId: "u1",
        code: `ERR-0000000${i}`,
        message: `c1.error.${i}`,
        stack: null,
        context: "dashboard.counts",
        digest: null,
      });
      writer.stored[writer.stored.length - 1].createdAt = new Date(
        Date.now() + i * 1000,
      );
    }
    for (let i = 0; i < 2; i++) {
      await writer.write({
        companyId: "c2",
        actorId: "u1",
        code: `ERR-1000000${i}`,
        message: `c2.error.${i}`,
        stack: null,
        context: "dashboard.counts",
        digest: null,
      });
    }
    const summary = await purgeErrorLogs(deps, 3);
    expect(summary).toEqual({ companiesChecked: 2, entriesDeleted: 4 });
    const remainingC1 = writer.stored
      .filter((row) => row.companyId === "c1")
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((row) => row.message);
    expect(remainingC1).toEqual(["c1.error.6", "c1.error.5", "c1.error.4"]);
  });
});
