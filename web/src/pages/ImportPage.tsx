import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { NOT_SAVED, useToast } from '../components/Toast'
import {
  discardImport,
  importLabel,
  importState,
  restoreImport,
  retryImport,
  startImport,
  useImports,
  type ImportRow,
} from '../lib/imports'

/** Where a recipe starts: paste a link or the recipe's text, or write it in by hand. */
export function ImportPage() {
  const [pasted, setPasted] = useState('')
  const [busy, setBusy] = useState(false)
  const imports = useImports()
  const navigate = useNavigate()
  const toast = useToast()

  async function read() {
    if (pasted.trim() === '' || busy) return
    setBusy(true)
    try {
      const id = await startImport(pasted)
      void navigate(`/retete/import/${id}`)
    } catch {
      toast(NOT_SAVED)
      setBusy(false)
    }
  }

  const waiting = imports.data ?? []

  return (
    <div className="import">
      <Link to="/" className="back-link">
        ‹ Toate rețetele
      </Link>
      <h1>Adaugă o rețetă</h1>

      <label className="field">
        <span className="field__label">Linkul sau textul rețetei</span>
        <textarea
          className="input"
          rows={4}
          autoCapitalize="none"
          placeholder="Lipește linkul unei rețete de pe un blog sau de pe YouTube, sau textul ei"
          value={pasted}
          onChange={(event) => setPasted(event.target.value)}
        />
      </label>
      <p className="hint">Rețeta este tradusă și trecută în grame și mililitri. O verifici înainte să fie adăugată.</p>
      <div className="editor__actions">
        <button
          type="button"
          className="button button--primary button--wide"
          disabled={busy || pasted.trim() === ''}
          onClick={() => void read()}
        >
          {busy ? 'Se trimite…' : 'Citește rețeta'}
        </button>
        <Link to="/retete/noua" className="button button--quiet button--wide">
          Scriu eu rețeta
        </Link>
      </div>

      {waiting.length > 0 && (
        <>
          <h2>Importuri neterminate</h2>
          <ul className="import-list">
            {waiting.map((row) => (
              <li key={row.id}>
                <ImportCard row={row} />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

function ImportCard({ row }: { row: ImportRow }) {
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const state = importState(row, Date.now())

  async function run(action: () => Promise<void>) {
    setBusy(true)
    try {
      await action()
    } catch {
      toast(NOT_SAVED)
    } finally {
      setBusy(false)
    }
  }

  const discard = () =>
    run(async () => {
      await discardImport(row.id)
      toast({
        message: 'Importul a fost șters.',
        action: { label: 'Anulează', run: () => void restoreImport(row.id).catch(() => toast(NOT_SAVED)) },
      })
    })

  return (
    <div className="import-card">
      <p className="import-card__title">{importLabel(row)}</p>
      {state === 'reading' && <p className="import-card__state">Se citește…</p>}
      {state === 'ready' && <p className="import-card__state">Citită. Așteaptă să o verifici.</p>}
      {state === 'failed' && <p className="import-card__state import-card__state--problem">{row.error ?? 'Citirea nu a reușit.'}</p>}
      {state === 'stopped' && <p className="import-card__state import-card__state--problem">Citirea s-a oprit înainte să termine.</p>}
      <div className="import-card__actions">
        {state === 'ready' && (
          <Link to={`/retete/import/${row.id}`} className="button button--primary">
            Verifică și adaugă
          </Link>
        )}
        {state === 'reading' && (
          <Link to={`/retete/import/${row.id}`} className="button">
            Deschide
          </Link>
        )}
        {(state === 'failed' || state === 'stopped') && (
          <button type="button" className="button" disabled={busy} onClick={() => void run(() => retryImport(row.id))}>
            Încearcă din nou
          </button>
        )}
        <button type="button" className="button button--quiet" disabled={busy} onClick={() => void discard()}>
          Șterge
        </button>
      </div>
    </div>
  )
}
