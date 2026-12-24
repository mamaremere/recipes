# Architecture

> **Status: partly built.** This describes the target system, tied to the entries in [decisions.md](decisions.md). Built and running locally: the schema and access rules for recipes and the ingredient catalog, sign-in, the recipe list and the recipe page. Not built: the shopping list, recipe import, notes, the cook log. Nothing is deployed; what is live is the legacy static site described in [CLAUDE.md](../CLAUDE.md). The [roadmap](roadmap.md) has the detail.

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
| Shopping list | One running list, synced live, usable offline | D7 |
| Data safety | Soft delete, trip history, scheduled export | D8 |

## Data model

The first seven tables and the view exist. The rest arrive with their phases.

| Table | Holds |
|---|---|
| `members` | The allow-listed accounts. Every access rule checks it through `is_member()`. Rows are added by hand, never from the repo, and no API role can read the table. |
| `units` | The units a recipe line may use, with singular and plural Romanian labels. Mass and volume units carry a general conversion (kg to g, `lingură` to 15 ml). Counted units (`cățel`, `felie`, `conservă`) do not. Changed only by migrations. |
| `recipes` | Title, description, source URL and name, video URL, image, servings, steps (ordered list, each with an optional group heading), status `draft` or `published`. |
| `recipe_ingredients` | One line of a recipe: catalog ingredient, quantity and unit as shown, a note ("tocat mărunt"), an optional group heading, and the source's original text. |
| `ingredients` | The catalog. Romanian name, other names it is known by, store section, base unit, whether it is a cupboard staple. |
| `ingredient_units` | Per-ingredient conversions to the base unit: one `conservă` of black beans is 400 g. |
| `store_sections` | Departments of the store, in walking order. Holds a provisional list until the owner supplies the Carrefour Brăila order. |
| `recipe_ingredient_lines` (view) | Recipe lines with the ingredient name and the quantity converted to the ingredient's base unit. The conversion is computed on read by `to_base_quantity()`, so it is always current. |
| `list_items` | Lines of the current shopping list. One row per contribution: a recipe's need for an ingredient, or a hand-typed item. Who ticked it and when. |
| `shopping_trips` | A finished shop: the date and the items that were on the list. |
| `recipe_notes` | Free-text notes on a recipe, with author and date. |
| `cook_log` | A recipe and the date it was cooked. |
| `imports` | An import request: the input, its status, any error, and the draft it produced. |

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
- Variants that are bought as the same product are one entry (`Zahăr`, `Zahăr alb`, `Zahăr granulat`). Variants bought separately stay separate (`Zahăr brun`).

## Recipe import

1. The app creates an `imports` row with a URL or pasted text and calls the `import-recipe` function.
2. The function gathers the source material:
   - **Blog URL:** the page, preferring its embedded schema.org `Recipe` data when present.
   - **YouTube URL:** title, description and channel from the YouTube Data API, plus the written recipe if the description links to one.
   - **Pasted text:** used as given.
3. One Claude call turns the material into a recipe in a fixed JSON shape: Romanian, metric, numbered steps, ingredients mapped to the catalog. The source's original quantities are kept in the output.
4. The result is saved as a draft and appears on the phone for review. Saving the review publishes it.

The function does only network waiting, so it stays inside the free plan's limits of 150 seconds per run and 2 seconds of CPU time.

Two things are known to be unreliable and are the subject of the first spikes in [roadmap.md](roadmap.md):

- **YouTube transcripts.** YouTube blocks transcript requests from cloud servers, which is where the function runs. The legacy script works only because it runs on a home connection. See D5.
- **Recipe blogs.** Some sites refuse automated readers. Pasting the text is the fallback.

## Shopping list

- There is one running list. Ticking a recipe adds a row per ingredient. Typing an item adds a row with no recipe.
- The screen groups rows by catalog ingredient, sums them, and shows the recipes behind each line. Groups are ordered by `store_sections`. Staples sit in a separate "check at home" block.
- Ticking a line ticks all its rows. A recipe added later creates new unticked rows, so the line shows the extra amount still needed.
- Changes reach the other phone through Supabase Realtime.
- The list is cached on the phone. Ticks made without signal are queued and sent when it returns. Each tick is a simple "set ticked" on one row, so two phones cannot conflict in a harmful way.
- "Finish shopping" moves ticked rows into a `shopping_trips` record. Unticked rows stay for next time.

## Data safety

- Deletes are soft, and the app offers undo straight after any destructive action.
- Clearing the list is the "Finish shopping" action, which archives it. There is no action that discards a list.
- A scheduled job exports the database to a private location outside the public repo. The same job keeps the free Supabase project from being paused for inactivity.

## Running costs

| Item | Cost |
|---|---|
| Supabase free plan | 0 |
| GitHub Pages and Actions | 0 |
| Claude API | Roughly 10 to 30 US cents per imported recipe at Claude Opus 5.6 prices. An estimate, to be measured in the import spike. |
| Domain | Already owned |
