// What the cook has ticked on a recipe page: the ingredients already set out
// and the steps already done. It is kept on this phone only, one entry per
// recipe, until it is cleared from the page. Nothing here reaches the server.

import { useEffect, useState } from 'react'
import { safeLocalStorage } from './queryClient'

export interface CookingTicks {
  /** Ids of the ticked ingredient lines. */
  ingredients: string[]
  /** Numbers of the ticked steps, counted from 1 as the page shows them. */
  steps: number[]
}

type TickStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null

const STORAGE_KEY = 'retete.ticks.v1'

/** The values with one taken out if it was there, added if it was not. */
export function toggled<T>(values: readonly T[], value: T): T[] {
  return values.includes(value) ? values.filter((other) => other !== value) : [...values, value]
}

/**
 * Only the ticks that still point at something on the recipe. An edit can
 * replace ingredient lines or shorten the method, and a tick for what is gone
 * is dropped.
 */
export function pruned(ticks: CookingTicks, lineIds: readonly string[], stepCount: number): CookingTicks {
  return {
    ingredients: ticks.ingredients.filter((id) => lineIds.includes(id)),
    steps: ticks.steps.filter((number) => number >= 1 && number <= stepCount),
  }
}

/** Every recipe's ticks as stored, leaving out anything that is not in the expected shape. */
export function parseStored(raw: string | null): Record<string, CookingTicks> {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw ?? '{}')
  } catch {
    return {}
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
  const all: Record<string, CookingTicks> = {}
  for (const [recipeId, value] of Object.entries(parsed)) {
    if (value === null || typeof value !== 'object') continue
    const { ingredients, steps } = value as Record<string, unknown>
    const ticks: CookingTicks = {
      ingredients: Array.isArray(ingredients) ? ingredients.filter((id) => typeof id === 'string') : [],
      steps: Array.isArray(steps) ? steps.filter((number) => Number.isInteger(number)) : [],
    }
    if (ticks.ingredients.length > 0 || ticks.steps.length > 0) all[recipeId] = ticks
  }
  return all
}

/** The ticks this phone holds for a recipe. */
export function readTicks(recipeId: string, storage: TickStorage = safeLocalStorage()): CookingTicks {
  try {
    return parseStored(storage?.getItem(STORAGE_KEY) ?? null)[recipeId] ?? { ingredients: [], steps: [] }
  } catch {
    return { ingredients: [], steps: [] }
  }
}

/** Keeps a recipe's ticks. A recipe with nothing ticked takes up no room. */
export function saveTicks(recipeId: string, ticks: CookingTicks, storage: TickStorage = safeLocalStorage()): void {
  try {
    const all = parseStored(storage?.getItem(STORAGE_KEY) ?? null)
    if (ticks.ingredients.length > 0 || ticks.steps.length > 0) all[recipeId] = ticks
    else delete all[recipeId]
    if (Object.keys(all).length === 0) storage?.removeItem(STORAGE_KEY)
    else storage?.setItem(STORAGE_KEY, JSON.stringify(all))
  } catch {
    // A full or refused storage only means the ticks last until the app is closed.
  }
}

/**
 * A recipe's ticks, kept on the phone as they change. They are read once, when
 * the component appears, so the component that uses this is keyed by the recipe.
 */
export function useCookingTicks(recipeId: string) {
  const [ticks, setTicks] = useState(() => readTicks(recipeId))
  useEffect(() => saveTicks(recipeId, ticks), [recipeId, ticks])
  return [ticks, setTicks] as const
}
