import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type * as schema from "./schema";

/** Any Drizzle Postgres database built with our schema (node-postgres in the app, PGlite in tests). */
export type AnyDb = PgDatabase<PgQueryResultHKT, typeof schema>;
