-- =====================================================================
-- Growth Command Center — Migration 0006
-- Audit log for the Gemini AI Growth Analyst: every answer is stored with
-- the exact aggregate data snapshot the model was given (no personal data),
-- so numbers can be checked against the database afterwards.
-- Inserted by the analyst server function with the signed-in user's
-- Supabase client, so RLS applies (no service role needed).
-- =====================================================================

create table public.ai_analyses (
  id            uuid primary key default gen_random_uuid(),
  question      text not null check (char_length(question) between 1 and 2000),
  period_start  date not null,
  period_end    date not null,
  data_snapshot jsonb not null,
  answer        text not null,
  model         text not null check (char_length(model) <= 80),
  created_by    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at    timestamptz not null default now(),
  check (period_end >= period_start)
);
create index ai_analyses_created_at_idx on public.ai_analyses (created_at desc);

alter table public.ai_analyses enable row level security;
revoke all on public.ai_analyses from anon;

create policy "Team reads analyses" on public.ai_analyses for select to authenticated
  using (public.is_team_member((select auth.uid())));

create policy "Team members save their own analyses" on public.ai_analyses for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and public.is_team_member((select auth.uid()))
  );

create policy "Admins delete analyses" on public.ai_analyses for delete to authenticated
  using (public.has_role((select auth.uid()), 'admin'));
