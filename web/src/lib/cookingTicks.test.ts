import { describe, expect, it } from 'vitest'
import { parseStored, pruned, readTicks, saveTicks, toggled } from './cookingTicks'

/** A stand-in for localStorage. */
function memoryStorage(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
    size: () => items.size,
  }
}

describe('toggled', () => {
  it('adds a value that was not there', () => {
    expect(toggled(['a'], 'b')).toEqual(['a', 'b'])
  })

  it('takes out a value that was there', () => {
    expect(toggled([1, 2, 3], 2)).toEqual([1, 3])
  })

  it('leaves the given list as it was', () => {
    const before = ['a']
    toggled(before, 'b')
    expect(before).toEqual(['a'])
  })
})

describe('pruned', () => {
  it('drops ticks for ingredient lines the recipe no longer has', () => {
    const ticks = { ingredients: ['old', 'kept'], steps: [] }
    expect(pruned(ticks, ['kept', 'new'], 0).ingredients).toEqual(['kept'])
  })

  it('drops ticks for steps past the end of the method', () => {
    const ticks = { ingredients: [], steps: [0, 1, 3, 4] }
    expect(pruned(ticks, [], 3).steps).toEqual([1, 3])
  })
})

describe('parseStored', () => {
  it('reads what was stored', () => {
    const stored = { r1: { ingredients: ['a'], steps: [2] } }
    expect(parseStored(JSON.stringify(stored))).toEqual(stored)
  })

  it('starts empty when nothing was stored or it cannot be read', () => {
    expect(parseStored(null)).toEqual({})
    expect(parseStored('not json')).toEqual({})
    expect(parseStored('[1, 2]')).toEqual({})
  })

  it('leaves out what is not in the expected shape', () => {
    const raw = JSON.stringify({
      r1: { ingredients: ['a', 7, null], steps: [1, 'two', 2.5] },
      r2: 'ticked',
      r3: { ingredients: 'a' },
    })
    expect(parseStored(raw)).toEqual({ r1: { ingredients: ['a'], steps: [1] } })
  })
})

describe('readTicks and saveTicks', () => {
  it('keeps each recipe apart', () => {
    const storage = memoryStorage()
    saveTicks('r1', { ingredients: ['a'], steps: [] }, storage)
    saveTicks('r2', { ingredients: [], steps: [1, 2] }, storage)

    expect(readTicks('r1', storage)).toEqual({ ingredients: ['a'], steps: [] })
    expect(readTicks('r2', storage)).toEqual({ ingredients: [], steps: [1, 2] })
  })

  it('has nothing ticked for a recipe it has not seen', () => {
    expect(readTicks('r1', memoryStorage())).toEqual({ ingredients: [], steps: [] })
  })

  it('stores nothing for a recipe once its ticks are cleared', () => {
    const storage = memoryStorage()
    saveTicks('r1', { ingredients: ['a'], steps: [1] }, storage)
    saveTicks('r2', { ingredients: ['b'], steps: [] }, storage)

    saveTicks('r1', { ingredients: [], steps: [] }, storage)
    expect(readTicks('r1', storage)).toEqual({ ingredients: [], steps: [] })
    expect(readTicks('r2', storage)).toEqual({ ingredients: ['b'], steps: [] })

    saveTicks('r2', { ingredients: [], steps: [] }, storage)
    expect(storage.size()).toBe(0)
  })

  it('works with no storage, and with one that refuses', () => {
    expect(readTicks('r1', null)).toEqual({ ingredients: [], steps: [] })
    expect(() => saveTicks('r1', { ingredients: ['a'], steps: [] }, null)).not.toThrow()

    const refusing = {
      getItem: () => null,
      setItem: () => {
        throw new Error('full')
      },
      removeItem: () => {},
    }
    expect(() => saveTicks('r1', { ingredients: ['a'], steps: [] }, refusing)).not.toThrow()
  })
})
