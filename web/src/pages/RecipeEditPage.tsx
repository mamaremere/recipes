import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useBlocker, useNavigate, useParams } from 'react-router'
import { StatusScreen } from '../components/StatusScreen'
import { NOT_SAVED, useToast } from '../components/Toast'
import { orderedUnits, useCatalog, useSections, useUnits } from '../lib/catalog'
import { searchCatalog, type CatalogEntry } from '../lib/catalogSearch'
import { countOf, type UnitLabel } from '../lib/format'
import { markImported } from '../lib/imports'
import {
  draftFromImport,
  draftFromRecipe,
  emptyDraft,
  moved,
  newHeading,
  newLine,
  newStep,
  payloadFromDraft,
  reviewCounts,
  type Heading,
  type ImportedRecipe,
  type IngredientLine,
  type NewProduct,
  type RecipeDraft,
  type StepItem,
} from '../lib/recipeDraft'
import { saveRecipe, useRecipe, type Recipe } from '../lib/recipes'

/** Changes a recipe, or adds one by hand when the address names none. */
export function RecipeEditPage() {
  const { id } = useParams()
  const [newId] = useState(() => crypto.randomUUID())
  const query = useRecipe(id)

  if (id === undefined) return <RecipeEditor recipeId={newId} stored={null} />
  if (query.isPending) return <StatusScreen title="Se încarcă rețeta…" inline />
  if (query.isError) {
    return (
      <StatusScreen
        title="Nu am putut încărca rețeta"
        detail="Verifică conexiunea la internet și încearcă din nou."
        action={{ label: 'Încearcă din nou', onClick: () => void query.refetch() }}
        inline
      />
    )
  }
  if (query.data === null) return <StatusScreen title="Rețeta nu există" inline />
  // The editor starts from the recipe as it is now and ignores later refreshes.
  return <RecipeEditor key={id} recipeId={id} stored={query.data} />
}

type TextField = 'title' | 'servings' | 'description' | 'sourceUrl' | 'sourceName' | 'videoUrl'

const capital = (text: string) => text.charAt(0).toLocaleUpperCase('ro') + text.slice(1)

interface EditorProps {
  recipeId: string
  /** The recipe as it is saved now, or null for one that does not exist yet. */
  stored: Recipe | null
  /** Set when the editor opens on a recipe that was just imported, for the cook to check. */
  imported?: { id: string; read: ImportedRecipe }
}

/** The editing screen, for a saved recipe, a new one, or one that was just imported. */
export function RecipeEditor({ recipeId, stored, imported }: EditorProps) {
  const [draft, setDraft] = useState<RecipeDraft>(() =>
    imported ? draftFromImport(imported.read) : stored ? draftFromRecipe(stored) : emptyDraft(),
  )
  const [baseline] = useState(() => JSON.stringify(draft))
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // The title or step that was just added, so the keyboard opens on it.
  const [justAdded, setJustAdded] = useState<string | null>(null)
  const leaving = useRef(false)
  const navigate = useNavigate()
  const toast = useToast()
  const units = useUnits()
  const unitChoices = useMemo(() => orderedUnits(units), [units])

  const isDraft = stored?.status === 'draft'
  const backTo = imported ? '/retete/import' : stored ? `/retete/${recipeId}` : '/'
  const review = imported ? reviewCounts(draft) : null
  const dirty = JSON.stringify(draft) !== baseline

  // One wrong tap on a tab must not throw the edits away.
  const blocker = useBlocker(() => dirty && !leaving.current)
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const setField = (field: TextField, value: string) => setDraft((current) => ({ ...current, [field]: value }))
  const setIngredients = (change: (items: RecipeDraft['ingredients']) => RecipeDraft['ingredients']) =>
    setDraft((current) => ({ ...current, ingredients: change(current.ingredients) }))
  const setSteps = (change: (items: RecipeDraft['steps']) => RecipeDraft['steps']) =>
    setDraft((current) => ({ ...current, steps: change(current.steps) }))

  function added<Item extends { key: string }>(item: Item): Item {
    setJustAdded(item.key)
    return item
  }

  /** The move and remove buttons of one item. A removal can be taken back. */
  function toolsFor<Item extends { key: string }>(
    items: Item[],
    index: number,
    set: (change: (items: Item[]) => Item[]) => void,
    what: string,
    gone: string,
  ) {
    const item = items[index]!
    return (
      <RowTools
        what={what}
        first={index === 0}
        last={index === items.length - 1}
        onMove={(by) => set((current) => moved(current, index, by))}
        onRemove={() => {
          set((current) => current.filter((other) => other.key !== item.key))
          toast({
            message: gone,
            action: {
              label: 'Anulează',
              run: () =>
                set((current) => {
                  const next = [...current]
                  next.splice(Math.min(index, next.length), 0, item)
                  return next
                }),
            },
          })
        }}
      />
    )
  }

  async function save(status?: 'draft' | 'published') {
    const check = payloadFromDraft(draft)
    if (!check.ok) {
      setProblem(check.problem)
      const place = check.key ? document.getElementById(check.key) : null
      if (place) place.scrollIntoView({ block: 'center', behavior: 'smooth' })
      else window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    setProblem(null)
    setSaving(true)
    try {
      await saveRecipe(recipeId, status ? { ...check.payload, status } : check.payload)
      leaving.current = true
      // The recipe is saved under the import's own id, so a mark that does not
      // get through costs nothing: saving again changes the same recipe.
      if (imported) await markImported(imported.id).catch(() => undefined)
      toast({ message: stored ? 'Rețeta a fost salvată.' : 'Rețeta a fost adăugată.' })
      void navigate(`/retete/${recipeId}`, { replace: true })
    } catch {
      toast(NOT_SAVED)
    } finally {
      setSaving(false)
    }
  }

  let stepNumber = 0

  return (
    <div className="editor">
      <Link to={backTo} className="back-link">
        ‹ {imported ? 'Adaugă o rețetă' : stored ? 'Înapoi la rețetă' : 'Toate rețetele'}
      </Link>
      <h1>{imported ? 'Verifică rețeta' : stored ? 'Editează rețeta' : 'Rețetă nouă'}</h1>

      {imported && review && (
        <div className="review-note">
          <p>Rețeta a fost citită din sursă și tradusă. Uită-te peste ea înainte să o adaugi.</p>
          <ul>
            {review.unmatched > 0 && <li>{capital(countOf(review.unmatched, 'ingredient fără produs ales', 'ingrediente fără produs ales'))}</li>}
            {review.newProducts > 0 && <li>{capital(countOf(review.newProducts, 'produs nou pentru catalog', 'produse noi pentru catalog'))}</li>}
            {review.toCheck > 0 && <li>{capital(countOf(review.toCheck, 'ingredient de verificat', 'ingrediente de verificat'))}</li>}
            {(imported.read.review_notes ?? []).map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      )}

      <Field label="Titlu">
        <input className="input" value={draft.title} onChange={(event) => setField('title', event.target.value)} />
      </Field>
      <Field label="Porții">
        <input
          className="input input--short"
          inputMode="numeric"
          value={draft.servings}
          onChange={(event) => setField('servings', event.target.value)}
        />
      </Field>
      <Field label="Descriere">
        <textarea
          className="input"
          rows={3}
          value={draft.description}
          onChange={(event) => setField('description', event.target.value)}
        />
      </Field>
      <details className="editor__more">
        <summary>Sursă și video</summary>
        <Field label="Link către sursă">
          <input
            className="input"
            type="url"
            inputMode="url"
            autoCapitalize="none"
            value={draft.sourceUrl}
            onChange={(event) => setField('sourceUrl', event.target.value)}
          />
        </Field>
        <Field label="Numele sursei">
          <input
            className="input"
            value={draft.sourceName}
            onChange={(event) => setField('sourceName', event.target.value)}
          />
        </Field>
        <Field label="Link către video">
          <input
            className="input"
            type="url"
            inputMode="url"
            autoCapitalize="none"
            value={draft.videoUrl}
            onChange={(event) => setField('videoUrl', event.target.value)}
          />
        </Field>
      </details>

      <h2>Ingrediente</h2>
      <ul className="edit-list">
        {draft.ingredients.map((item, index) => {
          const change = (next: IngredientLine | Heading) =>
            setIngredients((current) => current.map((other) => (other.key === item.key ? next : other)))
          return item.kind === 'heading' ? (
            <HeadingRow
              key={item.key}
              heading={item}
              focus={item.key === justAdded}
              onChange={change}
              tools={toolsFor(draft.ingredients, index, setIngredients, 'titlul de secțiune', 'Titlul a fost șters.')}
            />
          ) : (
            <IngredientCard
              key={item.key}
              line={item}
              units={unitChoices}
              focus={item.key === justAdded}
              onChange={change}
              tools={toolsFor(
                draft.ingredients,
                index,
                setIngredients,
                item.name || 'ingredientul',
                'Ingredientul a fost șters.',
              )}
            />
          )
        })}
      </ul>
      <div className="edit-add">
        <button type="button" className="button" onClick={() => setIngredients((current) => [...current, added(newLine())])}>
          + Ingredient
        </button>
        <button
          type="button"
          className="button button--quiet"
          onClick={() => setIngredients((current) => [...current, added(newHeading())])}
        >
          + Titlu de secțiune
        </button>
      </div>

      <h2>Mod de preparare</h2>
      <ul className="edit-list">
        {draft.steps.map((item, index) => {
          const change = (next: StepItem | Heading) =>
            setSteps((current) => current.map((other) => (other.key === item.key ? next : other)))
          if (item.kind === 'heading') {
            return (
              <HeadingRow
                key={item.key}
                heading={item}
                focus={item.key === justAdded}
                onChange={change}
                tools={toolsFor(draft.steps, index, setSteps, 'titlul de secțiune', 'Titlul a fost șters.')}
              />
            )
          }
          stepNumber += 1
          return (
            <StepCard
              key={item.key}
              step={item}
              number={stepNumber}
              focus={item.key === justAdded}
              onChange={change}
              tools={toolsFor(draft.steps, index, setSteps, `pasul ${stepNumber}`, 'Pasul a fost șters.')}
            />
          )
        })}
      </ul>
      <div className="edit-add">
        <button type="button" className="button" onClick={() => setSteps((current) => [...current, added(newStep())])}>
          + Pas
        </button>
        <button
          type="button"
          className="button button--quiet"
          onClick={() => setSteps((current) => [...current, added(newHeading())])}
        >
          + Titlu de secțiune
        </button>
      </div>

      {problem && (
        <p className="form-problem" role="alert">
          {problem}
        </p>
      )}
      <div className="editor__actions">
        <button
          type="button"
          className="button button--primary button--wide"
          disabled={saving}
          onClick={() => void save(isDraft || !stored ? 'published' : undefined)}
        >
          {isDraft ? 'Publică rețeta' : stored ? 'Salvează' : 'Adaugă rețeta'}
        </button>
        {isDraft && (
          <button type="button" className="button button--wide" disabled={saving} onClick={() => void save('draft')}>
            Salvează ca ciornă
          </button>
        )}
        <Link to={backTo} className="button button--quiet button--wide">
          Renunță
        </Link>
      </div>

      {blocker.state === 'blocked' && (
        <div className="leave-guard" role="alertdialog" aria-label="Modificări nesalvate">
          <p>Ai modificări nesalvate.</p>
          <button type="button" className="button button--primary" onClick={() => blocker.reset()}>
            Rămân aici
          </button>
          <button type="button" className="button" onClick={() => blocker.proceed()}>
            Ies fără să salvez
          </button>
        </div>
      )}
    </div>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span className="field__label">{label}</span>
      {children}
    </label>
  )
}

function RowTools(props: {
  what: string
  first: boolean
  last: boolean
  onMove: (by: -1 | 1) => void
  onRemove: () => void
}) {
  return (
    <div className="row-tools">
      <button type="button" aria-label={`Mută mai sus: ${props.what}`} disabled={props.first} onClick={() => props.onMove(-1)}>
        ↑
      </button>
      <button type="button" aria-label={`Mută mai jos: ${props.what}`} disabled={props.last} onClick={() => props.onMove(1)}>
        ↓
      </button>
      <button type="button" aria-label={`Șterge: ${props.what}`} onClick={props.onRemove}>
        ×
      </button>
    </div>
  )
}

/** A title for the lines or steps that follow it, such as "Pentru sos". */
function HeadingRow(props: {
  heading: Heading
  focus: boolean
  onChange: (heading: Heading) => void
  tools: ReactNode
}) {
  return (
    <li className="edit-heading">
      <input
        className="input"
        aria-label="Titlu de secțiune"
        placeholder="Titlu de secțiune"
        autoFocus={props.focus}
        value={props.heading.text}
        onChange={(event) => props.onChange({ ...props.heading, text: event.target.value })}
      />
      {props.tools}
    </li>
  )
}

const NEW_PRODUCT: NewProduct = { sectionId: null, baseUnit: 'g', isStaple: false }

function IngredientCard(props: {
  line: IngredientLine
  units: UnitLabel[]
  /** The line was just added by hand, so the keyboard opens on its search. */
  focus: boolean
  onChange: (line: IngredientLine) => void
  tools: ReactNode
}) {
  const { line, onChange } = props
  const chosen = line.ingredientId !== null || line.fresh !== null
  // A line with no product yet opens on the search.
  const [picking, setPicking] = useState(!chosen)
  // An imported line can arrive with no product. It shows the search too, but
  // must not pull the keyboard and the page to itself when the screen opens.
  const [opened, setOpened] = useState(false)
  const what = line.name || 'ingredient'

  return (
    <li className="edit-card" id={line.key}>
      <div className="edit-card__head">
        {picking ? (
          <ProductPicker
            initial={line.name}
            focus={props.focus || opened}
            // Choosing a product for a line that had none answers the note that asked for one.
            onPick={(entry) => {
              onChange({ ...line, ingredientId: entry.id, name: entry.name, fresh: null, review: chosen ? line.review : null })
              setPicking(false)
            }}
            onNew={(name) => {
              onChange({ ...line, ingredientId: null, name, fresh: line.fresh ?? NEW_PRODUCT, review: chosen ? line.review : null })
              setPicking(false)
            }}
            onCancel={chosen ? () => setPicking(false) : undefined}
          />
        ) : (
          <button
            type="button"
            className="edit-card__product"
            onClick={() => {
              setOpened(true)
              setPicking(true)
            }}
          >
            {line.name}
            {line.fresh && <span className="edit-card__badge">produs nou</span>}
          </button>
        )}
        {props.tools}
      </div>

      {line.fresh && !picking && (
        <NewProductFields fresh={line.fresh} units={props.units} onChange={(fresh) => onChange({ ...line, fresh })} />
      )}

      <div className="edit-card__amount">
        <input
          className="input"
          inputMode="decimal"
          aria-label={`Cantitate: ${what}`}
          placeholder="Cantitate"
          value={line.quantity}
          onChange={(event) => onChange({ ...line, quantity: event.target.value })}
        />
        <select
          className="input"
          aria-label={`Unitate: ${what}`}
          value={line.unitCode}
          onChange={(event) => onChange({ ...line, unitCode: event.target.value })}
        >
          <option value="">fără unitate</option>
          {props.units.map((unit) => (
            <option key={unit.code} value={unit.code}>
              {unit.singular}
            </option>
          ))}
        </select>
      </div>
      <input
        className="input"
        aria-label={`Notă: ${what}`}
        placeholder="Notă: tocat mărunt, pentru servire"
        value={line.note}
        onChange={(event) => onChange({ ...line, note: event.target.value })}
      />
      {line.originalText && <p className="hint">În sursă: {line.originalText}</p>}
      {line.review && (
        <p className="edit-card__review">
          <span>De verificat: {line.review}</span>
          <button type="button" onClick={() => onChange({ ...line, review: null })}>
            Am verificat
          </button>
        </p>
      )}
    </li>
  )
}

/** Finds a product in the catalog as it is typed, or offers to add what was typed. */
function ProductPicker(props: {
  initial: string
  focus: boolean
  onPick: (entry: CatalogEntry) => void
  onNew: (name: string) => void
  onCancel?: () => void
}) {
  const [text, setText] = useState(props.initial)
  const catalog = useCatalog()
  const typed = text.trim()
  const matches = useMemo(() => searchCatalog(catalog.data ?? [], text, 5), [catalog.data, text])
  const exact = matches.find((match) => match.exact)

  return (
    <div className="picker">
      <input
        className="input"
        autoFocus={props.focus}
        autoComplete="off"
        enterKeyHint="search"
        aria-label="Caută un produs"
        placeholder="Caută un produs"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return
          event.preventDefault()
          const pick = exact ?? matches[0]
          if (pick) props.onPick(pick.entry)
        }}
      />
      {typed !== '' && (
        <ul className="suggestions">
          {matches.map((match) => (
            <li key={match.entry.id}>
              <button type="button" onClick={() => props.onPick(match.entry)}>
                {match.entry.name}
              </button>
            </li>
          ))}
          {!exact && (
            <li>
              <button
                type="button"
                className="suggestions__as-typed"
                // Catalog names start with a capital, like a label on a shelf.
                onClick={() => props.onNew(typed.charAt(0).toLocaleUpperCase('ro') + typed.slice(1))}
              >
                Produs nou: „{typed}”
              </button>
            </li>
          )}
        </ul>
      )}
      {props.onCancel && (
        <button type="button" className="picker__cancel" onClick={props.onCancel}>
          Renunță
        </button>
      )}
    </div>
  )
}

/** What the catalog needs to know about a product it does not have yet. */
function NewProductFields(props: { fresh: NewProduct; units: UnitLabel[]; onChange: (fresh: NewProduct) => void }) {
  const { fresh, onChange } = props
  const sections = useSections()

  return (
    <div className="edit-card__new">
      <p className="hint">Produs nou în catalog. Spune unde stă în magazin și în ce se adună pe listă.</p>
      <Field label="Raion">
        <select
          className="input"
          value={fresh.sectionId ?? ''}
          onChange={(event) => onChange({ ...fresh, sectionId: event.target.value || null })}
        >
          <option value="">Fără raion</option>
          {(sections.data ?? []).map((section) => (
            <option key={section.id} value={section.id}>
              {section.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Se adună în">
        <select
          className="input"
          value={fresh.baseUnit}
          onChange={(event) => onChange({ ...fresh, baseUnit: event.target.value })}
        >
          {props.units.map((unit) => (
            <option key={unit.code} value={unit.code}>
              {unit.singular}
            </option>
          ))}
        </select>
      </Field>
      <label className="check">
        <input
          type="checkbox"
          checked={fresh.isStaple}
          onChange={(event) => onChange({ ...fresh, isStaple: event.target.checked })}
        />
        De obicei îl avem în casă
      </label>
    </div>
  )
}

function StepCard(props: {
  step: StepItem
  number: number
  focus: boolean
  onChange: (step: StepItem) => void
  tools: ReactNode
}) {
  return (
    <li className="edit-card" id={props.step.key}>
      <div className="edit-card__head">
        <span className="edit-card__number">Pasul {props.number}</span>
        {props.tools}
      </div>
      <textarea
        className="input"
        aria-label={`Pasul ${props.number}`}
        // Tall enough to show the whole step at phone width.
        rows={Math.max(2, Math.ceil(props.step.text.length / 30))}
        autoFocus={props.focus}
        value={props.step.text}
        onChange={(event) => props.onChange({ ...props.step, text: event.target.value })}
      />
    </li>
  )
}
