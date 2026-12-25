# Roadmap

Where the project is, what comes next, and a dated history. The reasoning behind each phase is in [decisions.md](decisions.md).

## Now

**The app is live at https://www.lilasi.eu/app/, next to the old site at the root, and Google sign-in works.** One of the two household accounts has signed in. The hosted database holds the 27 legacy recipes, email sign-in is off, and both accounts are on the allow-list. Still open from Phase 0: the second account, the home-screen app on the iPhones, and whether it stays signed in after a week.

**Phase 2, the shopping list, is published.** It was tested on a computer against a local database. On the live site it has been checked only up to the sign-in screen, so the first real use on the phones is still a test: a tick on one phone showing on the other, and ticking with no signal. Still to come in this phase: the store's walking order, the scheduled export and the cutover.

**Phase 3 is published and has imported its first two recipes.** The recipe editor works: a recipe can be corrected or written in by hand. Importing from a link or a pasted text is deployed, and the owner imported a blog recipe and a YouTube recipe from the phone. Both came out complete. A video with no written recipe behind it, a page without recipe data and pasted text have not been tried on the hosted project, so the Phase 0 import spike stays open until they have.

## Owner setup

Only the owner can do these. None of the values go in the repo.

To put Phase 1 on the phones:

- [x] Sign the Supabase CLI in on this machine: `npx supabase login`
- [x] Say which Supabase project is the one for this app, so the schema and the 27 recipes can be pushed to it
- [x] Create a Google OAuth client in Google Cloud Console. Its redirect address is `https://<project-ref>.supabase.co/auth/v1/callback`
- [x] In the Supabase dashboard, under Authentication: turn the Google provider on with that client, turn the Email provider off (it is on by default, with sign-ups open), and set the site URL to `https://www.lilasi.eu/app/`. The redirect allow-list also holds `http://localhost:5173/**`, so the dev server can sign in against the hosted project.
- [x] Add the two allowed Google accounts to `members` in the dashboard's SQL editor: `insert into public.members (email) values ('first@…'), ('second@…');`
- [x] In the GitHub repo settings, add the Actions variables `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`
- [x] In the GitHub repo settings, set Pages → Source to "GitHub Actions"

For later phases:

- [x] Claude API key, with a monthly spend limit (recipe import). Stored as the function secret `ANTHROPIC_API_KEY`.
- [x] YouTube Data API key (recipe import). Stored as the function secret `YOUTUBE_API_KEY`.
- [ ] The Carrefour Brăila departments in walking order (shopping list)

## Phases

### Phase 0 — Decide and de-risk

- [x] Write down requirements, proposed architecture and decisions
- [x] Owner answers the open questions; proposed decisions become accepted
- [ ] **Spike: import from a server.** From a Supabase Edge Function, try the two named blogs and five of the existing YouTube recipes. Record what could be read, and what one import costs. Done so far, both read in full (see the history): one downshiftology recipe for about 6 US cents, and one YouTube video whose description links to a natashaskitchen recipe for about 12. Both named blogs can be read from the function. Still to try: videos with no written recipe behind them, which is where D5's question about Gemini is decided, and pasted text.
- [ ] **Spike: sign-in on the phones.** Google sign-in inside the home-screen app on both iPhones, including staying signed in after a week. Needs Phase 1 deployed.

### Phase 1 — Foundation

The new app is published under `/app/` on lilasi.eu while the legacy site stays at the root. The legacy site already turns ticked recipes into a shopping list, so replacing it before Phase 2 ships would take a feature away.

- [x] Schema and access rules, with database tests
- [x] Sign-in screen, and a "no access" screen for accounts that are not on the list
- [x] Recipe list with search, and recipe page: ingredients, numbered steps, source, video
- [x] The 27 legacy recipes converted, with an ingredient catalog of 145 products
- [x] Workflow that checks every push and publishes the site
- [x] Schema and recipes pushed to the hosted Supabase project
- [x] Google sign-in configured
- [x] Google sign-in tried with the first account
- [ ] Google sign-in tried with the second account
- [x] First deploy to `https://www.lilasi.eu/app/`
- [ ] Home-screen icon
- [ ] Owners review the catalog's judgement calls (top of `scripts/legacy/catalog.mjs`)

### Phase 2 — Shopping list

- [ ] Store sections in Carrefour Brăila walking order (needs the owner's list)
- [x] Select recipes, merged list grouped by section, recipes shown per line
- [x] Live sync between phones, hand-typed items, staples block
- [x] Offline cache and queued ticks
- [x] Undo, "Finish shopping", trip history
- [x] List tables pushed to the hosted Supabase project
- [x] Shopping list published to `https://www.lilasi.eu/app/`
- [ ] Tried on the two phones: a tick on one shows on the other, and ticking with no signal
- [ ] Scheduled export of the database
- [ ] Cut over: the new app moves to the root of lilasi.eu and the legacy files are retired

### Phase 3 — Adding recipes from the phone

- [x] Edit an existing recipe, or write one in by hand, with what each save replaced kept (D16)
- [x] The `imports` table
- [x] Import function: blog link, YouTube link, pasted text (D17). Deployed. Whether it reads real recipes well is the Phase 0 import spike, still open.
- [x] Paste page and review screen: the import's result opened in the editor, new catalog ingredients confirmed

### Phase 4 — Keeping track

- [ ] Notes on a recipe
- [x] Recipe history: when each recipe was last on a finished list, and how often (D15)
- [x] Recipe list ordered by name or by last use, in either direction
- [x] Ingredients and steps can be ticked while cooking, on that phone only
- [ ] Maybe: mark a recipe as cooked without shopping for it

## Known issues in the legacy data

Found while converting. The recipes were moved as they are; none of this was "fixed" by guessing.

- **Six recipes point at YouTube videos that no longer exist:** Honey Chicken, Spiced Chicken Burrito Bowls, Mongolian Beef Stir Fry, Kung Pao Chicken, Teriyaki Chicken and Miso Glazed Salmon. Their text is intact. The app shows a note where the video would be.
- **"Ouă Benedict" lists 280 ml of butter**, which is an odd unit for butter and may be a transcription slip.
- **Two recipes measure in cups** ("Clătite pufoase": 1¼ căni of flour; "Chicken Fajita Rice Bowl": 2 căni of brown rice). They are shown in cups until someone converts them.
- **Ten recipe titles are still in English** ("Honey Chicken Meal Prep", "Cajun Chicken Wraps").

## History

- **2026-12-24** — Project docs created. Architecture proposed: Supabase backend, static React app on GitHub Pages, Claude for recipe import. Nothing built yet.
- **2026-12-24** — Owner accepted the architecture (D1 to D10): everything private, a dedicated Supabase project, shopping list before import, Gemini allowed as a YouTube fallback.
- **2026-12-24** — Phase 1 built and verified locally: schema with 27 passing database tests, the app with 15 passing unit tests, and the legacy recipes converted (27 recipes, 223 steps, 436 ingredient lines, 145 catalog products). Not deployed.
- **2026-12-24** — Schema and the 27 recipes pushed to the hosted Supabase project (empty until then). Checked from outside: every table, the view and `is_member()` refuse a visitor who is not signed in. No accounts exist yet and `members` is empty.
- **2026-12-24** — Sign-in configured on the hosted project: Google provider on with the owner's OAuth client (in "Testing", two test users), email sign-in off, site URL and redirect addresses set, both accounts on the allow-list. Not yet tried with a real sign-in.
- **2026-12-24** — First publish through the workflow: the old site is unchanged at the root and the app is at `/app/`. GitHub Pages now builds from `.github/workflows/site.yml`, not from the branch, so only the files that workflow copies are public on the site.
- **2026-12-24** — Google sign-in confirmed by the owner on the published app. The server shows one account, signed in through Google and on the allow-list.
- **2026-12-24** — Phase 2 built and verified locally: the list schema with 39 database tests (66 in all) and the app with 40 unit tests. Tried in a browser at phone width with two windows: adding recipes and typed items, a tick appearing in the other window, ticks made with the connection cut arriving once it returned, the app reopening with no connection, undo, finishing a shop and the history. Not on the hosted project and not published.
- **2026-12-24** — List tables pushed to the hosted Supabase project, on the owner's go-ahead. Checked: both tables are empty with access rules on, the 27 recipes are untouched, no role can hard-delete, live sync covers both tables, and a visitor who is not signed in is refused by the tables, the view and the list's functions.
- **2026-12-24** — Shopping list published. Checked on the live site: the old site is unchanged at the root, the app's bundle holds the list and no secrets, and the service worker installs under `/app/` and stores the app's files on the first visit. Not checked there: anything behind sign-in.
- **2026-12-24** — Finishing a shop now closes the whole list (D14), after the owner found the recipes still marked at the end of a first week. Tried locally in a browser at phone width: keeping and dropping unticked lines, no question when everything is ticked, emptying a list with nothing ticked, undo for each, and the history showing what was bought and what was not.
- **2026-12-24** — Recipe history added (D15), on the owner's question of when a recipe was last chosen. It shows on the recipe page, under each title in the recipe list and on each shop in the history. Tried locally at phone width, including a list finished and undone.
- **2026-12-24** — The recipe list can be ordered by name or by last use, in either direction, on the owner's request. Each phone remembers its choice. Tried locally at phone width: the four orders over the 27 recipes, together with the search, and the choice kept across pages and a reload.
- **2026-12-24** — Recipe editor published (D16), with the `save_recipe` function, recipe revisions and the `imports` table pushed to the hosted project on the owner's go-ahead. Tried locally at phone width: changing a recipe, a new catalog product, a recipe written in by hand, the refusals, and what a save writes to the database. 125 database tests and 71 unit tests.
- **2026-12-24** — Recipe import written (D17): the `import-recipe` function, the page where a link or text is pasted, and the review of what was read in the editor. Both API keys are stored as function secrets by the owner. Tried locally: the function's refusals (not signed in, not a member, unknown import), reading the two named blogs' pages, every failure message, and the whole app flow from pasting a link to a saved recipe, with the reading itself stood in for by hand because the Claude key exists only on the hosted project. 84 unit tests.
- **2026-12-24** — Recipe import published: the function deployed to the hosted project and the pages pushed, on the owner's go-ahead. From outside, the deployed function refuses a call with no sign-in, with the site's key alone, and with a made-up sign-in, and answers the browser's preflight. No import has run on the hosted project.
- **2026-12-24** — First real import, by the owner from the phone: a downshiftology recipe with recipe data in the page. All 7 ingredients and 6 steps came through, ounces and cups were converted and the cup conversions were flagged for checking, 5 lines matched catalog products and 2 were proposed as new. It took 11 seconds and 8,462 + 1,457 tokens, about 6 US cents at list prices. Found by reading the result back: the source's picture was lost when the reviewed import was saved. Fixed in the editor, which now carries a recipe's picture through a save, and the picture was set on that one recipe in the hosted database on the owner's go-ahead.
- **2026-12-24** — First YouTube import, by the owner from the phone. The function read the video's description through the YouTube Data API, followed its link to the written recipe on natashaskitchen, and returned all 17 ingredients in the description's two groups and all 8 steps, with every line matched to a catalog product. Pounds, ounces, cups and Fahrenheit were converted correctly, and the description's doneness chart came through as notes for the cook. It took 28 seconds and 10,941 + 3,871 tokens, about 12 US cents at list prices. One thing to improve: 8 of the 17 lines carried a note only because the source measures in spoons and the catalog adds up in grams, which is noise in the review.
- **2026-12-24** — Import instructions adjusted after the first two imports, and the function deployed again on the owner's go-ahead: a line gets a note only when there is a real reason to look at it again (an amount converted from a volume to a weight, something that had to be interpreted), no longer because the source measures in spoons and the catalog in grams. Butter given in tablespoons, sticks or cups becomes grams. Not tried on a real recipe yet: the next import is the test.
- **2026-12-25** — Ticking while cooking published on the recipe page, on the owner's request: each ingredient as it is set out, and each step as it is done. The owner was unsure about the steps, so they were built to be tried, and the owner kept them. The ticks stay on the phone. Tried locally at phone width, light and dark: ticking by the row, the ticks kept across a reload and apart for each recipe, "Debifează tot" on each list and its undo, and the shopping list unchanged. 98 unit tests. Not tried on a phone.
- **Before** — Static site with 27 recipes in `recipes.json`, added by a local script and a hand-pasted LLM prompt. See the git log.
