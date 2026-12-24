import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { api, ApiError } from '../lib/api.js'
import { useEventsStore, selectEventById } from '../store/eventsStore.js'
import { formatPrice, formatEventDateTime } from '../lib/format.js'
import TicketCategorySelector from '../components/TicketCategorySelector.jsx'
import { useBackOr } from '../lib/navigation.js'
import { linesFromQuantities, summarizeLines, peopleLabel, DEFAULT_MAX_PEOPLE } from '../lib/cart.js'
import { datesPath, departureReturn, departureWhen } from '../lib/departures.js'

// Step between the event and checkout: build the cart — which tiers, how many
// of each. Fetches the event itself rather than relying on router state, so a
// refresh or a shared link lands here intact.
export function EventTickets() {
  const { id } = useParams()
  const navigate = useNavigate()
  // The date chosen on a trip with several departures (DEPARTURES.md). The
  // tiers are fetched priced for it, and it rides along to checkout.
  const [searchParams] = useSearchParams()
  const departureId = searchParams.get('departure')
  // Back to the event; the event page itself if this is the first page in the tab.
  const goBack = useBackOr(`/events/${id}`)

  const cachedEvent = useEventsStore(selectEventById(id))
  const [fetchedEvent, setFetchedEvent] = useState(null)
  const [loadError, setLoadError] = useState('')
  // categoryId -> quantity. Starts empty: how many people are coming has to be
  // a deliberate choice, never a default.
  const [quantities, setQuantities] = useState({})

  // The list object has no ticketCategories, so the fetch is what makes this
  // page usable; the cached copy only fills in the header sooner.
  const event = fetchedEvent ?? cachedEvent

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const data = await api.get(
          `/events/${id}`,
          departureId ? { params: { departure: departureId } } : undefined,
        )
        if (active) setFetchedEvent(data.event)
      } catch (err) {
        if (!active) return
        // A stale link to a date that was removed: choose again.
        if (err instanceof ApiError && err.code === 'departure_not_found') {
          navigate(datesPath(id), { replace: true })
          return
        }
        setLoadError(err instanceof ApiError ? err.message : 'Could not load tickets.')
      }
    })()
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, departureId])

  // A trip with several dates needs one chosen before the tiers mean
  // anything — the server would refuse the order without it.
  useEffect(() => {
    if (fetchedEvent?.hasDepartures && !departureId) {
      navigate(datesPath(id), { replace: true })
    }
  }, [fetchedEvent, departureId, id, navigate])

  const departure = fetchedEvent?.departure ?? null

  const categories = fetchedEvent?.ticketCategories ?? []
  const maxPeople = fetchedEvent?.maxPeoplePerOrder ?? DEFAULT_MAX_PEOPLE
  // Invite-only: one ticket of one tier per person — the server says so on
  // the detail; the eventType fallback covers a response from before the flag.
  const single = fetchedEvent?.singleTicketOnly ?? fetchedEvent?.eventType === 'invite_only'
  const isLoading = !fetchedEvent && !loadError

  const lines = linesFromQuantities(categories, quantities)
  const { tickets, people, basePaise } = summarizeLines(lines)

  // Cart mode edits one tier's count; single mode replaces the whole
  // selection, so picking a tier un-picks the previous one.
  const setQty = (categoryId, qty) =>
    setQuantities((q) =>
      single ? (qty > 0 ? { [categoryId]: 1 } : {}) : { ...q, [categoryId]: Math.max(0, qty) },
    )

  const handleContinue = () => {
    if (tickets === 0) return
    navigate(`/checkout/${id}`, {
      // Whole categories travel, not just ids: checkout shows names and prices
      // from them and sends the ids + quantities to order creation. The chosen
      // date goes too — checkout names it and sends its id with the order.
      state: { cartLines: lines, departure },
    })
  }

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
        <h1 className="ml-1 font-body text-[16px] font-semibold text-white">
          {single ? 'Choose your ticket' : 'Choose your tickets'}
        </h1>
      </header>

      <div className="flex-1 px-4 py-4 max-w-[480px] w-full mx-auto">
        {event && (
          <div className="card-dark p-4 mb-5">
            <p className="font-body text-[16px] font-bold text-white">{event.name}</p>
            {departure ? (
              <div className="mt-1 flex items-start justify-between gap-3">
                <div>
                  <p className="font-body text-[13px] text-white">{departureWhen(departure)}</p>
                  <p className="font-body text-[13px] text-cirkle-text-muted">{departureReturn(departure)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(datesPath(id))}
                  className="shrink-0 font-body text-[13px] font-semibold text-cirkle-yellow hover:text-cirkle-yellow-hover transition-colors duration-200"
                >
                  Change date
                </button>
              </div>
            ) : (
              <p className="mt-1 font-body text-[13px] text-cirkle-text-muted">
                {formatEventDateTime(event.startsAt)}
              </p>
            )}
            <p className="font-body text-[13px] text-cirkle-text-muted">{event.venueName}</p>
          </div>
        )}

        {isLoading && (
          <p className="font-body text-[14px] text-cirkle-text-muted">Loading tickets…</p>
        )}

        {loadError && (
          <p className="font-body text-[14px] text-red-400">{loadError}</p>
        )}

        {fetchedEvent && categories.length === 0 && (
          <div className="bg-cirkle-card border border-cirkle-border-card rounded-[14px] px-4 py-5 text-center">
            <p className="font-body text-[15px] font-semibold text-white">Tickets not yet available</p>
            <p className="mt-1 font-body text-[13px] text-cirkle-text-muted">
              The organizer hasn’t opened sales for this event.
            </p>
          </div>
        )}

        {categories.length > 0 && (
          <>
            {fetchedEvent.soldOut && (
              <div className="mb-4 bg-cirkle-card border border-cirkle-border-card rounded-[14px] px-4 py-3 text-center">
                <p className="font-body text-[15px] font-bold uppercase tracking-wide text-white">
                  Sold out
                </p>
                <p className="mt-1 font-body text-[13px] text-cirkle-text-muted">
                  {departure ? 'Every ticket type for this date has gone. Try another date.' : 'Every ticket type for this event has gone.'}
                </p>
              </div>
            )}

            <TicketCategorySelector
              categories={categories}
              quantities={quantities}
              onChange={setQty}
              maxPeople={maxPeople}
              single={single}
            />

            <p className="mt-4 font-body text-[12px] text-cirkle-text-muted text-center">
              {single
                ? 'Invite-only event: one ticket per person. A Couple or Group pass admits several people on that single ticket.'
                : `Mix any tickets you like — you get one QR code for everyone. Up to ${maxPeople} people per booking.`}
            </p>
          </>
        )}
      </div>

      {/* Sticky footer so the action stays reachable with a long category list. */}
      {categories.length > 0 && (
        <div className="sticky bottom-0 bg-cirkle-black border-t border-cirkle-border px-4 py-4">
          <div className="max-w-[480px] mx-auto">
            {tickets > 0 && !single && (
              <p className="mb-2 text-center font-body text-[13px] text-cirkle-text-muted">
                {tickets} {tickets === 1 ? 'ticket' : 'tickets'} · admits {peopleLabel(people)} ·{' '}
                <span className="text-white font-semibold">{formatPrice(basePaise)}</span>
                {people === maxPeople && <span> · max reached</span>}
              </p>
            )}
            <button
              type="button"
              onClick={handleContinue}
              disabled={tickets === 0}
              className="btn-primary w-full px-6 py-3.5 text-[15px] font-bold tracking-wide uppercase disabled:opacity-40 disabled:pointer-events-none"
            >
              {tickets === 0
                ? single ? 'Select a ticket' : 'Add tickets'
                : single
                  ? `Continue · ${lines[0].category.categoryName} · ${formatPrice(basePaise)}`
                  : `Continue · ${formatPrice(basePaise)}`}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default EventTickets
