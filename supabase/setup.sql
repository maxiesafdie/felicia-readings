-- Felicia's readings: database setup for Supabase.
-- Paste this whole file into Supabase > SQL Editor > New query, then Run. Safe to run again.
-- Then add admin emails at the bottom (or later in Table Editor > staff).

-- Who can log in to the dashboard. Roles are text so more can be added later
-- (for example 'assistant' with fewer rights). Today every role sees everything.
create table if not exists public.staff (
  email text primary key,
  role text not null default 'reader',
  created_at timestamptz not null default now()
);

create or replace function public.staff_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.staff where lower(trim(email)) = lower(trim(coalesce(auth.jwt() ->> 'email', ''))) limit 1;
$$;
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select public.staff_role() is not null;
$$;

-- One row per person read. Charts are recomputed from these inputs, so no chart is stored.
create table if not exists public.people (
  id uuid primary key default gen_random_uuid(),
  first_name text not null check (char_length(first_name) between 1 and 80),
  last_name text not null default '' check (char_length(last_name) <= 80),
  birth_date date not null check (birth_date between '1900-01-01' and '2099-12-31'),
  birth_time text check (birth_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),   -- null when unknown
  place jsonb not null,               -- {name,label,country,lat,lon,tz}
  summary jsonb not null default '{}',-- {sun,moon,rising,type,profile} for the list view
  source text not null default 'visitor' check (source in ('visitor', 'felicia')),
  engine_version text,
  delete_token uuid not null default gen_random_uuid(),  -- lets the visitor delete their own reading
  created_at timestamptz not null default now()
);
alter table public.people add column if not exists birth_name text check (char_length(birth_name) <= 200);  -- optional, for numerology
create index if not exists people_created on public.people (created_at desc);

create table if not exists public.notes (
  person_id uuid primary key references public.people (id) on delete cascade,
  body text not null default '' check (char_length(body) <= 20000),
  updated_at timestamptz not null default now(),
  updated_by text
);

-- Share links: an unguessable id that shows one person's reading (never the notes).
create table if not exists public.shares (
  id text primary key default replace(gen_random_uuid()::text, '-', ''),
  person_id uuid not null references public.people (id) on delete cascade,
  created_at timestamptz not null default now()
);
create unique index if not exists shares_person on public.shares (person_id);

-- Stage 3: group readings pick several saved people.
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.group_members (
  group_id uuid references public.groups (id) on delete cascade,
  person_id uuid references public.people (id) on delete cascade,
  primary key (group_id, person_id)
);

-- Privacy: nobody reads anything unless they are staff. Visitors only go through the functions below.
alter table public.staff enable row level security;
alter table public.people enable row level security;
alter table public.notes enable row level security;
alter table public.shares enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;

drop policy if exists staff_self on public.staff;
create policy staff_self on public.staff for select to authenticated using (public.is_staff());
do $$ declare t text; begin
  foreach t in array array['people', 'notes', 'shares', 'groups', 'group_members'] loop
    execute format('drop policy if exists staff_all on public.%I', t);
    execute format('create policy staff_all on public.%I for all to authenticated using (public.is_staff()) with check (public.is_staff())', t);
  end loop;
end $$;

-- A visitor saves their reading. Returns the id and a private delete token kept on their phone.
create or replace function public.submit_reading(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r public.people;
begin
  if (select count(*) from public.people where created_at > now() - interval '10 minutes' and source = 'visitor') > 300 then
    raise exception 'Too many readings right now. Please try again in a few minutes.';
  end if;
  if jsonb_typeof(p -> 'place') <> 'object' or (p -> 'place' ->> 'lat') is null or (p -> 'place' ->> 'tz') is null then
    raise exception 'Missing birth place';
  end if;
  insert into public.people (first_name, last_name, birth_name, birth_date, birth_time, place, summary, source, engine_version)
  values (trim(p ->> 'first'), coalesce(trim(p ->> 'last'), ''), nullif(left(trim(p ->> 'birthName'), 200), ''), (p ->> 'date')::date, nullif(p ->> 'time', ''),
          jsonb_build_object('name', left(p -> 'place' ->> 'name', 120), 'label', left(p -> 'place' ->> 'label', 200),
            'country', left(p -> 'place' ->> 'country', 8), 'lat', (p -> 'place' ->> 'lat')::float8,
            'lon', (p -> 'place' ->> 'lon')::float8, 'tz', left(p -> 'place' ->> 'tz', 64)),
          coalesce(p -> 'summary', '{}'), 'visitor', left(p ->> 'engineVersion', 20))
  returning * into r;
  return jsonb_build_object('id', r.id, 'deleteToken', r.delete_token);
end $$;

-- A visitor deletes their own reading with the token from their phone.
create or replace function public.delete_my_reading(p_id uuid, p_token uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from public.people where id = p_id and delete_token = p_token;
  get diagnostics n = row_count;
  return n > 0;
end $$;

-- Anyone with a share link sees the birth details needed to draw that reading. No notes.
create or replace function public.get_shared(p_id text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('first', p.first_name, 'last', p.last_name, 'birthName', p.birth_name, 'date', p.birth_date, 'time', p.birth_time, 'place', p.place)
  from public.shares s join public.people p on p.id = s.person_id where s.id = p_id;
$$;

-- A visitor edits their own reading with the token from their phone.
create or replace function public.update_my_reading(p_id uuid, p_token uuid, p jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if jsonb_typeof(p -> 'place') <> 'object' or (p -> 'place' ->> 'lat') is null or (p -> 'place' ->> 'tz') is null then
    raise exception 'Missing birth place';
  end if;
  if coalesce(trim(p ->> 'first'), '') = '' then raise exception 'Missing first name'; end if;
  update public.people set
    first_name = left(trim(p ->> 'first'), 80), last_name = left(coalesce(trim(p ->> 'last'), ''), 80),
    birth_name = nullif(left(trim(p ->> 'birthName'), 200), ''), birth_date = (p ->> 'date')::date, birth_time = nullif(p ->> 'time', ''),
    place = jsonb_build_object('name', left(p -> 'place' ->> 'name', 120), 'label', left(p -> 'place' ->> 'label', 200),
      'country', left(p -> 'place' ->> 'country', 8), 'lat', (p -> 'place' ->> 'lat')::float8,
      'lon', (p -> 'place' ->> 'lon')::float8, 'tz', left(p -> 'place' ->> 'tz', 64)),
    summary = coalesce(p -> 'summary', '{}'), engine_version = left(p ->> 'engineVersion', 20)
  where id = p_id and delete_token = p_token;
  get diagnostics n = row_count;
  return n > 0;
end $$;

revoke all on function public.submit_reading(jsonb), public.delete_my_reading(uuid, uuid), public.update_my_reading(uuid, uuid, jsonb), public.get_shared(text),
  public.is_staff(), public.staff_role() from public;
grant execute on function public.submit_reading(jsonb), public.delete_my_reading(uuid, uuid), public.update_my_reading(uuid, uuid, jsonb), public.get_shared(text) to anon, authenticated;
grant execute on function public.is_staff(), public.staff_role() to authenticated;
grant select on public.staff to authenticated;
grant select, insert, update, delete on public.people, public.notes, public.shares, public.groups, public.group_members to authenticated;
revoke all on public.people, public.notes, public.shares, public.groups, public.group_members, public.staff from anon;

-- Admins. To add Felicia later: Table Editor > staff > Insert row, or run:
--   insert into public.staff (email, role) values ('her@email.com', 'reader');
-- Replace with the admin's login email before running.
insert into public.staff (email, role) values ('YOUR-EMAIL@example.com', 'owner') on conflict (email) do nothing;

-- Group share links (same as update-4-group-share.sql).
create table if not exists public.group_shares (
  id text primary key default replace(gen_random_uuid()::text, '-', ''),
  group_id uuid not null references public.groups (id) on delete cascade,
  created_at timestamptz not null default now()
);
create unique index if not exists group_shares_group on public.group_shares (group_id);
alter table public.group_shares enable row level security;
drop policy if exists staff_all on public.group_shares;
create policy staff_all on public.group_shares for all to authenticated using (public.is_staff()) with check (public.is_staff());
grant select, insert, update, delete on public.group_shares to authenticated;
revoke all on public.group_shares from anon;

-- Anyone with a group link sees the group name and each member's birth details needed to draw it.
create or replace function public.get_shared_group(p_id text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', g.name, 'members', coalesce((
    select jsonb_agg(jsonb_build_object('first', p.first_name, 'last', p.last_name, 'birthName', p.birth_name,
      'date', p.birth_date, 'time', p.birth_time, 'place', p.place) order by p.first_name)
    from public.group_members m join public.people p on p.id = m.person_id where m.group_id = g.id), '[]'::jsonb))
  from public.group_shares s join public.groups g on g.id = s.group_id where s.id = p_id;
$$;
revoke all on function public.get_shared_group(text) from public;
grant execute on function public.get_shared_group(text) to anon, authenticated;
