# Decision log

Each entry records one choice, why it was made, and what was turned down. New entries go at the bottom.

**Status values:** `Proposed` is a recommendation waiting for the owner's yes. `Accepted` is settled. `Superseded by D-n` and `Rejected` close an entry. An accepted entry is never rewritten. A change of mind is a new entry.

---

## D1 — The backend is Supabase, with no server of our own

- **Date:** 2026-12-24 · **Status:** Accepted 2026-12-24
- **Context:** The app needs a database, sign-in for two people, live sync of a shopping list between two phones, and a place to call the Claude API without exposing its key. The owner wants as few technologies to look after as possible and has used Supabase, Fly.io and Cloudflare before.
- **Decision:** One Supabase project on the free plan provides Postgres, Google sign-in, Realtime and Edge Functions. The browser talks to it directly under row-level security.
- **Why:** Sign-in, live sync and the database come ready-made, so the only server-side code to write is the import function. Nothing has to be deployed, patched or kept running.
- **Turned down:**
  - *Fly.io app with SQLite.* One codebase and no pausing, but sign-in, WebSocket sync, backups and deploys would all be ours to write and run, for a few dollars a month.
  - *Cloudflare Pages, Workers, D1 and Durable Objects.* No pausing and a generous free plan, but live sync needs custom Durable Object code.
- **Costs and risks:**
  - A free project is paused after 7 days of low database activity. Supabase emails a warning first, and a paused project can be restored from the dashboard. The export job in D8 touches the database on a schedule, which also prevents this.
  - The free plan allows two active projects per account. The owner has a new, empty project set aside for this app.
  - The free plan has no managed backups. See D8.
  - Edge Functions on the free plan are limited to 150 seconds per run and 2 seconds of CPU time.

## D2 — A static React app on GitHub Pages; the repo stays public

- **Date:** 2026-12-24 · **Status:** Accepted 2026-12-24
- **Context:** The legacy site is plain JavaScript with no build step, served by GitHub Pages from a public repo. The new app has sign-in, several screens, live sync and offline behaviour.
- **Decision:** React with TypeScript, built with Vite, installable to the iPhone home screen. A GitHub Actions workflow builds and publishes it to GitHub Pages at lilasi.eu. The repo stays public.
- **Why:** Hosting stays where it already is. A build step is a one-time setup cost, and the app is past the size where hand-written DOM code stays readable.
- **Turned down:**
  - *No build step, plain JavaScript.* Simplest to host, hardest to keep correct once offline sync and several screens exist.
  - *Private repo on Cloudflare Pages.* Reasonable, but it adds a platform only to hide code that holds no secrets.
- **Consequences:** Because the repo is public, no secret, email address, name or data export is ever committed. All household data lives in Supabase behind sign-in.

## D3 — Everything is private: Google sign-in, limited to two allow-listed accounts

- **Date:** 2026-12-24 · **Status:** Accepted 2026-12-24
- **Context:** The app is for two people. The legacy site is fully public. The owner chose to make everything private, recipes included, over keeping recipes publicly readable.
- **Decision:** Nothing is readable without signing in. Supabase Auth with Google as the only provider. A `members` table lists the allowed accounts, and every row-level security rule checks it. The two rows are inserted by hand in the Supabase dashboard.
- **Why:** No passwords to manage, and each person signs in once per device. Anyone else who signs in with Google gets an account that can see nothing.
- **Risk:** Google's redirect sign-in inside an iPhone home-screen app has a history of quirks. It is checked on both phones in the first spike. Sign-in by emailed code is the fallback.
- **One-time setup:** An OAuth client in Google Cloud Console.

## D4 — Recipes are imported by a server-side Claude call and saved as drafts

- **Date:** 2026-12-24 · **Status:** Accepted 2026-12-24
- **Context:** Adding a recipe today means running a script on a laptop, pasting a prompt into an LLM and editing `recipes.json` by hand.
- **Decision:** An Edge Function takes a URL or pasted text, gathers the source material and makes one Claude API call that returns the recipe in a fixed JSON shape: Romanian, metric, numbered steps, ingredients mapped to the catalog. The result is a draft that a person reviews before it is published.
- **Why a draft:** Unit conversion and ingredient matching can be wrong in ways that only show up while cooking. A review screen is cheaper than a ruined dinner.
- **Model:** `claude-opus-5-6`. At a few recipes a month the cost difference between models is cents, so quality wins. This model requires 30-day data retention on the API account, which is the default.
- **Key handling:** The API key lives only in Supabase function secrets, with a monthly spend limit set in the Claude Console. The function rejects callers who are not members.

## D5 — YouTube recipes are read from the description first; transcripts are not relied on

- **Date:** 2026-12-24 · **Status:** Accepted 2026-12-24. Whether Gemini is added is settled by the import spike.
- **Context:** All 27 existing recipes came from YouTube. The legacy script reads the video transcript with `youtube_transcript_api`. YouTube blocks those requests from cloud providers' addresses, so the same approach is expected to fail from an Edge Function or any hosted server.
- **Decision:** For a YouTube link the function reads the title and description through the official YouTube Data API, and follows the link to a written recipe when the description has one. Transcript fetching is attempted but treated as a bonus.
- **If that is not enough:** Add Google's Gemini API for video links only. It accepts a public YouTube URL directly and can read the video itself. This adds a second AI provider and key, so it is taken only if the spike shows too many videos have no usable description. The owner has agreed to this fallback in advance.
- **Turned down:** Paid residential proxies for transcript scraping. More cost and one more service for a brittle result.

## D6 — Ingredients come from one catalog; conversions are explicit

- **Date:** 2026-12-24 · **Status:** Accepted 2026-12-24
- **Context:** The legacy data has 213 distinct ingredient names across 433 lines and 20 unit spellings. The shopping list merges by exact name, so the same ingredient lands on several lines.
- **Decision:** Every recipe line points to an entry in a shared ingredient catalog. Each entry has one base unit (`g`, `ml` or `buc`), a store section and optional per-ingredient unit conversions. The source's original wording is kept on the line.
- **Rule:** A quantity that cannot be converted to the base unit is never guessed. It is shown as a separate amount on the same shopping-list line.
- **Why:** Merging by catalog entry is exact. Merging by name similarity would be wrong in both directions: it would join `Zahăr` with `Zahăr brun` and still miss `Usturoi` in two spellings of `căței`.

## D7 — One running shopping list, stored as contributions

- **Date:** 2026-12-24 · **Status:** Accepted 2026-12-24
- **Context:** The list must merge ingredients, remember which recipe each came from, sync live between two phones and survive poor signal.
- **Decision:** There is a single list, not one per trip. Each row is one contribution: a recipe's need for an ingredient, or a hand-typed item. The screen groups rows by catalog ingredient and orders the groups by store section. Cupboard staples are shown apart. "Finish shopping" archives ticked rows as a trip.
- **Why contributions:** Removing a recipe removes exactly its rows. The recipes behind a line are known without extra bookkeeping.
- **Offline:** The list is cached on the phone, and ticks are queued and replayed. A tick only ever sets one row to ticked, so replays are safe.

## D8 — Nothing is hard-deleted; the database is exported on a schedule

- **Date:** 2026-12-24 · **Status:** Accepted 2026-12-24
- **Context:** A shared iOS note holding the shopping list was once wiped by accident with no way to get it back. The free Supabase plan has no managed backups.
- **Decision:** Deletes set `deleted_at` and are followed by an undo prompt. Finished lists are kept as trips. A scheduled job exports the data to a private location outside the public repo.
- **Why two layers:** Undo and history cover the likely failure, which is a wrong tap. The export covers the unlikely one, which is losing the Supabase project.
- **Open:** Where the export goes. A private GitHub repo with a scheduled workflow is the leading option.

## D9 — Project knowledge lives in `CLAUDE.md` and four docs

- **Date:** 2026-12-24 · **Status:** Accepted
- **Context:** The owner asked for a `CLAUDE.md` and adjacent files to track the repo's life and decisions.
- **Decision:** `CLAUDE.md` holds the rules and the map. `docs/requirements.md`, `docs/architecture.md`, `docs/decisions.md` and `docs/roadmap.md` hold what, how, why and when.

## D10 — The shopping list is built before recipe import

- **Date:** 2026-12-24 · **Status:** Accepted 2026-12-24
- **Context:** Both the shared list and adding recipes from the phone are wanted. Only one can come first.
- **Decision:** After the foundation, the shopping list is built first and recipe import second.
- **Why:** The list is used every week and replaces the shared note that was once lost. The legacy site can only be retired once the new list exists. Until import ships, recipes are still added the old way.

## D11 — Units are a fixed list; base quantities are computed, not stored

- **Date:** 2026-12-24 · **Status:** Accepted 2026-12-24 (implementation choice)
- **Context:** D6 needs every recipe line to use a unit the shopping list can reason about. The legacy data spelled garlic's unit three ways.
- **Decision:** A `units` table holds the allowed units with their Romanian singular and plural. Mass and volume units have a general conversion. Counted units have none. A cup is treated as a counted unit, because it is 240 or 250 ml depending on the country. The quantity in an ingredient's base unit is computed on read by a database function and exposed through a view.
- **Why computed:** A stored copy would go stale the moment a conversion is added or corrected. With a few hundred lines the cost of computing is nothing.
- **Turned down:** Free-text units, which is how the legacy data drifted.

## D12 — Routes live in the URL hash; sign-in returns with a query parameter

- **Date:** 2026-12-24 · **Status:** Accepted 2026-12-24 (implementation choice)
- **Context:** GitHub Pages serves files only. It cannot rewrite `/app/retete/123` to the app, and the app has to work from `/app/` now and from `/` after the cutover.
- **Decision:** Routes are in the hash (`/app/#/retete/123`). Sign-in uses the PKCE flow, which comes back with `?code=…` and leaves the hash alone.
- **Turned down:** The `404.html` redirect trick, which would have to sit at the root of the site and so interfere with the legacy pages.
- **Cost:** Addresses contain `#`. On a phone's home screen the address bar is hidden.

## D13 — Offline is three small pieces of our own; only ticks are queued

- **Date:** 2026-12-24 · **Status:** Accepted 2026-12-24 (implementation choice)
- **Context:** D7 says the list is cached and ticks are queued. The list is used in a store with poor signal, and the owner wants few technologies to keep track of.
- **Decision:** A hand-written service worker of about a hundred lines keeps the app's files on the phone. Loaded data is kept in the browser's storage through the data library the app already uses. Ticks go through a small outbox that retries until the server has them. Adding, removing and finishing need a connection and say so when there is none.
- **Why only ticks:** A tick is what happens in the store, and replaying one is always safe. The list is put together at home, where there is signal. Queuing adds would mean showing rows the server has never seen and reconciling them later.
- **Live sync refetches:** An announcement from Realtime is treated as "something changed" and the list is read again. The list is a few dozen rows, and this way the phone never has to merge changes itself.
- **Turned down:** A PWA build plugin (Workbox), which is one more dependency and its configuration for what a hundred readable lines do. An offline-first sync library, which is a lot of machinery for two people.
- **Found while testing:** Kept data must have a lifetime under 24.8 days. Browser timers cannot count further, and a longer lifetime made the cache discard everything at once.

## D14 — Finishing a shop closes the whole list

- **Date:** 2026-12-24 · **Status:** Accepted 2026-12-24 · **Supersedes:** the last sentence of D7's decision
- **Context:** D7 had "Finish shopping" file only the ticked rows and leave the rest. On first use the owner found every recipe still marked afterwards, with no way to start the next week except unmarking them one by one. The cause is the cupboard staples: they are checked at home and never ticked in the store, so nearly every recipe kept a row on the list.
- **Decision:** Finishing files the whole list under the trip, bought or not, so the list starts clean and no recipe stays marked. If lines to buy are still unticked, the app asks once whether to keep them. Kept ones come back as plain items with no recipe. The same button empties a list on which nothing was ticked, after a confirmation.
- **Why file everything:** The trip becomes the list as it stood that day, so nothing has to be deleted to clear it, and what was skipped can still be looked up.
- **Why ask:** An unticked line is either something the store did not have or something nobody bothered to tick. Only the shopper knows which.
- **Turned down:** A separate reset button next to "finish", which is two buttons for one moment. Keeping leftovers without asking, which fills next week's list with lines that were simply not ticked.
- **For copies of the app from before this change:** the database keeps unticked lines unless told otherwise, so an old copy that finishes a shop cannot make anything disappear.

## D15 — Recipe history is read from the shopping list, not logged by hand

- **Date:** 2026-12-24 · **Status:** Accepted 2026-12-24
- **Context:** The owner asked where to see when a recipe was last chosen. The requirements had a cook log, planned as something to fill in after cooking.
- **Decision:** A recipe counts as used when it was on a list that got finished. The date is the day that shop was finished. Two database views work this out from the list's own rows.
- **Why:** The list already records it, for every recipe, without anyone doing anything. A log that has to be filled in by hand is forgotten on exactly the busy weeks.
- **Cost:** It records choosing, not cooking. A recipe cooked from what was already in the house leaves no trace, and one that was bought for but never cooked still counts. A button to mark a recipe as cooked can be added on top if that turns out to matter.

## D16 — A recipe is saved whole, and every save keeps what it replaced

- **Date:** 2026-12-24 · **Status:** Accepted 2026-12-24 (implementation choice, follows D8)
- **Context:** Phase 3 needs recipes to be edited, by hand and when an imported draft is reviewed. A recipe is a row plus its ingredient lines. Saved as separate requests, an edit could stop halfway on a poor connection. And no API role may delete, so a line cannot simply be removed.
- **Decision:** One database function, `save_recipe()`, creates or changes a recipe in a single step, and adds any catalog products the recipe brings with it. The lines a save takes away are retired with `deleted_at`. Before it changes an existing recipe, it stores the recipe and its lines as they were in `recipe_revisions`.
- **Why:** Either the whole edit lands or none of it does. And an edit loses nothing, which is the promise D8 already makes for deletions.
- **Not built:** A screen that shows or restores earlier versions. The data is kept so one can be added, and so a bad edit can be put right by hand until then.
- **Turned down:** Saving from the app with one request per table, which can leave a recipe half changed. Changing lines in place, which keeps no trace of what they said.

## D17 — An import is a row the app watches; the recipe takes the import's id

- **Date:** 2026-12-24 · **Status:** Accepted 2026-12-24 (implementation choice, follows D4 and D5)
- **Context:** Reading a recipe takes from a few seconds to over a minute. It is started on a phone, which may lock its screen or lose signal before the answer comes back.
- **Decision:** The app saves what was pasted as an `imports` row first, then calls the function with the row's id. The function answers at once, keeps working, and writes the result or the reason it failed into the row. The app watches the row. When the reviewed import is saved, the recipe gets the import's own id.
- **Why:** What was pasted is never lost, and neither is a finished reading nobody was looking at: it waits on the "add a recipe" page. A failed or interrupted import can be tried again from the same row. And because the recipe's id is the import's id, saving the same import twice changes one recipe and never adds a second.
- **Also settled here:** The call asks for a fixed output shape, so the answer needs no parsing by hand. It turns on the API's own fallback, which retries on another Claude model if the first one declines a request for policy reasons. Video transcripts (D5) are not fetched at all in this first version; the import spike shows whether descriptions and linked recipes are enough.
- **Turned down:** Waiting for the answer in the request, which ties the import to one open screen. Writing a draft straight into `recipes`, which would put unreviewed quantities one tap away from the shopping list.

---

## Still open

Nothing here blocks the shopping list itself. Items 2 and 3 are wanted before the cutover.

1. **The legacy catalog's judgement calls.** Folding 213 ingredient names into 145 products meant deciding, for example, that "Chimen măcinat" is cumin and that plain "Coriandru" is the fresh herb. The full list is at the top of `scripts/legacy/catalog.mjs`. The owners should read it once and correct anything wrong.
2. **Where the database export goes (D8).** A private GitHub repo with a scheduled workflow is the leading option. Needed in the shopping-list phase.
3. **Store order.** The departments of Carrefour Brăila in the order they are walked. Needed in the shopping-list phase.
4. **Gemini for YouTube (D5).** Agreed in advance. The import spike decides whether it is used.
