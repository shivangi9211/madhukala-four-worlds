# Growth Command Center — database migrations

These seven SQL files define the Growth Command Center schema and seed the
original assignment dataset. They live here (not in `supabase/migrations/`)
because this project's database is managed by Lovable Cloud: Lovable applies
them, creates the real migration files and regenerates
`src/integrations/supabase/types.ts`.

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

## Prompt to paste into Lovable

> Apply the seven SQL files in `docs/growth-command-center/sql/` to the Lovable
> Cloud database as seven separate migrations, in numeric order (0001 to 0007).
> Use each file's SQL exactly as written: do not edit, merge, rename tables or
> add anything. They were already tested together. After 0007, run this
> one-line SQL as an eighth migration, using my e-mail address:
> `insert into public.team_invites (email, role) values ('MY-EMAIL-HERE', 'admin');`
> Do not change any application code or the website.

Replace `MY-EMAIL-HERE` with the lower-case e-mail address the first admin will
sign in with.
