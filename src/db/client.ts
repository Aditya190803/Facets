import { attachDatabasePool } from "@vercel/functions";
import type { SQL } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import * as schema from "./schema";

/** Any Postgres driver or an open transaction, so tests can pass an in-memory database. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

export const DB_OPTIONS = { schema, casing: "snake_case" } as const;

function connect(url: string): NodePgDatabase<typeof schema> & { $client: Pool } {
  const pool = new Pool({
    // `pg` already checks certificates for "require"; naming the mode silences its warning.
    connectionString: url.replace("sslmode=require", "sslmode=verify-full"),
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 15_000,
  });
  // Neon closes idle connections when it sleeps. The pool replaces them on the next query.
  pool.on("error", (e) => console.warn("idle database connection closed:", e.message));
  attachDatabasePool(pool);
  return drizzle(pool, DB_OPTIONS);
}

// Kept on globalThis so hot reloads in development do not open a new pool each time.
const store = globalThis as typeof globalThis & { facetsDb?: ReturnType<typeof connect> };

/** Connects on first use, so a build does not need a database. */
export function getDb() {
  if (!store.facetsDb) {
    const url = process.env.DATABASE_URL?.trim();
    if (!url) throw new Error("DATABASE_URL is not set. See docs/LOCAL_DEV.md.");
    store.facetsDb = connect(url);
  }
  return store.facetsDb;
}

/** Runs hand-written SQL. Column names come back exactly as the query names them. */
export async function rawRows<T>(db: Db, query: SQL): Promise<T[]> {
  return ((await db.execute(query)) as { rows: T[] }).rows;
}
