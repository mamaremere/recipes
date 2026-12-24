import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { StatusScreen } from '../components/StatusScreen'
import { useUnits } from '../lib/catalog'
import { formatListAmount, type UnitLabel } from '../lib/format'
import { useTrip, useTrips } from '../lib/list'
import type { ListLine } from '../lib/listView'
import { useTripRecipes, type TripRecipe } from '../lib/recipeHistory'

const dateFormat = new Intl.DateTimeFormat('ro-RO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const timeFormat = new Intl.DateTimeFormat('ro-RO', { hour: '2-digit', minute: '2-digit' })

/** Past shops. Nothing here can be changed or removed. */
export function TripsPage() {
  const trips = useTrips()
  const tripIds = useMemo(() => (trips.data ?? []).map((trip) => trip.id), [trips.data])
  const recipesByTrip = useTripRecipes(tripIds)

  return (
    <>
      <Link to="/lista" className="back-link">
        ‹ Lista de cumpărături
      </Link>
      <h1>Istoric cumpărături</h1>

      {trips.isPending && <StatusScreen title="Se încarcă istoricul…" inline />}
      {trips.isError && (
        <StatusScreen
          title="Nu am putut încărca istoricul"
          detail="Verifică conexiunea la internet și încearcă din nou."
          action={{ label: 'Încearcă din nou', onClick: () => void trips.refetch() }}
          inline
        />
      )}
      {trips.data?.length === 0 && (
        <StatusScreen
          title="Încă nu există cumpărături încheiate"
          detail="Apar aici după ce apeși „Am terminat cumpărăturile”."
          inline
        />
      )}
      {trips.data && trips.data.length > 0 && (
        <ul className="trips">
          {trips.data.map((trip) => (
            <li key={trip.id}>
              <Trip id={trip.id} finishedAt={trip.finished_at} recipes={recipesByTrip.get(trip.id) ?? []} />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function Trip({ id, finishedAt, recipes }: { id: string; finishedAt: string; recipes: TripRecipe[] }) {
  // The items are fetched the first time the trip is opened.
  const [opened, setOpened] = useState(false)
  const trip = useTrip(id, opened)
  const units = useUnits()
  const when = new Date(finishedAt)

  return (
    <details className="trip" onToggle={(event) => event.currentTarget.open && setOpened(true)}>
      <summary>
        <span className="trip__when">
          <span className="trip__date">{dateFormat.format(when)}</span>
          <span className="trip__time">{timeFormat.format(when)}</span>
        </span>
        {recipes.length > 0 && (
          <span className="trip__recipes">{recipes.map((recipe) => recipe.title).join(' · ')}</span>
        )}
      </summary>
      {opened && trip.isPending && <p className="hint">Se încarcă…</p>}
      {trip.isError && <p className="hint">Nu am putut încărca produsele. Verifică conexiunea la internet.</p>}
      {trip.data && (
        <>
          {trip.data.bought.length > 0 ? (
            <Lines lines={trip.data.bought} units={units} />
          ) : (
            <p className="hint">Nu a fost bifat nimic.</p>
          )}
          {trip.data.notBought.length > 0 && (
            <>
              <h3 className="trip__heading">Nebifate</h3>
              <Lines lines={trip.data.notBought} units={units} muted />
            </>
          )}
        </>
      )}
    </details>
  )
}

function Lines({ lines, units, muted }: { lines: ListLine[]; units: ReadonlyMap<string, UnitLabel>; muted?: boolean }) {
  return (
    <ul className={muted ? 'ingredients ingredients--muted' : 'ingredients'}>
      {lines.map((line) => (
        <li key={line.key}>
          <span className="ingredients__name">{line.name}</span>
          <span className="ingredients__amount">
            {line.amounts.map((part) => formatListAmount(part.quantity, part.unitCode, units)).join(' + ')}
          </span>
        </li>
      ))}
    </ul>
  )
}
