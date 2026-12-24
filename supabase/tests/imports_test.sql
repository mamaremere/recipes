-- Recipe imports (D4): who may ask for one, and what a row must hold.
-- Run with: npx supabase test db

begin;

select plan(11);

delete from public.imports;

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000c1', 'member@example.test',   now()),
  ('00000000-0000-0000-0000-0000000000c2', 'stranger@example.test', now());

insert into public.members (email) values ('member@example.test');

-- Not signed in --------------------------------------------------------------

set local role anon;

select throws_ok(
  'select * from public.imports', '42501', null,
  'a visitor who is not signed in cannot read imports');
select throws_ok(
  $$insert into public.imports (source_url) values ('https://example.test/reteta')$$, '42501', null,
  'a visitor who is not signed in cannot ask for an import');

-- Signed in, not on the allow-list ------------------------------------------

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}';

select throws_ok(
  $$insert into public.imports (source_url) values ('https://example.test/reteta')$$, '42501', null,
  'a non-member cannot ask for an import');

-- A member ---------------------------------------------------------------------

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';

select lives_ok(
  $$insert into public.imports (id, source_url)
    values ('50000000-0000-0000-0000-0000000000c1', 'https://example.test/reteta')$$,
  'a member can ask for an import of a link');
select lives_ok(
  $$insert into public.imports (source_text) values ('200 g făină, 2 ouă. Amestecă.')$$,
  'or of pasted text');
select is(
  (select status || '|' || created_by from public.imports where id = '50000000-0000-0000-0000-0000000000c1'),
  'pending|00000000-0000-0000-0000-0000000000c1',
  'an import starts as pending and records who asked');
select throws_ok(
  $$insert into public.imports (source_url, source_text) values ('  ', null)$$, '23514', null,
  'an import needs a link or text');
select throws_ok(
  $$update public.imports set status = 'ready' where id = '50000000-0000-0000-0000-0000000000c1'$$, '23514', null,
  'an import cannot be ready without the recipe that was read');
select lives_ok(
  $$update public.imports set status = 'ready', result = '{"title": "Test"}', usage = '{"input_tokens": 10}'
    where id = '50000000-0000-0000-0000-0000000000c1'$$,
  'the reading is written back as the member');
select throws_ok(
  'delete from public.imports', '42501', null,
  'a member cannot delete imports');

-- A signed-in stranger sees none of it ----------------------------------------

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}';
select is((select count(*) from public.imports)::int, 0, 'a non-member sees no imports');

select * from finish();

rollback;
