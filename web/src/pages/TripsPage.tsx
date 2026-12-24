import { useState } from 'react'
import { Link } from 'react-router'
import { StatusScreen } from '../components/StatusScreen'
import { useUnits } from '../lib/catalog'
import { formatListAmount } from '../lib/format'
import { useTripLines, useTrips } from '../lib/list'

const dateFormat = new Intl.DateTimeFormat('ro-RO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const timeFormat = new Intl.DateTimeFormat('ro-RO', { hour: '2-digit', minute: '2-digit' })

/** Past shops. Nothing here can be changed or removed. */
export function TripsPage() {
  const trips = useTrips()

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
              <Trip id={trip.id} finishedAt={trip.finished_at} />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function Trip({ id, finishedAt }: { id: string; finishedAt: string }) {
  // The items are fetched the first time the trip is opened.
  const [opened, setOpened] = useState(false)
  const lines = useTripLines(id, opened)
  const units = useUnits()
  const when = new Date(finishedAt)

  return (
    <details className="trip" onToggle={(event) => event.currentTarget.open && setOpened(true)}>
      <summary>
        <span className="trip__date">{dateFormat.format(when)}</span>
        <span className="trip__time">{timeFormat.format(when)}</span>
      </summary>
      {lines.isPending && <p className="hint">Se încarcă…</p>}
      {lines.isError && <p className="hint">Nu am putut încărca produsele. Verifică conexiunea la internet.</p>}
      {lines.data && (
        <ul className="ingredients">
          {lines.data.map((line) => (
            <li key={line.key}>
              <span className="ingredients__name">{line.name}</span>
              <span className="ingredients__amount">
                {line.amounts.map((part) => formatListAmount(part.quantity, part.unitCode, units)).join(' + ')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </details>
  )
}
