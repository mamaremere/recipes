# Requirements

What the app must do, written from the owners' side. How it is built is in [architecture.md](architecture.md).

Lines marked **(assumed)** were not asked for and are not confirmed yet. Every other line was asked for or confirmed by the owner, most recently on 2026-12-25.

## Who uses it

Two people in one household, almost always on their iPhones. Nobody else needs access. Reaching other people is not a goal.

## Recipes

- The recipe book is in Romanian and uses the metric system.
- Every recipe has a title, an ingredient list with quantities, and numbered steps with one action per step.
- The source is kept: the link, and the name of the site or channel.
- When the recipe has a video, the recipe page shows it.
- The recipe list can be ordered by name or by when each recipe was last chosen, in either direction. Each phone remembers the order it was left on.
- While cooking, each ingredient on the recipe page can be ticked as it is set out, and the ticks can be cleared. They stay on that phone and are not shared with the other one.
- The steps can be ticked the same way as they are done.
- Any recipe can be corrected by hand, and a recipe can be written in by hand. **(assumed)**
- Correcting a recipe does not lose what it said before.

## Adding recipes

- Recipes are added from inside the app, on the phone, by pasting a link.
- Sources include recipe blogs (natashaskitchen.com, downshiftology.com) and YouTube recipe videos.
- The app translates to Romanian, converts to metric, splits the method into steps and matches the ingredients to the shared catalog.
- An imported recipe is a draft. One of the owners reviews and corrects it before it joins the book.
- When a link cannot be read, the text can be pasted instead. **(assumed)**
- New recipes are added occasionally. Existing ones are used often.

## Shopping list

- Selecting recipes adds their ingredients to the list.
- One ingredient is one line, whatever the recipes call it or measure it in. Garlic never appears as "1 cățel" and "2 căpățâni" on separate lines.
- Lines are grouped by department and ordered the way the Carrefour hypermarket in Brăila is walked. The owner supplies that order.
- Each line shows which recipes it comes from.
- Both phones see the same list. A tick on one phone appears on the other within seconds.
- One wrong tap cannot lose the list. Deletions can be undone and past lists can be looked up. This replaces a shared iOS note that was once wiped by accident with no way back.
- The list keeps working with poor signal inside the store, and syncs when signal returns.
- Items that come from no recipe (milk, detergent) can be added by hand.
- Things normally in the cupboard (salt, pepper, oil) are listed apart as "check at home", so they do not clutter the list.
- Finishing a shop ends the week: the list starts clean and no recipe stays marked. What was not bought is kept for next time or dropped, as the shopper chooses at that moment. A list can also be emptied without having shopped.

## Keeping track

- Notes on a recipe: what was good, what was changed.
- For each recipe: when it was last chosen for a shopping list, and how often. Each finished shop shows the recipes it was for. Nobody logs this by hand.
- Maybe later: marking a recipe as cooked on a day when nothing was bought for it.

## Access

- Only the two owners can open the app. Sign-in is with a Google account.

## Not in scope for now

- Sharing recipes publicly, or more than one household.
- A meal-planning calendar, nutrition data, prices.
- Scaling a recipe to more or fewer servings. Servings are stored so this can be added later.
- A native app from the App Store. The web app is added to the home screen.
