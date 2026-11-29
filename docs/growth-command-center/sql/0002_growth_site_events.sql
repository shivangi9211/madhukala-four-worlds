-- =====================================================================
-- Growth Command Center — Migration 0002 (MVP, ships with Phase 1)
-- Anonymous website events + web aggregate functions.
--
-- Privacy design:
--   * No IP address, no user agent, no cookies, no persistent identifier.
--   * page_load_id is a random UUID created in memory for one page load
--     and never written to the visitor's device; a reload gets a new one.
--     It cannot link two visits together, so "unique visitors" is NOT
--     measurable by design. Visits = page loads.
--   * path stores the pathname only (query strings can contain personal
--     data); referrer stores the host only; UTM values are whitelisted.
--   * Only the server (service role, via the trackSiteEvent server
--     function) can insert. There is no insert policy for anon.
-- =====================================================================

create type public.site_event_type as enum ('page_view', 'section_view', 'cta_click');

create table public.site_events (
  id            bigint generated always as identity primary key,
  occurred_at   timestamptz not null default now(),
  event_type    public.site_event_type not null,
  page_load_id  uuid not null,
  path          text not null check (path ~ '^/[A-Za-z0-9/_-]{0,199}$'),
  section       text check (section is null or section ~ '^[a-z0-9-]{1,40}$'),
  label         text check (label is null or char_length(label) between 1 and 80),
  referrer_host text check (referrer_host is null or referrer_host ~ '^[a-z0-9.-]{1,120}$'),
  utm_source    text check (utm_source   is null or utm_source   ~ '^[A-Za-z0-9._-]{1,80}$'),
  utm_medium    text check (utm_medium   is null or utm_medium   ~ '^[A-Za-z0-9._-]{1,80}$'),
  utm_campaign  text check (utm_campaign is null or utm_campaign ~ '^[A-Za-z0-9._-]{1,80}$'),
  device_class  text not null check (device_class in ('mobile', 'tablet', 'desktop'))
);

create index site_events_occurred_at_idx on public.site_events (occurred_at);
create index site_events_type_time_idx   on public.site_events (event_type, occurred_at);
create index site_events_utm_campaign_idx on public.site_events (utm_campaign) where utm_campaign is not null;

alter table public.site_events enable row level security;
revoke all on public.site_events from anon, authenticated;
grant select on public.site_events to authenticated;

create policy "Team members read site events"
  on public.site_events for select to authenticated
  using (public.is_team_member((select auth.uid())));
-- Intentionally no INSERT/UPDATE/DELETE policies.

-- ---------------------------------------------------------------------
-- Aggregate functions (SECURITY INVOKER: RLS above still applies).
-- Day boundaries use festival local time (Asia/Kolkata).
-- ---------------------------------------------------------------------
create or replace function public.growth_web_daily(_from date, _to date)
returns table (day date, visits bigint, section_views bigint, cta_clicks bigint)
language sql stable security invoker
set search_path = public
as $$
  select (e.occurred_at at time zone 'Asia/Kolkata')::date as day,
         count(*) filter (where e.event_type = 'page_view')    as visits,
         count(*) filter (where e.event_type = 'section_view') as section_views,
         count(*) filter (where e.event_type = 'cta_click')    as cta_clicks
  from public.site_events e
  where e.occurred_at >= (_from::timestamp at time zone 'Asia/Kolkata')
    and e.occurred_at <  ((_to + 1)::timestamp at time zone 'Asia/Kolkata')
  group by 1
  order by 1
$$;

create or replace function public.growth_section_reach(_from date, _to date)
returns table (section text, page_loads_reached bigint, reach_pct numeric)
language sql stable security invoker
set search_path = public
as $$
  with win as (
    select * from public.site_events e
    where e.occurred_at >= (_from::timestamp at time zone 'Asia/Kolkata')
      and e.occurred_at <  ((_to + 1)::timestamp at time zone 'Asia/Kolkata')
  ),
  loads as (select count(distinct page_load_id) as n from win where event_type = 'page_view'),
  s as (
    select section, count(distinct page_load_id) as reached
    from win where event_type = 'section_view' and section is not null
    group by section
  )
  select s.section,
         s.reached,
         case when loads.n = 0 then null else round(100.0 * s.reached / loads.n, 1) end
  from s cross join loads
  order by s.reached desc
$$;

create or replace function public.growth_top_ctas(_from date, _to date, _limit int default 10)
returns table (label text, section text, clicks bigint)
language sql stable security invoker
set search_path = public
as $$
  select e.label, e.section, count(*) as clicks
  from public.site_events e
  where e.event_type = 'cta_click'
    and e.occurred_at >= (_from::timestamp at time zone 'Asia/Kolkata')
    and e.occurred_at <  ((_to + 1)::timestamp at time zone 'Asia/Kolkata')
  group by e.label, e.section
  order by clicks desc
  limit least(greatest(_limit, 1), 50)
$$;

create or replace function public.growth_visits_by_source(_from date, _to date)
returns table (utm_source text, utm_medium text, utm_campaign text, referrer_host text, visits bigint)
language sql stable security invoker
set search_path = public
as $$
  select e.utm_source, e.utm_medium, e.utm_campaign, e.referrer_host, count(*) as visits
  from public.site_events e
  where e.event_type = 'page_view'
    and e.occurred_at >= (_from::timestamp at time zone 'Asia/Kolkata')
    and e.occurred_at <  ((_to + 1)::timestamp at time zone 'Asia/Kolkata')
  group by 1, 2, 3, 4
  order by visits desc
$$;

revoke execute on function public.growth_web_daily(date, date)            from public, anon;
revoke execute on function public.growth_section_reach(date, date)        from public, anon;
revoke execute on function public.growth_top_ctas(date, date, int)        from public, anon;
revoke execute on function public.growth_visits_by_source(date, date)     from public, anon;
grant  execute on function public.growth_web_daily(date, date)            to authenticated;
grant  execute on function public.growth_section_reach(date, date)        to authenticated;
grant  execute on function public.growth_top_ctas(date, date, int)        to authenticated;
grant  execute on function public.growth_visits_by_source(date, date)     to authenticated;
