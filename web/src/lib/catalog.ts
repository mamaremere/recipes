import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import type { UnitLabel } from './format'
import { supabase } from './supabase'

async function fetchUnits(): Promise<UnitLabel[]> {
  const { data, error } = await supabase.from('units').select('code, singular, plural')
  if (error) throw error
  return data
}

/** Unit labels by code. The list of units only changes with a new version of the app. */
export function useUnits(): ReadonlyMap<string, UnitLabel> {
  const query = useQuery({ queryKey: ['units'], queryFn: fetchUnits, staleTime: Number.POSITIVE_INFINITY })
  return useMemo(() => new Map((query.data ?? []).map((unit) => [unit.code, unit])), [query.data])
}

async function fetchCatalog() {
  const { data, error } = await supabase.from('ingredients').select('id, name, aliases').is('deleted_at', null)
  if (error) throw error
  return data
}

/** The ingredient catalog, for matching what is typed into the list. */
export function useCatalog() {
  return useQuery({ queryKey: ['catalog'], queryFn: fetchCatalog, staleTime: 60 * 60 * 1000 })
}

async function fetchSections() {
  const { data, error } = await supabase
    .from('store_sections')
    .select('id, name, position')
    .is('deleted_at', null)
    .order('position')
  if (error) throw error
  return data
}

/** The store's departments in walking order, for placing a new product. */
export function useSections() {
  return useQuery({ queryKey: ['sections'], queryFn: fetchSections, staleTime: 60 * 60 * 1000 })
}

/** Units in the order a person looks for them: weights and volumes, spoons, then counted things. */
const UNIT_ORDER = [
  'g', 'kg', 'ml', 'l', 'lingurita', 'lingura', 'buc', 'catel', 'capatana',
  'felie', 'fir', 'tulpina', 'legatura', 'conserva', 'cana',
]

export function orderedUnits(units: ReadonlyMap<string, UnitLabel>): UnitLabel[] {
  const place = (code: string) => {
    const index = UNIT_ORDER.indexOf(code)
    return index === -1 ? UNIT_ORDER.length : index
  }
  return [...units.values()].sort((a, b) => place(a.code) - place(b.code) || a.code.localeCompare(b.code))
}

