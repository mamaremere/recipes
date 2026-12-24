// Reads the recipe behind a link or a pasted text (docs/decisions.md D4).
//
// The app adds a row to `imports` and calls this function with the row's id.
// The function answers at once and keeps working: it reads the source, asks
// Claude for the recipe in the book's format, and writes that into the row,
// where the app is watching for it. Nothing becomes a recipe here. A person
// reviews the result in the editor, and saving it there makes the recipe.
//
// It works as the member who called it, through the same access rules as the
// app, and uses no key that could get around them.

import '@supabase/functions-js/edge-runtime.d.ts'
import { withSupabase, type SupabaseContext } from '@supabase/server'
import { readRecipe, ReadError, type Unit } from './read.ts'
import { toResult, type CatalogProduct, type StoreSection } from './result.ts'
import { gather, SourceError } from './sources.ts'

type Database = SupabaseContext['supabase']

// The runtime's way to keep working after the answer has been sent.
const runtime = (globalThis as { EdgeRuntime?: { waitUntil(work: Promise<unknown>): unknown } }).EdgeRuntime

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
// A reading that has not finished in this long was cut off, and may be started again.
const STALE_AFTER_MS = 3 * 60 * 1000

interface ImportRow {
  id: string
  source_url: string | null
  source_text: string | null
  status: string
  updated_at: string
}

async function loadBook(db: Database) {
  const [products, sections, units] = await Promise.all([
    db.from('ingredients').select('id, name, aliases, base_unit').is('deleted_at', null).order('name'),
    db.from('store_sections').select('id, name').is('deleted_at', null).order('position'),
    db.from('units').select('code, singular, dimension, to_base').order('code'),
  ])
  const failed = products.error ?? sections.error ?? units.error
  if (failed) throw new Error(`Could not read the catalog: ${failed.message}`)
  return {
    catalog: (products.data ?? []) as CatalogProduct[],
    sections: (sections.data ?? []) as StoreSection[],
    units: (units.data ?? []) as Unit[],
  }
}

async function read(db: Database, row: ImportRow): Promise<void> {
  const started = Date.now()
  let trace: Record<string, unknown> = {}
  let usage: Record<string, unknown> = {}
  try {
    const book = await loadBook(db)
    const material = await gather({ url: row.source_url, text: row.source_text }, Deno.env.get('YOUTUBE_API_KEY'))
    trace = material.trace

    const reading = await readRecipe(material.text, book.catalog, book.sections, book.units)
    usage = reading.usage
    if (!reading.recipe.found) {
      throw new ReadError(reading.recipe.problem?.trim() || 'Nu am găsit o rețetă în ce ai lipit.')
    }

    const result = toResult(
      reading.recipe,
      book.catalog,
      book.sections,
      book.units.map((unit) => unit.code),
      material,
    )
    if (result.title === '' || (result.ingredients.length === 0 && result.steps.length === 0)) {
      throw new ReadError('Nu am găsit o rețetă în ce ai lipit.')
    }

    const { error } = await db
      .from('imports')
      .update({ status: 'ready', result, error: null, usage: { ...usage, source: trace, total_ms: Date.now() - started } })
      .eq('id', row.id)
    if (error) throw new Error(`Could not save the result: ${error.message}`)
  } catch (error) {
    const expected = error instanceof SourceError || error instanceof ReadError
    if (!expected) console.error('The import failed:', error instanceof Error ? error.message : error)
    const { error: saveError } = await db
      .from('imports')
      .update({
        status: 'failed',
        error: expected ? (error as Error).message : 'Importul nu a reușit. Încearcă din nou.',
        usage: { ...usage, source: trace, total_ms: Date.now() - started },
      })
      .eq('id', row.id)
    if (saveError) console.error('Could not record the failure:', saveError.message)
  }
}

const answer = (body: Record<string, unknown>, status: number) => Response.json(body, { status })

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    if (req.method !== 'POST') return answer({ error: 'Use POST.' }, 405)

    const body = (await req.json().catch(() => null)) as { import_id?: unknown } | null
    const id = body?.import_id
    if (typeof id !== 'string' || !UUID.test(id)) return answer({ error: 'Send the id of the import as import_id.' }, 400)

    const db = ctx.supabase
    const { data: member, error: memberError } = await db.rpc('is_member')
    if (memberError || member !== true) return answer({ error: 'Only members can import recipes.' }, 403)

    const { data: row, error: rowError } = await db
      .from('imports')
      .select('id, source_url, source_text, status, updated_at')
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle<ImportRow>()
    if (rowError) return answer({ error: 'Could not read the import.' }, 500)
    if (!row) return answer({ error: 'There is no such import.' }, 404)

    if (row.status === 'ready') return answer({ id, status: 'ready' }, 200)
    const underWay = row.status === 'reading' && Date.now() - Date.parse(row.updated_at) < STALE_AFTER_MS
    if (underWay) return answer({ id, status: 'reading' }, 202)

    // Take the row only if nobody else has since: two taps must not pay for two readings.
    const { data: taken, error: takeError } = await db
      .from('imports')
      .update({ status: 'reading', error: null })
      .eq('id', id)
      .eq('updated_at', row.updated_at)
      .select('id')
    if (takeError) return answer({ error: 'Could not start the import.' }, 500)
    if ((taken ?? []).length === 0) return answer({ id, status: 'reading' }, 202)

    // Answer now and keep reading: a phone that locks its screen does not lose the import.
    const work = read(db, row)
    if (runtime) runtime.waitUntil(work)
    else await work
    return answer({ id, status: 'reading' }, 202)
  }),
}
