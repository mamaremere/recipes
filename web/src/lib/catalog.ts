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
