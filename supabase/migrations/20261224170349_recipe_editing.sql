-- Editing recipes (docs/decisions.md D16).
--
-- A recipe is saved as a whole by one function, so a save either happens or
-- does not. What a save replaces is kept: the lines it takes away are retired,
-- not deleted, and the recipe as it stood before is stored as a revision.

-- ---------------------------------------------------------------------------
-- Lines can be retired
-- ---------------------------------------------------------------------------

alter table public.recipe_ingredients add column deleted_at timestamptz;

comment on column public.recipe_ingredients.deleted_at is
  'Set when a later save of the recipe replaced this line.';

-- A recipe's lines are its current ones.
create or replace view public.recipe_ingredient_lines
with (security_invoker = true)
as
select
  ri.id,
  ri.recipe_id,
  ri.position,
  ri.ingredient_id,
  i.name as ingredient_name,
  ri.quantity,
  ri.unit_code,
  ri.note,
  ri.group_label,
  i.base_unit,
  public.to_base_quantity(ri.ingredient_id, ri.quantity, ri.unit_code) as base_quantity
from public.recipe_ingredients ri
join public.ingredients i on i.id = ri.ingredient_id
where ri.deleted_at is null;

create or replace function public.add_recipe_to_list(
  p_recipe_id uuid,
  p_batch_id  uuid default gen_random_uuid()
)
returns uuid
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.list_items where batch_id = p_batch_id) then
    insert into public.list_items (batch_id, recipe_id, ingredient_id, quantity, unit_code)
    select p_batch_id, ri.recipe_id, ri.ingredient_id, ri.quantity, ri.unit_code
    from public.recipe_ingredients ri
    join public.recipes r on r.id = ri.recipe_id
    where ri.recipe_id = p_recipe_id
      and ri.deleted_at is null
      and r.deleted_at is null
    order by ri.position;
  end if;
  return p_batch_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Revisions: the recipe as it was before each save
-- ---------------------------------------------------------------------------

create table public.recipe_revisions (
  id        uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id),
  -- The recipe's row with its current lines under "ingredients".
  snapshot  jsonb not null,
  saved_at  timestamptz not null default now(),
  saved_by  uuid default auth.uid() references auth.users (id) on delete set null
);

comment on table public.recipe_revisions is
  'What a recipe looked like before each save that changed it. Written by save_recipe, never changed afterwards.';

create index recipe_revisions_recipe_idx
  on public.recipe_revisions (recipe_id, saved_at desc);

alter table public.recipe_revisions enable row level security;

revoke all on table public.recipe_revisions from anon, authenticated;
grant select, insert on table public.recipe_revisions to authenticated;

create policy "Members can read recipe revisions"
  on public.recipe_revisions for select to authenticated
  using ((select public.is_member()));
create policy "Members can add recipe revisions"
  on public.recipe_revisions for insert to authenticated
  with check ((select public.is_member()));

-- ---------------------------------------------------------------------------
-- Saving a recipe
-- ---------------------------------------------------------------------------

-- Creates the recipe when the id is new, changes it otherwise.
--
-- p_recipe holds the fields to set. A field that is left out keeps its value,
-- so {"status": "published"} publishes a draft and touches nothing else. A
-- field given as null is cleared.
--
--   title, description, source_url, source_name, video_url, image_url: text
--   servings: a whole number
--   status: 'draft' or 'published' (a new recipe is a draft unless told otherwise)
--   steps: [{"text": "...", "group": "..."}], group optional
--   ingredients: the whole list, in order. Each line names its product by
--     "ingredient_id", or brings one the catalog does not have yet as
--     "new_ingredient": {"name", "section_id", "base_unit", "is_staple"}.
--     The rest of a line: "quantity", "unit_code", "note", "group_label",
--     "original_text".
create function public.save_recipe(
  p_recipe_id uuid,
  p_recipe    jsonb
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  is_new      boolean;
  was_deleted timestamptz;
  line        jsonb;
  place       integer;
  fresh       jsonb;
  product_id  uuid;
begin
  if not public.is_member() then
    raise exception 'Only members can save recipes' using errcode = '42501';
  end if;
  if p_recipe_id is null or p_recipe is null or jsonb_typeof(p_recipe) <> 'object' then
    raise exception 'A recipe needs an id and a JSON object' using errcode = '22023';
  end if;
  if p_recipe ? 'steps' and jsonb_typeof(p_recipe->'steps') <> 'array' then
    raise exception 'steps must be a list' using errcode = '22023';
  end if;
  if p_recipe ? 'ingredients' and jsonb_typeof(p_recipe->'ingredients') <> 'array' then
    raise exception 'ingredients must be a list' using errcode = '22023';
  end if;

  select r.deleted_at into was_deleted
  from public.recipes r
  where r.id = p_recipe_id
  for update;
  is_new := not found;

  if was_deleted is not null then
    raise exception 'This recipe was deleted' using errcode = '22023';
  end if;

  if is_new then
    insert into public.recipes
      (id, title, description, source_url, source_name, video_url, image_url, servings, status)
    values (
      p_recipe_id,
      trim(p_recipe->>'title'),
      nullif(trim(p_recipe->>'description'), ''),
      nullif(trim(p_recipe->>'source_url'), ''),
      nullif(trim(p_recipe->>'source_name'), ''),
      nullif(trim(p_recipe->>'video_url'), ''),
      nullif(trim(p_recipe->>'image_url'), ''),
      (p_recipe->>'servings')::integer,
      coalesce(p_recipe->>'status', 'draft')
    );
  else
    insert into public.recipe_revisions (recipe_id, snapshot)
    select
      r.id,
      to_jsonb(r) || jsonb_build_object('ingredients', coalesce((
        select jsonb_agg(to_jsonb(ri) order by ri.position, ri.id)
        from public.recipe_ingredients ri
        where ri.recipe_id = r.id and ri.deleted_at is null
      ), '[]'::jsonb))
    from public.recipes r
    where r.id = p_recipe_id;

    update public.recipes r set
      title       = case when p_recipe ? 'title'       then trim(p_recipe->>'title') else r.title end,
      description = case when p_recipe ? 'description' then nullif(trim(p_recipe->>'description'), '') else r.description end,
      source_url  = case when p_recipe ? 'source_url'  then nullif(trim(p_recipe->>'source_url'), '') else r.source_url end,
      source_name = case when p_recipe ? 'source_name' then nullif(trim(p_recipe->>'source_name'), '') else r.source_name end,
      video_url   = case when p_recipe ? 'video_url'   then nullif(trim(p_recipe->>'video_url'), '') else r.video_url end,
      image_url   = case when p_recipe ? 'image_url'   then nullif(trim(p_recipe->>'image_url'), '') else r.image_url end,
      servings    = case when p_recipe ? 'servings'    then (p_recipe->>'servings')::integer else r.servings end,
      status      = case when p_recipe ? 'status'      then p_recipe->>'status' else r.status end
    where r.id = p_recipe_id;
  end if;

  -- Steps without text are dropped, and a step keeps "group" only when it has one.
  if p_recipe ? 'steps' then
    update public.recipes r set steps = (
      select coalesce(jsonb_agg(
        jsonb_strip_nulls(jsonb_build_object(
          'text', trim(step.value->>'text'),
          'group', nullif(trim(step.value->>'group'), '')))
        order by step.ordinality), '[]'::jsonb)
      from jsonb_array_elements(p_recipe->'steps') with ordinality as step
      where nullif(trim(step.value->>'text'), '') is not null
    )
    where r.id = p_recipe_id;
  end if;

  if p_recipe ? 'ingredients' then
    update public.recipe_ingredients ri set deleted_at = now()
    where ri.recipe_id = p_recipe_id and ri.deleted_at is null;

    for line, place in
      select item.value, item.ordinality::integer
      from jsonb_array_elements(p_recipe->'ingredients') with ordinality as item
      order by item.ordinality
    loop
      product_id := (line->>'ingredient_id')::uuid;
      fresh := line->'new_ingredient';

      if product_id is null and jsonb_typeof(fresh) = 'object' then
        -- A product the catalog does not have yet. If it turns out to have it
        -- under the same name, that one is used.
        select i.id into product_id
        from public.ingredients i
        where lower(i.name) = lower(trim(fresh->>'name')) and i.deleted_at is null;

        if product_id is null then
          insert into public.ingredients (name, section_id, base_unit, is_staple)
          values (
            trim(fresh->>'name'),
            (fresh->>'section_id')::uuid,
            fresh->>'base_unit',
            coalesce((fresh->>'is_staple')::boolean, false)
          )
          returning id into product_id;
        end if;
      end if;

      if product_id is null then
        raise exception 'Ingredient line % names no product', place using errcode = '22023';
      end if;

      insert into public.recipe_ingredients
        (recipe_id, position, ingredient_id, quantity, unit_code, note, group_label, original_text)
      values (
        p_recipe_id,
        place,
        product_id,
        (line->>'quantity')::numeric,
        nullif(trim(line->>'unit_code'), ''),
        nullif(trim(line->>'note'), ''),
        nullif(trim(line->>'group_label'), ''),
        nullif(trim(line->>'original_text'), '')
      );
    end loop;
  end if;

  return p_recipe_id;
end;
$$;

revoke all on function public.save_recipe(uuid, jsonb) from public, anon;
grant execute on function public.save_recipe(uuid, jsonb) to authenticated;
