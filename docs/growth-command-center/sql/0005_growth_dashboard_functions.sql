-- =====================================================================
-- Growth Command Center — Migration 0005
-- Dashboard aggregates (revised from the unapproved 0004 draft).
-- SECURITY INVOKER: callers only see what RLS allows.
--
-- Metric meanings stay separate:
--   website_visits          page loads from site_events
--   campaign_reach_reported SUM of platform-reported daily reach (NOT unique people)
--   platform_conversions    as reported by ad platforms (NOT unique registrations)
--   identified/registrations/attendees
--                           festival totals = outcome_counts rows with campaign_id NULL;
--                           campaign rows are attribution only and never added to totals
--   ad_spend_reported       campaign_metrics.spend (platform-reported)
--   expenses_actual         expenses ledger (recorded spend)
-- =====================================================================

create or replace function public.growth_kpis(_from date, _to date)
returns table (
  website_visits           bigint,
  campaign_impressions     bigint,
  campaign_reach_reported  bigint,
  campaign_clicks          bigint,
  landing_page_sessions    bigint,
  registration_starts      bigint,
  platform_conversions     bigint,
  identified_people        bigint,
  unique_registrations     bigint,
  verified_attendees       bigint,
  ad_spend_reported        numeric,
  expenses_actual          numeric,
  budget_planned           numeric
)
language sql stable security invoker
set search_path = public
as $$
  select
    (select count(*) from public.site_events e
      where e.event_type = 'page_view'
        and e.occurred_at >= (_from::timestamp at time zone 'Asia/Kolkata')
        and e.occurred_at <  ((_to + 1)::timestamp at time zone 'Asia/Kolkata')),
    (select sum(m.impressions)           from public.campaign_metrics m where m.metric_date between _from and _to),
    (select sum(m.reach)                 from public.campaign_metrics m where m.metric_date between _from and _to),
    (select sum(m.clicks)                from public.campaign_metrics m where m.metric_date between _from and _to),
    (select sum(m.landing_page_sessions) from public.campaign_metrics m where m.metric_date between _from and _to),
    (select sum(m.registration_starts)   from public.campaign_metrics m where m.metric_date between _from and _to),
    (select sum(m.platform_conversions)  from public.campaign_metrics m where m.metric_date between _from and _to),
    (select sum(o.value) from public.outcome_counts o
      where o.metric = 'identified_people'    and o.campaign_id is null and o.count_date between _from and _to),
    (select sum(o.value) from public.outcome_counts o
      where o.metric = 'unique_registrations' and o.campaign_id is null and o.count_date between _from and _to),
    (select sum(o.value) from public.outcome_counts o
      where o.metric = 'verified_attendees'   and o.campaign_id is null and o.count_date between _from and _to),
    (select sum(m.spend)  from public.campaign_metrics m where m.metric_date between _from and _to),
    (select sum(x.amount) from public.expenses x where x.spent_on between _from and _to),
    (select sum(b.planned_amount) from public.budget_lines b)
$$;

create or replace function public.growth_campaign_rollup(_from date, _to date)
returns table (
  campaign_id               uuid,
  name                      text,
  code                      text,
  channel                   text,
  status                    public.campaign_status,
  owner_name                text,
  impressions               bigint,
  campaign_reach_reported   bigint,
  clicks                    bigint,
  landing_page_sessions     bigint,
  registration_starts       bigint,
  platform_conversions      bigint,
  ad_spend_reported         numeric,
  website_visits            bigint,
  attributed_identified     bigint,
  attributed_registrations  bigint,
  attributed_attendees      bigint,
  budget_planned            numeric,
  expenses_actual           numeric
)
language sql stable security invoker
set search_path = public
as $$
  select
    c.id, c.name, c.code, c.channel, c.status, c.owner_name,
    m.impressions, m.reach, m.clicks, m.sessions, m.starts, m.conversions, m.spend,
    coalesce(v.visits, 0),
    o.identified, o.registrations, o.attendees,
    b.planned, x.actual
  from public.campaigns c
  left join lateral (
    select sum(cm.impressions) as impressions, sum(cm.reach) as reach, sum(cm.clicks) as clicks,
           sum(cm.landing_page_sessions) as sessions, sum(cm.registration_starts) as starts,
           sum(cm.platform_conversions) as conversions, sum(cm.spend) as spend
    from public.campaign_metrics cm
    where cm.campaign_id = c.id and cm.metric_date between _from and _to
  ) m on true
  left join lateral (
    select count(*) as visits
    from public.site_events e
    where e.event_type = 'page_view' and e.utm_campaign = c.code
      and e.occurred_at >= (_from::timestamp at time zone 'Asia/Kolkata')
      and e.occurred_at <  ((_to + 1)::timestamp at time zone 'Asia/Kolkata')
  ) v on true
  left join lateral (
    select sum(oc.value) filter (where oc.metric = 'identified_people')    as identified,
           sum(oc.value) filter (where oc.metric = 'unique_registrations') as registrations,
           sum(oc.value) filter (where oc.metric = 'verified_attendees')   as attendees
    from public.outcome_counts oc
    where oc.campaign_id = c.id and oc.count_date between _from and _to
  ) o on true
  left join lateral (
    select sum(bl.planned_amount) as planned from public.budget_lines bl where bl.campaign_id = c.id
  ) b on true
  left join lateral (
    select sum(ex.amount) as actual
    from public.expenses ex
    left join public.budget_lines bl on bl.id = ex.budget_line_id
    where coalesce(ex.campaign_id, bl.campaign_id) = c.id and ex.spent_on between _from and _to
  ) x on true
  order by c.name
$$;

-- Day-by-day funnel for trend charts and the AI analyst.
create or replace function public.growth_daily_funnel(_from date, _to date, _campaign_id uuid default null)
returns table (
  day                     date,
  impressions             bigint,
  campaign_reach_reported bigint,
  clicks                  bigint,
  landing_page_sessions   bigint,
  registration_starts     bigint,
  identified_people       bigint,
  unique_registrations    bigint,
  verified_attendees      bigint,
  expenses_actual         numeric,
  website_visits          bigint
)
language sql stable security invoker
set search_path = public
as $$
  with days as (select generate_series(_from, _to, interval '1 day')::date as day)
  select d.day,
    (select sum(m.impressions)           from public.campaign_metrics m where m.metric_date = d.day and (_campaign_id is null or m.campaign_id = _campaign_id)),
    (select sum(m.reach)                 from public.campaign_metrics m where m.metric_date = d.day and (_campaign_id is null or m.campaign_id = _campaign_id)),
    (select sum(m.clicks)                from public.campaign_metrics m where m.metric_date = d.day and (_campaign_id is null or m.campaign_id = _campaign_id)),
    (select sum(m.landing_page_sessions) from public.campaign_metrics m where m.metric_date = d.day and (_campaign_id is null or m.campaign_id = _campaign_id)),
    (select sum(m.registration_starts)   from public.campaign_metrics m where m.metric_date = d.day and (_campaign_id is null or m.campaign_id = _campaign_id)),
    (select sum(o.value) from public.outcome_counts o where o.count_date = d.day and o.metric = 'identified_people'
        and o.campaign_id is not distinct from _campaign_id),
    (select sum(o.value) from public.outcome_counts o where o.count_date = d.day and o.metric = 'unique_registrations'
        and o.campaign_id is not distinct from _campaign_id),
    (select sum(o.value) from public.outcome_counts o where o.count_date = d.day and o.metric = 'verified_attendees'
        and o.campaign_id is not distinct from _campaign_id),
    (select sum(x.amount) from public.expenses x left join public.budget_lines bl on bl.id = x.budget_line_id
        where x.spent_on = d.day and (_campaign_id is null or coalesce(x.campaign_id, bl.campaign_id) = _campaign_id)),
    (select count(*) from public.site_events e
        where e.event_type = 'page_view'
          and (_campaign_id is null or e.utm_campaign = (select code from public.campaigns where id = _campaign_id))
          and e.occurred_at >= (d.day::timestamp at time zone 'Asia/Kolkata')
          and e.occurred_at <  ((d.day + 1)::timestamp at time zone 'Asia/Kolkata'))
  from days d
  where _to >= _from and _to - _from <= 400
  order by d.day
$$;

-- Target vs actual for every target overlapping the period.
-- 'spend' targets are compared with the expenses ledger (recorded spend).
create or replace function public.growth_target_progress(_from date, _to date)
returns table (
  target_id      uuid,
  metric         public.target_metric,
  campaign_id    uuid,
  label          text,
  effective_from date,
  period_start   date,
  period_end     date,
  target_value   numeric,
  actual_value   numeric
)
language sql stable security invoker
set search_path = public
as $$
  select t.id, t.metric, t.campaign_id, t.label, t.effective_from, t.period_start, t.period_end, t.target_value,
    case t.metric
      when 'website_visits' then (
        select count(*)::numeric from public.site_events e
        where e.event_type = 'page_view'
          and (t.campaign_id is null or e.utm_campaign = (select code from public.campaigns where id = t.campaign_id))
          and e.occurred_at >= (t.period_start::timestamp at time zone 'Asia/Kolkata')
          and e.occurred_at <  ((t.period_end + 1)::timestamp at time zone 'Asia/Kolkata'))
      when 'campaign_reach' then (
        select sum(m.reach)::numeric from public.campaign_metrics m
        where (t.campaign_id is null or m.campaign_id = t.campaign_id)
          and m.metric_date between t.period_start and t.period_end)
      when 'campaign_clicks' then (
        select sum(m.clicks)::numeric from public.campaign_metrics m
        where (t.campaign_id is null or m.campaign_id = t.campaign_id)
          and m.metric_date between t.period_start and t.period_end)
      when 'spend' then (
        select sum(x.amount) from public.expenses x
        left join public.budget_lines bl on bl.id = x.budget_line_id
        where (t.campaign_id is null or coalesce(x.campaign_id, bl.campaign_id) = t.campaign_id)
          and x.spent_on between t.period_start and t.period_end)
      else (
        select sum(o.value)::numeric from public.outcome_counts o
        where o.metric::text = t.metric::text
          and o.campaign_id is not distinct from t.campaign_id
          and o.count_date between t.period_start and t.period_end)
    end
  from public.targets t
  where t.period_start <= _to and t.period_end >= _from
  order by t.metric, t.effective_from nulls first, t.period_start
$$;

-- Earliest and latest dates that hold any growth data (for default ranges).
create or replace function public.growth_data_extent()
returns table (first_day date, last_day date)
language sql stable security invoker
set search_path = public
as $$
  select min(d), max(d) from (
    select min(metric_date) as d from public.campaign_metrics union all
    select max(metric_date)      from public.campaign_metrics union all
    select min(count_date)       from public.outcome_counts union all
    select max(count_date)       from public.outcome_counts union all
    select min(spent_on)         from public.expenses union all
    select max(spent_on)         from public.expenses union all
    select min((occurred_at at time zone 'Asia/Kolkata')::date) from public.site_events union all
    select max((occurred_at at time zone 'Asia/Kolkata')::date) from public.site_events
  ) s
$$;

revoke execute on function public.growth_kpis(date, date)                    from public, anon;
revoke execute on function public.growth_campaign_rollup(date, date)         from public, anon;
revoke execute on function public.growth_daily_funnel(date, date, uuid)      from public, anon;
revoke execute on function public.growth_target_progress(date, date)         from public, anon;
revoke execute on function public.growth_data_extent()                       from public, anon;
grant  execute on function public.growth_kpis(date, date)                    to authenticated;
grant  execute on function public.growth_campaign_rollup(date, date)         to authenticated;
grant  execute on function public.growth_daily_funnel(date, date, uuid)      to authenticated;
grant  execute on function public.growth_target_progress(date, date)         to authenticated;
grant  execute on function public.growth_data_extent()                       to authenticated;

-- CSV metric import as ONE transaction: a batch row plus all metric rows,
-- or nothing. Rows for a campaign/date that already exists are rejected
-- (not overwritten) so a re-uploaded file cannot double count.
-- SECURITY INVOKER: RLS limits this to admin and marketing.
create or replace function public.import_campaign_metrics(_file_name text, _rows jsonb)
returns uuid
language plpgsql security invoker
set search_path = public
as $$
declare
  _batch uuid;
  _dupes int;
begin
  if jsonb_typeof(_rows) <> 'array' or jsonb_array_length(_rows) = 0 or jsonb_array_length(_rows) > 5000 then
    raise exception 'Expected between 1 and 5000 rows';
  end if;

  select count(*) into _dupes
  from jsonb_array_elements(_rows) r
  join public.campaign_metrics m
    on m.campaign_id = (r ->> 'campaign_id')::uuid and m.metric_date = (r ->> 'metric_date')::date;
  if _dupes > 0 then
    raise exception '% row(s) already exist for the same campaign and date; nothing was imported', _dupes;
  end if;

  insert into public.import_batches (kind, file_name, row_count)
  values ('campaign_metrics', left(_file_name, 200), jsonb_array_length(_rows))
  returning id into _batch;

  insert into public.campaign_metrics (campaign_id, metric_date, impressions, reach, clicks,
    landing_page_sessions, registration_starts, platform_conversions, spend, source, import_batch_id)
  select (r ->> 'campaign_id')::uuid, (r ->> 'metric_date')::date,
         (r ->> 'impressions')::int, (r ->> 'reach')::int, (r ->> 'clicks')::int,
         (r ->> 'landing_page_sessions')::int, (r ->> 'registration_starts')::int,
         (r ->> 'platform_conversions')::int, (r ->> 'spend')::numeric, 'csv', _batch
  from jsonb_array_elements(_rows) r;

  return _batch;
end;
$$;

revoke execute on function public.import_campaign_metrics(text, jsonb) from public, anon;
grant  execute on function public.import_campaign_metrics(text, jsonb) to authenticated;
