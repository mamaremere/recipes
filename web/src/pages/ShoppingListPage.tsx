import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { StatusScreen } from '../components/StatusScreen'
import { NOT_SAVED, useToast } from '../components/Toast'
import { useCatalog, useUnits } from '../lib/catalog'
import { searchCatalog } from '../lib/catalogSearch'
import { formatListAmount, type UnitLabel } from '../lib/format'
import {
  addItem,
  finishShopping,
  putBackOnList,
  takeOffList,
  toggleLine,
  undoFinishShopping,
  useShoppingList,
} from '../lib/list'
import type { ListLine, ListRecipe } from '../lib/listView'

export function ShoppingListPage() {
  const { query, view, offline } = useShoppingList()
  const units = useUnits()

  if (view === undefined) {
    if (query.isError) {
      return (
        <StatusScreen
          title="Nu am putut încărca lista"
          detail="Verifică conexiunea la internet și încearcă din nou."
          action={{ label: 'Încearcă din nou', onClick: () => void query.refetch() }}
          inline
        />
      )
    }
    return <StatusScreen title="Se încarcă lista…" inline />
  }

  const isEmpty = view.sections.length === 0 && view.staples.length === 0
  const staplesLeft = view.staples.filter((line) => !line.done).length

  return (
    <>
      <h1>Lista de cumpărături</h1>
      <AddItem />

      {offline && (
        <p className="notice" role="status">
          Fără conexiune. Ce bifezi se trimite când revine semnalul.
        </p>
      )}

      {view.recipes.length > 0 && <RecipesOnList recipes={view.recipes} />}

      {isEmpty && (
        <StatusScreen
          title="Lista e goală"
          detail="Adaugă rețete din carte sau scrie un produs mai sus."
          inline
        />
      )}

      {view.sections.map((section) => (
        <section key={section.key} aria-label={section.name}>
          <h3 className="list-heading">
            <span>{section.name}</span>
            <span className="list-heading__count">
              {section.doneCount} din {section.lines.length}
            </span>
          </h3>
          <ul className="lines">
            {section.lines.map((line) => (
              <Line key={line.key} line={line} units={units} />
            ))}
          </ul>
        </section>
      ))}

      {view.staples.length > 0 && (
        <details className="staples">
          <summary>
            De verificat acasă
            <span className="list-heading__count">{staplesLeft > 0 ? staplesLeft : '✓'}</span>
          </summary>
          <p className="hint">De obicei sunt în casă. Bifează ce ai deja sau ce ai cumpărat.</p>
          <ul className="lines">
            {view.staples.map((line) => (
              <Line key={line.key} line={line} units={units} />
            ))}
          </ul>
        </details>
      )}

      {!isEmpty && <Finish canFinish={view.tickedRows > 0} />}

      <Link to="/lista/istoric" className="back-link">
        Istoric cumpărături ›
      </Link>
    </>
  )
}

function Line({ line, units }: { line: ListLine; units: ReadonlyMap<string, UnitLabel> }) {
  const toast = useToast()
  const amount = line.amounts.map((part) => formatListAmount(part.quantity, part.unitCode, units)).join(' + ')
  const typedToo = line.handRowIds.length > 0 && line.recipes.length > 0
  const detail = [...line.recipes, ...(typedToo ? ['adăugat de mână'] : [])].join(' · ')

  async function remove() {
    try {
      const rowIds = await takeOffList({ rowIds: line.handRowIds })
      toast({
        message: `„${line.name}” a fost șters de pe listă.`,
        action: { label: 'Anulează', run: () => void putBackOnList(rowIds).catch(() => toast(NOT_SAVED)) },
      })
    } catch {
      toast(NOT_SAVED)
    }
  }

  return (
    <li className={line.done ? 'line line--done' : 'line'}>
      <label className="line__main">
        <input type="checkbox" checked={line.done} onChange={() => toggleLine(line)} />
        <span className="line__text">
          <span className="line__name">{line.name}</span>
          {detail && <span className="line__detail">{detail}</span>}
        </span>
        {amount && <span className="line__amount">{amount}</span>}
      </label>
      {line.handRowIds.length > 0 && (
        <button type="button" className="line__remove" aria-label={`Șterge de pe listă: ${line.name}`} onClick={() => void remove()}>
          <span aria-hidden="true">×</span>
        </button>
      )}
    </li>
  )
}

/** Typing finds products in the catalog; anything else is added as written. */
function AddItem() {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const catalog = useCatalog()
  const toast = useToast()

  const typed = text.trim()
  const matches = useMemo(() => searchCatalog(catalog.data ?? [], text), [catalog.data, text])
  const exact = matches.find((match) => match.exact)

  async function add(item: { ingredientId: string } | { label: string }) {
    setBusy(true)
    try {
      await addItem(item)
      setText('')
    } catch {
      toast(NOT_SAVED)
    } finally {
      setBusy(false)
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (typed === '' || busy) return
    void add(exact ? { ingredientId: exact.entry.id } : { label: typed })
  }

  return (
    <form className="add-item" onSubmit={submit}>
      <input
        className="search"
        placeholder="Adaugă un produs"
        aria-label="Adaugă un produs pe listă"
        enterKeyHint="done"
        autoComplete="off"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      {typed !== '' && (
        <ul className="suggestions">
          {matches.map((match) => (
            <li key={match.entry.id}>
              <button type="button" disabled={busy} onClick={() => void add({ ingredientId: match.entry.id })}>
                {match.entry.name}
              </button>
            </li>
          ))}
          {!exact && (
            <li>
              <button type="submit" disabled={busy} className="suggestions__as-typed">
                Adaugă „{typed}”
              </button>
            </li>
          )}
        </ul>
      )}
    </form>
  )
}

function RecipesOnList({ recipes }: { recipes: ListRecipe[] }) {
  const toast = useToast()

  async function remove(recipe: ListRecipe) {
    try {
      const rowIds = await takeOffList({ batchIds: [recipe.batchId] })
      toast({
        message: `„${recipe.title}” nu mai este pe listă.`,
        action: { label: 'Anulează', run: () => void putBackOnList(rowIds).catch(() => toast(NOT_SAVED)) },
      })
    } catch {
      toast(NOT_SAVED)
    }
  }

  return (
    <section aria-label="Rețete pe listă">
      <h3>Rețete pe listă</h3>
      <ul className="chips">
        {recipes.map((recipe) => (
          <li key={recipe.batchId} className="chip">
            <Link to={`/retete/${recipe.recipeId}`}>{recipe.title}</Link>
            <button type="button" aria-label={`Scoate de pe listă: ${recipe.title}`} onClick={() => void remove(recipe)}>
              <span aria-hidden="true">×</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Clearing the list is filing it: what was ticked becomes a trip in the history. */
function Finish({ canFinish }: { canFinish: boolean }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)

  async function finish() {
    setBusy(true)
    try {
      const tripId = await finishShopping()
      if (tripId !== null) {
        toast({
          message: 'Cumpărăturile sunt în istoric.',
          action: {
            label: 'Anulează',
            run: () => void undoFinishShopping(tripId).catch(() => toast(NOT_SAVED)),
          },
        })
      }
    } catch {
      toast({ message: 'Nu am putut încheia cumpărăturile. Verifică conexiunea la internet.', tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="finish">
      <button type="button" className="button button--primary button--wide" disabled={!canFinish || busy} onClick={() => void finish()}>
        Am terminat cumpărăturile
      </button>
      <p className="hint">Ce ai bifat se mută în istoric. Restul rămâne pe listă.</p>
    </div>
  )
}
