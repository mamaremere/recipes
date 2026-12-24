-- Access rules (D3, D8) and base-unit conversions (D6).
-- Run with: npx supabase test db

begin;

select plan(27);

-- Fixtures, created as the database owner -----------------------------------

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000001', 'member@example.test',      now()),
  ('00000000-0000-0000-0000-000000000002', 'stranger@example.test',    now()),
  ('00000000-0000-0000-0000-000000000003', 'unconfirmed@example.test', null);

insert into public.members (email) values
  ('member@example.test'),
  ('unconfirmed@example.test');

insert into public.ingredients (id, name, base_unit) values
  ('20000000-0000-0000-0000-000000000001', 'Test usturoi', 'catel'),
  ('20000000-0000-0000-0000-000000000002', 'Test făină',   'g'),
  ('20000000-0000-0000-0000-000000000003', 'Test ulei',    'ml'),
  ('20000000-0000-0000-0000-000000000004', 'Test fasole',  'g');

insert into public.ingredient_units (ingredient_id, unit_code, to_base) values
  ('20000000-0000-0000-0000-000000000004', 'conserva', 400);

insert into public.recipes (id, title, status) values
  ('30000000-0000-0000-0000-000000000001', 'Test rețetă', 'published');

insert into public.recipe_ingredients (recipe_id, position, ingredient_id, quantity, unit_code, note) values
  ('30000000-0000-0000-0000-000000000001', 1, '20000000-0000-0000-0000-000000000003', 2,    'lingura', null),
  ('30000000-0000-0000-0000-000000000001', 2, '20000000-0000-0000-0000-000000000002', null, null,      'după gust');

-- Not signed in --------------------------------------------------------------

set local role anon;

select throws_ok(
  'select * from public.recipes', '42501', null,
  'a visitor who is not signed in cannot read recipes');
select throws_ok(
  'select * from public.ingredients', '42501', null,
  'a visitor who is not signed in cannot read the catalog');
select throws_ok(
  'select public.is_member()', '42501', null,
  'a visitor who is not signed in cannot call is_member');

-- Signed in, not on the allow-list ------------------------------------------

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}';

select is(public.is_member(), false, 'an account that is not on the list is not a member');
select is((select count(*) from public.recipes)::int, 0, 'a non-member sees no recipes');
select is((select count(*) from public.ingredients)::int, 0, 'a non-member sees no ingredients');
select is((select count(*) from public.units)::int, 0, 'a non-member sees no units');
select throws_ok(
  $$insert into public.recipes (title) values ('intrus')$$, '42501', null,
  'a non-member cannot add a recipe');
select throws_ok(
  'select * from public.members', '42501', null,
  'a non-member cannot read the allow-list');

-- On the allow-list, but the email was never confirmed ---------------------

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated"}';

select is(public.is_member(), false, 'an unconfirmed email does not count, even when listed');
select is((select count(*) from public.recipes)::int, 0, 'an unconfirmed account sees no recipes');

-- Member ---------------------------------------------------------------------

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}';

select is(public.is_member(), true, 'a listed, confirmed account is a member');
-- Checked by id, not by count: the database may hold real recipes too.
select ok(
  exists (select 1 from public.recipes where id = '30000000-0000-0000-0000-000000000001'),
  'a member sees recipes');
select lives_ok(
  $$insert into public.recipes (id, title) values ('30000000-0000-0000-0000-000000000002', 'Rețeta mea')$$,
  'a member can add a recipe');
select is(
  (select created_by from public.recipes where id = '30000000-0000-0000-0000-000000000002'),
  '00000000-0000-0000-0000-000000000001'::uuid,
  'a new recipe records who added it');
select lives_ok(
  $$update public.recipes set deleted_at = now() where id = '30000000-0000-0000-0000-000000000002'$$,
  'a member can soft-delete a recipe');
select throws_ok(
  $$delete from public.recipes where id = '30000000-0000-0000-0000-000000000002'$$, '42501', null,
  'a member cannot hard-delete a recipe');
select throws_ok(
  $$insert into public.units (code, singular, plural, dimension) values ('x', 'x', 'x', 'count')$$, '42501', null,
  'a member cannot change the unit vocabulary');
select throws_ok(
  'select * from public.members', '42501', null,
  'a member cannot read the allow-list');

-- Conversions to the base unit ----------------------------------------------

select is(
  public.to_base_quantity('20000000-0000-0000-0000-000000000001', 3, 'catel'), 3::numeric,
  'a quantity already in the base unit is unchanged');
select is(
  public.to_base_quantity('20000000-0000-0000-0000-000000000002', 1.5, 'kg'), 1500::numeric,
  'kilograms convert to grams');
select is(
  public.to_base_quantity('20000000-0000-0000-0000-000000000003', 2, 'lingura'), 30::numeric,
  'tablespoons convert to millilitres');
select is(
  public.to_base_quantity('20000000-0000-0000-0000-000000000004', 1, 'conserva'), 400::numeric,
  'an ingredient-specific conversion is used');
select is(
  public.to_base_quantity('20000000-0000-0000-0000-000000000002', 2, 'cana'), null::numeric,
  'cups are not guessed');
select is(
  public.to_base_quantity('20000000-0000-0000-0000-000000000002', 100, 'ml'), null::numeric,
  'volume is not guessed into mass');
select is(
  (select base_quantity from public.recipe_ingredient_lines
    where recipe_id = '30000000-0000-0000-0000-000000000001' and position = 1),
  30::numeric,
  'the lines view exposes the base quantity');
select is(
  (select base_quantity from public.recipe_ingredient_lines
    where recipe_id = '30000000-0000-0000-0000-000000000001' and position = 2),
  null::numeric,
  'a line without a quantity has no base quantity');

select * from finish();

rollback;
