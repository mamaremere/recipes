import { describe, expect, it } from 'vitest'
import {
  countOf,
  foldForSearch,
  formatAmount,
  formatDecimal,
  formatFraction,
  formatListAmount,
  hostLabel,
  formatSince,
  sinceParts,
  timesOf,
} from './format'

describe('formatDecimal', () => {
  it('uses the Romanian decimal comma and thousands point', () => {
    expect(formatDecimal(7.5)).toBe('7,5')
    expect(formatDecimal(1500)).toBe('1.500')
    expect(formatDecimal(3)).toBe('3')
  })
})

describe('formatFraction', () => {
  it('writes quarters as glyphs', () => {
    expect(formatFraction(0.5)).toBe('½')
    expect(formatFraction(0.25)).toBe('¼')
    expect(formatFraction(1.25)).toBe('1¼')
    expect(formatFraction(2.75)).toBe('2¾')
  })

  it('falls back to a decimal for other values', () => {
    expect(formatFraction(0.4)).toBe('0,4')
    expect(formatFraction(6)).toBe('6')
  })
})

describe('formatAmount', () => {
  const clove = { code: 'catel', singular: 'cățel', plural: 'căței' }
  const millilitre = { code: 'ml', singular: 'ml', plural: 'ml' }

  it('picks the singular up to one and the plural above it', () => {
    expect(formatAmount(1, clove)).toBe('1 cățel')
    expect(formatAmount(0.5, clove)).toBe('½ cățel')
    expect(formatAmount(6, clove)).toBe('6 căței')
    expect(formatAmount(1.5, clove)).toBe('1½ căței')
  })

  it('writes measured units as decimals', () => {
    expect(formatAmount(7.5, millilitre)).toBe('7,5 ml')
    expect(formatAmount(0.5, millilitre)).toBe('0,5 ml')
  })

  it('is empty for a line without a quantity', () => {
    expect(formatAmount(null, null)).toBe('')
  })
})

describe('foldForSearch', () => {
  it('ignores case and diacritics', () => {
    expect(foldForSearch('Tocăniță de Vită')).toBe('tocanita de vita')
    expect(foldForSearch('Çılbır')).toBe('cilbir')
  })
})

describe('hostLabel', () => {
  it('names a source by its site', () => {
    expect(hostLabel('https://www.downshiftology.com/recipes/x/')).toBe('downshiftology.com')
  })
})

describe('formatListAmount', () => {
  const units = new Map([
    ['g', { code: 'g', singular: 'g', plural: 'g' }],
    ['kg', { code: 'kg', singular: 'kg', plural: 'kg' }],
    ['ml', { code: 'ml', singular: 'ml', plural: 'ml' }],
    ['l', { code: 'l', singular: 'l', plural: 'l' }],
    ['catel', { code: 'catel', singular: 'cățel', plural: 'căței' }],
  ])

  it('moves large weights and volumes up a unit', () => {
    expect(formatListAmount(1500, 'g', units)).toBe('1,5 kg')
    expect(formatListAmount(1000, 'ml', units)).toBe('1 l')
    expect(formatListAmount(999, 'g', units)).toBe('999 g')
  })

  it('leaves counted units as they are', () => {
    expect(formatListAmount(12, 'catel', units)).toBe('12 căței')
    expect(formatListAmount(1, 'catel', units)).toBe('1 cățel')
  })

  it('falls back to the code for a unit it has no label for', () => {
    expect(formatListAmount(2, 'cutie', units)).toBe('2 cutie')
  })
})

describe('countOf', () => {
  it('counts the Romanian way', () => {
    const count = (n: number) => countOf(n, 'produs', 'produse')
    expect([1, 2, 19, 20, 101, 119, 120, 200].map(count)).toEqual([
      'un produs',
      '2 produse',
      '19 produse',
      '20 de produse',
      '101 produse',
      '119 produse',
      '120 de produse',
      '200 de produse',
    ])
  })
})

describe('timesOf', () => {
  it('says how often the Romanian way', () => {
    expect([1, 2, 19, 20, 101, 120].map(timesOf)).toEqual([
      'o dată',
      'de 2 ori',
      'de 19 ori',
      'de 20 de ori',
      'de 101 ori',
      'de 120 de ori',
    ])
  })
})

describe('sinceParts', () => {
  const now = new Date(2026, 11, 24, 9, 0)
  const daysAgo = (days: number, hour = 20) => new Date(2026, 11, 24 - days, hour, 0)

  it('counts calendar days, not hours', () => {
    expect(sinceParts(daysAgo(0, 1), now)).toEqual({ value: 0, unit: 'day' })
    // Late yesterday evening is yesterday, though less than a day has passed.
    expect(sinceParts(daysAgo(1, 23), now)).toEqual({ value: 1, unit: 'day' })
    expect(sinceParts(daysAgo(6), now)).toEqual({ value: 6, unit: 'day' })
  })

  it('moves to weeks, months and years as the gap grows', () => {
    expect(sinceParts(daysAgo(7), now)).toEqual({ value: 1, unit: 'week' })
    expect(sinceParts(daysAgo(34), now)).toEqual({ value: 4, unit: 'week' })
    expect(sinceParts(daysAgo(35), now)).toEqual({ value: 1, unit: 'month' })
    expect(sinceParts(daysAgo(200), now)).toEqual({ value: 6, unit: 'month' })
    expect(sinceParts(daysAgo(800), now)).toEqual({ value: 2, unit: 'year' })
  })

  it('never reports the future', () => {
    expect(sinceParts(new Date(2026, 11, 26), now)).toEqual({ value: 0, unit: 'day' })
  })
})

describe('formatSince', () => {
  it('reads naturally in Romanian', () => {
    const now = new Date(2026, 11, 24, 9, 0)
    const since = (days: number) => formatSince(new Date(2026, 11, 24 - days, 12, 0), now)
    expect([0, 1, 3, 14].map(since)).toEqual(['azi', 'ieri', 'acum 3 zile', 'acum 2 săptămâni'])
  })
})
