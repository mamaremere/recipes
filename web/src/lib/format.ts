export interface UnitLabel {
  code: string
  singular: string
  plural: string
}

const FRACTIONS: Record<string, string> = {
  '0.25': '¼',
  '0.5': '½',
  '0.75': '¾',
}

/** Measured units read as decimals ("7,5 ml"); counted ones as fractions ("½ ceapă"). */
const METRIC_UNITS = new Set(['g', 'kg', 'ml', 'l'])

const numberFormat = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 2 })

/** Romanian decimals: 7.5 → "7,5", 1500 → "1.500". */
export function formatDecimal(quantity: number): string {
  return numberFormat.format(quantity)
}

/** Quarters as glyphs: 0.5 → "½", 1.25 → "1¼". Anything else falls back to a decimal. */
export function formatFraction(quantity: number): string {
  const whole = Math.trunc(quantity)
  const glyph = FRACTIONS[String(Number((quantity - whole).toFixed(3)))]
  if (!glyph) return formatDecimal(quantity)
  return whole === 0 ? glyph : `${whole}${glyph}`
}

/** "2 căței", "½ lingură", "7,5 ml". Empty when the line has no quantity. */
export function formatAmount(quantity: number | null, unit: UnitLabel | null): string {
  if (quantity === null || unit === null) return ''
  const number = METRIC_UNITS.has(unit.code) ? formatDecimal(quantity) : formatFraction(quantity)
  return `${number} ${quantity > 1 ? unit.plural : unit.singular}`
}

/**
 * An amount on the shopping list. Large weights and volumes move up a unit,
 * the way they are bought: 1500 g reads "1,5 kg", 1200 ml reads "1,2 l".
 */
export function formatListAmount(quantity: number, unitCode: string, units: ReadonlyMap<string, UnitLabel>): string {
  const larger = unitCode === 'g' ? 'kg' : unitCode === 'ml' ? 'l' : null
  const code = larger !== null && quantity >= 1000 ? larger : unitCode
  const value = code === unitCode ? quantity : quantity / 1000
  return formatAmount(value, units.get(code) ?? { code, singular: code, plural: code })
}

/** Lower-case and without diacritics, so "tocanita" finds "Tocăniță". */
export function foldForSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    // Dotless i has no decomposition, so it is folded by hand.
    .replaceAll('ı', 'i')
}

/** "youtube.com" for a YouTube link: a readable name for a source without one. */
export function hostLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

/**
 * A count with its noun, the Romanian way: "un produs", "3 produse",
 * "20 de produse". From 20 on, and in every later hundred, "de" comes between.
 */
export function countOf(count: number, one: string, many: string): string {
  if (count === 1) return `un ${one}`
  const lastTwo = count % 100
  return lastTwo === 0 || lastTwo >= 20 ? `${count} de ${many}` : `${count} ${many}`
}

/** How often, the Romanian way: "o dată", "de 3 ori", "de 20 de ori". */
export function timesOf(count: number): string {
  if (count === 1) return 'o dată'
  const lastTwo = count % 100
  return lastTwo === 0 || lastTwo >= 20 ? `de ${count} de ori` : `de ${count} ori`
}

/**
 * How long ago something was, in whole calendar days and then in the largest
 * unit that fits: days within a week, weeks within five, then months, then years.
 */
export function sinceParts(then: Date, now: Date): { value: number; unit: 'day' | 'week' | 'month' | 'year' } {
  const dayOf = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  const days = Math.max(0, Math.round((dayOf(now) - dayOf(then)) / 86_400_000))
  if (days < 7) return { value: days, unit: 'day' }
  if (days < 35) return { value: Math.floor(days / 7), unit: 'week' }
  if (days < 365) return { value: Math.floor(days / 30), unit: 'month' }
  return { value: Math.floor(days / 365), unit: 'year' }
}

const relativeTime = new Intl.RelativeTimeFormat('ro', { numeric: 'auto' })

/** "azi", "ieri", "acum 3 zile", "săptămâna trecută", "acum 2 luni". */
export function formatSince(then: Date, now: Date = new Date()): string {
  const { value, unit } = sinceParts(then, now)
  return relativeTime.format(value === 0 ? 0 : -value, unit)
}

