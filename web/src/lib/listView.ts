// Turns the rows of the shopping list into what the screen shows: one line per
// product, grouped by store section. Pure, so it can be tested without a server.

import { foldForSearch } from './format'

/** One contribution to the list: a recipe's need for an ingredient, or a hand-typed item. */
export interface ListRow {
  id: string
  /** Rows added by one action: all the lines of one recipe, or one typed item. */
  batchId: string
  ingredientId: string | null
  /** The catalog name, or what was typed for something the catalog does not have. */
  name: string
  recipeId: string | null
  recipeTitle: string | null
  quantity: number | null
  unitCode: string | null
  /** The unit the ingredient is summed in, and the quantity in it when a conversion is known. */
  baseUnit: string | null
  baseQuantity: number | null
  isStaple: boolean
  sectionId: string | null
  sectionName: string | null
  sectionPosition: number | null
  checkedAt: string | null
  createdAt: string
  /** Left unbought when a shop was finished, and kept for the next one. */
  isCarried: boolean
}

export interface Amount {
  quantity: number
  unitCode: string
}

/** One product on the list, whatever the recipes call it or measure it in. */
export interface ListLine {
  key: string
  name: string
  rowIds: string[]
  /** Rows not ticked yet. */
  openRowIds: string[]
  /** Rows typed by hand, which are the ones a person takes off one at a time. */
  handRowIds: string[]
  /** Every row is ticked. */
  done: boolean
  /** What is still to buy. Once the line is done, everything that was bought. */
  amounts: Amount[]
  /** Titles of the recipes that need it. */
  recipes: string[]
  /** Left over from an earlier shop. */
  carried: boolean
}

export interface ListSection {
  key: string
  name: string
  lines: ListLine[]
  doneCount: number
}

export interface ListRecipe {
  batchId: string
  recipeId: string
  title: string
}

export interface ListView {
  sections: ListSection[]
  /** Cupboard staples that only recipes asked for: checked at home, not in the store. */
  staples: ListLine[]
  recipes: ListRecipe[]
  /** Lines still to buy, staples not counted. */
  openCount: number
  /** Ticked rows: what finishing the shop records as bought. */
  tickedRows: number
}

/** A finished shop, as the history shows it. */
export interface TripView {
  bought: ListLine[]
  /** On the list that day and not ticked. The "check at home" staples are left out. */
  notBought: ListLine[]
}

/** The section for typed items the catalog does not know, and so cannot place. */
export const NO_SECTION = { key: 'none', name: 'Fără raion' }

export function buildListView(rows: ListRow[]): ListView {
  const ordered = [...rows].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))

  const groups = new Map<string, ListRow[]>()
  for (const row of ordered) {
    const key = row.ingredientId ?? `text:${foldForSearch(row.name.trim())}`
    const group = groups.get(key)
    if (group) group.push(row)
    else groups.set(key, [row])
  }

  const sections = new Map<string, { name: string; position: number; lines: ListLine[] }>()
  const staples: ListLine[] = []

  for (const [key, group] of groups) {
    const first = group[0] as ListRow
    const line = toLine(key, group)

    // A staple someone typed is wanted from the store, so it joins the main list.
    if (first.isStaple && line.handRowIds.length === 0) {
      staples.push(line)
      continue
    }

    const sectionKey = first.sectionId ?? NO_SECTION.key
    let section = sections.get(sectionKey)
    if (!section) {
      section = {
        name: first.sectionName ?? NO_SECTION.name,
        position: first.sectionPosition ?? Number.POSITIVE_INFINITY,
        lines: [],
      }
      sections.set(sectionKey, section)
    }
    section.lines.push(line)
  }

  const sortedSections: ListSection[] = [...sections.entries()]
    .sort(([, a], [, b]) => a.position - b.position || a.name.localeCompare(b.name, 'ro'))
    .map(([key, section]) => ({
      key,
      name: section.name,
      lines: section.lines.sort(byName),
      doneCount: section.lines.filter((line) => line.done).length,
    }))

  return {
    sections: sortedSections,
    staples: staples.sort(byName),
    recipes: recipesOf(ordered),
    openCount: sortedSections.reduce((count, section) => count + section.lines.length - section.doneCount, 0),
    tickedRows: rows.filter((row) => row.checkedAt !== null).length,
  }
}

/** Splits the list as it stood when a shop was finished into what was bought and what was not. */
export function buildTripView(rows: ListRow[]): TripView {
  const lines = (view: ListView) => [...view.sections.flatMap((section) => section.lines), ...view.staples]
  // Whether a staple counts as something to buy is decided on the whole list, as it was on screen.
  const toBuy = new Set(buildListView(rows).sections.flatMap((section) => section.lines.map((line) => line.key)))
  return {
    bought: lines(buildListView(rows.filter((row) => row.checkedAt !== null))),
    notBought: lines(buildListView(rows.filter((row) => row.checkedAt === null))).filter((line) => toBuy.has(line.key)),
  }
}

function byName(a: ListLine, b: ListLine): number {
  return a.name.localeCompare(b.name, 'ro')
}

function toLine(key: string, rows: ListRow[]): ListLine {
  const open = rows.filter((row) => row.checkedAt === null)
  const recipes: string[] = []
  for (const row of rows) {
    if (row.recipeTitle !== null && !recipes.includes(row.recipeTitle)) recipes.push(row.recipeTitle)
  }
  return {
    key,
    name: (rows[0] as ListRow).name.trim(),
    rowIds: rows.map((row) => row.id),
    openRowIds: open.map((row) => row.id),
    handRowIds: rows.filter((row) => row.recipeId === null).map((row) => row.id),
    done: open.length === 0,
    amounts: sumAmounts(open.length > 0 ? open : rows),
    recipes,
    carried: rows.some((row) => row.isCarried),
  }
}

/**
 * Adds quantities up in the ingredient's base unit. A quantity with no known
 * conversion is never guessed: it is added up in its own unit and shown as a
 * second amount. Rows without a quantity ("după gust") add nothing.
 */
export function sumAmounts(rows: ListRow[]): Amount[] {
  const totals = new Map<string, number>()
  let baseUnit: string | null = null

  for (const row of rows) {
    if (row.quantity === null || row.unitCode === null) continue
    const converted = row.baseQuantity !== null && row.baseUnit !== null
    const unitCode = converted ? (row.baseUnit as string) : row.unitCode
    const quantity = converted ? (row.baseQuantity as number) : row.quantity
    if (converted) baseUnit = unitCode
    totals.set(unitCode, (totals.get(unitCode) ?? 0) + quantity)
  }

  return [...totals.entries()]
    .map(([unitCode, quantity]) => ({ unitCode, quantity: Math.round(quantity * 1000) / 1000 }))
    .sort((a, b) => Number(b.unitCode === baseUnit) - Number(a.unitCode === baseUnit))
}

function recipesOf(rows: ListRow[]): ListRecipe[] {
  const seen = new Set<string>()
  const recipes: ListRecipe[] = []
  for (const row of rows) {
    if (row.recipeId === null || seen.has(row.batchId)) continue
    seen.add(row.batchId)
    recipes.push({ batchId: row.batchId, recipeId: row.recipeId, title: row.recipeTitle ?? '' })
  }
  return recipes
}
