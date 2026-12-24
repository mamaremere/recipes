import { describe, expect, it } from 'vitest'
import {
  draftFromRecipe,
  emptyDraft,
  moved,
  newHeading,
  newLine,
  newStep,
  parseQuantity,
  payloadFromDraft,
  quantityText,
  type EditableRecipe,
  type IngredientLine,
} from './recipeDraft'

const stored: EditableRecipe = {
  title: 'Tocană',
  servings: 4,
  description: null,
  source_url: 'https://example.test/tocana',
  source_name: 'Un blog',
  video_url: null,
  steps: [
    { text: 'Taie carnea.', group: null },
    { text: 'Amestecă sosul.', group: 'Pentru sos' },
    { text: 'Servește.', group: null },
  ],
  ingredients: [
    {
      ingredient_id: 'vita',
      ingredient: { name: 'Vită' },
      quantity: 1.5,
      unit: { code: 'kg' },
      note: 'cuburi',
      group_label: null,
      original_text: '3 lb beef',
    },
    {
      ingredient_id: 'usturoi',
      ingredient: { name: 'Usturoi' },
      quantity: 3,
      unit: { code: 'catel' },
      note: null,
      group_label: 'Pentru sos',
      original_text: null,
    },
    {
      ingredient_id: 'sare',
      ingredient: { name: 'Sare' },
      quantity: null,
      unit: null,
      note: 'după gust',
      group_label: 'Pentru sos',
      original_text: null,
    },
  ],
}

const line = (fields: Partial<IngredientLine>): IngredientLine => ({ ...newLine(), ...fields })

describe('draftFromRecipe', () => {
  const draft = draftFromRecipe(stored)

  it('turns group labels into titles between the lines', () => {
    expect(draft.ingredients.map((item) => (item.kind === 'heading' ? `# ${item.text}` : item.name))).toEqual([
      'Vită',
      '# Pentru sos',
      'Usturoi',
      'Sare',
    ])
  })

  it('adds an empty title where the steps leave a group', () => {
    expect(draft.steps.map((item) => (item.kind === 'heading' ? `# ${item.text}` : item.text))).toEqual([
      'Taie carnea.',
      '# Pentru sos',
      'Amestecă sosul.',
      '# ',
      'Servește.',
    ])
  })

  it('shows quantities with a decimal comma', () => {
    expect(draft.ingredients[0]).toMatchObject({ quantity: '1,5', unitCode: 'kg', originalText: '3 lb beef' })
  })

  it('comes back as the same recipe when nothing was changed', () => {
    const check = payloadFromDraft(draft)
    expect(check).toMatchObject({
      ok: true,
      payload: {
        title: 'Tocană',
        servings: 4,
        description: null,
        source_url: 'https://example.test/tocana',
        steps: [{ text: 'Taie carnea.' }, { text: 'Amestecă sosul.', group: 'Pentru sos' }, { text: 'Servește.' }],
        ingredients: [
          { ingredient_id: 'vita', quantity: 1.5, unit_code: 'kg', note: 'cuburi', group_label: null, original_text: '3 lb beef' },
          { ingredient_id: 'usturoi', quantity: 3, unit_code: 'catel', group_label: 'Pentru sos' },
          { ingredient_id: 'sare', quantity: null, unit_code: null, note: 'după gust', group_label: 'Pentru sos' },
        ],
      },
    })
  })
})

describe('payloadFromDraft', () => {
  const titled = { ...emptyDraft(), title: 'Ceva' }

  it('asks for a title', () => {
    expect(payloadFromDraft(emptyDraft())).toMatchObject({ ok: false, problem: 'Rețeta are nevoie de un titlu.' })
  })

  it('refuses servings that are not a whole number', () => {
    expect(payloadFromDraft({ ...titled, servings: '2,5' }).ok).toBe(false)
    expect(payloadFromDraft({ ...titled, servings: ' 6 ' })).toMatchObject({ ok: true, payload: { servings: 6 } })
  })

  it('leaves out empty lines and empty steps', () => {
    const check = payloadFromDraft({ ...titled, ingredients: [newLine()], steps: [newStep('  '), newStep(' Fierbe. ')] })
    expect(check).toMatchObject({ ok: true, payload: { ingredients: [], steps: [{ text: 'Fierbe.' }] } })
  })

  it('points at a line that has an amount but no product', () => {
    const orphan = line({ quantity: '2', unitCode: 'g' })
    expect(payloadFromDraft({ ...titled, ingredients: [orphan] })).toEqual({
      ok: false,
      problem: 'Alege produsul pentru fiecare ingredient.',
      key: orphan.key,
    })
  })

  it('refuses a quantity that is not a number, or one without a unit', () => {
    const flour = { ingredientId: 'faina', name: 'Făină' }
    expect(payloadFromDraft({ ...titled, ingredients: [line({ ...flour, quantity: 'două', unitCode: 'g' })] })).toMatchObject({
      ok: false,
      problem: 'Cantitatea de la „Făină” nu este un număr.',
    })
    expect(payloadFromDraft({ ...titled, ingredients: [line({ ...flour, quantity: '200' })] })).toMatchObject({
      ok: false,
      problem: 'Alege unitatea pentru „Făină”.',
    })
  })

  it('drops a unit that has no quantity', () => {
    const check = payloadFromDraft({ ...titled, ingredients: [line({ ingredientId: 'sare', name: 'Sare', unitCode: 'g' })] })
    expect(check).toMatchObject({ ok: true, payload: { ingredients: [{ quantity: null, unit_code: null }] } })
  })

  it('sends a product the catalog does not have with what the catalog needs', () => {
    const fresh = line({ name: ' Boia afumată ', fresh: { sectionId: 'condimente', baseUnit: 'g', isStaple: true } })
    const check = payloadFromDraft({ ...titled, ingredients: [newHeading('Marinată'), fresh] })
    expect(check).toMatchObject({
      ok: true,
      payload: {
        ingredients: [
          {
            new_ingredient: { name: 'Boia afumată', section_id: 'condimente', base_unit: 'g', is_staple: true },
            group_label: 'Marinată',
          },
        ],
      },
    })
    expect(check.ok && 'ingredient_id' in check.payload.ingredients[0]!).toBe(false)
  })
})

describe('parseQuantity', () => {
  it('reads commas, points and simple fractions', () => {
    expect(['1,5', '1.5', ' 200 ', '1/2', '1 / 3'].map(parseQuantity)).toEqual([1.5, 1.5, 200, 0.5, 0.333])
  })

  it('tells nothing typed from something that is not a quantity', () => {
    expect(parseQuantity('  ')).toBeNull()
    expect(['două', '0', '-2', '1/0', '1,2,3', '2 g'].map(parseQuantity)).toEqual(Array(6).fill(undefined))
  })
})

describe('quantityText', () => {
  it('writes the decimal with a comma', () => {
    expect([null, 2, 0.5].map(quantityText)).toEqual(['', '2', '0,5'])
  })
})

describe('moved', () => {
  it('moves an item one place and stops at the ends', () => {
    expect(moved(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c'])
    expect(moved(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b'])
    expect(moved(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c'])
  })
})
