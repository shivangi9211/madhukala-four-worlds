-- =====================================================================
-- Growth Command Center — Migration 0003 (Phase 2)
-- Campaigns, campaign metrics (manual/CSV), outcome counts, targets,
-- tasks, budget lines, expenses.
--
-- Metric definitions (kept deliberately separate):
--   website visits        -> site_events page_view (migration 0002)
--   campaign reach        -> campaign_metrics.reach, as reported by the platform
--                            per day; summing days is NOT unique people
--   platform conversions  -> campaign_metrics.platform_conversions, as the ad
--                            platform reports them; NOT unique registrations
--   unique registrations  -> outcome_counts, de-duplicated count from the
--                            registration system, entered by the team
--   verified attendees    -> outcome_counts, checked-in / verified at the gate
--
-- outcome_counts rows with campaign_id NULL are the authoritative festival
-- totals; rows with a campaign_id are an attribution breakdown and are
-- never added to the totals.
-- =====================================================================

create type public.campaign_status as enum ('draft', 'active', 'paused', 'completed');
create type public.data_source     as enum ('manual', 'csv');
create type public.outcome_metric  as enum ('unique_registrations', 'verified_attendees');
create type public.target_metric   as enum ('website_visits', 'campaign_reach', 'campaign_clicks',
                                            'unique_registrations', 'verified_attendees', 'spend');
create type public.task_status     as enum ('todo', 'in_progress', 'blocked', 'done');
create type public.task_priority   as enum ('low', 'medium', 'high');

-- ---------------------------------------------------------------------
-- Campaigns. `code` is the utm_campaign value used in campaign links and
-- the key used to match CSV rows.
-- ---------------------------------------------------------------------
create table public.campaigns (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 120),
  code        text not null unique check (code ~ '^[a-z0-9][a-z0-9_-]{1,59}$'),
  channel     text not null check (channel in ('instagram', 'facebook', 'google_ads', 'youtube',
                                               'email', 'whatsapp', 'influencer', 'offline', 'other')),
  status      public.campaign_status not null default 'draft',
  objective   text check (objective is null or char_length(objective) <= 500),
  start_date  date,
  end_date    date,
  owner_id    uuid references auth.users (id) on delete set null,
  created_by  uuid references auth.users (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (start_date is null or end_date is null or end_date >= start_date)
);

create table public.import_batches (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('campaign_metrics')),
  file_name   text check (file_name is null or char_length(file_name) <= 200),
  row_count   integer not null default 0 check (row_count >= 0),
  imported_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now()
);

-- NULL = "not reported", which is different from 0.
create table public.campaign_metrics (
  id                   uuid primary key default gen_random_uuid(),
  campaign_id          uuid not null references public.campaigns (id) on delete cascade,
  metric_date          date not null,
  impressions          integer check (impressions is null or impressions >= 0),
  reach                integer check (reach is null or reach >= 0),
  clicks               integer check (clicks is null or clicks >= 0),
  platform_conversions integer check (platform_conversions is null or platform_conversions >= 0),
  spend                numeric(12, 2) check (spend is null or spend >= 0),
  source               public.data_source not null default 'manual',
  import_batch_id      uuid references public.import_batches (id) on delete set null,
  notes                text check (notes is null or char_length(notes) <= 500),
  created_by           uuid references auth.users (id) on delete set null default auth.uid(),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (campaign_id, metric_date)
);
create index campaign_metrics_date_idx on public.campaign_metrics (metric_date);

create table public.outcome_counts (
  id          uuid primary key default gen_random_uuid(),
  metric      public.outcome_metric not null,
  count_date  date not null,
  value       integer not null check (value >= 0),
  campaign_id uuid references public.campaigns (id) on delete cascade,
  source_note text not null check (char_length(source_note) between 1 and 200),
  created_by  uuid references auth.users (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique nulls not distinct (metric, count_date, campaign_id)
);

create table public.targets (
  id           uuid primary key default gen_random_uuid(),
  metric       public.target_metric not null,
  campaign_id  uuid references public.campaigns (id) on delete cascade,
  period_start date not null,
  period_end   date not null,
  target_value numeric(14, 2) not null check (target_value >= 0),
  notes        text check (notes is null or char_length(notes) <= 500),
  created_by   uuid references auth.users (id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (period_end >= period_start)
);

create table public.tasks (
  id           uuid primary key default gen_random_uuid(),
  title        text not null check (char_length(title) between 1 and 200),
  description  text check (description is null or char_length(description) <= 2000),
  status       public.task_status not null default 'todo',
  priority     public.task_priority not null default 'medium',
  due_date     date,
  assignee_id  uuid references auth.users (id) on delete set null,
  campaign_id  uuid references public.campaigns (id) on delete set null,
  completed_at timestamptz,
  created_by   uuid references auth.users (id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index tasks_status_idx on public.tasks (status);

create table public.budget_lines (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (char_length(name) between 1 and 120),
  category       text not null check (category in ('marketing', 'production', 'venue', 'artists',
                                                   'operations', 'other')),
  campaign_id    uuid references public.campaigns (id) on delete set null,
  planned_amount numeric(12, 2) not null check (planned_amount >= 0),
  currency       text not null default 'INR' check (currency = 'INR'),
  notes          text check (notes is null or char_length(notes) <= 500),
  created_by     uuid references auth.users (id) on delete set null default auth.uid(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- Budget "actuals" come from expenses only. campaign_metrics.spend is the
-- platform-reported ad spend used for CPC/CPM, and is never added to actuals.
create table public.expenses (
  id             uuid primary key default gen_random_uuid(),
  budget_line_id uuid not null references public.budget_lines (id) on delete restrict,
  amount         numeric(12, 2) not null check (amount > 0),
  spent_on       date not null,
  vendor         text check (vendor is null or char_length(vendor) <= 120),
  description    text check (description is null or char_length(description) <= 500),
  created_by     uuid references auth.users (id) on delete set null default auth.uid(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index expenses_spent_on_idx on public.expenses (spent_on);

-- Keep tasks.completed_at in sync with status.
create or replace function public.sync_task_completed_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.status = 'done' and (tg_op = 'INSERT' or old.status is distinct from 'done') then
    new.completed_at = now();
  elsif new.status <> 'done' then
    new.completed_at = null;
  end if;
  return new;
end;
$$;

create trigger tasks_sync_completed_at
  before insert or update of status on public.tasks
  for each row execute function public.sync_task_completed_at();

-- updated_at triggers
create trigger campaigns_set_updated_at        before update on public.campaigns        for each row execute function public.set_updated_at();
create trigger campaign_metrics_set_updated_at before update on public.campaign_metrics for each row execute function public.set_updated_at();
create trigger outcome_counts_set_updated_at   before update on public.outcome_counts   for each row execute function public.set_updated_at();
create trigger targets_set_updated_at          before update on public.targets          for each row execute function public.set_updated_at();
create trigger tasks_set_updated_at            before update on public.tasks            for each row execute function public.set_updated_at();
create trigger budget_lines_set_updated_at     before update on public.budget_lines     for each row execute function public.set_updated_at();
create trigger expenses_set_updated_at         before update on public.expenses         for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Row-level security
--   read:  every team member (any role)
--   write: campaigns / metrics / imports / outcomes -> admin, marketing
--          targets                                  -> admin
--          tasks (create/update)                    -> admin, marketing, finance
--          tasks (delete), campaigns (delete)       -> admin
--          budget lines / expenses                  -> admin, finance
-- ---------------------------------------------------------------------
alter table public.campaigns        enable row level security;
alter table public.import_batches   enable row level security;
alter table public.campaign_metrics enable row level security;
alter table public.outcome_counts   enable row level security;
alter table public.targets          enable row level security;
alter table public.tasks            enable row level security;
alter table public.budget_lines     enable row level security;
alter table public.expenses         enable row level security;

revoke all on public.campaigns, public.import_batches, public.campaign_metrics, public.outcome_counts,
              public.targets, public.tasks, public.budget_lines, public.expenses from anon;

-- Campaigns
create policy "Team reads campaigns" on public.campaigns for select to authenticated
  using (public.is_team_member((select auth.uid())));
create policy "Marketing creates campaigns" on public.campaigns for insert to authenticated
  with check (public.has_any_role((select auth.uid()), array['admin', 'marketing']::public.app_role[]));
create policy "Marketing updates campaigns" on public.campaigns for update to authenticated
  using (public.has_any_role((select auth.uid()), array['admin', 'marketing']::public.app_role[]))
  with check (public.has_any_role((select auth.uid()), array['admin', 'marketing']::public.app_role[]));
create policy "Admins delete campaigns" on public.campaigns for delete to authenticated
  using (public.has_role((select auth.uid()), 'admin'));

-- Import batches
create policy "Team reads import batches" on public.import_batches for select to authenticated
  using (public.is_team_member((select auth.uid())));
create policy "Marketing writes import batches" on public.import_batches for all to authenticated
  using (public.has_any_role((select auth.uid()), array['admin', 'marketing']::public.app_role[]))
  with check (public.has_any_role((select auth.uid()), array['admin', 'marketing']::public.app_role[]));

-- Campaign metrics
create policy "Team reads campaign metrics" on public.campaign_metrics for select to authenticated
  using (public.is_team_member((select auth.uid())));
create policy "Marketing writes campaign metrics" on public.campaign_metrics for all to authenticated
  using (public.has_any_role((select auth.uid()), array['admin', 'marketing']::public.app_role[]))
  with check (public.has_any_role((select auth.uid()), array['admin', 'marketing']::public.app_role[]));

-- Outcome counts
create policy "Team reads outcome counts" on public.outcome_counts for select to authenticated
  using (public.is_team_member((select auth.uid())));
create policy "Marketing writes outcome counts" on public.outcome_counts for all to authenticated
  using (public.has_any_role((select auth.uid()), array['admin', 'marketing']::public.app_role[]))
  with check (public.has_any_role((select auth.uid()), array['admin', 'marketing']::public.app_role[]));

-- Targets
create policy "Team reads targets" on public.targets for select to authenticated
  using (public.is_team_member((select auth.uid())));
create policy "Admins write targets" on public.targets for all to authenticated
  using (public.has_role((select auth.uid()), 'admin'))
  with check (public.has_role((select auth.uid()), 'admin'));

-- Tasks
create policy "Team reads tasks" on public.tasks for select to authenticated
  using (public.is_team_member((select auth.uid())));
create policy "Contributors create tasks" on public.tasks for insert to authenticated
  with check (public.has_any_role((select auth.uid()), array['admin', 'marketing', 'finance']::public.app_role[]));
create policy "Contributors update tasks" on public.tasks for update to authenticated
  using (public.has_any_role((select auth.uid()), array['admin', 'marketing', 'finance']::public.app_role[]))
  with check (public.has_any_role((select auth.uid()), array['admin', 'marketing', 'finance']::public.app_role[]));
create policy "Admins delete tasks" on public.tasks for delete to authenticated
  using (public.has_role((select auth.uid()), 'admin'));

-- Budget lines
create policy "Team reads budget lines" on public.budget_lines for select to authenticated
  using (public.is_team_member((select auth.uid())));
create policy "Finance writes budget lines" on public.budget_lines for all to authenticated
  using (public.has_any_role((select auth.uid()), array['admin', 'finance']::public.app_role[]))
  with check (public.has_any_role((select auth.uid()), array['admin', 'finance']::public.app_role[]));

-- Expenses
create policy "Team reads expenses" on public.expenses for select to authenticated
  using (public.is_team_member((select auth.uid())));
create policy "Finance writes expenses" on public.expenses for all to authenticated
  using (public.has_any_role((select auth.uid()), array['admin', 'finance']::public.app_role[]))
  with check (public.has_any_role((select auth.uid()), array['admin', 'finance']::public.app_role[]));
