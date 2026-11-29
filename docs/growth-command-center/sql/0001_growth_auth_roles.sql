-- =====================================================================
-- Growth Command Center — Migration 0001 (Phase 1)
-- Roles, team profiles, role helpers, updated_at helper.
-- Apply through Lovable (do not hand-create files in supabase/migrations).
-- =====================================================================

create type public.app_role as enum ('admin', 'marketing', 'finance', 'viewer');

-- ---------------------------------------------------------------------
-- Team profiles (staff only — the public festival site never writes here)
-- ---------------------------------------------------------------------
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  email        text,
  display_name text check (display_name is null or char_length(display_name) <= 80),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.user_roles (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  role       public.app_role not null,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (user_id, role)
);
create index user_roles_user_id_idx on public.user_roles (user_id);

-- ---------------------------------------------------------------------
-- Role helpers. SECURITY DEFINER so RLS policies can call them without
-- recursing into user_roles' own policies.
-- ---------------------------------------------------------------------
create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

create or replace function public.has_any_role(_user_id uuid, _roles public.app_role[])
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = any (_roles))
$$;

create or replace function public.is_team_member(_user_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.user_roles where user_id = _user_id)
$$;

revoke execute on function public.has_role(uuid, public.app_role)        from public, anon;
revoke execute on function public.has_any_role(uuid, public.app_role[])  from public, anon;
revoke execute on function public.is_team_member(uuid)                   from public, anon;
grant  execute on function public.has_role(uuid, public.app_role)        to authenticated;
grant  execute on function public.has_any_role(uuid, public.app_role[])  to authenticated;
grant  execute on function public.is_team_member(uuid)                   to authenticated;

-- Generic updated_at trigger, reused by every Growth table.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Auto-create a profile for every new auth user (staff accounts only:
-- public sign-ups are disabled in auth settings).
-- ---------------------------------------------------------------------
create or replace function public.handle_new_growth_user()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created_growth_profile
  after insert on auth.users
  for each row execute function public.handle_new_growth_user();

-- Backfill any users that already exist.
insert into public.profiles (id, email, display_name)
select id, email, split_part(email, '@', 1) from auth.users
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- Never allow the last admin role to be removed (prevents lock-out).
-- ---------------------------------------------------------------------
create or replace function public.prevent_last_admin_removal()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if old.role = 'admin'
     and not exists (select 1 from public.user_roles where role = 'admin' and id <> old.id) then
    raise exception 'Cannot remove the last admin';
  end if;
  return old;
end;
$$;

create trigger user_roles_keep_one_admin
  before delete on public.user_roles
  for each row execute function public.prevent_last_admin_removal();

-- ---------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------
alter table public.profiles   enable row level security;
alter table public.user_roles enable row level security;

revoke all on public.profiles, public.user_roles from anon;
revoke update on public.profiles from authenticated;
grant  update (display_name) on public.profiles to authenticated;

create policy "Team members read profiles"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_team_member((select auth.uid())));

create policy "Users update their own display name"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "Read own roles; admins read all"
  on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or public.has_role((select auth.uid()), 'admin'));

create policy "Admins grant roles"
  on public.user_roles for insert to authenticated
  with check (public.has_role((select auth.uid()), 'admin'));

create policy "Admins revoke roles"
  on public.user_roles for delete to authenticated
  using (public.has_role((select auth.uid()), 'admin'));
