-- =====================================================================
-- Growth Command Center — Migration 0004
-- Aligns the reviewed schema (0001–0003) with the assignment dataset and
-- the Vercel deployment:
--   * campaign channels / audience / owner name used by the dataset
--   * landing-page sessions and registration starts (funnel stages)
--   * "identified people" funnel stage
--   * versioned targets (effective_from, label)
--   * expenses tagged to a campaign; ledger credits allowed (amount <> 0)
--   * admin-controlled team invites (no open sign-up, no service role)
--   * anonymous site-event tracking through a validated RPC (no service
--     role key needed on the server)
-- Enum values added here are used from migration 0005 onwards.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Campaigns
-- ---------------------------------------------------------------------
alter table public.campaigns drop constraint if exists campaigns_channel_check;
alter table public.campaigns add constraint campaigns_channel_check check (channel in (
  'ambassadors', 'paid_social', 'creators', 'college_partners', 'referrals', 'organic', 'community',
  'instagram', 'facebook', 'google_ads', 'youtube', 'email', 'whatsapp', 'influencer', 'offline', 'other'));

alter table public.campaigns
  add column target_audience text check (target_audience is null or char_length(target_audience) <= 300),
  add column owner_name      text check (owner_name is null or char_length(owner_name) <= 80);

-- ---------------------------------------------------------------------
-- Campaign metrics: two more funnel stages (NULL = not reported)
-- ---------------------------------------------------------------------
alter table public.campaign_metrics
  add column landing_page_sessions integer check (landing_page_sessions is null or landing_page_sessions >= 0),
  add column registration_starts   integer check (registration_starts   is null or registration_starts   >= 0);

-- ---------------------------------------------------------------------
-- Funnel stage + target metric for identified people
-- ---------------------------------------------------------------------
alter type public.outcome_metric add value if not exists 'identified_people' before 'unique_registrations';
alter type public.target_metric  add value if not exists 'identified_people' before 'unique_registrations';

-- ---------------------------------------------------------------------
-- Versioned targets
-- ---------------------------------------------------------------------
alter table public.targets
  add column label          text check (label is null or char_length(label) <= 80),
  add column effective_from date;

-- ---------------------------------------------------------------------
-- Expenses: campaign tag, and ledger credits (negative amounts) allowed
-- ---------------------------------------------------------------------
alter table public.expenses
  add column campaign_id uuid references public.campaigns (id) on delete set null;
create index expenses_campaign_id_idx on public.expenses (campaign_id);

alter table public.expenses drop constraint if exists expenses_amount_check;
alter table public.expenses add constraint expenses_amount_check check (amount <> 0);

-- ---------------------------------------------------------------------
-- Admin-controlled team access.
-- Only invited e-mail addresses can create an account; the invited role is
-- granted automatically. Admins manage invites from the app.
-- ---------------------------------------------------------------------
create table public.team_invites (
  email       text primary key check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role        public.app_role not null,
  invited_by  uuid references auth.users (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  accepted_at timestamptz
);

alter table public.team_invites enable row level security;
revoke all on public.team_invites from anon;

create policy "Admins manage invites" on public.team_invites for all to authenticated
  using (public.has_role((select auth.uid()), 'admin'))
  with check (public.has_role((select auth.uid()), 'admin'));

create or replace function public.require_team_invite()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.team_invites where email = lower(new.email)) then
    raise exception 'This e-mail address has not been invited to the Growth Command Center';
  end if;
  return new;
end;
$$;

create trigger before_auth_user_created_require_invite
  before insert on auth.users
  for each row execute function public.require_team_invite();

create or replace function public.accept_team_invite()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  _role public.app_role;
begin
  select role into _role from public.team_invites where email = lower(new.email);
  if _role is not null then
    insert into public.user_roles (user_id, role, created_by)
    values (new.id, _role, null)
    on conflict (user_id, role) do nothing;
    update public.team_invites set accepted_at = now() where email = lower(new.email);
  end if;
  return new;
end;
$$;

create trigger on_auth_user_created_accept_invite
  after insert on auth.users
  for each row execute function public.accept_team_invite();

-- ---------------------------------------------------------------------
-- Anonymous site events through a validated RPC.
-- The table's CHECK constraints (migration 0002) validate every value; this
-- function only lets anon insert one well-formed row at a time.
-- ---------------------------------------------------------------------
create or replace function public.track_site_event(
  _event_type    public.site_event_type,
  _page_load_id  uuid,
  _path          text,
  _device_class  text,
  _section       text default null,
  _label         text default null,
  _referrer_host text default null,
  _utm_source    text default null,
  _utm_medium    text default null,
  _utm_campaign  text default null
)
returns void
language sql security definer
set search_path = public
as $$
  insert into public.site_events (event_type, page_load_id, path, section, label, referrer_host,
                                  utm_source, utm_medium, utm_campaign, device_class)
  values (_event_type, _page_load_id, _path, _section, _label, _referrer_host,
          _utm_source, _utm_medium, _utm_campaign, _device_class)
$$;

revoke execute on function public.track_site_event(public.site_event_type, uuid, text, text, text, text, text, text, text, text) from public;
grant  execute on function public.track_site_event(public.site_event_type, uuid, text, text, text, text, text, text, text, text) to anon, authenticated;
