// A failed checkout must fail fast, never hang: pg-pool calls
// connect with a callback from pool.query and ignores the
// returned promise, so a checkout that throws instead of calling
// the callback leaves the query waiting forever (and the failure
// surfaces as an unhandled rejection). The pool points at a dead
// port, so every checkout refuses at once.
import { test, expect } from "vitest";
import { TenantPool } from "../src/lib/tenant-pool";

function deadPool(): TenantPool {
  return new TenantPool({
    connectionString: "postgresql://user:pass@127.0.0.1:1/db",
    connectionTimeoutMillis: 2000,
  });
}

// Fails the test if the promise has not settled in time, instead
// of hanging the suite the way a real request would hang.
async function mustSettle<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("query hung instead of failing")),
          10000,
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

test("pool.query rejects instead of hanging when checkout fails", async () => {
  const pool = deadPool();
  try {
    await expect(mustSettle(pool.query("SELECT 1"))).rejects.toThrow();
  } finally {
    await pool.end();
  }
});

test("pool.connect rejects instead of hanging when checkout fails", async () => {
  const pool = deadPool();
  try {
    await expect(mustSettle(pool.connect())).rejects.toThrow();
  } finally {
    await pool.end();
  }
});

test("pool.connect with a callback reports the failure through it", async () => {
  const pool = deadPool();
  try {
    const error = await mustSettle(
      new Promise<Error | null>((resolve) => {
        pool.connect((err) => resolve(err));
      }),
    );
    expect(error).toBeInstanceOf(Error);
  } finally {
    await pool.end();
  }
});
