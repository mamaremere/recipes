-- The shopping list: access rules, its actions, and data safety (D7, D8).
-- Run with: npx supabase test db

begin;

select plan(56);

-- Fixtures, created as the database owner -----------------------------------

-- The tests count rows, so they start from an empty list whatever the database
-- holds. Like everything else in this file, it is undone by the rollback at the end.
delete from public.list_items;
delete from public.shopping_trips;

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'list-member@example.test',   now()),
  ('00000000-0000-0000-0000-0000000000a2', 'list-stranger@example.test', now());

insert into public.members (email) values ('list-member@example.test');

insert into public.store_sections (id, name, position) values
  ('10000000-0000-0000-0000-0000000000a1', 'Test legume', 9001);

insert into public.ingredients (id, name, base_unit, section_id, is_staple) values
  ('20000000-0000-0000-0000-0000000000a1', 'Test list usturoi', 'catel', '10000000-0000-0000-0000-0000000000a1', false),
  ('20000000-0000-0000-0000-0000000000a2', 'Test list făină',   'g',     null,                                   false),
  ('20000000-0000-0000-0000-0000000000a3', 'Test list sare',    'g',     null,                                   true);

insert into public.recipes (id, title, status) values
  ('30000000-0000-0000-0000-0000000000a1', 'Test list tocană', 'published'),
  ('30000000-0000-0000-0000-0000000000a2', 'Test list paste',  'published');

insert into public.recipe_ingredients (recipe_id, position, ingredient_id, quantity, unit_code) values
  ('30000000-0000-0000-0000-0000000000a1', 1, '20000000-0000-0000-0000-0000000000a1', 2,    'catel'),
  ('30000000-0000-0000-0000-0000000000a1', 2, '20000000-0000-0000-0000-0000000000a2', 1,    'kg'),
  ('30000000-0000-0000-0000-0000000000a1', 3, '20000000-0000-0000-0000-0000000000a3', null, null),
  ('30000000-0000-0000-0000-0000000000a2', 1, '20000000-0000-0000-0000-0000000000a1', 3,    'catel');

-- Not signed in --------------------------------------------------------------

set local role anon;

select throws_ok(
  'select * from public.list_items', '42501', null,
  'a visitor who is not signed in cannot read the list');
select throws_ok(
  'select * from public.shopping_list_lines', '42501', null,
  'a visitor who is not signed in cannot read the list screen''s view');
select throws_ok(
  'select * from public.shopping_trips', '42501', null,
  'a visitor who is not signed in cannot read past trips');
select throws_ok(
  $$select public.add_recipe_to_list('30000000-0000-0000-0000-0000000000a1')$$, '42501', null,
  'a visitor who is not signed in cannot add a recipe to the list');
select throws_ok(
  'select public.finish_shopping()', '42501', null,
  'a visitor who is not signed in cannot finish shopping');
select throws_ok(
  'select * from public.recipe_uses', '42501', null,
  'a visitor who is not signed in cannot read which recipes were used');
select throws_ok(
  'select * from public.recipe_use_totals', '42501', null,
  'a visitor who is not signed in cannot read when recipes were last used');

-- A member builds a list ------------------------------------------------------

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select is(public.finish_shopping(), null, 'finishing an empty list does nothing');
select is((select count(*) from public.shopping_trips)::int, 0, 'and no empty trip is recorded');

select is(
  public.add_recipe_to_list('30000000-0000-0000-0000-0000000000a1', '40000000-0000-0000-0000-0000000000a1'),
  '40000000-0000-0000-0000-0000000000a1'::uuid,
  'adding a recipe returns the batch it was added as');
select is(
  (select count(*) from public.list_items where batch_id = '40000000-0000-0000-0000-0000000000a1')::int, 3,
  'every ingredient line of the recipe is on the list');
select is(
  (select count(distinct added_by) filter (where added_by = '00000000-0000-0000-0000-0000000000a1')
   from public.list_items where batch_id = '40000000-0000-0000-0000-0000000000a1')::int, 1,
  'the rows record who added them');

select public.add_recipe_to_list('30000000-0000-0000-0000-0000000000a1', '40000000-0000-0000-0000-0000000000a1');
select is(
  (select count(*) from public.list_items where batch_id = '40000000-0000-0000-0000-0000000000a1')::int, 3,
  'repeating the same request does not add the recipe twice');

select is(
  (select base_quantity from public.shopping_list_lines
   where batch_id = '40000000-0000-0000-0000-0000000000a1'
     and ingredient_id = '20000000-0000-0000-0000-0000000000a2'),
  1000::numeric,
  'the view gives quantities in the ingredient''s base unit');
select is(
  (select recipe_title || ' / ' || section_name from public.shopping_list_lines
   where batch_id = '40000000-0000-0000-0000-0000000000a1'
     and ingredient_id = '20000000-0000-0000-0000-0000000000a1'),
  'Test list tocană / Test legume',
  'the view names the recipe and the store section');
select is(
  (select is_staple from public.shopping_list_lines
   where batch_id = '40000000-0000-0000-0000-0000000000a1'
     and ingredient_id = '20000000-0000-0000-0000-0000000000a3'),
  true,
  'the view marks cupboard staples');

select public.add_recipe_to_list('30000000-0000-0000-0000-0000000000a2', '40000000-0000-0000-0000-0000000000a2');
select is(
  (select sum(base_quantity) from public.shopping_list_lines
   where ingredient_id = '20000000-0000-0000-0000-0000000000a1'
     and trip_id is null and deleted_at is null),
  5::numeric,
  'one ingredient from two recipes adds up');

select lives_ok(
  $$insert into public.list_items (id, label) values ('50000000-0000-0000-0000-0000000000a1', 'Test detergent')$$,
  'a member can add an item by hand');
select throws_ok(
  'insert into public.list_items default values', '23514', null,
  'a row must name an ingredient or carry a label');
select throws_ok(
  $$insert into public.list_items (ingredient_id, label)
    values ('20000000-0000-0000-0000-0000000000a1', 'și una, și alta')$$, '23514', null,
  'a row cannot name an ingredient and carry a label');

-- Ticking -------------------------------------------------------------------

update public.list_items set checked_at = now()
where batch_id = '40000000-0000-0000-0000-0000000000a1'
  and ingredient_id in ('20000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-0000000000a2');

select is(
  (select count(*) from public.list_items
   where batch_id = '40000000-0000-0000-0000-0000000000a1'
     and checked_by = '00000000-0000-0000-0000-0000000000a1')::int, 2,
  'ticking records who ticked');

update public.list_items
set checked_at = now(), checked_by = '00000000-0000-0000-0000-0000000000a2'
where id = '50000000-0000-0000-0000-0000000000a1';
select is(
  (select checked_by from public.list_items where id = '50000000-0000-0000-0000-0000000000a1'),
  '00000000-0000-0000-0000-0000000000a1'::uuid,
  'a tick cannot be recorded in someone else''s name');

update public.list_items set checked_at = null where id = '50000000-0000-0000-0000-0000000000a1';
select is(
  (select checked_by from public.list_items where id = '50000000-0000-0000-0000-0000000000a1'),
  null,
  'unticking clears who ticked');

-- Signed in, not on the allow-list ------------------------------------------

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';

select is((select count(*) from public.list_items)::int, 0, 'a non-member sees nothing on the list');
select is((select count(*) from public.shopping_list_lines)::int, 0, 'a non-member sees nothing through the view');
select throws_ok(
  $$insert into public.list_items (label) values ('intrus')$$, '42501', null,
  'a non-member cannot add an item');

select public.add_recipe_to_list('30000000-0000-0000-0000-0000000000a1', '40000000-0000-0000-0000-0000000000a9');
update public.list_items set deleted_at = now();
select is(public.finish_shopping(), null, 'a non-member cannot finish the members'' shopping');

-- Back to the member: nothing the stranger tried took effect -------------------

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

select is(
  (select count(*) from public.list_items where batch_id = '40000000-0000-0000-0000-0000000000a9')::int, 0,
  'a non-member''s attempt to add a recipe added nothing');
select is(
  (select count(*) from public.list_items where deleted_at is not null)::int, 0,
  'a non-member''s attempt to clear the list changed nothing');

-- Finishing a shop ------------------------------------------------------------
-- On the list now: the first recipe's garlic and flour (ticked) and its salt (a
-- staple, not ticked), the second recipe's garlic and a typed item (not ticked).

select is(
  public.finish_shopping('60000000-0000-0000-0000-0000000000a1'),
  '60000000-0000-0000-0000-0000000000a1'::uuid,
  'finishing returns the trip');
select is(
  (select count(*) from public.list_items where trip_id = '60000000-0000-0000-0000-0000000000a1')::int, 5,
  'the whole list is filed under the trip, bought or not');
select is(
  (select count(*) from public.list_items
   where trip_id is null and deleted_at is null and recipe_id is not null)::int, 0,
  'no recipe is left on the list');
select is(
  (select count(*) from public.list_items
   where trip_id is null and deleted_at is null and carried_from is not null)::int, 2,
  'what was not ticked is carried over, apart from the staple nobody typed');
select is(
  (select quantity::text || ' ' || unit_code from public.list_items
   where trip_id is null and deleted_at is null and ingredient_id = '20000000-0000-0000-0000-0000000000a1'),
  '3 catel',
  'a carried item keeps its amount');
select is(
  (select bool_and(is_carried) from public.shopping_list_lines where trip_id is null and deleted_at is null),
  true,
  'the view marks carried items');
select is(
  (select finished_by from public.shopping_trips where id = '60000000-0000-0000-0000-0000000000a1'),
  '00000000-0000-0000-0000-0000000000a1'::uuid,
  'the trip records who finished it');

select is(
  (select count(*) from public.recipe_uses where trip_id = '60000000-0000-0000-0000-0000000000a1')::int, 2,
  'a finished list records the recipes that were on it');

select is(
  public.finish_shopping('60000000-0000-0000-0000-0000000000a1'),
  '60000000-0000-0000-0000-0000000000a1'::uuid,
  'a repeated request gets the same answer');
select is(
  (select count(*) from public.list_items where trip_id is null and deleted_at is null)::int, 2,
  'and changes nothing');

select lives_ok(
  $$select public.undo_finish_shopping('60000000-0000-0000-0000-0000000000a1')$$,
  'finishing can be undone');
select is(
  (select count(*) from public.list_items where trip_id is null and deleted_at is null)::int, 5,
  'undoing puts the whole list back');
select is(
  (select count(*) from public.list_items
   where trip_id is null and deleted_at is null and checked_at is not null)::int, 2,
  'with its ticks');
select is(
  (select count(*) from public.list_items where carried_from is not null and deleted_at is null)::int, 0,
  'and takes back what was carried over');
select isnt(
  (select deleted_at from public.shopping_trips where id = '60000000-0000-0000-0000-0000000000a1'),
  null,
  'and retires the trip without deleting it');
select is(
  (select count(*) from public.recipe_uses)::int, 0,
  'a trip that was undone does not count as using its recipes');

insert into public.list_items (ingredient_id) values ('20000000-0000-0000-0000-0000000000a3');
select public.finish_shopping('60000000-0000-0000-0000-0000000000a2');
select is(
  (select count(*) from public.list_items
   where trip_id is null and deleted_at is null and ingredient_id = '20000000-0000-0000-0000-0000000000a3')::int, 2,
  'a staple somebody typed is carried over with the rest of its line');

select public.finish_shopping('60000000-0000-0000-0000-0000000000a3', false);
select is(
  (select count(*) from public.list_items where trip_id is null and deleted_at is null)::int, 0,
  'finishing without keeping leaves the list empty');
select is(
  (select count(*) from public.list_items where trip_id = '60000000-0000-0000-0000-0000000000a3' and checked_at is null)::int, 4,
  'and what was not bought stays on record under the trip');

-- Recipe history ----------------------------------------------------------------
-- The stew was on the second trip. It goes on the list again and the shop is
-- finished. The pasta is put on the list too, but taken off before the shop.

select public.add_recipe_to_list('30000000-0000-0000-0000-0000000000a1', '40000000-0000-0000-0000-0000000000a5');
select public.add_recipe_to_list('30000000-0000-0000-0000-0000000000a2', '40000000-0000-0000-0000-0000000000a6');
update public.list_items set deleted_at = now() where batch_id = '40000000-0000-0000-0000-0000000000a6';
select public.finish_shopping('60000000-0000-0000-0000-0000000000a4', false);
update public.shopping_trips set finished_at = now() + interval '1 day' where id = '60000000-0000-0000-0000-0000000000a4';

select is(
  (select times_used from public.recipe_use_totals where recipe_id = '30000000-0000-0000-0000-0000000000a1'), 2,
  'a recipe that was on two finished lists was used twice');
select is(
  (select last_used_at from public.recipe_use_totals where recipe_id = '30000000-0000-0000-0000-0000000000a1'),
  (select finished_at from public.shopping_trips where id = '60000000-0000-0000-0000-0000000000a4'),
  'and its last use is the later of the two');
select is(
  (select times_used from public.recipe_use_totals where recipe_id = '30000000-0000-0000-0000-0000000000a2'), 1,
  'a recipe taken off the list before the shop is not counted for it');

-- Nothing is lost ---------------------------------------------------------------

update public.list_items set deleted_at = now() where batch_id = '40000000-0000-0000-0000-0000000000a2';
select is(
  (select count(*) from public.list_items where batch_id = '40000000-0000-0000-0000-0000000000a2')::int, 1,
  'taking a recipe off the list keeps its rows');
select throws_ok(
  'delete from public.list_items', '42501', null,
  'a member cannot hard-delete list rows');
select throws_ok(
  'delete from public.shopping_trips', '42501', null,
  'a member cannot hard-delete trips');

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}';
select is(
  (select count(*) from public.recipe_uses)::int, 0,
  'a non-member sees no recipe history');

-- Live sync ---------------------------------------------------------------------

reset role;

select is(
  (select count(*) from pg_publication_tables
   where pubname = 'supabase_realtime' and schemaname = 'public'
     and tablename in ('list_items', 'shopping_trips'))::int, 2,
  'changes to the list are announced for live sync');

select * from finish();

rollback;
