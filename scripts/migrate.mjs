// Applies supabase/migrations/*.sql to the database in POSTGRES_URL_NON_POOLING,
// once each, in filename order. Runs before `next build` on Vercel so the
// connected Supabase database is always up to date. Applied files are tracked
// in a private schema (not exposed through the Supabase API).
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

const url = process.env.POSTGRES_URL_NON_POOLING || process.env.DATABASE_URL;
if (!url) {
  console.log("[migrate] No database URL set; skipping migrations.");
  process.exit(0);
}

const conn = new URL(url);
const local = ["localhost", "127.0.0.1"].includes(conn.hostname);
conn.searchParams.delete("sslmode");
conn.searchParams.delete("supa");
const client = new pg.Client({ connectionString: conn.toString(), ssl: local ? false : { rejectUnauthorized: false } });

const dir = path.join(process.cwd(), "supabase", "migrations");
const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();

await client.connect();
try {
  await client.query("select pg_advisory_lock(4815162342)");
  await client.query(`create schema if not exists oceanx_meta;
    revoke all on schema oceanx_meta from public;
    create table if not exists oceanx_meta.migrations (name text primary key, applied_at timestamptz not null default now());`);
  const { rows } = await client.query("select name from oceanx_meta.migrations");
  const done = new Set(rows.map((r) => r.name));
  for (const file of files) {
    if (done.has(file)) continue;
    const sql = await readFile(path.join(dir, file), "utf8");
    console.log(`[migrate] applying ${file}`);
    await client.query("begin");
    try {
      await client.query(sql);
      await client.query("insert into oceanx_meta.migrations (name) values ($1)", [file]);
      await client.query("commit");
    } catch (e) {
      await client.query("rollback");
      throw new Error(`${file}: ${e.message}`);
    }
  }
  console.log(`[migrate] database up to date (${files.length} migrations).`);

  // Housekeeping: remove throwaway accounts created by deployment checks. The
  // reserved ".invalid" top-level domain can never belong to a real customer.
  const { rowCount } = await client.query("delete from auth.users where email like '%@deploycheck.invalid'");
  if (rowCount) console.log(`[migrate] removed ${rowCount} deployment-check account(s).`);
} finally {
  await client.query("select pg_advisory_unlock(4815162342)").catch(() => {});
  await client.end();
}
