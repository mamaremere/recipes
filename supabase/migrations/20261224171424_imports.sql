-- Recipe imports (docs/decisions.md D4): what was pasted, and what came of it.
--
-- The app adds a row with a link or the recipe's text. The import function
-- reads the source and writes the recipe it found into `result`. A person then
-- reviews that in the editor, and saving it there makes the recipe.

create table public.imports (
  id          uuid primary key default gen_random_uuid(),
  -- What was pasted: a link, the recipe's text, or both.
  source_url  text,
  source_text text,
  status      text not null default 'pending'
              check (status in ('pending', 'reading', 'ready', 'failed')),
  -- Why it failed, in words for the person who pasted it.
  error       text,
  -- The recipe as it was read, in the shape the editor opens. Set when ready.
  result      jsonb,
  -- What the reading cost: the model and its token counts.
  usage       jsonb,
  -- The recipe this became, once a person saved it.
  recipe_id   uuid references public.recipes (id),
  created_by  uuid default auth.uid() references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  constraint imports_name_a_source
    check (nullif(trim(source_url), '') is not null or nullif(trim(source_text), '') is not null),
  constraint imports_ready_has_a_result
    check (status <> 'ready' or result is not null)
);

comment on table public.imports is
  'One row per recipe a person asked to import: the link or text, how far the reading got, and the recipe that was read.';

create index imports_recent_idx
  on public.imports (created_at desc)
  where deleted_at is null;

create trigger imports_set_updated_at
  before update on public.imports
  for each row execute function public.set_updated_at();

alter table public.imports enable row level security;

-- The import function works as the member who called it, so these rules cover it too.
revoke all on table public.imports from anon, authenticated;
grant select, insert, update on table public.imports to authenticated;

create policy "Members can read imports"
  on public.imports for select to authenticated
  using ((select public.is_member()));
create policy "Members can add imports"
  on public.imports for insert to authenticated
  with check ((select public.is_member()));
create policy "Members can change imports"
  on public.imports for update to authenticated
  using ((select public.is_member()))
  with check ((select public.is_member()));
