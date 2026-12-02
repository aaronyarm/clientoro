import "server-only";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export type Db = NodePgDatabase<typeof schema>;

const globalForDb = globalThis as unknown as { clientoroDb?: Db };

/**
 * Lazily creates one pool per process. Nothing connects at import time, so
 * `next build` works without a database.
 */
export function getDb(): Db {
  if (!globalForDb.clientoroDb) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is not set");
    }
    const pool = new Pool({ connectionString, max: 10 });
    globalForDb.clientoroDb = drizzle(pool, { schema });
  }
  return globalForDb.clientoroDb;
}
