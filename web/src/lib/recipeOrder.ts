// The order of the recipe list: by name or by when each recipe was last
// chosen, either way round. Each phone remembers its own choice.

import { safeLocalStorage } from './queryClient'

export type RecipeOrder = 'name-asc' | 'name-desc' | 'used-desc' | 'used-asc'

export const DEFAULT_ORDER: RecipeOrder = 'name-asc'

/** The choices, in the order the picker shows them. */
export const RECIPE_ORDERS: ReadonlyArray<{ value: RecipeOrder; label: string }> = [
  { value: 'name-asc', label: 'Nume, A–Z' },
  { value: 'name-desc', label: 'Nume, Z–A' },
  { value: 'used-desc', label: 'Alese recent' },
  { value: 'used-asc', label: 'Alese demult' },
]

/**
 * The recipes in the given order, as a new array.
 *
 * By last use, the two directions are each other's mirror: recent first puts
 * the recipes that were never chosen last, long ago first puts them first,
 * since those are the ones that have waited longest. Recipes that tie, and the
 * never-chosen ones among themselves, go by name from A to Z.
 */
export function sortRecipes<T extends { id: string; title: string }>(
  recipes: readonly T[],
  order: RecipeOrder,
  lastUsedAt: (recipeId: string) => string | undefined,
): T[] {
  const byName = (a: T, b: T) => a.title.localeCompare(b.title, 'ro')
  if (order === 'name-asc') return [...recipes].sort(byName)
  if (order === 'name-desc') return [...recipes].sort((a, b) => byName(b, a))

  const direction = order === 'used-desc' ? -1 : 1
  // A recipe that was never chosen counts as chosen before any date.
  const usedAt = (recipe: T) => {
    const at = lastUsedAt(recipe.id)
    const time = at === undefined ? Number.NaN : Date.parse(at)
    return Number.isNaN(time) ? Number.NEGATIVE_INFINITY : time
  }
  const times = new Map(recipes.map((recipe) => [recipe.id, usedAt(recipe)]))
  return [...recipes].sort((a, b) => {
    const timeA = times.get(a.id)!
    const timeB = times.get(b.id)!
    if (timeA === timeB) return byName(a, b)
    return timeA < timeB ? -direction : direction
  })
}

const STORAGE_KEY = 'retete.order.v1'

/** The order this phone was left on, or the default. */
export function readRecipeOrder(): RecipeOrder {
  try {
    const stored = safeLocalStorage()?.getItem(STORAGE_KEY)
    return RECIPE_ORDERS.find((choice) => choice.value === stored)?.value ?? DEFAULT_ORDER
  } catch {
    return DEFAULT_ORDER
  }
}

export function saveRecipeOrder(order: RecipeOrder): void {
  try {
    safeLocalStorage()?.setItem(STORAGE_KEY, order)
  } catch {
    // A full or refused storage only means the choice is not remembered.
  }
}
