-- Recipe history (docs/decisions.md D15): when a recipe was last chosen.
--
-- Nothing new is stored. A recipe was used when it was on a list that got
-- finished, and every list row already remembers its recipe and its trip.

-- One row for each recipe on each finished list. A recipe that was put on the
-- list and taken off again before the shop does not count, and neither does a
-- trip that was undone.
create view public.recipe_uses
with (security_invoker = true)
as
select distinct
  li.recipe_id,
  r.title as recipe_title,
  li.trip_id,
  t.finished_at
from public.list_items li
join public.shopping_trips t on t.id = li.trip_id and t.deleted_at is null
join public.recipes r on r.id = li.recipe_id
where li.deleted_at is null;

-- For each recipe: how many finished lists it was on, and when the last was.
create view public.recipe_use_totals
with (security_invoker = true)
as
select
  recipe_id,
  count(*)::integer as times_used,
  max(finished_at) as last_used_at
from public.recipe_uses
group by recipe_id;

-- Both views run as the caller, so the rules of the tables beneath them apply.
revoke all on table public.recipe_uses, public.recipe_use_totals from anon, authenticated;
grant select on table public.recipe_uses, public.recipe_use_totals to authenticated;
