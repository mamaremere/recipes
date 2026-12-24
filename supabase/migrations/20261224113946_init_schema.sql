-- Initial schema for the recipe book (Phase 1).
--
-- Access model (docs/decisions.md, D3): nothing is readable without signing in,
-- and only accounts listed in public.members can read or write anything.
--
-- Data safety (D8): the app never deletes rows. Tables that hold something a
-- person typed have a deleted_at column, and no API role is granted DELETE.

-- ---------------------------------------------------------------------------
-- Members: the allow-list
-- ---------------------------------------------------------------------------

create table public.members (
  email      text primary key,
  created_at timestamptz not null default now(),
  constraint members_email_is_lowercase check (email = lower(email))
);

comment on table public.members is
  'Accounts allowed to use the app. Rows are added by hand in the Supabase dashboard. No API role can read or write this table.';

alter table public.members enable row level security;
revoke all on table public.members from anon, authenticated;

-- True when the signed-in account has a confirmed email address that is on the
-- allow-list. Every access rule below calls this.
create function public.is_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    join public.members m on m.email = lower(u.email)
    where u.id = (select auth.uid())
      and u.email_confirmed_at is not null
  );
$$;

comment on function public.is_member() is
  'True when the signed-in account has a confirmed email that is listed in public.members.';

revoke all on function public.is_member() from public, anon;
grant execute on function public.is_member() to authenticated;

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.set_updated_at() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Units: the fixed vocabulary recipes may measure in
-- ---------------------------------------------------------------------------

create table public.units (
  code      text primary key,
  singular  text not null,
  plural    text not null,
  dimension text not null check (dimension in ('mass', 'volume', 'count')),
  -- Grams per unit for mass, millilitres per unit for volume. Count units have
  -- no general conversion: a clove or a slice weighs what the ingredient says.
  to_base   numeric check (to_base > 0),
  constraint units_count_has_no_general_conversion
    check ((dimension = 'count') = (to_base is null))
);

comment on table public.units is
  'Units a recipe line may use. Changed only by migrations, so the app and the importer share one spelling of each unit.';

insert into public.units (code, singular, plural, dimension, to_base) values
  ('g',         'g',         'g',         'mass',   1),
  ('kg',        'kg',        'kg',        'mass',   1000),
  ('ml',        'ml',        'ml',        'volume', 1),
  ('l',         'l',         'l',         'volume', 1000),
  ('lingurita', 'linguriță', 'lingurițe', 'volume', 5),
  ('lingura',   'lingură',   'linguri',   'volume', 15),
  ('buc',       'buc.',      'buc.',      'count',  null),
  ('catel',     'cățel',     'căței',     'count',  null),
  ('capatana',  'căpățână',  'căpățâni',  'count',  null),
  ('felie',     'felie',     'felii',     'count',  null),
  ('fir',       'fir',       'fire',      'count',  null),
  ('tulpina',   'tulpină',   'tulpini',   'count',  null),
  ('legatura',  'legătură',  'legături',  'count',  null),
  ('conserva',  'conservă',  'conserve',  'count',  null),
  -- A cup is 240 or 250 ml depending on the country, so it gets no general
  -- conversion. Lines in cups stay visible until a person converts them.
  ('cana',      'cană',      'căni',      'count',  null);

-- ---------------------------------------------------------------------------
-- Store sections: departments of the store, in walking order
-- ---------------------------------------------------------------------------

create table public.store_sections (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(trim(name)) > 0),
  position   integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create unique index store_sections_name_key
  on public.store_sections (lower(name))
  where deleted_at is null;

create trigger store_sections_set_updated_at
  before update on public.store_sections
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Ingredient catalog (D6)
-- ---------------------------------------------------------------------------

create table public.ingredients (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(trim(name)) > 0),
  aliases    text[] not null default '{}',
  section_id uuid references public.store_sections (id),
  -- Quantities of this ingredient are summed in this unit.
  base_unit  text not null references public.units (code),
  -- Normally in the cupboard: listed apart on the shopping list.
  is_staple  boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

comment on table public.ingredients is
  'One row per thing that is bought as one product. Every recipe line points here, which is what lets the shopping list merge lines exactly.';

create unique index ingredients_name_key
  on public.ingredients (lower(name))
  where deleted_at is null;

create index ingredients_section_id_idx on public.ingredients (section_id);

create trigger ingredients_set_updated_at
  before update on public.ingredients
  for each row execute function public.set_updated_at();

-- Conversions that hold for one ingredient only: a can of black beans in grams.
create table public.ingredient_units (
  ingredient_id uuid not null references public.ingredients (id) on delete cascade,
  unit_code     text not null references public.units (code),
  -- How many of the ingredient's base unit one of this unit is.
  to_base       numeric not null check (to_base > 0),
  created_at    timestamptz not null default now(),
  primary key (ingredient_id, unit_code)
);

-- ---------------------------------------------------------------------------
-- Recipes
-- ---------------------------------------------------------------------------

create table public.recipes (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (length(trim(title)) > 0),
  description text,
  source_url  text,
  source_name text,
  video_url   text,
  image_url   text,
  servings    integer check (servings > 0),
  -- Ordered list of {"text": "...", "group": "..."}; group is optional.
  steps       jsonb not null default '[]'::jsonb check (jsonb_typeof(steps) = 'array'),
  status      text not null default 'draft' check (status in ('draft', 'published')),
  created_by  uuid default auth.uid() references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);

create index recipes_listing_idx
  on public.recipes (status, title)
  where deleted_at is null;

create trigger recipes_set_updated_at
  before update on public.recipes
  for each row execute function public.set_updated_at();

create table public.recipe_ingredients (
  id            uuid primary key default gen_random_uuid(),
  recipe_id     uuid not null references public.recipes (id) on delete cascade,
  position      integer not null,
  ingredient_id uuid not null references public.ingredients (id),
  -- Both empty for "după gust" and "pentru servire" lines.
  quantity      numeric check (quantity > 0),
  unit_code     text references public.units (code),
  -- Preparation or use: "tocat mărunt", "pentru servire".
  note          text,
  -- Heading inside the ingredient list: "Pentru sos".
  group_label   text,
  -- The line as the source wrote it, before translation and conversion.
  original_text text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint recipe_ingredients_quantity_and_unit_together
    check ((quantity is null) = (unit_code is null))
);

create index recipe_ingredients_recipe_idx
  on public.recipe_ingredients (recipe_id, position);

create index recipe_ingredients_ingredient_idx
  on public.recipe_ingredients (ingredient_id);

create trigger recipe_ingredients_set_updated_at
  before update on public.recipe_ingredients
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Base quantities
-- ---------------------------------------------------------------------------

-- A quantity expressed in the ingredient's base unit, or null when no
-- conversion is known. Null is deliberate: a quantity is never guessed (D6).
create function public.to_base_quantity(
  p_ingredient_id uuid,
  p_quantity      numeric,
  p_unit_code     text
)
returns numeric
language sql
stable
set search_path = ''
as $$
  select case
    when p_quantity is null or p_unit_code is null then null
    when p_unit_code = i.base_unit then p_quantity
    when iu.to_base is not null then p_quantity * iu.to_base
    when u.dimension = b.dimension and u.to_base is not null and b.to_base is not null
      then p_quantity * u.to_base / b.to_base
    else null
  end
  from public.ingredients i
  join public.units b on b.code = i.base_unit
  left join public.units u on u.code = p_unit_code
  left join public.ingredient_units iu
    on iu.ingredient_id = i.id and iu.unit_code = p_unit_code
  where i.id = p_ingredient_id;
$$;

revoke all on function public.to_base_quantity(uuid, numeric, text) from public, anon;
grant execute on function public.to_base_quantity(uuid, numeric, text) to authenticated;

-- Recipe lines with the ingredient's name and the quantity in its base unit.
create view public.recipe_ingredient_lines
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
join public.ingredients i on i.id = ri.ingredient_id;

-- ---------------------------------------------------------------------------
-- Access rules
-- ---------------------------------------------------------------------------

alter table public.units              enable row level security;
alter table public.store_sections     enable row level security;
alter table public.ingredients        enable row level security;
alter table public.ingredient_units   enable row level security;
alter table public.recipes            enable row level security;
alter table public.recipe_ingredients enable row level security;

-- Start from nothing, then grant exactly what the app uses. DELETE is never granted.
revoke all on table
  public.units,
  public.store_sections,
  public.ingredients,
  public.ingredient_units,
  public.recipes,
  public.recipe_ingredients,
  public.recipe_ingredient_lines
from anon, authenticated;

grant select on table public.units to authenticated;
grant select on table public.recipe_ingredient_lines to authenticated;
grant select, insert, update on table
  public.store_sections,
  public.ingredients,
  public.ingredient_units,
  public.recipes,
  public.recipe_ingredients
to authenticated;

create policy "Members can read units"
  on public.units for select to authenticated
  using ((select public.is_member()));

create policy "Members can read store sections"
  on public.store_sections for select to authenticated
  using ((select public.is_member()));
create policy "Members can add store sections"
  on public.store_sections for insert to authenticated
  with check ((select public.is_member()));
create policy "Members can change store sections"
  on public.store_sections for update to authenticated
  using ((select public.is_member()))
  with check ((select public.is_member()));

create policy "Members can read ingredients"
  on public.ingredients for select to authenticated
  using ((select public.is_member()));
create policy "Members can add ingredients"
  on public.ingredients for insert to authenticated
  with check ((select public.is_member()));
create policy "Members can change ingredients"
  on public.ingredients for update to authenticated
  using ((select public.is_member()))
  with check ((select public.is_member()));

create policy "Members can read ingredient units"
  on public.ingredient_units for select to authenticated
  using ((select public.is_member()));
create policy "Members can add ingredient units"
  on public.ingredient_units for insert to authenticated
  with check ((select public.is_member()));
create policy "Members can change ingredient units"
  on public.ingredient_units for update to authenticated
  using ((select public.is_member()))
  with check ((select public.is_member()));

create policy "Members can read recipes"
  on public.recipes for select to authenticated
  using ((select public.is_member()));
create policy "Members can add recipes"
  on public.recipes for insert to authenticated
  with check ((select public.is_member()));
create policy "Members can change recipes"
  on public.recipes for update to authenticated
  using ((select public.is_member()))
  with check ((select public.is_member()));

create policy "Members can read recipe ingredients"
  on public.recipe_ingredients for select to authenticated
  using ((select public.is_member()));
create policy "Members can add recipe ingredients"
  on public.recipe_ingredients for insert to authenticated
  with check ((select public.is_member()));
create policy "Members can change recipe ingredients"
  on public.recipe_ingredients for update to authenticated
  using ((select public.is_member()))
  with check ((select public.is_member()));
