import { describe, expect, it, vi } from 'vitest'
import { applyOutbox, createOutbox, enqueue, settle, toUpdates, type SendResult, type TickOp } from './outbox'

const tick = (rowId: string, at = 't1'): TickOp => ({ rowId, checked: true, at })
const untick = (rowId: string, at = 't1'): TickOp => ({ rowId, checked: false, at })

describe('enqueue', () => {
  it('keeps only the latest tap on a row', () => {
    expect(enqueue([tick('a'), tick('b')], [untick('a', 't2')])).toEqual([tick('b'), untick('a', 't2')])
  })
})

describe('applyOutbox', () => {
  it('shows waiting taps on top of what the server last said', () => {
    const rows = [
      { id: 'a', checkedAt: null },
      { id: 'b', checkedAt: 'earlier' },
      { id: 'c', checkedAt: null },
    ]
    expect(applyOutbox(rows, [tick('a', 't1'), untick('b')])).toEqual([
      { id: 'a', checkedAt: 't1' },
      { id: 'b', checkedAt: null },
      { id: 'c', checkedAt: null },
    ])
  })
})

describe('settle', () => {
  it('keeps a newer tap that arrived while the older one was being sent', () => {
    const sent = [tick('a', 't1'), tick('b', 't1')]
    expect(settle([untick('a', 't2'), tick('b', 't1')], sent)).toEqual([untick('a', 't2')])
  })
})

describe('toUpdates', () => {
  it('sends rows ticked together in one request, and all unticks in one', () => {
    const updates = toUpdates([tick('a', 't1'), tick('b', 't1'), tick('c', 't2'), untick('d'), untick('e', 't3')])
    expect(updates.map((update) => [update.checkedAt, update.ops.map((op) => op.rowId)])).toEqual([
      ['t1', ['a', 'b']],
      ['t2', ['c']],
      [null, ['d', 'e']],
    ])
  })
})

/** A stand-in for localStorage. */
function memoryStorage(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  }
}

describe('createOutbox', () => {
  it('sends a tap and forgets it once the server has it', async () => {
    const storage = memoryStorage()
    const send = vi.fn(async (): Promise<SendResult> => 'ok')
    const onSent = vi.fn()
    const outbox = createOutbox({ storageKey: 'k', storage, send, onSent })

    outbox.add([tick('a')])
    expect(storage.getItem('k')).toContain('"a"')
    await outbox.flush()
    await vi.waitFor(() => expect(outbox.getSnapshot()).toEqual({ queue: [], state: 'idle' }))

    expect(send).toHaveBeenCalledTimes(1)
    expect(onSent).toHaveBeenCalled()
    expect(storage.getItem('k')).toBeNull()
  })

  it('waits for a send that is already under way, and sends taps made meanwhile', async () => {
    let release: (result: SendResult) => void = () => {}
    const send = vi.fn(() => new Promise<SendResult>((resolve) => (release = resolve)))
    const outbox = createOutbox({ storageKey: 'k', storage: memoryStorage(), send })

    outbox.add([tick('a')])
    outbox.add([tick('b', 't2')])
    let flushed = false
    const flushing = outbox.flush().then(() => (flushed = true))
    await Promise.resolve()
    expect(flushed).toBe(false)
    expect(outbox.getSnapshot().state).toBe('sending')

    release('ok')
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2))
    expect(flushed).toBe(false)
    release('ok')
    await flushing

    expect(outbox.getSnapshot()).toEqual({ queue: [], state: 'idle' })
  })

  it('keeps a tap that could not be sent, across a restart, and sends it later', async () => {
    vi.useFakeTimers()
    try {
      const storage = memoryStorage()
      let online = false
      const send = vi.fn(async (): Promise<SendResult> => (online ? 'ok' : 'retry'))
      const outbox = createOutbox({ storageKey: 'k', storage, send })

      outbox.add([tick('a')])
      await vi.advanceTimersByTimeAsync(0)
      expect(outbox.getSnapshot().state).toBe('waiting')
      expect(outbox.getSnapshot().queue).toEqual([tick('a')])

      // The app is closed and opened again: the tap is still there.
      const reopened = createOutbox({ storageKey: 'k', storage, send })
      expect(reopened.getSnapshot().queue).toEqual([tick('a')])

      online = true
      await vi.advanceTimersByTimeAsync(2_000)
      expect(outbox.getSnapshot()).toEqual({ queue: [], state: 'idle' })
    } finally {
      vi.useRealTimers()
    }
  })

  it('gives up on a tap the server will never accept', async () => {
    const send = vi.fn(async (): Promise<SendResult> => 'drop')
    const onSent = vi.fn()
    const outbox = createOutbox({ storageKey: 'k', storage: null, send, onSent })

    outbox.add([tick('a')])
    await vi.waitFor(() => expect(outbox.getSnapshot().state).toBe('idle'))

    expect(outbox.getSnapshot().queue).toEqual([])
    expect(onSent).not.toHaveBeenCalled()
  })

  it('ignores stored data it does not understand', () => {
    const storage = memoryStorage({ k: '[{"rowId":1},"x",{"rowId":"a","checked":true,"at":"t1"}]' })
    const outbox = createOutbox({ storageKey: 'k', storage, send: async () => 'ok' })
    expect(outbox.getSnapshot().queue).toEqual([tick('a')])
  })
})
