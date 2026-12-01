-- Rename Role values to the product language: PLATFORM_ADMIN is
-- C-Level, COMPANY_ADMIN is Director. The values are renamed in
-- place, so existing user rows keep their role.
ALTER TYPE "Role" RENAME VALUE 'PLATFORM_ADMIN' TO 'C_LEVEL';
ALTER TYPE "Role" RENAME VALUE 'COMPANY_ADMIN' TO 'DIRECTOR';
