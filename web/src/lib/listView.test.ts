import { describe, expect, it } from 'vitest'
import { buildListView, buildTripView, sumAmounts, type ListRow } from './listView'

let counter = 0

/** A list row with sensible defaults: an unticked, uncounted catalog product. */
function row(overrides: Partial<ListRow>): ListRow {
  counter += 1
  return {
    id: `row-${counter}`,
    batchId: `batch-${counter}`,
    ingredientId: 'garlic',
    name: 'Usturoi',
    recipeId: null,
    recipeTitle: null,
    quantity: null,
    unitCode: null,
    baseUnit: 'catel',
    baseQuantity: null,
    isStaple: false,
    sectionId: 'veg',
    sectionName: 'Legume și fructe',
    sectionPosition: 10,
    checkedAt: null,
    isCarried: false,
    createdAt: `2026-12-24T10:00:${String(counter % 60).padStart(2, '0')}Z`,
    ...overrides,
  }
}

const fromStew = { recipeId: 'stew', recipeTitle: 'Tocăniță', batchId: 'batch-stew' }
const fromPasta = { recipeId: 'pasta', recipeTitle: 'Paste', batchId: 'batch-pasta' }

describe('buildListView', () => {
  it('shows one line for an ingredient that two recipes need', () => {
    const view = buildListView([
      row({ ...fromStew, quantity: 2, unitCode: 'catel', baseQuantity: 2 }),
      row({ ...fromPasta, quantity: 1, unitCode: 'capatana', baseQuantity: 10 }),
    ])

    expect(view.sections).toHaveLength(1)
    const [line] = view.sections[0]!.lines
    expect(line!.name).toBe('Usturoi')
    expect(line!.amounts).toEqual([{ unitCode: 'catel', quantity: 12 }])
    expect(line!.recipes).toEqual(['Tocăniță', 'Paste'])
    expect(line!.rowIds).toHaveLength(2)
  })

  it('keeps a quantity it cannot convert as a second amount', () => {
    const view = buildListView([
      row({ ingredientId: 'honey', name: 'Miere', baseUnit: 'g', quantity: 50, unitCode: 'g', baseQuantity: 50 }),
      row({ ingredientId: 'honey', name: 'Miere', baseUnit: 'g', quantity: 60, unitCode: 'ml', baseQuantity: null }),
    ])

    expect(view.sections[0]!.lines[0]!.amounts).toEqual([
      { unitCode: 'g', quantity: 50 },
      { unitCode: 'ml', quantity: 60 },
    ])
  })

  it('orders sections the way the store is walked, and lines by name', () => {
    const view = buildListView([
      row({ ingredientId: 'milk', name: 'Lapte', sectionId: 'dairy', sectionName: 'Lactate', sectionPosition: 50 }),
      row({ ingredientId: 'onion', name: 'Ceapă' }),
      row({ ingredientId: 'pepper', name: 'Ardei' }),
    ])

    expect(view.sections.map((section) => section.name)).toEqual(['Legume și fructe', 'Lactate'])
    expect(view.sections[0]!.lines.map((line) => line.name)).toEqual(['Ardei', 'Ceapă'])
  })

  it('is done only when every row is ticked, and then shows what is left to buy', () => {
    const ticked = '2026-12-24T11:00:00Z'
    const partly = buildListView([
      row({ ...fromStew, quantity: 2, unitCode: 'catel', baseQuantity: 2, checkedAt: ticked }),
      row({ ...fromPasta, quantity: 3, unitCode: 'catel', baseQuantity: 3 }),
    ])
    const line = partly.sections[0]!.lines[0]!
    expect(line.done).toBe(false)
    expect(line.amounts).toEqual([{ unitCode: 'catel', quantity: 3 }])
    expect(line.openRowIds).toHaveLength(1)
    expect(partly.openCount).toBe(1)
    expect(partly.tickedRows).toBe(1)

    const all = buildListView([
      row({ ...fromStew, quantity: 2, unitCode: 'catel', baseQuantity: 2, checkedAt: ticked }),
      row({ ...fromPasta, quantity: 3, unitCode: 'catel', baseQuantity: 3, checkedAt: ticked }),
    ])
    expect(all.sections[0]!.lines[0]!.done).toBe(true)
    expect(all.sections[0]!.lines[0]!.amounts).toEqual([{ unitCode: 'catel', quantity: 5 }])
    expect(all.sections[0]!.doneCount).toBe(1)
    expect(all.openCount).toBe(0)
  })

  it('lists cupboard staples apart, unless someone typed them', () => {
    const salt = { ingredientId: 'salt', name: 'Sare', isStaple: true, baseUnit: 'g' }
    const fromRecipe = buildListView([row({ ...salt, ...fromStew })])
    expect(fromRecipe.sections).toHaveLength(0)
    expect(fromRecipe.staples.map((line) => line.name)).toEqual(['Sare'])
    expect(fromRecipe.openCount).toBe(0)

    const typed = buildListView([row({ ...salt, ...fromStew }), row({ ...salt })])
    expect(typed.staples).toHaveLength(0)
    expect(typed.sections[0]!.lines[0]!.handRowIds).toHaveLength(1)
  })

  it('merges typed items that differ only in case or diacritics, in a section of their own', () => {
    const typed = { ingredientId: null, baseUnit: null, sectionId: null, sectionName: null, sectionPosition: null }
    const view = buildListView([
      row({ ...typed, name: 'Șervețele' }),
      row({ ...typed, name: 'servetele ' }),
      row({ ingredientId: 'onion', name: 'Ceapă' }),
    ])

    expect(view.sections.map((section) => section.name)).toEqual(['Legume și fructe', 'Fără raion'])
    expect(view.sections[1]!.lines).toHaveLength(1)
    expect(view.sections[1]!.lines[0]!.name).toBe('Șervețele')
    expect(view.sections[1]!.lines[0]!.rowIds).toHaveLength(2)
  })

  it('names each recipe on the list once', () => {
    const view = buildListView([
      row({ ...fromStew }),
      row({ ...fromStew, ingredientId: 'onion', name: 'Ceapă' }),
      row({ ...fromPasta }),
      row({ ingredientId: 'milk', name: 'Lapte' }),
    ])

    expect(view.recipes).toEqual([
      { batchId: 'batch-stew', recipeId: 'stew', title: 'Tocăniță' },
      { batchId: 'batch-pasta', recipeId: 'pasta', title: 'Paste' },
    ])
  })

  it('says which lines are left over from an earlier shop', () => {
    const view = buildListView([
      row({ isCarried: true }),
      row({ ingredientId: 'flour', name: 'Făină', sectionId: 'pantry', sectionName: 'Băcănie', sectionPosition: 20 }),
    ])

    const lines = view.sections.flatMap((section) => section.lines)
    expect(lines.map((line) => [line.name, line.carried])).toEqual([
      ['Usturoi', true],
      ['Făină', false],
    ])
  })
})

describe('buildTripView', () => {
  const salt = { ingredientId: 'salt', name: 'Sare', isStaple: true, sectionId: 'spice', sectionName: 'Condimente' }
  const flour = { ingredientId: 'flour', name: 'Făină', sectionId: 'pantry', sectionName: 'Băcănie' }

  it('splits a finished shop into what was bought and what was not', () => {
    const trip = buildTripView([
      row({ ...fromStew, checkedAt: '2026-12-24T11:00:00Z', quantity: 2, unitCode: 'catel', baseQuantity: 2 }),
      row({ ...fromPasta, quantity: 3, unitCode: 'catel', baseQuantity: 3 }),
      row({ ...fromStew, ...flour }),
    ])

    expect(trip.bought.map((line) => [line.name, line.amounts])).toEqual([['Usturoi', [{ quantity: 2, unitCode: 'catel' }]]])
    expect(trip.notBought.map((line) => [line.name, line.amounts])).toEqual([
      ['Făină', []],
      ['Usturoi', [{ quantity: 3, unitCode: 'catel' }]],
    ])
  })

  it('does not call a cupboard staple unbought, unless someone typed it', () => {
    expect(buildTripView([row({ ...fromStew, ...salt })]).notBought).toEqual([])

    const typed = buildTripView([row({ ...fromStew, ...salt }), row({ ...salt, checkedAt: '2026-12-24T11:00:00Z' })])
    expect(typed.bought.map((line) => line.name)).toEqual(['Sare'])
    expect(typed.notBought.map((line) => line.name)).toEqual(['Sare'])
  })
})

describe('sumAmounts', () => {
  it('adds nothing for rows without a quantity', () => {
    expect(sumAmounts([row({}), row({})])).toEqual([])
  })

  it('does not leave rounding noise in the total', () => {
    const tenths = [0.1, 0.2].map((quantity) => row({ quantity, unitCode: 'catel', baseQuantity: quantity }))
    expect(sumAmounts(tenths)).toEqual([{ unitCode: 'catel', quantity: 0.3 }])
  })
})
