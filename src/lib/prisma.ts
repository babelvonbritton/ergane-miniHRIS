import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/client";
import { guardQuery, TenantGuardError } from "./tenant-guard";
import { TenantPool } from "./tenant-pool";

// One client per function instance, shared by every request the warm
// instance serves. A new pool per request (plus a disconnect at the
// end of each render) paid a fresh TLS handshake to Neon on every
// navigation.
const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  ownerPrisma?: PrismaClient;
};

// The tenant guard as a Prisma Client extension: any
// company-scoped query that forgot its companyId filter is
// refused here, before it reaches the database.
function withTenantGuard(client: PrismaClient): PrismaClient {
  return client.$extends({
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const verdict = guardQuery(model, operation, args);
          if (!verdict.allowed) {
            throw new TenantGuardError(
              `${model}.${operation} ran without a company scope (${verdict.reason})`,
            );
          }
          return query(args);
        },
      },
    },
  }) as unknown as PrismaClient;
}

// The app's client: it connects as the non-owner database role
// (DATABASE_URL_APP, falling back to DATABASE_URL when unset),
// so row-level security applies to everything it does. Table
// owners bypass RLS, which is why the app must never use the
// owner connection at runtime.
export function createPrismaClient(): PrismaClient {
  if (!globalForPrisma.prisma) {
    const pool = new TenantPool({
      connectionString:
        process.env.DATABASE_URL_APP ?? process.env.DATABASE_URL,
    });
    const adapter = new PrismaPg(pool);
    globalForPrisma.prisma = withTenantGuard(
      new PrismaClient({ adapter }),
    );
  }
  return globalForPrisma.prisma;
}

// The owner connection, for the flows that must see across
// companies or bypass RLS by design: the Auth.js callbacks
// (identity is established by email, before any company is
// known), the seed and demo reset scripts, and the cron's
// enumeration of companies. Nothing else imports it: every
// other query runs on the app client above.
export function createOwnerPrismaClient(): PrismaClient {
  if (!globalForPrisma.ownerPrisma) {
    // No throw here: the pool only fails when it first connects,
    // so importing this module (build-time route collection, for
    // example) never fails on a missing variable.
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
    });
    const adapter = new PrismaPg(pool);
    globalForPrisma.ownerPrisma = new PrismaClient({ adapter });
  }
  return globalForPrisma.ownerPrisma;
}
