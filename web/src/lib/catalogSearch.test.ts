import { describe, expect, it } from 'vitest'
import { searchCatalog } from './catalogSearch'

const catalog = [
  { id: '1', name: 'Lapte', aliases: ['Lapte integral'] },
  { id: '2', name: 'Lapte bătut', aliases: [] },
  { id: '3', name: 'Ciocolată cu lapte', aliases: [] },
  { id: '4', name: 'Zahăr', aliases: ['Zahăr alb', 'Zahăr granulat'] },
  { id: '5', name: 'Ceapă', aliases: [] },
]

describe('searchCatalog', () => {
  it('finds nothing for an empty search', () => {
    expect(searchCatalog(catalog, '  ')).toEqual([])
  })

  it('puts the exact product first, then names that start with the text', () => {
    const matches = searchCatalog(catalog, 'lapte')
    expect(matches.map((match) => match.entry.name)).toEqual(['Lapte', 'Lapte bătut', 'Ciocolată cu lapte'])
    expect(matches.map((match) => match.exact)).toEqual([true, false, false])
  })

  it('ignores case and diacritics, and looks at other names too', () => {
    expect(searchCatalog(catalog, 'CEAPA')[0]!.entry.name).toBe('Ceapă')
    const sugar = searchCatalog(catalog, 'zahar granulat')
    expect(sugar).toHaveLength(1)
    expect(sugar[0]!.exact).toBe(true)
  })

  it('returns no more than the limit', () => {
    expect(searchCatalog(catalog, 'a', 2)).toHaveLength(2)
  })
})
