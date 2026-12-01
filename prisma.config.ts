import "dotenv/config";
import { defineConfig } from "prisma/config";

// dotenv above loads .env into process.env, so migrate works from a
// .env file. (Prisma's own env() does not read .env files, and the
// config loader disables dotenv, so a plain process.env read was
// empty whenever the URL lived only in .env.)
// When the URL is missing entirely, fail fast with a plain message
// for commands that need a live database, but stay quiet for
// generate/validate, which do not need one.
const needsDatabase = ["migrate", "db"].some((command) =>
  process.argv.includes(command),
);
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl && needsDatabase) {
  throw new Error(
    'DATABASE_URL is not set. Create a .env file in the project root with DATABASE_URL="..." (Neon pooled connection string) or set it in your terminal.',
  );
}

export default defineConfig({
  datasource: {
    url: databaseUrl,
  },
});
