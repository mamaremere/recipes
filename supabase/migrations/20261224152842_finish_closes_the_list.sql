-- "Finish shopping" closes the whole list (docs/decisions.md D14).
--
-- Until now it filed only the ticked rows. Whatever was not ticked stayed, and
-- with it the mark on every recipe, because the cupboard staples of a recipe
-- are checked at home and never ticked in the store.
--
-- Now the trip is the list as it stood when the shop was finished. Every row
-- is filed under it: a ticked row was bought, an unticked one was not. What was
-- not bought can be carried over, as plain items that belong to no recipe.

-- A filed row no longer has to be a bought one.
alter table public.list_items
  drop constraint list_items_only_bought_rows_are_filed;

alter table public.list_items
  add column carried_from uuid references public.list_items (id);

comment on column public.list_items.carried_from is
  'For an item carried over from a finished shop: the row that was not bought then.';

create index list_items_carried_from_idx
  on public.list_items (carried_from)
  where carried_from is not null;

-- The list screen says which items are left from last time.
create or replace view public.shopping_list_lines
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
  li.deleted_at,
  li.carried_from is not null as is_carried
from public.list_items li
left join public.ingredients i on i.id = li.ingredient_id
left join public.store_sections s on s.id = i.section_id and s.deleted_at is null
left join public.recipes r on r.id = li.recipe_id;

-- Files the whole current list under a new trip and returns the trip, or null
-- when the list is empty.
--
-- With p_keep_unticked, what was not ticked comes back as plain items. The
-- staples of the "check at home" block do not: those are the staple rows whose
-- product nobody typed by hand, which is the rule the list screen uses too.
--
-- The caller may pass the trip id, which makes a retry after a lost reply
-- harmless. Keeping is the default, so a copy of the app from before this
-- change, which sends no second argument, cannot make anything disappear.
drop function public.finish_shopping(uuid);

create function public.finish_shopping(
  p_trip_id       uuid default gen_random_uuid(),
  p_keep_unticked boolean default true
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  filed integer;
begin
  -- A repeat of a request whose reply was lost: the work is already done.
  if exists (select 1 from public.shopping_trips where id = p_trip_id) then
    return p_trip_id;
  end if;

  if not exists (
    select 1 from public.list_items where trip_id is null and deleted_at is null
  ) then
    return null;
  end if;

  insert into public.shopping_trips (id) values (p_trip_id);

  update public.list_items
  set trip_id = p_trip_id
  where trip_id is null and deleted_at is null;
  get diagnostics filed = row_count;

  -- The other phone finished the same list a moment earlier.
  if filed = 0 then
    update public.shopping_trips set deleted_at = now() where id = p_trip_id;
    return null;
  end if;

  if p_keep_unticked then
    insert into public.list_items (ingredient_id, label, quantity, unit_code, carried_from)
    select li.ingredient_id, li.label, li.quantity, li.unit_code, li.id
    from public.list_items li
    left join public.ingredients i on i.id = li.ingredient_id
    where li.trip_id = p_trip_id
      and li.checked_at is null
      and not (
        coalesce(i.is_staple, false)
        and not exists (
          select 1 from public.list_items typed
          where typed.trip_id = p_trip_id
            and typed.ingredient_id = li.ingredient_id
            and typed.recipe_id is null
        )
      )
    order by li.created_at, li.id;
  end if;

  return p_trip_id;
end;
$$;

revoke all on function public.finish_shopping(uuid, boolean) from public, anon;
grant execute on function public.finish_shopping(uuid, boolean) to authenticated;

-- Puts a trip's rows back on the list as they were, takes back what was
-- carried over from it, and retires the trip.
create or replace function public.undo_finish_shopping(p_trip_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.list_items carried
  set deleted_at = now()
  from public.list_items original
  where carried.carried_from = original.id
    and original.trip_id = p_trip_id
    and carried.trip_id is null
    and carried.deleted_at is null;

  update public.list_items set trip_id = null where trip_id = p_trip_id;
  update public.shopping_trips set deleted_at = now() where id = p_trip_id and deleted_at is null;
end;
$$;
