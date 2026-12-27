import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import { drizzle as drizzleLite } from "drizzle-orm/pglite";
import { migrate as migrateLite } from "drizzle-orm/pglite/migrator";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import { DB_OPTIONS, type Db } from "@/db/client";

const migrationsFolder = "drizzle";

/** In-memory Postgres has one connection, so only a real server can test simultaneous requests. */
export const realPostgres = Boolean(process.env.TEST_DATABASE_URL);

/**
 * A migrated, empty database: in memory by default, or a temporary one on the server in
 * TEST_DATABASE_URL.
 */
export async function createTestDb(): Promise<{ db: Db; close: () => Promise<void> }> {
  const server = process.env.TEST_DATABASE_URL;
  if (!server) {
    const client = new PGlite();
    const db = drizzleLite(client, DB_OPTIONS);
    await migrateLite(db, { migrationsFolder });
    return { db, close: () => client.close() };
  }
  const name = `facets_test_${randomUUID().replaceAll("-", "")}`;
  const admin = new pg.Client({ connectionString: server });
  await admin.connect();
  await admin.query(`create database ${name}`);
  const url = new URL(server);
  url.pathname = `/${name}`;
  const pool = new pg.Pool({ connectionString: url.toString(), max: 20 });
  // Dropping the database cuts any connection that is still closing.
  pool.on("error", () => {});
  const db = drizzlePg(pool, DB_OPTIONS);
  await migratePg(db, { migrationsFolder });
  return {
    db,
    close: async () => {
      await pool.end();
      await admin.query(`drop database ${name} with (force)`);
      await admin.end();
    },
  };
}

export async function emptyTables(db: Db) {
  await db.execute(sql`
    truncate outlets, feeds, stories, articles, story_redirects, outlet_follows, topic_follows,
      topic_alerts, verifications, usage, rating_disputes, newsletter_subs, newsletter_digests,
      job_leases restart identity cascade
  `);
}
