// Converts the legacy recipes.json into supabase/seeds/legacy.sql, using the
// hand-written catalog next to this file. A one-off: it goes away with
// recipes.json once the new app has replaced the legacy site.
//
//   node scripts/legacy/build-seed.mjs
//
// The script refuses to write anything if a legacy ingredient has no catalog
// entry, so a recipe can never be imported with a line silently dropped.

import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ingredients, sections, splits } from './catalog.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const sourcePath = resolve(root, 'recipes.json')
// Who published each video, and whether it still exists. Written by fetch-sources.mjs.
const sources = JSON.parse(readFileSync(resolve(root, 'scripts/legacy/sources.json'), 'utf8'))
const outputPath = resolve(root, 'supabase/seeds/legacy.sql')

// Legacy unit spellings → codes in public.units.
const UNITS = {
  g: 'g',
  ml: 'ml',
  buc: 'buc',
  capete: 'buc',
  linguri: 'lingura',
  lingurițe: 'lingurita',
  căței: 'catel',
  cățel: 'catel',
  legătură: 'legatura',
  leg: 'legatura',
  fire: 'fir',
  felii: 'felie',
  cani: 'cana',
  'conservă (400g)': 'conserva',
}

// Legacy "units" that are really a note about how the ingredient is used.
const USE_PHRASES = new Set(['după gust', 'pentru prăjit', 'pentru servire', 'pentru garnitură', 'după nevoie'])

// Ids are derived from names, so running the script twice gives the same rows.
const NAMESPACE = '8f3c2c56-2b0a-4a43-9d57-5a2d1c0e7b11'

function uuid(name) {
  const hash = createHash('sha1')
    .update(Buffer.from(NAMESPACE.replaceAll('-', ''), 'hex'))
    .update(name)
    .digest()
  hash[6] = (hash[6] & 0x0f) | 0x50
  hash[8] = (hash[8] & 0x3f) | 0x80
  const hex = hash.subarray(0, 16).toString('hex')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

/** Trims, collapses spaces, and turns cedilla ş/ţ into the comma-below ș/ț. */
function clean(text) {
  return String(text)
    .replaceAll('ş', 'ș')
    .replaceAll('ţ', 'ț')
    .replaceAll('Ş', 'Ș')
    .replaceAll('Ţ', 'Ț')
    .replace(/[ \t]+/g, ' ')
    .trim()
}

// --- Catalog lookups ---------------------------------------------------------

const problems = []
const byLegacyName = new Map()
const byName = new Map()

for (const entry of ingredients) {
  if (!sections.includes(entry.section)) problems.push(`"${entry.name}" is in an unknown section "${entry.section}"`)
  if (byName.has(entry.name)) problems.push(`"${entry.name}" is in the catalog twice`)
  byName.set(entry.name, entry)
  for (const [legacyName, how] of Object.entries(entry.from ?? { [entry.name]: null })) {
    if (byLegacyName.has(legacyName)) problems.push(`legacy name "${legacyName}" is mapped twice`)
    const mapping = typeof how === 'string' ? { note: how } : (how ?? {})
    byLegacyName.set(legacyName, { entry, note: mapping.note ?? null, unit: mapping.unit ?? null })
  }
}

// --- Recipes -------------------------------------------------------------------

const legacy = JSON.parse(readFileSync(sourcePath, 'utf8')).recipes
const usedLegacyNames = new Set()

/** Numbered lines become steps, a short line ending in ":" a group heading, the rest the description. */
function parseInstructions(text) {
  const steps = []
  const description = []
  let group = null
  for (const raw of text.split('\n')) {
    const line = clean(raw)
    if (line === '') continue
    const numbered = /^\d+[.)]\s+(.*)$/.exec(line)
    if (numbered) steps.push(group ? { text: numbered[1], group } : { text: numbered[1] })
    else if (line.endsWith(':') && line.length < 80) group = line.slice(0, -1)
    else description.push(line)
  }
  return { steps, description: description.length > 0 ? description.join('\n\n') : null }
}

function convertLine(recipe, item) {
  const legacyName = clean(item.name)
  const legacyUnit = clean(item.quantityMetric)
  const rawQuantity = item.quantityValue
  const originalText = clean(`${legacyName}: ${rawQuantity} ${legacyUnit}`)

  const notes = []
  let quantity = typeof rawQuantity === 'number' && rawQuantity > 0 ? rawQuantity : null
  // A few legacy rows hold words where the number should be ("după preferință").
  if (typeof rawQuantity === 'string' && clean(rawQuantity) !== '' && clean(rawQuantity) !== legacyUnit) {
    notes.push(clean(rawQuantity))
  }

  let unit = null
  if (USE_PHRASES.has(legacyUnit)) notes.push(legacyUnit)
  else if (legacyUnit in UNITS) unit = UNITS[legacyUnit]
  else problems.push(`${recipe.name}: unknown unit "${legacyUnit}" on "${legacyName}"`)

  const targets = splits[legacyName]
    ? splits[legacyName].map((name) => ({ entry: byName.get(name), note: null, unit: null }))
    : [byLegacyName.get(legacyName)]

  if (splits[legacyName]) usedLegacyNames.add(legacyName)
  const lines = []
  for (const target of targets) {
    if (!target?.entry) {
      problems.push(`${recipe.name}: no catalog entry for "${legacyName}"`)
      continue
    }
    usedLegacyNames.add(legacyName)
    const allNotes = [target.note, ...notes].filter(Boolean)
    lines.push({
      ingredient: target.entry,
      quantity,
      // A line has a unit only when it has a quantity.
      unit: quantity === null ? null : (target.unit ?? unit),
      note: allNotes.length > 0 ? allNotes.join(', ') : null,
      originalText,
    })
  }
  return lines
}

const recipes = legacy.map((recipe) => {
  const url = clean(recipe.videoLink)
  const { steps, description } = parseInstructions(recipe.instructions)
  if (steps.length === 0) problems.push(`${recipe.name}: no numbered steps found`)
  const source = sources[url]
  if (!source) problems.push(`${recipe.name}: ${url} is not in sources.json; run fetch-sources.mjs`)
  return {
    id: uuid(`recipe:${url}`),
    title: clean(recipe.name),
    description,
    url,
    sourceName: source?.available ? source.channel : null,
    // The link is kept as the source either way; a video that is gone is not offered to play.
    videoUrl: source?.available ? url : null,
    steps,
    lines: recipe.ingredients.flatMap((item) => convertLine(recipe, item)),
  }
})

for (const legacyName of byLegacyName.keys()) {
  if (!usedLegacyNames.has(legacyName)) problems.push(`catalog maps "${legacyName}", which no recipe uses`)
}

if (problems.length > 0) {
  console.error(`Nothing written. ${problems.length} problem(s):\n  - ${problems.join('\n  - ')}`)
  process.exit(1)
}

// --- SQL ---------------------------------------------------------------------

const text = (value) => (value === null || value === undefined ? 'null' : `'${String(value).replaceAll("'", "''")}'`)
const number = (value) => (value === null ? 'null' : String(value))

function insert(table, columns, rows, conflict = 'id') {
  if (rows.length === 0) return ''
  const values = rows.map((row) => `  (${row.join(', ')})`).join(',\n')
  return `insert into public.${table} (${columns.join(', ')}) values\n${values}\non conflict (${conflict}) do nothing;\n`
}

const usedEntries = ingredients.filter((entry) => recipes.some((r) => r.lines.some((l) => l.ingredient === entry)))

const sql = [
  '-- Generated by scripts/legacy/build-seed.mjs from recipes.json. Do not edit by hand:',
  '-- change scripts/legacy/catalog.mjs and run the script again.',
  '--',
  '-- Rows have fixed ids and every insert skips rows that already exist, so',
  '-- loading this file twice changes nothing.',
  '',
  insert(
    'store_sections',
    ['id', 'name', 'position'],
    sections.map((name, index) => [text(uuid(`section:${name}`)), text(name), (index + 1) * 10]),
  ),
  insert(
    'ingredients',
    ['id', 'name', 'aliases', 'section_id', 'base_unit', 'is_staple'],
    usedEntries.map((entry) => {
      const aliases = Object.keys(entry.from ?? {})
        .map(clean)
        .filter((alias) => alias !== entry.name)
      return [
        text(uuid(`ingredient:${entry.name}`)),
        text(entry.name),
        aliases.length > 0 ? `array[${aliases.map(text).join(', ')}]` : `'{}'`,
        text(uuid(`section:${entry.section}`)),
        text(entry.base),
        entry.staple ? 'true' : 'false',
      ]
    }),
  ),
  insert(
    'ingredient_units',
    ['ingredient_id', 'unit_code', 'to_base'],
    usedEntries.flatMap((entry) =>
      Object.entries(entry.units ?? {}).map(([unit, toBase]) => [
        text(uuid(`ingredient:${entry.name}`)),
        text(unit),
        number(toBase),
      ]),
    ),
    'ingredient_id, unit_code',
  ),
  insert(
    'recipes',
    ['id', 'title', 'description', 'source_url', 'source_name', 'video_url', 'steps', 'status'],
    recipes.map((recipe) => [
      text(recipe.id),
      text(recipe.title),
      text(recipe.description),
      text(recipe.url),
      text(recipe.sourceName),
      text(recipe.videoUrl),
      `${text(JSON.stringify(recipe.steps))}::jsonb`,
      text('published'),
    ]),
  ),
  insert(
    'recipe_ingredients',
    ['id', 'recipe_id', 'position', 'ingredient_id', 'quantity', 'unit_code', 'note', 'original_text'],
    recipes.flatMap((recipe) =>
      recipe.lines.map((line, index) => [
        text(uuid(`line:${recipe.id}:${index}`)),
        text(recipe.id),
        index + 1,
        text(uuid(`ingredient:${line.ingredient.name}`)),
        number(line.quantity),
        text(line.unit),
        text(line.note),
        text(line.originalText),
      ]),
    ),
  ),
].join('\n')

mkdirSync(dirname(outputPath), { recursive: true })
writeFileSync(outputPath, sql)

const lineCount = recipes.reduce((sum, recipe) => sum + recipe.lines.length, 0)
console.log(
  `Wrote ${outputPath}\n` +
    `  ${recipes.length} recipes, ${recipes.reduce((sum, r) => sum + r.steps.length, 0)} steps\n` +
    `  ${lineCount} ingredient lines from ${byLegacyName.size + Object.keys(splits).length} legacy names\n` +
    `  ${usedEntries.length} catalog ingredients in ${sections.length} sections\n` +
    `  ${recipes.filter((recipe) => recipe.videoUrl === null).length} recipes whose video is no longer on YouTube`,
)
