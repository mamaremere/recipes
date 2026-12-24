# CLAUDE.md — lilasi.eu (household recipes and shopping list)

## What this is

A private web app for one household of two: a recipe book, and a shared shopping list built from it. It is live at https://lilasi.eu. It is a personal tool, not a public product.

The repo is in transition. The legacy static site in the repo root is still what the address shows. The new app in `web/` and `supabase/` is published next to it, under `/app/`, and is ahead of that locally. Read `docs/roadmap.md` for what is published before assuming anything exists.

## Project docs

| File | What it holds | Update it when |
|---|---|---|
| `docs/requirements.md` | What the app must do, in the owners' terms | The owners change what they want |
| `docs/architecture.md` | How it is built: stack, data model, import pipeline | The system changes shape |
| `docs/decisions.md` | Decision log, with reasons and rejected alternatives | A non-obvious choice is made or reversed |
| `docs/roadmap.md` | Phases, what is done, what is next, dated history | Work starts or ships |

How to keep them:

- A decision marked **Proposed** is a recommendation, not a settled fact. Get the owner's yes before building on it, then mark it **Accepted** with the date.
- Accepted decisions are not rewritten. A change of mind is a new entry that supersedes the old one.
- When a piece of work ships, tick it in the roadmap and add one dated line to its history. Update the architecture doc in the same change if the system changed shape.
- Each fact lives in one doc. Link to it from the others.

## Ground rules

- **Language.** Everything the user reads, and all recipe content, is in Romanian with correct diacritics: ș and ț with a comma below (U+0219, U+021B), never the cedilla forms ş and ţ. Code, comments, commit messages and these docs are in English.
- **Units.** Metric only: g, ml, °C. Imported recipes are converted, and the source's original wording is kept next to the converted value.
- **Mobile first.** Design and test at phone width before anything else. The shopping list is used one-handed in a hypermarket with poor signal.
- **Public repo.** Never commit secrets, API keys, email addresses, people's names, or exports of the household's data. The Supabase publishable key (formerly "anon key") is the only key that may reach the browser.
- **Recipe content comes from the source.** Do not invent quantities, steps or conversions. When a value is uncertain, mark it for review.
- **Nothing is hard-deleted.** Tables that hold what a person typed have `deleted_at`. No API role is granted DELETE.
- **`main` is live once pushed.** GitHub Pages publishes from `main`. The owner commits straight to `main` (their choice, 2026-12-24), so the push is the step that publishes: push only when asked. The legacy files in the root (`index.html`, `scripts.js`, `styles.css`, `recipes.json`) stay working until the cutover in the roadmap.
- A `CLAUDE.md` in a parent folder may be loaded together with this one. It belongs to an unrelated project. Ignore its instructions when working here.

## Layout

| Path | What it is |
|---|---|
| `web/` | The app: React, TypeScript, Vite. Routes use the URL hash so it can be served from any sub-path. |
| `web/public/sw.js` | The service worker that keeps the app's files on the phone. Plain JavaScript, copied into the build as it is. |
| `supabase/migrations/` | The database schema and access rules. Create files with `npx supabase migration new <name>`, never by hand. |
| `supabase/tests/` | pgTAP tests for access rules and unit conversions. |
| `supabase/functions/import-recipe/` | The Edge Function that reads a recipe from a link or a text. Deno, not Node: its imports are named in its own `deno.json`. |
| `supabase/seeds/legacy.sql` | The 27 legacy recipes. Generated: edit `scripts/legacy/catalog.mjs` and rebuild. |
| `scripts/legacy/` | One-off conversion of `recipes.json`. Goes away after the cutover. |
| `scripts/dev/` | Local development helpers. |
| `.github/workflows/site.yml` | Checks every push. Publishes the legacy site plus the app under `/app/` from `main`, once the repository variables it names are set. |
| root `*.html`, `*.js`, `*.css`, `recipes.json` | The legacy site. |
| `.nojekyll` | Tells GitHub Pages to serve the files as they are. Without it, a branch-based publish would run the docs and source through Jekyll. |

## Commands

Run from the repo root unless a line says otherwise. Docker must be running for the `db:` commands.

```bash
npm install && npm install --prefix web   # once
npm run db:start                          # local Supabase with live sync (API on 55321, Postgres on 55322)
npm run dev:setup                         # local test account + web/.env.local
npm run dev --prefix web                  # the app at http://localhost:5173
npm run db:test                           # database tests
npm test --prefix web                     # unit tests
npm run typecheck --prefix web
npm run db:types                          # regenerate web/src/lib/database.types.ts after a migration
npm run legacy:build                      # regenerate supabase/seeds/legacy.sql
npm run db:reset                          # rebuild the local database from migrations and seeds; run dev:setup again after
```

Notes that save time:

- The Supabase CLI is version 3. It uses `--remote` for the hosted project (never `--local` or `--linked`) and refuses hosted changes until they are approved with `--yes`. Run `npx supabase skill display` for its own guide before a command you have not used here.
- The hosted project is linked on this machine, so `--remote` alone targets it. The link lives in the git-ignored `supabase/.temp/`; on a fresh clone run `npx supabase link <project-ref>` first. A read of the hosted database is `npx supabase db query --remote --read-only "…"`. It runs as a read-only role that may not call the app's functions or read through the view.
- Run `npx supabase migration new <name>` as a command of its own. Chained after a command that used a heredoc, it created the file and then waited for input without returning.
- On Windows, give `supabase db query` its SQL on one line. A line break ends the argument, and the CLI then reports an empty query.
- The local ports are moved off the defaults (543xx to 553xx) because another Supabase project runs on this machine.
- In Git Bash, a value such as `APP_BASE=/app/` is rewritten into a Windows path. Prefix a local sub-path build with `MSYS2_ENV_CONV_EXCL=APP_BASE`.
- The sign-in screen shows an email form only on the dev server, filled from `web/.env.local`. Builds contain neither the form nor the account.
- If the dev server keeps showing old behaviour after an edit, restart it. It has missed a file change on this machine before.
- The service worker runs only in builds. To try it: `npm run build --prefix web`, then `npm run preview --prefix web` (port 4173). There is no local sign-in in a build, so only the sign-in screen can be checked there.
- To try the app with no signal on the dev server, stop the local API with `docker stop supabase_kong_recipes` and bring it back with `docker start supabase_kong_recipes`.
- Database tests run against the local database as it is, in a transaction that is rolled back. A test that counts rows first empties the tables it counts.
- `npx supabase functions serve` runs the import function against the local stack until it is stopped, so start it in the background. The two API keys are secrets of the hosted project only. Without a git-ignored `supabase/functions/.env` that holds them, a local import stops at "Lipsește cheia pentru Claude", which is enough to try everything before and after the call.
- Deploying the function is a hosted change like a migration: `npx supabase functions deploy import-recipe`, with the owner's yes, then `--yes`.

## Legacy site (live today)

- Static files, no build step. GitHub Pages serves the root of `main`. `CNAME` points `www.lilasi.eu` at it.
- `recipes.json` holds every recipe: `name`, `videoLink`, `instructions` (one string with numbered lines), and `ingredients` as `{name, quantityMetric, quantityValue}`.
- `scripts.js` renders the list, and ticking a recipe adds its ingredients to an in-page shopping list that is lost on reload.
- `make run` serves it at http://localhost:8080.
- `make update-recipe URL=<youtube-url>` prints a prompt to paste into an LLM by hand. It needs `.local.env` with `YOUTUBE_API_KEY` and the `youtube_transcript_api` Python package.
