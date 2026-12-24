import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CalendarDays, Check, ChevronRight, Users } from 'lucide-react'
import { api, ApiError } from '../lib/api.js'
import { useEventsStore, selectEventById } from '../store/eventsStore.js'
import { useBackOr } from '../lib/navigation.js'
import {
  departureBlock,
  departureGoing,
  departurePrice,
  departureReturn,
  departureWhen,
  groupByMonth,
  ticketsPath,
} from '../lib/departures.js'

// The step between Buy ticket and the ticket picker on a trip that leaves on
// several dates (DEPARTURES.md): every upcoming date, with its price, how
// many are going, and whether it is sold out or already in this person's
// tickets. Choosing one carries its id to the picker, where the tiers are
// priced for that date.
export function EventDates() {
  const { id } = useParams()
  const navigate = useNavigate()
  const goBack = useBackOr(`/events/${id}`)

  const cachedEvent = useEventsStore(selectEventById(id))
  const [event, setEvent] = useState(cachedEvent ?? null)
  const [departures, setDepartures] = useState(null)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const [detail, dates] = await Promise.all([api.get(`/events/${id}`), api.get(`/events/${id}/departures`)])
        if (!active) return
        setEvent(detail.event)
        setDepartures(dates.departures ?? [])
      } catch (err) {
        if (active) setLoadError(err instanceof ApiError ? err.message : 'Could not load the dates.')
      }
    })()
    return () => {
      active = false
    }
  }, [id])

  const isLoading = departures === null && !loadError
  const tierCount = event?.ticketCategories?.length ?? 2
  const groups = groupByMonth(departures ?? [])

  return (
    <div className="min-h-[100dvh] bg-cirkle-black flex flex-col">
      <header className="sticky top-0 z-40 bg-cirkle-black border-b border-cirkle-border flex items-center px-4 h-14">
        <button
          type="button"
          onClick={goBack}
          className="w-9 h-9 flex items-center justify-center text-white transition-opacity duration-200 hover:opacity-70 -ml-1.5"
          aria-label="Back"
        >
          <ArrowLeft size={22} strokeWidth={2} />
        </button>
        <h1 className="ml-1 font-body text-[16px] font-semibold text-white">Choose your date</h1>
      </header>

      <div className="flex-1 px-4 py-4 max-w-[480px] w-full mx-auto">
        {event && (
          <div className="card-dark p-4 mb-5">
            <p className="font-body text-[16px] font-bold text-white">{event.name}</p>
            <p className="mt-1 font-body text-[13px] text-cirkle-text-muted">{event.venueName}</p>
            <p className="mt-2 font-body text-[13px] text-cirkle-text-muted">
              This trip leaves on several dates. Pick the one you’re going on — tickets are per date.
            </p>
          </div>
        )}

        {isLoading && <p className="font-body text-[14px] text-cirkle-text-muted">Loading dates…</p>}
        {loadError && <p className="font-body text-[14px] text-red-400">{loadError}</p>}

        {departures && departures.length === 0 && (
          <div className="bg-cirkle-card border border-cirkle-border-card rounded-[14px] px-4 py-5 text-center">
            <p className="font-body text-[15px] font-semibold text-white">No upcoming dates</p>
            <p className="mt-1 font-body text-[13px] text-cirkle-text-muted">
              The organizer hasn’t announced the next departure yet.
            </p>
          </div>
        )}

        {groups.map((group) => (
          <section key={group.month} className="mb-5">
            <h2 className="mb-2 flex items-center gap-2 font-body text-[13px] font-semibold uppercase tracking-wide text-cirkle-text-muted">
              <CalendarDays size={14} className="text-cirkle-yellow" strokeWidth={2} />
              {group.month}
            </h2>
            <ul className="flex flex-col gap-2">
              {group.departures.map((d) => {
                const block = departureBlock(d)
                const going = departureGoing(d)
                const back = departureReturn(d)
                return (
                  <li key={d.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (block === 'ticket') navigate('/tickets')
                        else if (!block) navigate(ticketsPath(id, d.id))
                      }}
                      disabled={block === 'sold_out'}
                      aria-label={`${departureWhen(d)}${block === 'sold_out' ? ', sold out' : block === 'ticket' ? ', you have a ticket' : ''}`}
                      className={`w-full text-left rounded-[14px] border px-4 py-3 transition-colors duration-200 ${
                        block === 'sold_out'
                          ? 'bg-cirkle-card border-cirkle-border-card opacity-50'
                          : block === 'ticket'
                            ? 'bg-cirkle-card border-cirkle-yellow/60'
                            : 'bg-cirkle-card border-cirkle-border-card hover:border-cirkle-yellow'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-body text-[15px] font-bold text-white">{departureWhen(d)}</span>
                        {block === 'sold_out' ? (
                          <span className="font-body text-[12px] font-bold uppercase tracking-wide text-cirkle-text-muted">Sold out</span>
                        ) : block === 'ticket' ? (
                          <span className="inline-flex items-center gap-1 font-body text-[12px] font-bold text-cirkle-yellow">
                            <Check size={14} strokeWidth={2.5} /> You have a ticket
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-body text-[14px] font-semibold text-white">
                            {departurePrice(d, tierCount)}
                            <ChevronRight size={16} className="text-cirkle-text-muted" strokeWidth={2} />
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-3 font-body text-[13px] text-cirkle-text-muted">
                        <span>{back}</span>
                        {going && (
                          <span className="inline-flex items-center gap-1">
                            <Users size={13} strokeWidth={2} /> {going}
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}

export default EventDates
