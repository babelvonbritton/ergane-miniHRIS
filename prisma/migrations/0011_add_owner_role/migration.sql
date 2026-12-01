-- Owner becomes the highest role, above C-Level. The value is
-- added, never renamed, so every existing user keeps their role.
-- PostgreSQL 12+ allows ADD VALUE inside a transaction; the new
-- value simply cannot be used until the transaction commits, and
-- this migration does not use it.
ALTER TYPE "Role" ADD VALUE 'OWNER';
