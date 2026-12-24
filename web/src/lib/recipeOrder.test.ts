import { describe, expect, it } from 'vitest'
import { RECIPE_ORDERS, sortRecipes, type RecipeOrder } from './recipeOrder'

const recipes = [
  { id: 'supa', title: 'Supă de roșii' },
  { id: 'ardei', title: 'Ardei umpluți' },
  { id: 'snitel', title: 'Șnițel' },
  { id: 'tocana', title: 'Tocană' },
  { id: 'salata', title: 'Salată' },
]

// The stew was chosen last week, the soup a month ago, the salad on the same
// day as the soup. The peppers and the schnitzel were never chosen.
const lastUsed: Record<string, string> = {
  tocana: '2026-12-17T18:00:00Z',
  supa: '2026-11-20T18:00:00Z',
  salata: '2026-11-20T18:00:00Z',
}

const titles = (order: RecipeOrder) => sortRecipes(recipes, order, (id) => lastUsed[id]).map((recipe) => recipe.title)

describe('sortRecipes', () => {
  it('orders by name the Romanian way, with ș after s', () => {
    expect(titles('name-asc')).toEqual(['Ardei umpluți', 'Salată', 'Supă de roșii', 'Șnițel', 'Tocană'])
  })

  it('reverses the names', () => {
    expect(titles('name-desc')).toEqual(['Tocană', 'Șnițel', 'Supă de roșii', 'Salată', 'Ardei umpluți'])
  })

  it('puts the most recently chosen first and the never chosen last', () => {
    expect(titles('used-desc')).toEqual(['Tocană', 'Salată', 'Supă de roșii', 'Ardei umpluți', 'Șnițel'])
  })

  it('puts the never chosen first, then the ones chosen longest ago', () => {
    expect(titles('used-asc')).toEqual(['Ardei umpluți', 'Șnițel', 'Salată', 'Supă de roșii', 'Tocană'])
  })

  it('treats a date it cannot read as never chosen', () => {
    const order = sortRecipes(recipes.slice(0, 2), 'used-desc', (id) => (id === 'supa' ? 'not a date' : undefined))
    expect(order.map((recipe) => recipe.title)).toEqual(['Ardei umpluți', 'Supă de roșii'])
  })

  it('leaves the given list as it was', () => {
    const before = recipes.map((recipe) => recipe.id)
    sortRecipes(recipes, 'name-desc', () => undefined)
    expect(recipes.map((recipe) => recipe.id)).toEqual(before)
  })
})

describe('RECIPE_ORDERS', () => {
  it('offers both directions for the name and for the last use', () => {
    expect(RECIPE_ORDERS.map((choice) => choice.value)).toEqual(['name-asc', 'name-desc', 'used-desc', 'used-asc'])
  })
})
