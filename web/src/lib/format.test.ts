import { describe, expect, it } from 'vitest'
import { foldForSearch, formatAmount, formatDecimal, formatFraction, hostLabel } from './format'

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
