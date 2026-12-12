import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { config } from "dotenv";

/**
 * Test environment bootstrap.
 *
 * Loads the local test environment (never committed) and then the regular
 * `.env`. The suite refuses to run unless `DATABASE_URL` points at a database
 * whose name contains "test" so that a misconfigured environment cannot touch
 * development or production data.
 */

const apiRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

config({ path: resolve(apiRoot, ".env.test.local") });
config({ path: resolve(apiRoot, ".env.test") });
config({ path: resolve(apiRoot, ".env") });

process.env.NODE_ENV = "test";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error(
    "DATABASE_URL is not set. Start the test database with `pnpm test:db:up`, " +
      "copy `.env.test.example` to `.env.test.local` and adjust it if needed.",
  );
}

let databaseName: string;

try {
  databaseName = new URL(databaseUrl).pathname.replace(/^\//, "");
} catch {
  throw new Error("DATABASE_URL is not a valid connection string.");
}

if (!/test/i.test(databaseName)) {
  throw new Error(
    `Refusing to run tests against database "${databaseName}": the database ` +
      'name must contain "test" to avoid clobbering real data.',
  );
}

if (!process.env.JWT_SECRET) {
  throw new Error(
    "JWT_SECRET is not set. Add it to `.env.test.local` (see `.env.test.example`).",
  );
}
