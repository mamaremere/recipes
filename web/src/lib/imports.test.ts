import { describe, expect, it, vi } from 'vitest'

// The functions under test are pure. The module also sets up the database
// client, which needs settings that a test run does not have.
vi.mock('./supabase', () => ({ supabase: {} }))

const { importLabel, importState, splitPasted } = await import('./imports')

const at = (iso: string) => Date.parse(iso)

describe('importState', () => {
  const row = (status: string) => ({ status, updated_at: '2026-12-24T10:00:00Z' })

  it('takes ready and failed as they are', () => {
    expect(importState(row('ready'), at('2027-01-01T00:00:00Z'))).toBe('ready')
    expect(importState(row('failed'), at('2027-01-01T00:00:00Z'))).toBe('failed')
  })

  it('waits for a reading, then says it stopped', () => {
    expect(importState(row('reading'), at('2026-12-24T10:02:00Z'))).toBe('reading')
    expect(importState(row('reading'), at('2026-12-24T10:04:01Z'))).toBe('stopped')
  })

  it('gives a row that was never picked up much less time', () => {
    expect(importState(row('pending'), at('2026-12-24T10:00:20Z'))).toBe('reading')
    expect(importState(row('pending'), at('2026-12-24T10:00:31Z'))).toBe('stopped')
  })

  it('does not stop early when the phone clock runs behind the server', () => {
    expect(importState(row('reading'), at('2026-12-24T09:59:00Z'))).toBe('reading')
  })
})

describe('splitPasted', () => {
  it('takes a link on its own as a link', () => {
    expect(splitPasted('  https://example.test/reteta?x=1 \n')).toEqual({
      source_url: 'https://example.test/reteta?x=1',
      source_text: null,
    })
  })

  it('takes anything else as the recipe text', () => {
    expect(splitPasted('Clătite: 2 ouă, 250 g făină')).toEqual({ source_url: null, source_text: 'Clătite: 2 ouă, 250 g făină' })
    expect(splitPasted('Rețeta: https://example.test/reteta').source_url).toBeNull()
  })
})

describe('importLabel', () => {
  const nothing = { result: null, source_url: null, source_text: null }

  it('prefers the title that was read', () => {
    expect(importLabel({ ...nothing, result: { title: 'Shakshuka' } as never, source_url: 'https://example.test/x' })).toBe('Shakshuka')
  })

  it('falls back to the site, then to the start of the text', () => {
    expect(importLabel({ ...nothing, source_url: 'https://www.example.test/recipes/x/' })).toBe('example.test')
    expect(importLabel({ ...nothing, source_text: 'Clătite\n\n2 ouă' })).toBe('Clătite 2 ouă')
    expect(importLabel({ ...nothing, source_text: 'a'.repeat(80) })).toBe(`${'a'.repeat(60)}…`)
  })
})
