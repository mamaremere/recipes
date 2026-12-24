// Recipe imports: what a person pasted, and what the import function read from it.
//
// The app adds a row and asks the function to read it. The function answers at
// once and writes the result into the row a little later, so the app watches
// the row until it is ready.

import { useQuery } from '@tanstack/react-query'
import { queryClient } from './queryClient'
import type { ImportedRecipe } from './recipeDraft'
import { supabase } from './supabase'

export interface ImportRow {
  id: string
  source_url: string | null
  source_text: string | null
  status: string
  /** Why it failed, in words for the person who pasted it. */
  error: string | null
  result: ImportedRecipe | null
  /** The recipe it became, once it was saved. */
  recipe_id: string | null
  created_at: string
  updated_at: string
}

/** Where an import stands, as the person waiting for it sees it. */
export type ImportState = 'reading' | 'ready' | 'failed' | 'stopped'

// The function takes a new row within a second, and has to finish in about
// two and a half minutes. Past these, it is not coming back by itself.
const NOT_STARTED_AFTER_MS = 30 * 1000
const CUT_OFF_AFTER_MS = 4 * 60 * 1000

export function importState(row: Pick<ImportRow, 'status' | 'updated_at'>, now: number): ImportState {
  if (row.status === 'ready') return 'ready'
  if (row.status === 'failed') return 'failed'
  const waited = now - Date.parse(row.updated_at)
  const limit = row.status === 'pending' ? NOT_STARTED_AFTER_MS : CUT_OFF_AFTER_MS
  return waited > limit ? 'stopped' : 'reading'
}

/** A link on its own is read from its page. Anything else is read as the recipe's text. */
export function splitPasted(pasted: string): { source_url: string | null; source_text: string | null } {
  const typed = pasted.trim()
  return /^https?:\/\/\S+$/i.test(typed) ? { source_url: typed, source_text: null } : { source_url: null, source_text: typed }
}

/** What to call an import on screen: the recipe's title, or where it came from. */
export function importLabel(row: Pick<ImportRow, 'result' | 'source_url' | 'source_text'>): string {
  const title = row.result?.title?.trim()
  if (title) return title
  if (row.source_url) {
    try {
      return new URL(row.source_url).hostname.replace(/^www\./, '')
    } catch {
      return row.source_url
    }
  }
  const text = (row.source_text ?? '').replace(/\s+/g, ' ').trim()
  return text.length > 60 ? `${text.slice(0, 60)}…` : text
}

const COLUMNS = 'id, source_url, source_text, status, error, result, recipe_id, created_at, updated_at'

async function fetchImports(): Promise<ImportRow[]> {
  const { data, error } = await supabase
    .from('imports')
    .select(COLUMNS)
    .is('deleted_at', null)
    .is('recipe_id', null)
    .order('created_at', { ascending: false })
    .limit(20)
  if (error) throw error
  return data as unknown as ImportRow[]
}

async function fetchImport(id: string): Promise<ImportRow | null> {
  const { data, error } = await supabase.from('imports').select(COLUMNS).eq('id', id).is('deleted_at', null).maybeSingle()
  if (error) throw error
  return data as unknown as ImportRow | null
}

const WATCH_EVERY_MS = 2500
const stillReading = (row: ImportRow | null | undefined) => !!row && importState(row, Date.now()) === 'reading'

/** The imports that have not become recipes yet, newest first. Watched while any is being read. */
export function useImports() {
  return useQuery({
    queryKey: ['imports'],
    queryFn: fetchImports,
    staleTime: 0,
    refetchInterval: (query) => (query.state.data?.some(stillReading) ? WATCH_EVERY_MS : false),
  })
}

/** One import, watched while it is being read. */
export function useImport(id: string | undefined) {
  return useQuery({
    queryKey: ['imports', id],
    queryFn: () => fetchImport(id!),
    enabled: id !== undefined,
    staleTime: 0,
    refetchInterval: (query) => (stillReading(query.state.data) ? WATCH_EVERY_MS : false),
  })
}

const refresh = () => queryClient.invalidateQueries({ queryKey: ['imports'] })

async function askToRead(id: string): Promise<void> {
  const { error } = await supabase.functions.invoke('import-recipe', { body: { import_id: id } })
  if (error) throw error
}

/**
 * Keeps what was pasted and asks for it to be read. Returns the import's id.
 * Throws only when the paste itself could not be kept.
 */
export async function startImport(pasted: string): Promise<string> {
  const id = crypto.randomUUID()
  const { error } = await supabase.from('imports').insert({ id, ...splitPasted(pasted) })
  if (error) throw error
  try {
    await askToRead(id)
  } catch {
    // What was pasted is safe in its row. Say that reading did not start, so it can be tried again.
    await supabase
      .from('imports')
      .update({ status: 'failed', error: 'Citirea nu a pornit. Verifică conexiunea și încearcă din nou.' })
      .eq('id', id)
  }
  await refresh()
  return id
}

/** Asks again for an import that failed or stopped. */
export async function retryImport(id: string): Promise<void> {
  try {
    await askToRead(id)
  } finally {
    await refresh()
  }
}

/** Takes an import off the list. The row stays, like everything a person typed. */
export async function discardImport(id: string): Promise<void> {
  const { error } = await supabase.from('imports').update({ deleted_at: new Date().toISOString() }).eq('id', id)
  if (error) throw error
  await refresh()
}

export async function restoreImport(id: string): Promise<void> {
  const { error } = await supabase.from('imports').update({ deleted_at: null }).eq('id', id)
  if (error) throw error
  await refresh()
}

/**
 * Records that an import was saved as a recipe. The recipe takes the import's
 * own id, so saving the same import twice changes one recipe and never adds a second.
 */
export async function markImported(id: string): Promise<void> {
  const { error } = await supabase.from('imports').update({ recipe_id: id }).eq('id', id)
  if (error) throw error
  await refresh()
}
