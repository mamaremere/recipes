-- Shopping list (Phase 2; docs/decisions.md D7 and D8).
--
-- There is one running list. Each row of list_items is one contribution to it:
-- what a recipe needs of one ingredient, or an item typed by hand. The app
-- groups the rows by ingredient to show one line per product.
--
-- A row leaves the list in one of two ways, and neither removes it:
--   deleted_at  it was taken off the list (undo clears the column again)
--   trip_id     it was bought, and "finish shopping" filed it under a trip

-- ---------------------------------------------------------------------------
-- Trips: finished shops
-- ---------------------------------------------------------------------------

create table public.shopping_trips (
  id          uuid primary key default gen_random_uuid(),
  finished_at timestamptz not null default now(),
  finished_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  -- Set when "finish shopping" is undone. The trip's rows go back on the list.
  deleted_at  timestamptz
);

comment on table public.shopping_trips is
  'A finished shop. Its items are the list_items rows that point to it.';

create trigger shopping_trips_set_updated_at
  before update on public.shopping_trips
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- List items: contributions to the list
-- ---------------------------------------------------------------------------

create table public.list_items (
  id            uuid primary key default gen_random_uuid(),
  -- Rows added by one action share a batch: all the lines of one recipe, or
  -- one hand-typed item. Taking a recipe off the list removes its batch.
  batch_id      uuid not null default gen_random_uuid(),
  -- A catalog ingredient, or free text for something the catalog does not have.
  ingredient_id uuid references public.ingredients (id),
  label         text check (length(trim(label)) > 0),
  -- The recipe this row comes from. Empty for hand-typed items.
  recipe_id     uuid references public.recipes (id),
  -- Copied from the recipe line when it is added, so a later edit of the
  -- recipe does not change a list that is already being shopped.
  quantity      numeric check (quantity > 0),
  unit_code     text references public.units (code),
  added_by      uuid default auth.uid() references auth.users (id) on delete set null,
  checked_at    timestamptz,
  checked_by    uuid references auth.users (id) on delete set null,
  trip_id       uuid references public.shopping_trips (id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  constraint list_items_names_one_thing
    check ((ingredient_id is null) <> (label is null)),
  constraint list_items_quantity_and_unit_together
    check ((quantity is null) = (unit_code is null)),
  constraint list_items_recipe_rows_use_the_catalog
    check (recipe_id is null or ingredient_id is not null),
  constraint list_items_only_bought_rows_are_filed
    check (trip_id is null or checked_at is not null)
);

comment on table public.list_items is
  'One contribution to the shopping list: a recipe''s need for an ingredient, or a hand-typed item. Never deleted: see deleted_at and trip_id.';

-- The current list: rows that are neither taken off nor filed under a trip.
create index list_items_current_idx
  on public.list_items (ingredient_id)
  where trip_id is null and deleted_at is null;

create index list_items_trip_idx on public.list_items (trip_id) where trip_id is not null;
create index list_items_batch_idx on public.list_items (batch_id);

create trigger list_items_set_updated_at
  before update on public.list_items
  for each row execute function public.set_updated_at();

-- Who ticked a row is recorded here, not taken from the request.
create function public.list_items_stamp_check()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.checked_at is null then
    new.checked_by := null;
  elsif tg_op = 'INSERT' or old.checked_at is null then
    new.checked_by := (select auth.uid());
  else
    new.checked_by := old.checked_by;
  end if;
  return new;
end;
$$;

revoke all on function public.list_items_stamp_check() from public, anon, authenticated;

create trigger list_items_stamp_check
  before insert or update on public.list_items
  for each row execute function public.list_items_stamp_check();

-- ---------------------------------------------------------------------------
-- What the list screen reads
-- ---------------------------------------------------------------------------

-- Every list row with the names it needs and its quantity in the ingredient's
-- base unit. The app filters it: the current list, or one trip.
create view public.shopping_list_lines
with (security_invoker = true)
as
select
  li.id,
  li.batch_id,
  li.ingredient_id,
  li.label,
  coalesce(i.name, li.label) as name,
  li.recipe_id,
  r.title as recipe_title,
  li.quantity,
  li.unit_code,
  i.base_unit,
  public.to_base_quantity(li.ingredient_id, li.quantity, li.unit_code) as base_quantity,
  coalesce(i.is_staple, false) as is_staple,
  s.id as section_id,
  s.name as section_name,
  s.position as section_position,
  li.checked_at,
  li.trip_id,
  li.created_at,
  li.deleted_at
from public.list_items li
left join public.ingredients i on i.id = li.ingredient_id
left join public.store_sections s on s.id = i.section_id and s.deleted_at is null
left join public.recipes r on r.id = li.recipe_id;

-- ---------------------------------------------------------------------------
-- Actions that touch several rows at once
-- ---------------------------------------------------------------------------

-- Puts every ingredient line of a recipe on the list as one batch. The caller
-- may pass the batch id, which makes a retry after a lost reply harmless.
create function public.add_recipe_to_list(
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
      and r.deleted_at is null
    order by ri.position;
  end if;
  return p_batch_id;
end;
$$;

-- Files every ticked row of the current list under a new trip. Rows that are
-- not ticked stay on the list. Returns null when nothing is ticked.
create function public.finish_shopping(p_trip_id uuid default gen_random_uuid())
returns uuid
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.list_items
    where trip_id is null and deleted_at is null and checked_at is not null
  ) then
    return null;
  end if;

  insert into public.shopping_trips (id) values (p_trip_id)
  on conflict (id) do nothing;

  update public.list_items
  set trip_id = p_trip_id
  where trip_id is null and deleted_at is null and checked_at is not null;

  return p_trip_id;
end;
$$;

-- Puts a trip's rows back on the list, still ticked, and retires the trip.
create function public.undo_finish_shopping(p_trip_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.list_items set trip_id = null where trip_id = p_trip_id;
  update public.shopping_trips set deleted_at = now() where id = p_trip_id and deleted_at is null;
end;
$$;

revoke all on function public.add_recipe_to_list(uuid, uuid) from public, anon;
revoke all on function public.finish_shopping(uuid) from public, anon;
revoke all on function public.undo_finish_shopping(uuid) from public, anon;
grant execute on function public.add_recipe_to_list(uuid, uuid) to authenticated;
grant execute on function public.finish_shopping(uuid) to authenticated;
grant execute on function public.undo_finish_shopping(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Access rules
-- ---------------------------------------------------------------------------

alter table public.shopping_trips enable row level security;
alter table public.list_items     enable row level security;

revoke all on table
  public.shopping_trips,
  public.list_items,
  public.shopping_list_lines
from anon, authenticated;

-- As everywhere else, DELETE is never granted. The functions above run as the
-- caller, so these rules apply inside them too.
grant select on table public.shopping_list_lines to authenticated;
grant select, insert, update on table
  public.shopping_trips,
  public.list_items
to authenticated;

create policy "Members can read trips"
  on public.shopping_trips for select to authenticated
  using ((select public.is_member()));
create policy "Members can add trips"
  on public.shopping_trips for insert to authenticated
  with check ((select public.is_member()));
create policy "Members can change trips"
  on public.shopping_trips for update to authenticated
  using ((select public.is_member()))
  with check ((select public.is_member()));

create policy "Members can read the list"
  on public.list_items for select to authenticated
  using ((select public.is_member()));
create policy "Members can add to the list"
  on public.list_items for insert to authenticated
  with check ((select public.is_member()));
create policy "Members can change the list"
  on public.list_items for update to authenticated
  using ((select public.is_member()))
  with check ((select public.is_member()));

-- ---------------------------------------------------------------------------
-- Live sync
-- ---------------------------------------------------------------------------

-- Changes to these tables are announced to signed-in members, which is how a
-- tick on one phone reaches the other. Row-level security applies there too.
alter publication supabase_realtime add table public.list_items, public.shopping_trips;
