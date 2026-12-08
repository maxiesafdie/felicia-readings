-- Update 3: visitors can edit their own saved reading. Includes update 2 (birth name), so this one paste covers both. Safe to run again.
alter table public.people add column if not exists birth_name text check (char_length(birth_name) <= 200);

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
revoke all on function public.update_my_reading(uuid, uuid, jsonb) from public;
grant execute on function public.update_my_reading(uuid, uuid, jsonb) to anon, authenticated;
