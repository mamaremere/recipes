# Architecture

> **Status: partly built.** This describes the target system, tied to the entries in [decisions.md](decisions.md). Built: the schema and access rules, sign-in, the recipe list and the recipe page, and the shopping list with live sync, offline ticks and trip history. Also built: the recipe history, the recipe editor, and recipe import, which is deployed but has not read a real recipe yet. Not built: notes, the scheduled export. Which of the built parts are published, and which only run locally, is in the [roadmap](roadmap.md).

## Overview

```
iPhone, app on the home screen             Supabase project
(static React app from GitHub Pages)       ├─ Auth: Google sign-in
        │                                  ├─ Postgres, row-level security
        ├── HTTPS ───────────────────────▶ ├─ Realtime: shopping-list sync
        └── WebSocket ───────────────────▶ └─ Edge Function: import-recipe
                                                  ├─▶ Claude API (translate, convert, structure)
                                                  └─▶ YouTube Data API (title, description)
```

There is no server of our own. The browser talks to Supabase directly, and row-level security decides what it may read and write. The one piece of server-side code is the import function, because it holds the Claude API key.

| Part | Choice | Decision |
|---|---|---|
| Data, auth, sync, server code | Supabase, free plan | D1 |
| Front end | React + TypeScript + Vite, installable to the home screen, hash routes | D2, D12 |
| Hosting | GitHub Pages at lilasi.eu, built by GitHub Actions | D2 |
| Sign-in | Google, limited to two allow-listed accounts | D3 |
| Recipe import | Edge Function calling Claude, result saved as a draft | D4, D5 |
| Ingredients | One shared catalog that every recipe line points to, and a fixed list of units | D6, D11 |
| Shopping list | One running list, synced live, usable offline | D7, D13, D14 |
| Recipe history | Read from the finished shopping lists, not logged by hand | D15 |
| Recipe editing | One database function saves a recipe whole and keeps what it replaced | D16 |
| Data safety | Soft delete, trip history, scheduled export | D8 |

## Data model

Everything down to `recipe_revisions` exists, and so does `imports`. `recipe_notes` and `cook_log` arrive with their phase.

| Table | Holds |
|---|---|
| `members` | The allow-listed accounts. Every access rule checks it through `is_member()`. Rows are added by hand, never from the repo, and no API role can read the table. |
| `units` | The units a recipe line may use, with singular and plural Romanian labels. Mass and volume units carry a general conversion (kg to g, `lingură` to 15 ml). Counted units (`cățel`, `felie`, `conservă`) do not. Changed only by migrations. |
| `recipes` | Title, description, source URL and name, video URL, image, servings, steps (ordered list, each with an optional group heading), status `draft` or `published`. |
| `recipe_ingredients` | One line of a recipe: catalog ingredient, quantity and unit as shown, a note ("tocat mărunt"), an optional group heading, and the source's original text. A line that a later save replaced stays in the table with `deleted_at` set. |
| `ingredients` | The catalog. Romanian name, other names it is known by, store section, base unit, whether it is a cupboard staple. |
| `ingredient_units` | Per-ingredient conversions to the base unit: one `conservă` of black beans is 400 g. |
| `store_sections` | Departments of the store, in walking order. Holds a provisional list until the owner supplies the Carrefour Brăila order. |
| `recipe_ingredient_lines` (view) | Recipe lines with the ingredient name and the quantity converted to the ingredient's base unit. The conversion is computed on read by `to_base_quantity()`, so it is always current. |
| `list_items` | Rows of the shopping list, current and past. One row per contribution: a recipe's need for an ingredient, or a hand-typed item (a catalog product, or free text when the catalog has none). Rows added in one action share a `batch_id`, which is what taking a recipe off the list acts on. The quantity and unit are copied from the recipe at that moment. Holds when it was ticked and by whom (stamped by the database, never sent by the app), the trip it was filed under, and for an item carried over from a finished shop, the row it was copied from (`carried_from`). |
| `shopping_trips` | A finished shop: when, and by whom. Its items are the `list_items` rows that point to it, which is the whole list as it stood: a ticked row was bought, an unticked one was not. |
| `shopping_list_lines` (view) | List rows with the product name, section, staple flag, recipe title and the quantity in the base unit. The app reads the list through it. |
| `recipe_uses` (view) | One row for each recipe on each finished list. Read from `list_items` and `shopping_trips`: nothing is stored for it. |
| `recipe_use_totals` (view) | For each recipe: how many finished lists it was on, and when the last was. |
| `recipe_revisions` | The recipe and its lines as they were before each save that changed it. Written by `save_recipe()`, never changed afterwards. |
| `recipe_notes` | Free-text notes on a recipe, with author and date. |
| `cook_log` | A recipe and the date it was cooked. |
| `imports` | An import request: the link or text that was pasted, how far the reading got, any error in words for the person, the recipe that was read (as JSON, in the editor's shape), what the reading cost, and the recipe it became once saved. |

Every table that holds something a person typed has a `deleted_at` column. Deleting sets it. Nothing is removed from the database by the app, and no API role is granted DELETE.

## Ingredient catalog

The catalog is what makes one ingredient one line on the shopping list.

- A recipe line never stores a free-text ingredient name. It points to a catalog entry and keeps the source's wording alongside for reference.
- Each catalog entry has one base unit. Quantities are summed in it. The base unit is whatever the ingredient is naturally counted in: `g` for flour, `ml` for oil, `cățel` for garlic, `legătură` for basil.
- Units used in a recipe are converted to the base unit by the general conversions in `units` (kg to g, l to ml, `lingură` = 15 ml, `linguriță` = 5 ml) or by the ingredient's own conversions in `ingredient_units`.
- A quantity that cannot be converted is not guessed. It stays in its own unit and shows as a second amount on the same shopping-list line. This covers volume against mass (honey in ml), pieces against grams (2 chicken breasts), and cups, which differ by country.
- In the 27 legacy recipes, 341 of the 368 lines that have a quantity convert to their base unit. The other 27 are of the kinds above.
- A recipe line can have no quantity ("după gust", "pentru servire"). It still puts the ingredient on the list.
- During import, Claude is given the catalog and maps each ingredient to an existing entry or proposes a new one. New entries, and their section and base unit, are confirmed by a person in the review screen.
- An import keeps the source's kind of measure: spoons stay spoons, even for a product the catalog adds up in grams. The one exception is butter, which is turned into grams (14 g a tablespoon), because it is bought by weight and sources measure it in spoons and sticks.
- Variants that are bought as the same product are one entry (`Zahăr`, `Zahăr alb`, `Zahăr granulat`). Variants bought separately stay separate (`Zahăr brun`).

## Recipe import

1. The app creates an `imports` row with a link or pasted text and calls the `import-recipe` function with the row's id.
2. The function checks the caller is a member, takes the row, and answers at once. It keeps working after the answer, so a phone that locks its screen does not lose the import (D17).
3. It gathers the source material:
   - **Blog link:** the page, preferring its embedded schema.org `Recipe` data when present, and its plain text otherwise.
   - **YouTube link:** title, description and channel from the YouTube Data API, plus the written recipe if the description links to one. Transcripts are not fetched.
   - **Pasted text:** used as given.
4. One Claude call turns the material into a recipe in a fixed shape: Romanian, metric, steps in order, each ingredient pointed at a catalog product by its number or proposed as a new one. The source's own wording of each line is kept next to it, and anything uncertain carries a note for the cook.
5. The result is written to the `imports` row, in the shape the editor opens. A failure is written there too, in words for the person, and can be tried again.
6. The app watches the row and opens the result in the recipe editor for review. Nothing is a recipe until a person saves it there: `save_recipe()` then creates the recipe together with any new catalog products the person confirmed.

The function works as the member who called it, with that member's own access, so it holds no database key of its own. It has about 150 seconds in all on the free plan. An import that outlives that is shown as stopped, with a button to try again.

The code is in `supabase/functions/import-recipe/`: `sources.ts` reads the page, video or text, `read.ts` makes the Claude call, `result.ts` turns the answer into the editor's shape, and `index.ts` ties them to the row.

The function does only network waiting, so it stays inside the free plan's limits of 150 seconds per run and 2 seconds of CPU time.

Two things are known to be unreliable and are the subject of the first spikes in [roadmap.md](roadmap.md):

- **YouTube transcripts.** YouTube blocks transcript requests from cloud servers, which is where the function runs. The legacy script works only because it runs on a home connection. See D5.
- **Recipe blogs.** Some sites refuse automated readers. Pasting the text is the fallback.

## Shopping list

**What is stored.** There is one running list. Adding a recipe calls `add_recipe_to_list()`, which copies one row per ingredient line. Typing an item adds one row: a catalog product when the text matches one, free text otherwise. Taking something off the list sets `deleted_at`.

**What is shown.** The app reads the rows and builds the screen from them (`web/src/lib/listView.ts`):

- Rows are grouped by catalog product and summed in its base unit. An amount that cannot be converted shows as a second amount on the same line. Each line names the recipes behind it.
- Lines are grouped by store section, in the order of `store_sections`. Free text has no section and comes last, under "Fără raion".
- A cupboard staple that only recipes asked for sits in a collapsed "De verificat acasă" block. A staple somebody typed is wanted, so it joins the main list.
- Ticking a line ticks all its rows. A ticked line stays where it is, crossed out, so a wrong tap is undone in the same place. A recipe added later creates new unticked rows, and the line shows the extra amount still needed.

**Live sync.** Supabase Realtime announces every change to `list_items` and `shopping_trips`. The app uses an announcement only as "something changed" and reads the list again. It also reads it again when the app comes back on screen, when the connection returns, and once a minute while it is open.

**Poor signal.** Three pieces, each small (D13):

| Piece | Where | What it does |
|---|---|---|
| Service worker | `web/public/sw.js` | Keeps the app's own files on the phone, so the app opens with no signal. It stores them when it is installed. The page comes from the network when that answers within 3 seconds, otherwise from the phone. It never touches requests to Supabase. |
| Kept data | `web/src/lib/queryClient.ts` | Whatever was loaded (the list, recipes that were opened, the access check) is kept in the browser's storage for 14 days and shown while a refresh is on its way or failing. |
| Tick outbox | `web/src/lib/outbox.ts` | A tick shows at once and waits in the browser's storage until the server has it, across restarts of the app. Retries after 2, 5, 15, then every 30 seconds, and whenever the connection or the app comes back. A request that hangs is given up after 10 seconds. |

Only ticks work with no signal. Adding, removing and finishing need a connection, and say so when there is none. Signing out empties the kept data and the outbox.

**Finishing.** "Am terminat cumpărăturile" ends the week (D14). It calls `finish_shopping()`, which files every row of the list under a new `shopping_trips` row, bought or not. Nothing with a recipe is left on the list, so no recipe stays marked.

- When lines to buy are still unticked, the app asks once what to do with them. Kept ones are copied back as plain items that belong to no recipe, marked "rămas de data trecută", each removable on its own. Dropped ones stay on record under the trip.
- The unticked "De verificat acasă" staples are never carried over.
- With nothing ticked, the button reads "Golește lista" and asks for confirmation. This is how a list is emptied without having shopped.
- `undo_finish_shopping()` puts the list back exactly as it was and takes back what was carried over.
- "Istoric cumpărături" lists every finished or emptied list: what was bought, and under "Nebifate" what was not. Nothing can be changed there.

**Repeating is harmless.** The phone picks the id of a new batch and of a new trip, so a request that is sent again after a lost reply does not add a recipe or file a trip twice. A tick only ever says "this row is ticked" or "this row is not".

## Cooking from a recipe

On the recipe page every ingredient and every step can be ticked, and the whole row is the target. A ticked ingredient is crossed out. A ticked step turns grey and its number becomes a tick. "Debifează tot" above each list clears that list, and the toast that follows takes it back.

The ticks never leave the phone (`web/src/lib/cookingTicks.ts`). They sit in the browser's storage, one entry per recipe, so they are still there after the screen locks or the app is reopened, and they stay until they are cleared. An ingredient tick is held by the id of its line and a step tick by the number of its step. A tick that no longer matches anything after the recipe was edited is dropped.

## Editing recipes

"Editează" on a recipe page opens the editor. "+" next to the search on the recipe list opens the page where a link or a text is pasted, which also leads to the editor for a recipe written in by hand. The review of an import is the same editor, opened on what was read: lines with a note to check, products proposed for the catalog, and lines whose product was not recognised and has to be chosen before saving.

- **Saving.** The editor sends the recipe to `save_recipe()`, which creates or changes it in one step (D16). A field that is left out keeps its value, which is how a draft is published without resending it.
- **What a save keeps.** The lines it takes away are retired, not deleted. The recipe as it stood before is stored in `recipe_revisions`. There is no screen for earlier versions yet.
- **Products.** An ingredient is picked from the catalog by typing. A product the catalog does not have is added from the same place, with its section, base unit and whether it is a cupboard staple, and is created by the same save.
- **Section titles.** A title such as "Pentru sos" is an item of its own between the lines or steps it heads. On save it becomes the group of everything under it, down to the next title.
- **Leaving.** With unsaved changes, leaving the editor asks first. Removing a line or a step can be undone from the toast.
- Saving needs a connection. Edits are not queued offline (D13).

## Recipe history

A recipe counts as used when it was on a list that got finished (D15). The two views above work that out from rows the list already keeps, so there is no log to fill in and none to forget.

- A recipe put on the list and taken off before the shop does not count. A trip that was undone does not count.
- The recipe page shows when it was last on a list and how often. The recipe list shows how long ago under each title. "Istoric cumpărături" names the recipes of each shop.
- The app reads these with the trip history, so finishing a shop on one phone updates them on both.
- The recipe list can be ordered by name or by last use, in either direction. The app does the ordering, so it also works with no signal, and keeps each phone's choice in its own storage. By last use the two directions mirror each other: "Alese recent" puts the recipes that were never chosen last, "Alese demult" puts them first.

## Data safety

- Deletes are soft, and the app offers undo straight after any destructive action: taking a recipe off the list, removing a typed item, finishing a shop.
- Clearing the list is the "Finish shopping" action, which archives all of it, including what was not bought. There is no action that discards a list.
- A scheduled job exports the database to a private location outside the public repo. The same job keeps the free Supabase project from being paused for inactivity.

## Running costs

| Item | Cost |
|---|---|
| Supabase free plan | 0 |
| GitHub Pages and Actions | 0 |
| Claude API | About 6 to 12 US cents per imported recipe, from the first two real imports at Claude Opus 5.6 list prices of 4 and 20 US dollars per million tokens: a short blog recipe took 8,462 tokens in and 1,457 out, a YouTube video with a longer linked recipe took 10,941 in and 3,871 out. Worked out from the token counts kept in `imports.usage`, not read from a bill. A page without recipe data and pasted text have not been measured. |
| Domain | Already owned |
