// Apply supabase/migrations/*.sql in order. Usage: node --env-file=.env.supabase.local tools/db-migrate.mjs
import { readdirSync, readFileSync } from "node:fs";
import postgres from "postgres";
const url = process.env.POSTGRES_URL_NON_POOLING ?? process.env.POSTGRES_URL;
if (!url) { console.error("POSTGRES_URL_NON_POOLING not set"); process.exit(1); }
const sql = postgres(url, { prepare: false, max: 1, ssl: "require" });
const dir = new URL("../supabase/migrations/", import.meta.url);
for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) {
  await sql.unsafe(readFileSync(new URL(f, dir), "utf8"));
  console.log("applied", f);
}
const tables = await sql`select table_name, (select relrowsecurity from pg_class where relname = table_name) as rls from information_schema.tables where table_schema = 'public' and table_name like 'bt_%' order by 1`;
console.table(tables);
await sql.end();
