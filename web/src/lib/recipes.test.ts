import { describe, expect, it, vi } from 'vitest'

// The module under test creates the Supabase client on import; these tests
// only use its pure helpers.
vi.mock('./supabase', () => ({ supabase: {} }))

const { groupConsecutive, parseSteps } = await import('./recipes')

describe('parseSteps', () => {
  it('reads steps with and without a group', () => {
    expect(parseSteps([{ text: 'Taie ceapa.' }, { text: 'Amestecă.', group: 'Pentru sos' }])).toEqual([
      { text: 'Taie ceapa.', group: null },
      { text: 'Amestecă.', group: 'Pentru sos' },
    ])
  })

  it('drops anything that is not a step', () => {
    expect(parseSteps([null, 'text', { text: '' }, { group: 'x' }, ['a'], { text: 'Bun.' }])).toEqual([
      { text: 'Bun.', group: null },
    ])
    expect(parseSteps('nu e listă')).toEqual([])
  })
})

describe('groupConsecutive', () => {
  it('keeps the order and splits when the group changes', () => {
    const items = [
      { n: 1, g: null },
      { n: 2, g: 'Sos' },
      { n: 3, g: 'Sos' },
      { n: 4, g: null },
    ]
    expect(groupConsecutive(items, (i) => i.g).map((g) => [g.label, g.items.map((i) => i.n)])).toEqual([
      [null, [1]],
      ['Sos', [2, 3]],
      [null, [4]],
    ])
  })
})
