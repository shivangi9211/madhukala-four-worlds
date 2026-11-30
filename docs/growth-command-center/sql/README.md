# Growth Command Center — database migrations

These seven SQL files define the Growth Command Center schema and seed the
original assignment dataset. They live here (not in `supabase/migrations/`)
and are applied to the project's own Supabase database by
`scripts/apply-growth-sql.mjs`.

| File | Purpose |
| --- | --- |
| 0001_growth_auth_roles.sql | Roles (admin, marketing, finance, viewer), profiles, role helpers |
| 0002_growth_site_events.sql | Privacy-safe website events and web aggregates |
| 0003_growth_campaigns_tasks_budget.sql | Campaigns, metrics, outcomes, targets, tasks, budget, expenses, RLS |
| 0004_growth_dataset_alignment.sql | Dataset channels and funnel stages, versioned targets, campaign-tagged expenses, team invites, tracking RPC |
| 0005_growth_dashboard_functions.sql | KPI, campaign roll-up, daily funnel, target progress, transactional CSV import |
| 0006_growth_ai_analyses.sql | Audit log of AI analyst answers and the data snapshot each used |
| 0007_growth_seed_campusfest_dataset.sql | CampusFest 2025 **synthetic** dataset, aggregated from `Attendee Dataset.xlsx` |

Apply them in numeric order, each unchanged. Expected totals after 0007:
3,625 identified external people, 2,800 unique registrations, 2,050 verified
attendees, INR 2,74,000 net spend (all reproduced from the workbook).

All seven were tested together on PostgreSQL 16 (PGlite) with a stubbed
Supabase `auth` schema: 24 checks covering totals, attribution reconciliation,
role permissions, invite-only sign-up, CSV duplicate rejection, anonymous
tracking and live data updates.

## How to apply

1. Create a Supabase project and fill `.env.local` (git-ignored) with
   `SUPABASE_DB_URL` (Session pooler connection string) and `ADMIN_EMAIL`.
2. Run `node scripts/apply-growth-sql.mjs`.

The script applies each pending file in its own transaction, records it in
`public.growth_schema_migrations` (so no file ever runs twice), adds the
`ADMIN_EMAIL` admin invite and prints the totals above. Use `--status` to see
what is applied without changing anything. It never prints secrets.
