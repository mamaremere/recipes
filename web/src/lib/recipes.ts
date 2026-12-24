import { useQuery } from '@tanstack/react-query'
import type { Json } from './database.types'
import { queryClient } from './queryClient'
import type { RecipePayload } from './recipeDraft'
import { supabase } from './supabase'

export interface Step {
  text: string
  /** Heading the step sits under, such as "Pentru sos". */
  group: string | null
}

/** Steps are stored as JSON, so their shape is checked on the way in. */
export function parseSteps(value: Json): Step[] {
  if (!Array.isArray(value)) return []
  const steps: Step[] = []
  for (const item of value) {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) continue
    const { text, group } = item
    if (typeof text !== 'string' || text.trim() === '') continue
    steps.push({ text, group: typeof group === 'string' && group.trim() !== '' ? group : null })
  }
  return steps
}

async function fetchRecipes() {
  const { data, error } = await supabase
    .from('recipes')
    .select('id, title, video_url, image_url')
    .eq('status', 'published')
    .is('deleted_at', null)
  if (error) throw error
  // Sorted here, not in the query, so that ș, ț and ă fall where Romanian puts them.
  return data.sort((a, b) => a.title.localeCompare(b.title, 'ro'))
}

export type RecipeSummary = Awaited<ReturnType<typeof fetchRecipes>>[number]

export function useRecipes() {
  return useQuery({ queryKey: ['recipes'], queryFn: fetchRecipes })
}

async function fetchRecipe(id: string) {
  const { data, error } = await supabase
    .from('recipes')
    .select(
      `id, title, description, source_url, source_name, video_url, image_url, servings, steps, status,
       recipe_ingredients (
         id, position, quantity, note, group_label, ingredient_id, original_text,
         ingredient:ingredients ( name ),
         unit:units ( code, singular, plural )
       )`,
    )
    .eq('id', id)
    .is('deleted_at', null)
    // Lines that a later save replaced are kept in the table, but are not the recipe's.
    .is('recipe_ingredients.deleted_at', null)
    .order('position', { referencedTable: 'recipe_ingredients' })
    .maybeSingle()
  if (error) throw error
  if (data === null) return null
  const { steps, recipe_ingredients, ...recipe } = data
  return { ...recipe, steps: parseSteps(steps), ingredients: recipe_ingredients }
}

export type Recipe = NonNullable<Awaited<ReturnType<typeof fetchRecipe>>>
export type RecipeIngredient = Recipe['ingredients'][number]

export function useRecipe(id: string | undefined) {
  return useQuery({
    queryKey: ['recipe', id],
    enabled: id !== undefined,
    queryFn: () => fetchRecipe(id as string),
  })
}

/** Consecutive items that share a group, in their original order. */
export function groupConsecutive<T>(items: T[], groupOf: (item: T) => string | null) {
  const groups: { label: string | null; items: T[] }[] = []
  for (const item of items) {
    const label = groupOf(item)
    const last = groups.at(-1)
    if (last && last.label === label) last.items.push(item)
    else groups.push({ label, items: [item] })
  }
  return groups
}

/**
 * Saves a recipe as a whole: creates it when the id is new, changes it
 * otherwise. The database keeps what the recipe looked like before (D16).
 */
export async function saveRecipe(id: string, payload: RecipePayload): Promise<void> {
  const { error } = await supabase.rpc('save_recipe', { p_recipe_id: id, p_recipe: payload as unknown as Json })
  if (error) throw error
  // A save can change a title on the list, add products to the catalog and
  // change what the recipe puts on the shopping list. Saves are rare, so
  // everything is simply read again.
  await queryClient.invalidateQueries()
}

