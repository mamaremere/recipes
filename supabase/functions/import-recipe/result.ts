// Turning what the model read into the draft the recipe editor opens.
// Nothing here knows about the model's API or the database.

export interface CatalogProduct {
  id: string
  name: string
  aliases: string[]
  base_unit: string
}

export interface StoreSection {
  id: string
  name: string
}

/** One ingredient line as the model returns it. */
export interface ReadLine {
  group: string | null
  catalog_number: number | null
  new_product: { name: string; section_number: number | null; base_unit: string; is_staple: boolean } | null
  quantity: number | null
  unit: string | null
  note: string | null
  original_text: string
  review: string | null
}

/** The recipe as the model returns it. */
export interface ReadRecipe {
  found: boolean
  problem: string | null
  title: string
  description: string | null
  servings: number | null
  ingredients: ReadLine[]
  steps: { group: string | null; text: string }[]
  review_notes: string[]
}

export interface ResultLine {
  /** The catalog product, when the line matched one. */
  ingredient_id: string | null
  name: string
  /** A product the catalog does not have yet, for the cook to confirm. */
  new_ingredient: { name: string; section_id: string | null; base_unit: string; is_staple: boolean } | null
  quantity: number | null
  unit_code: string | null
  note: string | null
  group_label: string | null
  original_text: string | null
  /** What the cook should check about this line. */
  review: string | null
}

/** What is stored in `imports.result`. */
export interface ImportResult {
  title: string
  description: string | null
  servings: number | null
  source_url: string | null
  source_name: string | null
  video_url: string | null
  image_url: string | null
  steps: { text: string; group: string | null }[]
  ingredients: ResultLine[]
  review_notes: string[]
}

const clean = (text: string | null | undefined) => text?.replace(/\s+/g, ' ').trim() || null

/** Lower case, no diacritics: how two spellings of a product name are compared. */
const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()

const joined = (...notes: (string | null)[]) => notes.filter((note) => note !== null).join(' ') || null

export function toResult(
  read: ReadRecipe,
  catalog: readonly CatalogProduct[],
  sections: readonly StoreSection[],
  unitCodes: readonly string[],
  source: { sourceUrl: string | null; sourceName: string | null; videoUrl: string | null; imageUrl: string | null },
): ImportResult {
  const byName = new Map<string, CatalogProduct>()
  for (const product of catalog) {
    for (const name of [product.name, ...product.aliases]) byName.set(fold(name), product)
  }

  const ingredients = read.ingredients.map((line): ResultLine => {
    // The catalog is numbered from 1 in the order it was shown to the model.
    const numbered = line.catalog_number === null ? undefined : catalog[line.catalog_number - 1]
    const proposed = clean(line.new_product?.name)
    // A "new" product that the catalog has under that very name is not new.
    const product = numbered ?? (proposed ? byName.get(fold(proposed)) : undefined)

    const hasAmount =
      line.quantity !== null && Number.isFinite(line.quantity) && line.quantity > 0 && line.unit !== null && unitCodes.includes(line.unit)
    const lostAmount = line.quantity !== null && !hasAmount ? 'Cantitatea nu a putut fi trecută: vezi textul din sursă.' : null

    const rest = {
      quantity: hasAmount ? Math.round((line.quantity as number) * 1000) / 1000 : null,
      unit_code: hasAmount ? line.unit : null,
      note: clean(line.note),
      group_label: clean(line.group),
      original_text: clean(line.original_text),
    }

    if (product) {
      return { ingredient_id: product.id, name: product.name, new_ingredient: null, ...rest, review: joined(clean(line.review), lostAmount) }
    }
    if (proposed && line.new_product) {
      const name = proposed.charAt(0).toLocaleUpperCase('ro') + proposed.slice(1)
      const section = line.new_product.section_number === null ? undefined : sections[line.new_product.section_number - 1]
      return {
        ingredient_id: null,
        name,
        new_ingredient: {
          name,
          section_id: section?.id ?? null,
          base_unit: unitCodes.includes(line.new_product.base_unit) ? line.new_product.base_unit : 'g',
          is_staple: line.new_product.is_staple === true,
        },
        ...rest,
        review: joined(clean(line.review), lostAmount),
      }
    }
    return {
      ingredient_id: null,
      name: '',
      new_ingredient: null,
      ...rest,
      review: joined('Produsul nu a fost recunoscut. Alege-l din catalog.', clean(line.review), lostAmount),
    }
  })

  const servings = read.servings !== null && Number.isInteger(read.servings) && read.servings > 0 ? read.servings : null

  return {
    title: clean(read.title) ?? '',
    description: clean(read.description),
    servings,
    source_url: source.sourceUrl,
    source_name: source.sourceName,
    video_url: source.videoUrl,
    image_url: source.imageUrl,
    steps: read.steps
      .map((step) => ({ text: clean(step.text) ?? '', group: clean(step.group) }))
      .filter((step) => step.text !== ''),
    ingredients,
    review_notes: read.review_notes.map((note) => clean(note)).filter((note): note is string => note !== null),
  }
}
