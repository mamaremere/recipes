// Ticks made with poor signal wait here until they reach the server.
//
// A tick only ever says "this row is ticked" or "this row is not", so sending
// one twice, or after the other phone already did the same, does no harm (D7).

export interface TickOp {
  rowId: string
  checked: boolean
  /** When the tap happened, which becomes the row's checked_at. */
  at: string
}

/** One request: every row that gets the same value. */
export interface TickUpdate {
  checkedAt: string | null
  ops: TickOp[]
}

/** Adds taps to the queue. Only the latest tap on a row matters. */
export function enqueue(queue: TickOp[], ops: TickOp[]): TickOp[] {
  const touched = new Set(ops.map((op) => op.rowId))
  return [...queue.filter((op) => !touched.has(op.rowId)), ...ops]
}

/** The rows as they look once the waiting taps are applied. */
export function applyOutbox<T extends { id: string; checkedAt: string | null }>(rows: T[], queue: TickOp[]): T[] {
  if (queue.length === 0) return rows
  const waiting = new Map(queue.map((op) => [op.rowId, op]))
  return rows.map((row) => {
    const op = waiting.get(row.id)
    return op ? { ...row, checkedAt: op.checked ? op.at : null } : row
  })
}

/** Drops taps that were sent. A newer tap on the same row stays. */
export function settle(queue: TickOp[], sent: TickOp[]): TickOp[] {
  return queue.filter(
    (op) => !sent.some((done) => done.rowId === op.rowId && done.checked === op.checked && done.at === op.at),
  )
}

/** The fewest requests that send the queue: one for all unticks, one per tick time. */
export function toUpdates(queue: TickOp[]): TickUpdate[] {
  const updates = new Map<string, TickUpdate>()
  for (const op of queue) {
    const checkedAt = op.checked ? op.at : null
    const key = checkedAt ?? 'unticked'
    const update = updates.get(key)
    if (update) update.ops.push(op)
    else updates.set(key, { checkedAt, ops: [op] })
  }
  return [...updates.values()]
}

/** "ok": the server has it. "retry": try again later. "drop": it will never be accepted. */
export type SendResult = 'ok' | 'retry' | 'drop'

export interface OutboxSnapshot {
  queue: TickOp[]
  /** "waiting": the last attempt failed and another one is scheduled. */
  state: 'idle' | 'sending' | 'waiting'
}

interface OutboxOptions {
  storageKey: string
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null
  send: (update: TickUpdate) => Promise<SendResult>
  /** Called after something reached the server. */
  onSent?: () => void
}

const RETRY_AFTER_MS = [2_000, 5_000, 15_000, 30_000]

export function createOutbox({ storageKey, storage, send, onSent }: OutboxOptions) {
  let snapshot: OutboxSnapshot = { queue: load(), state: 'idle' }
  let failures = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  const listeners = new Set<() => void>()

  function load(): TickOp[] {
    try {
      const parsed: unknown = JSON.parse(storage?.getItem(storageKey) ?? '[]')
      if (!Array.isArray(parsed)) return []
      return parsed.filter(
        (op): op is TickOp =>
          typeof op?.rowId === 'string' && typeof op?.checked === 'boolean' && typeof op?.at === 'string',
      )
    } catch {
      return []
    }
  }

  function set(next: Partial<OutboxSnapshot>) {
    snapshot = { ...snapshot, ...next }
    try {
      if (snapshot.queue.length === 0) storage?.removeItem(storageKey)
      else storage?.setItem(storageKey, JSON.stringify(snapshot.queue))
    } catch {
      // Storage can be full or switched off. The taps still wait in memory.
    }
    for (const listener of listeners) listener()
  }

  let inFlight: Promise<void> | undefined

  /**
   * Sends what is waiting. Resolves once this round is over, whether it was
   * started by this call or was already under way.
   */
  function flush(): Promise<void> {
    inFlight ??= sendAll().finally(() => {
      inFlight = undefined
    })
    return inFlight
  }

  async function sendAll(): Promise<void> {
    clearTimeout(timer)
    // Another turn of the loop picks up taps made while requests were on their way.
    while (snapshot.queue.length > 0) {
      set({ state: 'sending' })
      let failed = false
      let sentAny = false
      for (const update of toUpdates(snapshot.queue)) {
        let result: SendResult
        try {
          result = await send(update)
        } catch {
          result = 'retry'
        }
        if (result === 'retry') {
          failed = true
          break
        }
        sentAny ||= result === 'ok'
        set({ queue: settle(snapshot.queue, update.ops) })
      }
      if (sentAny) onSent?.()

      if (failed) {
        const delay = RETRY_AFTER_MS[Math.min(failures, RETRY_AFTER_MS.length - 1)] as number
        failures += 1
        set({ state: 'waiting' })
        timer = setTimeout(() => void flush(), delay)
        return
      }
      failures = 0
    }
    if (snapshot.state !== 'idle') set({ state: 'idle' })
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    getSnapshot: () => snapshot,
    add(ops: TickOp[]) {
      set({ queue: enqueue(snapshot.queue, ops) })
      void flush()
    },
    flush,
    clear() {
      clearTimeout(timer)
      failures = 0
      set({ queue: [], state: 'idle' })
    },
  }
}
