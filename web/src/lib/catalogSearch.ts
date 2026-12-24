import { foldForSearch } from './format'

export interface CatalogEntry {
  id: string
  name: string
  aliases: string[]
}

export interface CatalogMatch {
  entry: CatalogEntry
  /** The text is the whole name, or one of the other names, of this product. */
  exact: boolean
}

/**
 * Products whose name, or other name, contains the text. Diacritics and case
 * are ignored. Exact matches come first, then names that start with the text.
 */
export function searchCatalog(catalog: CatalogEntry[], text: string, limit = 6): CatalogMatch[] {
  const needle = foldForSearch(text.trim())
  if (needle === '') return []

  const ranked: { match: CatalogMatch; rank: number }[] = []
  for (const entry of catalog) {
    const names = [entry.name, ...entry.aliases].map(foldForSearch)
    const exact = names.includes(needle)
    const rank = exact
      ? 0
      : names.some((name) => name.startsWith(needle))
        ? 1
        : names.some((name) => name.includes(needle))
          ? 2
          : null
    if (rank !== null) ranked.push({ match: { entry, exact }, rank })
  }

  return ranked
    .sort((a, b) => a.rank - b.rank || a.match.entry.name.localeCompare(b.match.entry.name, 'ro'))
    .slice(0, limit)
    .map((item) => item.match)
}
