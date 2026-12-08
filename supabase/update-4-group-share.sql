-- Update 4: share links for saved group readings. Paste into SQL Editor and Run. Safe to run again.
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
