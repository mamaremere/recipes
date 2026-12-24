import { describe, expect, it } from 'vitest'
import {
  draftFromImport,
  draftFromRecipe,
  emptyDraft,
  moved,
  newHeading,
  newLine,
  newStep,
  parseQuantity,
  payloadFromDraft,
  quantityText,
  reviewCounts,
  type EditableRecipe,
  type ImportedRecipe,
  type IngredientLine,
} from './recipeDraft'

const stored: EditableRecipe = {
  title: 'Tocană',
  servings: 4,
  description: null,
  source_url: 'https://example.test/tocana',
  source_name: 'Un blog',
  video_url: null,
  image_url: 'https://example.test/tocana.jpg',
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

const read: ImportedRecipe = {
  title: 'Plăcintă cu pui',
  description: 'O plăcintă de casă.',
  servings: 8,
  source_url: 'https://example.test/pot-pie',
  source_name: 'Un blog',
  video_url: null,
  image_url: 'https://example.test/pot-pie.jpg',
  steps: [
    { text: 'Călește legumele.', group: 'Umplutură' },
    { text: 'Coace 30 de minute la 200°C.', group: null },
  ],
  ingredients: [
    {
      ingredient_id: 'unt',
      name: 'Unt',
      new_ingredient: null,
      quantity: 85,
      unit_code: 'g',
      note: 'nesărat',
      group_label: 'Umplutură',
      original_text: '6 Tbsp unsalted butter',
      review: null,
    },
    {
      ingredient_id: null,
      name: 'Ciuperci champignon',
      new_ingredient: { name: 'Ciuperci champignon', section_id: 'legume', base_unit: 'g', is_staple: false },
      quantity: 225,
      unit_code: 'g',
      note: null,
      group_label: 'Umplutură',
      original_text: '8 oz mushrooms',
      review: null,
    },
    {
      ingredient_id: 'faina',
      name: 'Făină albă',
      new_ingredient: null,
      quantity: 40,
      unit_code: 'g',
      note: null,
      group_label: 'Umplutură',
      original_text: '1/3 cup all-purpose flour',
      review: 'Convertit din volum (1/3 cană), verifică greutatea.',
    },
    {
      ingredient_id: null,
      name: '',
      new_ingredient: null,
      quantity: null,
      unit_code: null,
      note: null,
      group_label: null,
      original_text: 'pepper',
      review: 'Produsul nu a fost recunoscut. Alege-l din catalog.',
    },
  ],
  review_notes: ['Aluatul nu are rețetă în sursă.'],
}

describe('draftFromImport', () => {
  const draft = draftFromImport(read)
  const lines = draft.ingredients.filter((item): item is IngredientLine => item.kind === 'line')

  it('fills the fields and keeps the groups as titles', () => {
    expect(draft).toMatchObject({ title: 'Plăcintă cu pui', servings: '8', sourceUrl: 'https://example.test/pot-pie' })
    expect(draft.ingredients.map((item) => (item.kind === 'heading' ? `# ${item.text}` : item.name))).toEqual([
      '# Umplutură',
      'Unt',
      'Ciuperci champignon',
      'Făină albă',
      '# ',
      '',
    ])
    expect(draft.steps.map((item) => (item.kind === 'heading' ? `# ${item.text}` : item.text))).toEqual([
      '# Umplutură',
      'Călește legumele.',
      '# ',
      'Coace 30 de minute la 200°C.',
    ])
  })

  it('tells a catalog product from a proposed one and from one that was not recognised', () => {
    expect(lines[0]).toMatchObject({ ingredientId: 'unt', fresh: null, quantity: '85', unitCode: 'g', review: null })
    expect(lines[1]).toMatchObject({
      ingredientId: null,
      fresh: { sectionId: 'legume', baseUnit: 'g', isStaple: false },
      originalText: '8 oz mushrooms',
    })
    expect(lines[3]).toMatchObject({ ingredientId: null, fresh: null, name: '', originalText: 'pepper' })
  })

  it('counts what still asks for attention', () => {
    expect(reviewCounts(draft)).toEqual({ toCheck: 2, newProducts: 1, unmatched: 1 })
  })

  it('cannot be saved while a line from the source has no product', () => {
    const check = payloadFromDraft(draft)
    expect(check).toMatchObject({ ok: false, problem: 'Alege produsul pentru fiecare ingredient.', key: lines[3]!.key })
  })

  it('saves once every line has a product, without the review notes', () => {
    const fixed = {
      ...draft,
      ingredients: draft.ingredients.map((item) =>
        item.kind === 'line' && item.originalText === 'pepper' ? { ...item, ingredientId: 'piper', name: 'Piper' } : item,
      ),
    }
    const check = payloadFromDraft(fixed)
    expect(check.ok).toBe(true)
    if (!check.ok) return
    expect(check.payload.ingredients).toHaveLength(4)
    expect(check.payload.ingredients[1]).toMatchObject({
      new_ingredient: { name: 'Ciuperci champignon', section_id: 'legume', base_unit: 'g', is_staple: false },
      group_label: 'Umplutură',
    })
    expect(check.payload.ingredients[3]).toMatchObject({ ingredient_id: 'piper', quantity: null, group_label: null })
    expect(JSON.stringify(check.payload)).not.toContain('review')
    expect(check.payload.image_url).toBe('https://example.test/pot-pie.jpg')
    expect(check.payload.steps).toEqual([
      { text: 'Călește legumele.', group: 'Umplutură' },
      { text: 'Coace 30 de minute la 200°C.' },
    ])
  })
})

describe('the recipe picture', () => {
  it('survives an edit of a saved recipe, which has no field for it', () => {
    const check = payloadFromDraft(draftFromRecipe(stored))
    expect(check.ok && check.payload.image_url).toBe('https://example.test/tocana.jpg')
  })

  it('is empty for a recipe written in by hand, and for an older import that has none', () => {
    const typed = payloadFromDraft({ ...emptyDraft(), title: 'Clătite' })
    expect(typed.ok && typed.payload.image_url).toBeNull()
    const { image_url: _none, ...older } = read
    expect(draftFromImport(older).imageUrl).toBe('')
  })
})
