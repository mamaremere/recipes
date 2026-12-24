// When each recipe was last chosen. Nothing is logged by hand: a recipe was
// used when it was on a shopping list that got finished (D15).

import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { TRIPS_KEY } from './list'
import { supabase } from './supabase'

export interface RecipeUse {
  /** How many finished lists the recipe was on. */
  times: number
  /** When the last of them was finished. */
  lastAt: string
}

export interface TripRecipe {
  id: string
  title: string
}

// The keys start with the trips' key, so whatever refreshes the trip history
// (finishing a shop, undoing it, a change on the other phone) refreshes these.

async function fetchTotals() {
  const { data, error } = await supabase.from('recipe_use_totals').select('recipe_id, times_used, last_used_at')
  if (error) throw error
  return data
}

/** For every recipe that was on a finished list: how often, and when last. */
export function useRecipeUses(): { uses: ReadonlyMap<string, RecipeUse>; loaded: boolean } {
  const query = useQuery({ queryKey: [...TRIPS_KEY, 'recipe-totals'], queryFn: fetchTotals, staleTime: 0 })
  const uses = useMemo(() => {
    const map = new Map<string, RecipeUse>()
    for (const row of query.data ?? []) {
      if (row.recipe_id && row.times_used !== null && row.last_used_at) {
        map.set(row.recipe_id, { times: row.times_used, lastAt: row.last_used_at })
      }
    }
    return map
  }, [query.data])
  return { uses, loaded: query.data !== undefined }
}

/** The recipes that were on each of the given finished lists, by trip. */
export function useTripRecipes(tripIds: string[]): ReadonlyMap<string, TripRecipe[]> {
  const query = useQuery({
    queryKey: [...TRIPS_KEY, 'recipes', tripIds],
    enabled: tripIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('recipe_uses')
        .select('trip_id, recipe_id, recipe_title')
        .in('trip_id', tripIds)
      if (error) throw error
      return data
    },
  })
  return useMemo(() => {
    const byTrip = new Map<string, TripRecipe[]>()
    for (const row of query.data ?? []) {
      if (!row.trip_id || !row.recipe_id) continue
      const recipes = byTrip.get(row.trip_id) ?? []
      recipes.push({ id: row.recipe_id, title: row.recipe_title ?? '' })
      byTrip.set(row.trip_id, recipes)
    }
    for (const recipes of byTrip.values()) recipes.sort((a, b) => a.title.localeCompare(b.title, 'ro'))
    return byTrip
  }, [query.data])
}
