// Prisma error shapes, duck-typed so this module never
// imports the generated client at runtime (keeps it testable
// under vitest).
export function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error as { code?: unknown }).code === "P2002"
  );
}
