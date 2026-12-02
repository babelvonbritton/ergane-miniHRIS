// The tenant pool: a pg Pool that sets the two session settings
// the row-level-security policies read on every checkout, from
// the request's tenant context, so a connection never serves a
// query under another request's company. A checkout with no
// request context sets both empty: RLS then sees zero rows.
// The last setting is remembered per physical connection and
// skipped when unchanged, so a warm connection serving the same
// company pays no extra round trip. The mark lives on the
// connection object itself, so a fresh connection always sets
// its context, and nothing else in the app writes these
// settings. Session settings do not survive PgBouncer's
// transaction pooling, so DATABASE_URL_APP must be a direct
// Neon connection string, not the -pooler endpoint.
import { Pool, type PoolClient } from "pg";
import { getTenantContext } from "./tenant-context";

const TENANT_MARK = Symbol("erganeTenantContext");

type TenantMark = { companyId: string; userId: string };

async function applyTenantContext(client: PoolClient): Promise<void> {
  const context = getTenantContext();
  const companyId = context?.companyId ?? "";
  const userId = context?.userId ?? "";
  const marked = (
    client as unknown as Record<symbol, TenantMark | undefined>
  )[TENANT_MARK];
  if (marked && marked.companyId === companyId && marked.userId === userId)
    return;
  await client.query(
    "SELECT set_config('app.current_company_id', $1, false), set_config('app.current_user_id', $2, false)",
    [companyId, userId],
  );
  (client as unknown as Record<symbol, TenantMark | undefined>)[
    TENANT_MARK
  ] = { companyId, userId };
}

type ConnectCallback = (
  err: Error | null,
  client: PoolClient,
  release: (releaseErr?: unknown) => void,
) => void;

function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}

// Every checkout — a plain query via pool.query as well as a
// transaction via pool.connect — sets the tenant context first,
// so no query reaches Postgres without it. pg-pool calls
// connect with a callback from pool.query and ignores the
// returned promise, so a failed checkout must reach the caller
// through that callback: throwing there would leave the query
// hanging and surface the failure as an unhandled rejection.
export class TenantPool extends Pool {
  override async connect(): Promise<PoolClient>;
  override connect(callback: ConnectCallback): void;
  override async connect(
    callback?: ConnectCallback,
  ): Promise<PoolClient | void> {
    let client: PoolClient;
    try {
      client = await super.connect();
    } catch (error) {
      if (callback) {
        callback(toError(error), undefined as unknown as PoolClient, () => {});
        return;
      }
      throw error;
    }
    try {
      await applyTenantContext(client);
    } catch (error) {
      client.release(toError(error));
      if (callback) {
        callback(toError(error), undefined as unknown as PoolClient, () => {});
        return;
      }
      throw error;
    }
    if (callback) {
      callback(null, client, (releaseErr?: unknown) =>
        client.release(
          releaseErr instanceof Error ? releaseErr : undefined,
        ),
      );
      return;
    }
    return client;
  }
}
