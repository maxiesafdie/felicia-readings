-- Local check of setup.sql privacy rules (plain Postgres with a stubbed auth schema). Not for Supabase.
\set ON_ERROR_STOP 0
set role anon;
select public.submit_reading('{"first":"Ana","last":"Ray","date":"1990-05-14","time":"08:30","place":{"name":"Lima","label":"Lima, Peru","country":"PE","lat":-12.05,"lon":-77.04,"tz":"America/Lima"},"summary":{"sun":"Taurus"},"engineVersion":"1.0.0"}') as visitor_insert \gset
\echo visitor insert: :visitor_insert
select count(*) as anon_can_see_people from public.people;
insert into public.people (first_name, birth_date, place) values ('x', '2000-01-01', '{}');
select * from public.notes;
reset role;
-- a logged-in non-staff user
set role authenticated; set request.jwt.claims = '{"email":"stranger@x.com"}';
select count(*) as stranger_sees from public.people;
select public.is_staff() as stranger_is_staff;
reset role;
-- staff
set role authenticated; set request.jwt.claims = '{"email":"Felicia@Example.com"}';
select public.is_staff() as felicia_is_staff, public.staff_role();
select first_name, birth_time, place->>'label' as place from public.people;
insert into public.notes (person_id, body, updated_by) select id, 'Lovely chat', 'f' from public.people limit 1;
insert into public.shares (person_id) select id from public.people limit 1 returning id as share_id \gset
reset role;
set role anon;
select public.get_shared(:'share_id') as shared_view;
select public.get_shared('nope') as bad_share;
select public.delete_my_reading((select '00000000-0000-0000-0000-000000000000')::uuid, gen_random_uuid()) as wrong_token_delete;
reset role;
select id, delete_token from public.people limit 1 \gset
set role anon;
select public.delete_my_reading(:'id', :'delete_token') as own_delete;
reset role;
select count(*) as people_left, (select count(*) from public.notes) as notes_left, (select count(*) from public.shares) as shares_left from public.people;
