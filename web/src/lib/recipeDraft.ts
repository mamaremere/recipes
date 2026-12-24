// A recipe as the editor holds it: fields as they were typed, and section
// titles as items of their own, sitting between the lines and steps they head.

export interface Heading {
  kind: 'heading'
  key: string
  text: string
}

/** What the catalog needs to know about a product it does not have yet. */
export interface NewProduct {
  sectionId: string | null
  baseUnit: string
  isStaple: boolean
}

export interface IngredientLine {
  kind: 'line'
  key: string
  /** The catalog product, once one is chosen. */
  ingredientId: string | null
  name: string
  /** Set when the product is new to the catalog. */
  fresh: NewProduct | null
  quantity: string
  unitCode: string
  note: string
  /** The line as the source wrote it. Kept, never edited. */
  originalText: string | null
  /** What to check about a line that was imported. Shown while editing, never saved. */
  review: string | null
}

export interface StepItem {
  kind: 'step'
  key: string
  text: string
}

export interface RecipeDraft {
  title: string
  servings: string
  description: string
  sourceUrl: string
  sourceName: string
  videoUrl: string
  /** The recipe's picture. Carried through an edit as it is: no screen changes it yet. */
  imageUrl: string
  ingredients: (IngredientLine | Heading)[]
  steps: (StepItem | Heading)[]
}

/** The part of a stored recipe the editor starts from. */
export interface EditableRecipe {
  title: string
  servings: number | null
  description: string | null
  source_url: string | null
  source_name: string | null
  video_url: string | null
  image_url: string | null
  steps: { text: string; group: string | null }[]
  ingredients: {
    ingredient_id: string
    ingredient: { name: string }
    quantity: number | null
    unit: { code: string } | null
    note: string | null
    group_label: string | null
    original_text: string | null
  }[]
}

interface PayloadLine {
  ingredient_id?: string
  new_ingredient?: { name: string; section_id: string | null; base_unit: string; is_staple: boolean }
  quantity: number | null
  unit_code: string | null
  note: string | null
  group_label: string | null
  original_text: string | null
}

/** What `save_recipe` takes. A field that is left out keeps its stored value. */
export interface RecipePayload {
  title: string
  description: string | null
  source_url: string | null
  source_name: string | null
  video_url: string | null
  image_url: string | null
  servings: number | null
  status?: 'draft' | 'published'
  steps: { text: string; group?: string }[]
  ingredients: PayloadLine[]
}

let lastKey = 0

/** A key for a new item. Only has to be unique while the editor is open. */
export function newKey(): string {
  lastKey += 1
  return `item-${lastKey}`
}

export const newHeading = (text = ''): Heading => ({ kind: 'heading', key: newKey(), text })
export const newStep = (text = ''): StepItem => ({ kind: 'step', key: newKey(), text })
export const newLine = (): IngredientLine => ({
  kind: 'line',
  key: newKey(),
  ingredientId: null,
  name: '',
  fresh: null,
  quantity: '',
  unitCode: '',
  note: '',
  originalText: null,
  review: null,
})

export function emptyDraft(): RecipeDraft {
  return {
    title: '',
    servings: '',
    description: '',
    sourceUrl: '',
    sourceName: '',
    videoUrl: '',
    imageUrl: '',
    ingredients: [],
    steps: [],
  }
}

/** Puts a title before each run of items that share a group. */
function withHeadings<Source, Item>(
  sources: readonly Source[],
  groupOf: (source: Source) => string | null,
  toItem: (source: Source) => Item,
): (Item | Heading)[] {
  const items: (Item | Heading)[] = []
  let current: string | null = null
  for (const source of sources) {
    const group = groupOf(source)
    // Going back to no group needs a title too, an empty one, or the items
    // after it would join the group above them.
    if (group !== current) items.push(newHeading(group ?? ''))
    current = group
    items.push(toItem(source))
  }
  return items
}

/** Each item that is not a title, with the title it sits under. */
function underHeadings<Item extends { kind: string }>(
  items: readonly (Item | Heading)[],
): { item: Item; group: string | null }[] {
  const placed: { item: Item; group: string | null }[] = []
  let group: string | null = null
  for (const item of items) {
    if (item.kind === 'heading') group = (item as Heading).text.trim() || null
    else placed.push({ item: item as Item, group })
  }
  return placed
}

/** A quantity for the editor: Romanian writes the decimal with a comma. */
export function quantityText(quantity: number | null): string {
  return quantity === null ? '' : String(quantity).replace('.', ',')
}

/**
 * The number that was typed: "1,5", "1.5" or "1/2". Null when nothing was
 * typed, undefined when it is not a quantity.
 */
export function parseQuantity(text: string): number | null | undefined {
  const typed = text.trim()
  if (typed === '') return null
  const fraction = /^(\d+)\s*\/\s*(\d+)$/.exec(typed)
  const value = fraction ? Number(fraction[1]) / Number(fraction[2]) : Number(typed.replace(',', '.'))
  if (!/^(\d+([.,]\d+)?|\d+\s*\/\s*\d+)$/.test(typed) || !Number.isFinite(value) || value <= 0) return undefined
  return Math.round(value * 1000) / 1000
}

export function draftFromRecipe(recipe: EditableRecipe): RecipeDraft {
  return {
    title: recipe.title,
    servings: recipe.servings === null ? '' : String(recipe.servings),
    description: recipe.description ?? '',
    sourceUrl: recipe.source_url ?? '',
    sourceName: recipe.source_name ?? '',
    videoUrl: recipe.video_url ?? '',
    imageUrl: recipe.image_url ?? '',
    ingredients: withHeadings(
      recipe.ingredients,
      (line) => line.group_label,
      (line): IngredientLine => ({
        kind: 'line',
        key: newKey(),
        ingredientId: line.ingredient_id,
        name: line.ingredient.name,
        fresh: null,
        quantity: quantityText(line.quantity),
        unitCode: line.unit?.code ?? '',
        note: line.note ?? '',
        originalText: line.original_text,
        review: null,
      }),
    ),
    steps: withHeadings(
      recipe.steps,
      (step) => step.group,
      (step) => newStep(step.text),
    ),
  }
}

/** A recipe as the import function read it from its source (`imports.result`). */
export interface ImportedRecipe {
  title: string
  description: string | null
  servings: number | null
  source_url: string | null
  source_name: string | null
  video_url: string | null
  /** The source's own picture of the dish. */
  image_url?: string | null
  steps: { text: string; group: string | null }[]
  ingredients: {
    /** The catalog product the line was matched to, if any. */
    ingredient_id: string | null
    name: string
    /** A product the catalog does not have, proposed for the cook to confirm. */
    new_ingredient: { name: string; section_id: string | null; base_unit: string; is_staple: boolean } | null
    quantity: number | null
    unit_code: string | null
    note: string | null
    group_label: string | null
    original_text: string | null
    review: string | null
  }[]
  /** What the cook should know about the recipe as a whole before saving it. */
  review_notes: string[]
}

/**
 * The editor's starting point for a recipe that was imported. A line whose
 * product was not recognised arrives with no product, and has to be given one.
 */
export function draftFromImport(read: ImportedRecipe): RecipeDraft {
  return {
    title: read.title,
    servings: read.servings === null ? '' : String(read.servings),
    description: read.description ?? '',
    sourceUrl: read.source_url ?? '',
    sourceName: read.source_name ?? '',
    videoUrl: read.video_url ?? '',
    imageUrl: read.image_url ?? '',
    ingredients: withHeadings(
      read.ingredients ?? [],
      (line) => line.group_label,
      (line): IngredientLine => ({
        kind: 'line',
        key: newKey(),
        ingredientId: line.ingredient_id,
        name: line.ingredient_id !== null ? line.name : (line.new_ingredient?.name ?? ''),
        fresh:
          line.ingredient_id === null && line.new_ingredient
            ? {
                sectionId: line.new_ingredient.section_id,
                baseUnit: line.new_ingredient.base_unit,
                isStaple: line.new_ingredient.is_staple,
              }
            : null,
        quantity: quantityText(line.quantity),
        unitCode: line.unit_code ?? '',
        note: line.note ?? '',
        originalText: line.original_text,
        review: line.review,
      }),
    ),
    steps: withHeadings(
      read.steps ?? [],
      (step) => step.group,
      (step) => newStep(step.text),
    ),
  }
}

/** How much of a draft still asks for the cook's attention. */
export function reviewCounts(draft: RecipeDraft): { toCheck: number; newProducts: number; unmatched: number } {
  const lines = draft.ingredients.filter((item): item is IngredientLine => item.kind === 'line')
  return {
    toCheck: lines.filter((line) => line.review !== null).length,
    newProducts: lines.filter((line) => line.ingredientId === null && line.fresh !== null).length,
    unmatched: lines.filter((line) => line.ingredientId === null && line.fresh === null && line.originalText).length,
  }
}

export type DraftCheck = { ok: true; payload: RecipePayload } | { ok: false; problem: string; key?: string }

const textOrNull = (text: string) => text.trim() || null

/**
 * The draft as `save_recipe` takes it, or the first thing that stops it from
 * being saved, in words for the person editing. Empty lines and empty steps
 * are left out without complaint.
 */
export function payloadFromDraft(draft: RecipeDraft): DraftCheck {
  const title = draft.title.trim()
  if (title === '') return { ok: false, problem: 'Rețeta are nevoie de un titlu.' }

  const servingsText = draft.servings.trim()
  if (servingsText !== '' && !/^[1-9]\d*$/.test(servingsText)) {
    return { ok: false, problem: 'Numărul de porții trebuie să fie un număr întreg.' }
  }

  const ingredients: PayloadLine[] = []
  for (const { item: line, group } of underHeadings<IngredientLine>(draft.ingredients)) {
    const name = line.name.trim()
    const chosen = line.ingredientId !== null || (line.fresh !== null && name !== '')
    if (!chosen) {
      // A line that came from a source is an ingredient even when nothing else is filled in.
      if (line.quantity.trim() === '' && line.note.trim() === '' && !line.originalText) continue
      return { ok: false, problem: 'Alege produsul pentru fiecare ingredient.', key: line.key }
    }

    const quantity = parseQuantity(line.quantity)
    if (quantity === undefined) {
      return { ok: false, problem: `Cantitatea de la „${name}” nu este un număr.`, key: line.key }
    }
    if (quantity !== null && line.unitCode === '') {
      return { ok: false, problem: `Alege unitatea pentru „${name}”.`, key: line.key }
    }

    ingredients.push({
      ...(line.ingredientId !== null
        ? { ingredient_id: line.ingredientId }
        : {
            new_ingredient: {
              name,
              section_id: line.fresh!.sectionId,
              base_unit: line.fresh!.baseUnit,
              is_staple: line.fresh!.isStaple,
            },
          }),
      quantity,
      // A unit means nothing without a quantity, and the database refuses the pair.
      unit_code: quantity === null ? null : line.unitCode,
      note: textOrNull(line.note),
      group_label: group,
      original_text: line.originalText,
    })
  }

  const steps = underHeadings<StepItem>(draft.steps)
    .filter(({ item }) => item.text.trim() !== '')
    .map(({ item, group }) => (group === null ? { text: item.text.trim() } : { text: item.text.trim(), group }))

  return {
    ok: true,
    payload: {
      title,
      description: textOrNull(draft.description),
      source_url: textOrNull(draft.sourceUrl),
      source_name: textOrNull(draft.sourceName),
      video_url: textOrNull(draft.videoUrl),
      image_url: textOrNull(draft.imageUrl),
      servings: servingsText === '' ? null : Number(servingsText),
      steps,
      ingredients,
    },
  }
}

/** The items with the one at `index` moved one place up or down. */
export function moved<Item>(items: readonly Item[], index: number, by: -1 | 1): Item[] {
  const target = index + by
  if (target < 0 || target >= items.length) return [...items]
  const next = [...items]
  next.splice(target, 0, ...next.splice(index, 1))
  return next
}
