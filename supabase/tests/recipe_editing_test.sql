-- Saving recipes (D16): one function, nothing lost by a save.
-- Run with: npx supabase test db

begin;

select plan(31);

-- Fixtures, created as the database owner -----------------------------------

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000b1', 'member@example.test',   now()),
  ('00000000-0000-0000-0000-0000000000b2', 'stranger@example.test', now());

insert into public.members (email) values ('member@example.test');

insert into public.store_sections (id, name, position) values
  ('10000000-0000-0000-0000-0000000000b1', 'Test raion', 999);

insert into public.ingredients (id, name, base_unit) values
  ('20000000-0000-0000-0000-0000000000b1', 'Test usturoi', 'catel'),
  ('20000000-0000-0000-0000-0000000000b2', 'Test făină',   'g');

-- Not signed in --------------------------------------------------------------

set local role anon;

select throws_ok(
  $$select public.save_recipe('30000000-0000-0000-0000-0000000000b1', '{"title":"intrus"}')$$,
  '42501', null,
  'a visitor who is not signed in cannot save a recipe');
select throws_ok(
  'select * from public.recipe_revisions', '42501', null,
  'a visitor who is not signed in cannot read revisions');

-- Signed in, not on the allow-list ------------------------------------------

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';

select throws_ok(
  $$select public.save_recipe('30000000-0000-0000-0000-0000000000b1', '{"title":"intrus"}')$$,
  '42501', 'Only members can save recipes',
  'a non-member cannot save a recipe');

-- A member adds a recipe ------------------------------------------------------

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';

select is(
  public.save_recipe('30000000-0000-0000-0000-0000000000b1', $json${
    "title": "  Test tocană  ",
    "servings": 4,
    "source_url": "https://example.test/tocana",
    "steps": [
      {"text": "Toacă usturoiul.", "group": "Pentru sos"},
      {"text": "   "},
      {"text": "Amestecă făina.", "group": ""}
    ],
    "ingredients": [
      {"ingredient_id": "20000000-0000-0000-0000-0000000000b1", "quantity": 3, "unit_code": "catel",
       "note": "tocat", "group_label": "Pentru sos", "original_text": "3 cloves garlic, minced"},
      {"new_ingredient": {"name": "Test boia", "section_id": "10000000-0000-0000-0000-0000000000b1",
                          "base_unit": "g", "is_staple": true},
       "quantity": 5, "unit_code": "g"}
    ]
  }$json$),
  '30000000-0000-0000-0000-0000000000b1'::uuid,
  'saving with a new id creates the recipe');

select is(
  (select title || '|' || status || '|' || servings from public.recipes
   where id = '30000000-0000-0000-0000-0000000000b1'),
  'Test tocană|draft|4',
  'a new recipe is a draft, with its title trimmed');
select is(
  (select created_by from public.recipes where id = '30000000-0000-0000-0000-0000000000b1'),
  '00000000-0000-0000-0000-0000000000b1'::uuid,
  'and it records who added it');
select is(
  (select steps from public.recipes where id = '30000000-0000-0000-0000-0000000000b1'),
  '[{"text": "Toacă usturoiul.", "group": "Pentru sos"}, {"text": "Amestecă făina."}]'::jsonb,
  'steps without text are dropped, and an empty group is left out');
select is(
  (select string_agg(position || ':' || ingredient_name || ':' || quantity || ' ' || unit_code, ', ' order by position)
   from public.recipe_ingredient_lines where recipe_id = '30000000-0000-0000-0000-0000000000b1'),
  '1:Test usturoi:3 catel, 2:Test boia:5 g',
  'the lines are saved in order');
select is(
  (select original_text from public.recipe_ingredients
   where recipe_id = '30000000-0000-0000-0000-0000000000b1' and position = 1),
  '3 cloves garlic, minced',
  'the source''s wording stays with the line');
select is(
  (select base_unit || '|' || is_staple || '|' || section_id from public.ingredients where name = 'Test boia'),
  'g|true|10000000-0000-0000-0000-0000000000b1',
  'a product the catalog did not have is added to it');
select is(
  (select count(*) from public.recipe_revisions)::int, 0,
  'a new recipe has no revision');

-- The member changes it -------------------------------------------------------

select public.save_recipe('30000000-0000-0000-0000-0000000000b1', $json${
  "title": "Test tocană de vită",
  "description": "Cu sos.",
  "ingredients": [
    {"new_ingredient": {"name": "test BOIA", "base_unit": "ml"}, "quantity": 10, "unit_code": "g"},
    {"ingredient_id": "20000000-0000-0000-0000-0000000000b2"}
  ]
}$json$);

select is(
  (select title || '|' || description || '|' || servings || '|' || source_url from public.recipes
   where id = '30000000-0000-0000-0000-0000000000b1'),
  'Test tocană de vită|Cu sos.|4|https://example.test/tocana',
  'a save changes the fields it names and keeps the others');
select is(
  (select jsonb_array_length(steps) from public.recipes where id = '30000000-0000-0000-0000-0000000000b1'), 2,
  'steps that were not sent stay as they were');
select is(
  (select string_agg(position || ':' || ingredient_name || ':' || coalesce(quantity::text, '-'), ', ' order by position)
   from public.recipe_ingredient_lines where recipe_id = '30000000-0000-0000-0000-0000000000b1'),
  '1:Test boia:10, 2:Test făină:-',
  'the new list of lines replaces the old one');
select is(
  (select count(*) from public.ingredients where lower(name) = 'test boia')::int, 1,
  'a new product with a name the catalog already has uses that entry');
select is(
  (select base_unit from public.ingredients where name = 'Test boia'), 'g',
  'and leaves the entry as it was');
select is(
  (select count(*) from public.recipe_ingredients
   where recipe_id = '30000000-0000-0000-0000-0000000000b1' and deleted_at is not null)::int, 2,
  'the replaced lines are retired, not deleted');
select is(
  (select count(*) from public.recipe_revisions where recipe_id = '30000000-0000-0000-0000-0000000000b1')::int, 1,
  'the save keeps the recipe as it was before');
select is(
  (select (snapshot->>'title') || '|' || jsonb_array_length(snapshot->'ingredients')
          || '|' || jsonb_array_length(snapshot->'steps')
   from public.recipe_revisions where recipe_id = '30000000-0000-0000-0000-0000000000b1'),
  'Test tocană|2|2',
  'with its title, lines and steps');
select is(
  (select saved_by from public.recipe_revisions where recipe_id = '30000000-0000-0000-0000-0000000000b1'),
  '00000000-0000-0000-0000-0000000000b1'::uuid,
  'and who made the change');

-- Publishing, clearing a field -----------------------------------------------

select public.save_recipe('30000000-0000-0000-0000-0000000000b1', '{"status": "published", "description": null}');

select is(
  (select status || '|' || title || '|' || coalesce(description, '(none)') from public.recipes
   where id = '30000000-0000-0000-0000-0000000000b1'),
  'published|Test tocană de vită|(none)',
  'a save with only the status publishes the recipe, and a field sent as null is cleared');
select is(
  (select count(*) from public.recipe_ingredient_lines where recipe_id = '30000000-0000-0000-0000-0000000000b1')::int, 2,
  'lines that were not sent stay as they were');

-- The shopping list takes the current lines only -----------------------------

select public.add_recipe_to_list('30000000-0000-0000-0000-0000000000b1', '40000000-0000-0000-0000-0000000000b1');
select is(
  (select count(*) from public.list_items where batch_id = '40000000-0000-0000-0000-0000000000b1')::int, 2,
  'putting the recipe on the list takes its current lines, not the retired ones');

-- What is refused ------------------------------------------------------------

select throws_ok(
  $$select public.save_recipe('30000000-0000-0000-0000-0000000000b1', '{"ingredients": [{"quantity": 2, "unit_code": "g"}]}')$$,
  '22023', 'Ingredient line 1 names no product',
  'a line that names no product is refused');
select is(
  (select count(*) from public.recipe_ingredient_lines where recipe_id = '30000000-0000-0000-0000-0000000000b1')::int, 2,
  'and a refused save changes nothing');
select throws_ok(
  $$select public.save_recipe('30000000-0000-0000-0000-0000000000b1', '{"ingredients": [{"ingredient_id": "20000000-0000-0000-0000-0000000000b2", "quantity": 2}]}')$$,
  '23514', null,
  'a quantity without a unit is refused');
select throws_ok(
  $$select public.save_recipe('30000000-0000-0000-0000-0000000000b2', '{"description": "fără titlu"}')$$,
  '23502', null,
  'a new recipe needs a title');
select throws_ok(
  $$delete from public.recipe_revisions$$, '42501', null,
  'a member cannot delete revisions');
select throws_ok(
  $$update public.recipe_revisions set snapshot = '{}'$$, '42501', null,
  'a member cannot rewrite revisions');

update public.recipes set deleted_at = now() where id = '30000000-0000-0000-0000-0000000000b1';
select throws_ok(
  $$select public.save_recipe('30000000-0000-0000-0000-0000000000b1', '{"title": "înapoi"}')$$,
  '22023', 'This recipe was deleted',
  'a deleted recipe cannot be saved over');

-- A signed-in stranger sees none of it ----------------------------------------

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select is(
  (select count(*) from public.recipe_revisions)::int, 0,
  'a non-member sees no revisions');

select * from finish();

rollback;
