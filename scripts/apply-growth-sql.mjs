// Applies docs/growth-command-center/sql/*.sql to the Supabase database in
// SUPABASE_DB_URL, in numeric order, each in its own transaction, recording
// what ran in public.growth_schema_migrations so nothing is applied twice.
// Then ensures the ADMIN_EMAIL invite exists and prints verification totals.
// Secrets are read from .env.local and never printed.
//
//   node scripts/apply-growth-sql.mjs            apply pending files
//   node scripts/apply-growth-sql.mjs --status   only show what is applied
import fs from "node:fs";
import path from "node:path";
import postgres from "postgres";

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && m[2] && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
loadEnv(".env.local");

const url = process.env.SUPABASE_DB_URL;
if (!url) throw new Error("SUPABASE_DB_URL is empty in .env.local");
if (url.includes("[YOUR-PASSWORD]")) throw new Error("Replace [YOUR-PASSWORD] in SUPABASE_DB_URL");

const dir = "docs/growth-command-center/sql";
const files = fs
  .readdirSync(dir)
  .filter((f) => /^\d{4}_.+\.sql$/.test(f))
  .sort();
const sql = postgres(url, { ssl: "require", max: 1, onnotice: () => {} });

try {
  await sql`create table if not exists public.growth_schema_migrations (
    file text primary key, applied_at timestamptz not null default now())`;
  await sql`alter table public.growth_schema_migrations enable row level security`;
  await sql`revoke all on public.growth_schema_migrations from anon, authenticated`;
  const done = new Set(
    (await sql`select file from public.growth_schema_migrations`).map((r) => r.file),
  );

  if (!process.argv.includes("--status")) {
    for (const f of files) {
      if (done.has(f)) {
        console.log("already applied  " + f);
        continue;
      }
      const body = fs.readFileSync(path.join(dir, f), "utf8");
      await sql.begin(async (tx) => {
        await tx.unsafe(body);
        await tx`insert into public.growth_schema_migrations (file) values (${f})`;
      });
      console.log("applied          " + f);
    }
    const admin = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
    if (admin) {
      await sql`insert into public.team_invites (email, role, invited_by) values (${admin}, 'admin', null)
                on conflict (email) do nothing`;
      console.log("admin invite     present");
    } else {
      console.log("admin invite     skipped (ADMIN_EMAIL empty)");
    }
  }

  const applied = (await sql`select file from public.growth_schema_migrations order by file`).map(
    (r) => r.file,
  );
  console.log(`\n${applied.length}/${files.length} migration files applied`);
  if (applied.includes("0007_growth_seed_campusfest_dataset.sql")) {
    const [t] = await sql`
      select
        (select sum(value) from public.outcome_counts where campaign_id is null and metric = 'identified_people')    as identified,
        (select sum(value) from public.outcome_counts where campaign_id is null and metric = 'unique_registrations') as registrations,
        (select sum(value) from public.outcome_counts where campaign_id is null and metric = 'verified_attendees')   as attendees,
        (select sum(amount) from public.expenses) as spend,
        (select count(*) from public.campaigns) as campaigns`;
    console.log(
      "totals",
      JSON.stringify(t),
      "(expected 3625 / 2800 / 2050 / 274000 for the original dataset)",
    );
  }
} finally {
  await sql.end();
}
