// The tenant guard: a Prisma Client extension that refuses
// any company-scoped query that does not carry its company in
// the arguments. Row-level security is the enforcement at the
// database; this is the tripwire at the app, so a forgotten
// filter fails loudly instead of silently returning another
// company's rows. It is pure and unit-tested; the extension
// wiring lives in prisma.ts.
export class TenantGuardError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TenantGuardError";
  }
}

export type GuardVerdict =
  | { allowed: true }
  | { allowed: false; reason: string };

const READ_OPERATIONS = new Set([
  "findUnique",
  "findUniqueOrThrow",
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "count",
  "aggregate",
  "groupBy",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

// A companyId anywhere in the arguments, with a real value:
// filters, nested unique keys (userId_companyId), and relation
// filters (memberships: { some: { companyId } }) all count.
function hasCompanyScope(value: unknown, depth = 0): boolean {
  if (depth > 6) return false;
  if (!isRecord(value) && !Array.isArray(value)) return false;
  if (Array.isArray(value)) {
    return value.some((item) => hasCompanyScope(item, depth + 1));
  }
  for (const [key, entry] of Object.entries(value)) {
    if (
      key === "companyId" &&
      typeof entry === "string" &&
      entry.length > 0
    ) {
      return true;
    }
    if (hasCompanyScope(entry, depth + 1)) return true;
  }
  return false;
}

function hasUserId(value: unknown): boolean {
  if (!isRecord(value)) return false;
  const where = value.where;
  if (!isRecord(where)) return false;
  return typeof where.userId === "string" && where.userId.length > 0;
}

function hasId(value: unknown): boolean {
  if (!isRecord(value)) return false;
  const where = value.where;
  if (!isRecord(where)) return false;
  return typeof where.id === "string" && where.id.length > 0;
}

function hasStatus(value: unknown, status: string): boolean {
  if (!isRecord(value)) return false;
  const where = value.where;
  if (!isRecord(where)) return false;
  return where.status === status;
}

function createHasCompany(value: unknown): boolean {
  if (!isRecord(value)) return false;
  const data = value.data;
  if (Array.isArray(data)) {
    return data.every(
      (item) =>
        isRecord(item) &&
        typeof item.companyId === "string" &&
        item.companyId.length > 0,
    );
  }
  return (
    isRecord(data) &&
    typeof data.companyId === "string" &&
    data.companyId.length > 0
  );
}

function upsertHasCompany(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (hasCompanyScope(value.where)) return true;
  if (hasId(value)) return true;
  const create = (value as Record<string, unknown>).create;
  return (
    isRecord(create) &&
    typeof create.companyId === "string" &&
    create.companyId.length > 0
  );
}

export function guardQuery(
  model: string,
  operation: string,
  args: unknown,
): GuardVerdict {
  // Company rows are addressed by id, never by a companyId
  // column; a create is the company itself.
  if (model === "Company") {
    if (operation === "create") return { allowed: true };
    if (hasId(args)) return { allowed: true };
    return {
      allowed: false,
      reason: "Company reads and writes need where.id",
    };
  }
  // Memberships are looked up by user (the switcher, the
  // company resolution) or by company.
  if (model === "CompanyMembership") {
    if (operation === "create") {
      if (createHasCompany(args)) return { allowed: true };
      return {
        allowed: false,
        reason: "CompanyMembership create needs data.companyId",
      };
    }
    if (hasUserId(args) || hasCompanyScope(args)) return { allowed: true };
    return {
      allowed: false,
      reason: "CompanyMembership queries need userId or companyId",
    };
  }
  // Users carry no companyId: a read is by id, or through a
  // membership filter. The app never creates users (first
  // sign-in runs on the owner connection).
  if (model === "User") {
    if (operation === "create" || operation === "createMany") {
      return {
        allowed: false,
        reason: "User create runs on the owner connection, never here",
      };
    }
    if (READ_OPERATIONS.has(operation)) {
      if (hasId(args) || hasCompanyScope(args)) return { allowed: true };
      return {
        allowed: false,
        reason: "User reads need where.id or a membership filter",
      };
    }
    if (hasId(args) || hasCompanyScope(args)) return { allowed: true };
    return {
      allowed: false,
      reason: "User writes need where.id or a membership filter",
    };
  }
  // Published postings are public by design: the careers pages
  // read them with no company context.
  if (model === "JobPosting" && READ_OPERATIONS.has(operation)) {
    if (hasCompanyScope(args) || hasStatus(args, "PUBLISHED")) {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: "JobPosting reads need companyId or status PUBLISHED",
    };
  }
  if (operation === "create" || operation === "createMany") {
    if (createHasCompany(args)) return { allowed: true };
    return {
      allowed: false,
      reason: `${model} create needs data.companyId`,
    };
  }
  if (operation === "upsert") {
    if (upsertHasCompany(args)) return { allowed: true };
    return {
      allowed: false,
      reason: `${model} upsert needs companyId in where or create data`,
    };
  }
  if (READ_OPERATIONS.has(operation)) {
    if (hasCompanyScope(args)) return { allowed: true };
    return {
      allowed: false,
      reason: `${model} reads need companyId in where`,
    };
  }
  // Updates and deletes by id follow a company-scoped read in
  // every repository, and row-level security refuses the write
  // when the row belongs to another company; the guard accepts
  // the id form so those verified writes pass.
  if (hasCompanyScope(args) || hasId(args)) return { allowed: true };
  return {
    allowed: false,
    reason: `${model} ${operation} needs companyId in where or where.id`,
  };
}
