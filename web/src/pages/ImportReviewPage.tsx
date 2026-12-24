import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { StatusScreen } from '../components/StatusScreen'
import { NOT_SAVED, useToast } from '../components/Toast'
import { importState, retryImport, useImport } from '../lib/imports'
import { RecipeEditor } from './RecipeEditPage'

/** One import: waits while it is read, then opens what was read in the editor. */
export function ImportReviewPage() {
  const { id } = useParams()
  const query = useImport(id)
  const [retrying, setRetrying] = useState(false)
  const toast = useToast()
  const row = query.data

  if (query.isPending) return <StatusScreen title="Se încarcă…" inline />
  if (query.isError && !row) {
    return (
      <StatusScreen
        title="Nu am putut încărca importul"
        detail="Verifică conexiunea la internet și încearcă din nou."
        action={{ label: 'Încearcă din nou', onClick: () => void query.refetch() }}
        inline
      />
    )
  }
  if (!row || id === undefined) return <StatusScreen title="Importul nu există" inline />
  if (row.recipe_id) return <Navigate to={`/retete/${row.recipe_id}`} replace />

  const state = importState(row, Date.now())
  if (state === 'ready' && row.result) {
    // The editor starts from what was read and ignores later refreshes of the row.
    return <RecipeEditor key={id} recipeId={id} stored={null} imported={{ id, read: row.result }} />
  }

  async function retry() {
    setRetrying(true)
    try {
      await retryImport(row!.id)
    } catch {
      toast(NOT_SAVED)
    } finally {
      setRetrying(false)
    }
  }

  return (
    <div className="import">
      <Link to="/retete/import" className="back-link">
        ‹ Adaugă o rețetă
      </Link>
      {state === 'reading' ? (
        <StatusScreen
          title="Se citește rețeta…"
          detail="Durează de obicei sub un minut. Poți pleca de aici: o găsești la „Adaugă o rețetă” când e gata."
          inline
        />
      ) : (
        <div className="status status--inline" role="status">
          <p className="status__title">Rețeta nu a putut fi citită</p>
          <p className="status__detail">
            {state === 'failed' ? (row.error ?? 'Citirea nu a reușit.') : 'Citirea s-a oprit înainte să termine.'}
          </p>
          <button type="button" className="button" disabled={retrying} onClick={() => void retry()}>
            Încearcă din nou
          </button>
        </div>
      )}
    </div>
  )
}
