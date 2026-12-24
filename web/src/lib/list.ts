import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { buildListView, buildTripView, type ListLine, type ListRow } from './listView'
import { applyOutbox, createOutbox, type SendResult, type TickUpdate } from './outbox'
import { queryClient, safeLocalStorage } from './queryClient'
import { supabase } from './supabase'

const LIST_KEY = ['list'] as const
export const TRIPS_KEY = ['trips'] as const

// One literal, so the client can work out the type of each column from it.
const COLUMNS =
  'id, batch_id, ingredient_id, name, recipe_id, recipe_title, quantity, unit_code, base_unit, base_quantity, is_staple, section_id, section_name, section_position, checked_at, created_at, is_carried'

/** Rows of the current list, or of one finished trip. */
async function fetchRows(tripId: string | null): Promise<ListRow[]> {
  const query = supabase.from('shopping_list_lines').select(COLUMNS).is('deleted_at', null)
  const { data, error } = await (tripId === null ? query.is('trip_id', null) : query.eq('trip_id', tripId))
  if (error) throw error
  // A view's columns are all typed as optional, so the ones that cannot be empty are checked.
  return data.flatMap((record) => {
    if (!record.id || !record.batch_id || !record.name || !record.created_at) return []
    return [
      {
        id: record.id,
        batchId: record.batch_id,
        ingredientId: record.ingredient_id,
        name: record.name,
        recipeId: record.recipe_id,
        recipeTitle: record.recipe_title,
        quantity: record.quantity,
        unitCode: record.unit_code,
        baseUnit: record.base_unit,
        baseQuantity: record.base_quantity,
        isStaple: record.is_staple ?? false,
        sectionId: record.section_id,
        sectionName: record.section_name,
        sectionPosition: record.section_position,
        checkedAt: record.checked_at,
        createdAt: record.created_at,
        isCarried: record.is_carried ?? false,
      },
    ]
  })
}

function refreshList(): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: LIST_KEY })
}

// Ticks ----------------------------------------------------------------------

async function sendTicks(update: TickUpdate): Promise<SendResult> {
  const { error, status } = await supabase
    .from('list_items')
    .update({ checked_at: update.checkedAt })
    .in(
      'id',
      update.ops.map((op) => op.rowId),
    )
    // With a weak signal a request can hang for minutes. Giving up early lets
    // the next attempt go out when the signal is back.
    .abortSignal(AbortSignal.timeout(10_000))
  if (!error) {
    // The server has them now. Writing them into what is on screen keeps the
    // ticks from blinking off between leaving the queue and the next refresh.
    queryClient.setQueryData<ListRow[]>(LIST_KEY, (rows) => rows && applyOutbox(rows, update.ops))
    return 'ok'
  }
  // No answer, an expired sign-in, or a busy server: worth another try.
  // Any other refusal would be refused again, so the taps are let go.
  const refused = status >= 400 && status < 500 && ![401, 408, 429].includes(status)
  return refused ? 'drop' : 'retry'
}

/** Ticks wait here until they reach the server, across restarts of the app. */
export const tickOutbox = createOutbox({
  storageKey: 'retete.ticks.v1',
  storage: safeLocalStorage(),
  send: sendTicks,
  onSent: () => void refreshList(),
})

/** Ticks a line, or unticks it when everything on it is already ticked. Works with no signal. */
export function toggleLine(line: ListLine): void {
  const at = new Date().toISOString()
  tickOutbox.add(
    line.done
      ? line.rowIds.map((rowId) => ({ rowId, checked: false, at }))
      : line.openRowIds.map((rowId) => ({ rowId, checked: true, at })),
  )
}

// Reading ----------------------------------------------------------------------

/** The current list as the screen shows it, including ticks that are still on their way. */
export function useShoppingList() {
  const query = useQuery({ queryKey: LIST_KEY, queryFn: () => fetchRows(null), staleTime: 0 })
  const outbox = useSyncExternalStore(tickOutbox.subscribe, tickOutbox.getSnapshot)
  const view = useMemo(
    () => (query.data ? buildListView(applyOutbox(query.data, outbox.queue)) : undefined),
    [query.data, outbox.queue],
  )
  // The list on screen may be behind: ticks are waiting, or the last refresh did not get through.
  const offline = outbox.state === 'waiting' || query.fetchStatus === 'paused' || (query.isError && view !== undefined)
  return { query, view, offline }
}

/**
 * Keeps the list in step with the other phone. Every announced change, and
 * every return of the connection, refreshes the list and sends waiting ticks.
 */
export function useListSync(): void {
  const client = useQueryClient()

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    // Adding a recipe announces a row per ingredient; one refresh covers them all.
    const refresh = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        void client.invalidateQueries({ queryKey: LIST_KEY })
        void client.invalidateQueries({ queryKey: TRIPS_KEY })
      }, 150)
    }
    const catchUp = () => {
      refresh()
      void tickOutbox.flush()
    }
    const whenVisible = () => {
      if (document.visibilityState === 'visible') catchUp()
    }

    const channel = supabase
      .channel('shopping-list')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'list_items' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'shopping_trips' }, refresh)
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') catchUp()
      })
    window.addEventListener('online', catchUp)
    document.addEventListener('visibilitychange', whenVisible)
    // A safety net under the live channel: if an announcement is missed, the
    // list is at most a minute behind while the app is on screen.
    const safetyNet = setInterval(whenVisible, 60_000)

    return () => {
      clearTimeout(timer)
      clearInterval(safetyNet)
      window.removeEventListener('online', catchUp)
      document.removeEventListener('visibilitychange', whenVisible)
      void supabase.removeChannel(channel)
    }
  }, [client])
}

// Changing ---------------------------------------------------------------------

export async function addRecipeToList(recipeId: string): Promise<void> {
  // The batch is named here, so a retry after a lost reply cannot add the recipe twice.
  const { error } = await supabase.rpc('add_recipe_to_list', {
    p_recipe_id: recipeId,
    p_batch_id: crypto.randomUUID(),
  })
  if (error) throw error
  await refreshList()
}

export async function addItem(item: { ingredientId: string } | { label: string }): Promise<void> {
  const { error } = await supabase
    .from('list_items')
    .insert('ingredientId' in item ? { ingredient_id: item.ingredientId } : { label: item.label })
  if (error) throw error
  await refreshList()
}

/** Takes rows off the list without deleting them. Returns their ids, which is what undo needs. */
export async function takeOffList(target: { batchIds: string[] } | { rowIds: string[] }): Promise<string[]> {
  const update = supabase
    .from('list_items')
    .update({ deleted_at: new Date().toISOString() })
    .is('trip_id', null)
    .is('deleted_at', null)
  const { data, error } = await ('batchIds' in target
    ? update.in('batch_id', target.batchIds)
    : update.in('id', target.rowIds)
  ).select('id')
  if (error) throw error
  await refreshList()
  return data.map((row) => row.id)
}

export async function putBackOnList(rowIds: string[]): Promise<void> {
  const { error } = await supabase.from('list_items').update({ deleted_at: null }).in('id', rowIds)
  if (error) throw error
  await refreshList()
}

/**
 * Closes the list: everything on it is filed under a new trip, and no recipe
 * stays marked. What was not ticked comes back as plain items when asked to.
 * Returns the trip, or null when there was nothing to close.
 */
export async function finishShopping(keepUnticked: boolean): Promise<string | null> {
  // The server decides by what it has, so waiting ticks have to arrive first.
  await tickOutbox.flush()
  if (tickOutbox.getSnapshot().queue.length > 0) throw new Error('Ticks are still waiting for a connection.')
  const { data, error } = await supabase.rpc('finish_shopping', {
    p_trip_id: crypto.randomUUID(),
    p_keep_unticked: keepUnticked,
  })
  if (error) throw error
  await Promise.all([refreshList(), queryClient.invalidateQueries({ queryKey: TRIPS_KEY })])
  return data
}

export async function undoFinishShopping(tripId: string): Promise<void> {
  const { error } = await supabase.rpc('undo_finish_shopping', { p_trip_id: tripId })
  if (error) throw error
  await Promise.all([refreshList(), queryClient.invalidateQueries({ queryKey: TRIPS_KEY })])
}

// History ----------------------------------------------------------------------

async function fetchTrips() {
  const { data, error } = await supabase
    .from('shopping_trips')
    .select('id, finished_at')
    .is('deleted_at', null)
    .order('finished_at', { ascending: false })
    .limit(60)
  if (error) throw error
  return data
}

export function useTrips() {
  return useQuery({ queryKey: TRIPS_KEY, queryFn: fetchTrips, staleTime: 0 })
}

/** One finished shop: what was bought and what was not, one line per product. */
export function useTrip(tripId: string, enabled: boolean) {
  return useQuery({
    queryKey: [...TRIPS_KEY, tripId],
    enabled,
    queryFn: async () => buildTripView(await fetchRows(tripId)),
  })
}
