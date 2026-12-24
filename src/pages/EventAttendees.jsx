import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { ArrowLeft, ChevronRight } from 'lucide-react'
import { api, ApiError } from '../lib/api.js'
import PersonAvatar from '../components/PersonAvatar.jsx'
import AttendeeProfileSheet from '../components/AttendeeProfileSheet.jsx'
import CreateProfilePrompt from '../components/CreateProfilePrompt.jsx'
import { useBackOr } from '../lib/navigation.js'
import { formatEventDay } from '../lib/format.js'

const PAGE_SIZE = 50

export function EventAttendees() {
  const { id } = useParams()
  // Back to the event; the event page itself if this is the first page in the tab.
  const goBack = useBackOr(`/events/${id}`)

  const [attendees, setAttendees] = useState([])
  const [total, setTotal] = useState(0)
  const [offset, setOffset] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [selected, setSelected] = useState(null)
  // Deferred onboarding: the server keeps the count but hides the people
  // from an incomplete profile — this flags the create-profile prompt.
  const [profileRequired, setProfileRequired] = useState(false)
  // Social-proof threshold: below it the roster is hidden entirely. Reachable
  // here only by a direct URL, since the detail page hides the "See all" link.
  const [whosGoingHidden, setWhosGoingHidden] = useState(false)
  // A trip with several dates (DEPARTURES.md, decision 6): who's going per
  // date. The dates come from their own call; '' means every date.
  const [departures, setDepartures] = useState([])
  const [departureId, setDepartureId] = useState('')

  useEffect(() => {
    let active = true
    api
      .get(`/events/${id}/departures`)
      .then((res) => active && setDepartures(res.departures ?? []))
      .catch(() => {
        /* no filter row, the roster still loads */
      })
    return () => {
      active = false
    }
  }, [id])

  // Each row already carries the full profile card, so opening one costs no request.
  const loadPage = useCallback(
    async (nextOffset) => {
      const res = await api.get(`/events/${id}/attendees`, {
        params: { limit: PAGE_SIZE, offset: nextOffset, ...(departureId ? { departure: departureId } : {}) },
      })
      setTotal(res.total)
      setProfileRequired(Boolean(res.profileRequired))
      setWhosGoingHidden(Boolean(res.whosGoingHidden))
      setOffset(nextOffset + res.data.length)
      setAttendees((prev) => (nextOffset === 0 ? res.data : [...prev, ...res.data]))
    },
    [id, departureId],
  )

  useEffect(() => {
    let active = true
    // Wrapped rather than called directly so the state updates land after the
    // await, not synchronously in the effect body.
    void (async () => {
      setIsLoading(true)
      setLoadError('')
      try {
        await loadPage(0)
      } catch (err) {
        if (active) {
          setLoadError(err instanceof ApiError ? err.message : 'Could not load who’s going.')
        }
      } finally {
        if (active) setIsLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [loadPage])

  const handleLoadMore = async () => {
    if (isLoadingMore) return
    setIsLoadingMore(true)
    try {
      await loadPage(offset)
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : 'Could not load more.')
    } finally {
      setIsLoadingMore(false)
    }
  }

  // The server may return fewer rows than `total` — a ticket-holder who never
  // finished onboarding is filtered out — so trust the array, not the count.
  const hasMore = attendees.length < total && !loadError && !profileRequired

  return (
    <div className="min-h-[100dvh] bg-cirkle-black">
      <header className="sticky top-0 z-40 bg-cirkle-black border-b border-cirkle-border flex items-center px-4 h-14">
        <button
          type="button"
          onClick={goBack}
          className="w-9 h-9 flex items-center justify-center text-white transition-opacity duration-200 hover:opacity-70 -ml-1.5"
          aria-label="Back"
        >
          <ArrowLeft size={22} strokeWidth={2} />
        </button>
        <h1 className="ml-1 font-body text-[16px] font-semibold text-white">Who’s Going</h1>
      </header>

      <div className="px-4 py-4 max-w-[480px] mx-auto">
        {departures.length > 0 && (
          <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Departure date">
            {[{ id: '', label: 'All dates' }, ...departures.map((d) => ({ id: d.id, label: formatEventDay(d.startsAt) }))].map((chip) => (
              <button
                key={chip.id || 'all'}
                type="button"
                role="tab"
                aria-selected={departureId === chip.id}
                onClick={() => {
                  if (departureId === chip.id) return
                  setAttendees([])
                  setDepartureId(chip.id)
                }}
                className={`shrink-0 rounded-full px-3.5 py-1.5 font-body text-[13px] font-semibold transition-colors duration-200 ${
                  departureId === chip.id
                    ? 'bg-cirkle-yellow text-cirkle-text-dark'
                    : 'bg-cirkle-card border border-cirkle-border-card text-cirkle-text-muted hover:text-white'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        )}

        {isLoading && (
          <p className="font-body text-[14px] text-cirkle-text-muted">Loading…</p>
        )}

        {loadError && !isLoading && attendees.length === 0 && (
          <p className="font-body text-[14px] text-red-400">{loadError}</p>
        )}

        {!isLoading && !loadError && whosGoingHidden && (
          <p className="font-body text-[14px] text-cirkle-text-muted">
            The guest list opens once a few more people have joined. Grab your
            ticket and be one of them.
          </p>
        )}

        {!isLoading && !loadError && !whosGoingHidden && total === 0 && (
          <p className="font-body text-[14px] text-cirkle-text-muted">
            {departureId ? 'Nobody has booked this date yet. Be the first.' : 'Nobody has booked yet. Be the first.'}
          </p>
        )}

        {total > 0 && (
          <p className="font-body text-[13px] text-cirkle-text-muted mb-3">
            {total} {total === 1 ? 'person' : 'people'} going
          </p>
        )}

        {/* The count above stays (social proof); the people appear only to
            members — same reciprocity rule as the Vibes feed. */}
        {profileRequired && !isLoading && (
          <div className="mt-8">
            <CreateProfilePrompt
              title="See who's going"
              message="People on Cirkle only appear to members who can also be seen. Create your profile to meet them."
            />
          </div>
        )}

        <ul className="flex flex-col gap-2">
          {attendees.map((person) => (
            <li key={person.id}>
              <button
                type="button"
                onClick={() => setSelected(person)}
                className="w-full flex items-center gap-3 p-3 rounded-[14px] bg-cirkle-card border border-cirkle-border-card text-left transition-colors duration-200 hover:border-cirkle-text-muted/50"
              >
                <PersonAvatar person={person} size={48} />
                <span className="flex-1 min-w-0">
                  <span className="block font-body text-[15px] font-semibold text-white truncate">
                    {person.firstName}
                    {person.age ? `, ${person.age}` : ''}
                    {person.isYou && (
                      <span className="ml-2 px-2 py-0.5 rounded-full bg-cirkle-yellow text-cirkle-text-dark text-[11px] font-bold align-middle">
                        You
                      </span>
                    )}
                  </span>
                  {person.tagline && (
                    <span className="block font-body text-[13px] text-cirkle-text-muted truncate">
                      {person.tagline}
                    </span>
                  )}
                </span>
                <ChevronRight size={18} className="text-cirkle-text-muted flex-shrink-0" strokeWidth={2} />
              </button>
            </li>
          ))}
        </ul>

        {hasMore && (
          <button
            type="button"
            onClick={handleLoadMore}
            disabled={isLoadingMore}
            className="btn-secondary w-full py-3 mt-4 disabled:opacity-40 disabled:pointer-events-none"
          >
            {isLoadingMore ? 'Loading…' : 'Load more'}
          </button>
        )}

        {loadError && attendees.length > 0 && (
          <p className="mt-3 font-body text-[13px] text-red-400">{loadError}</p>
        )}
      </div>

      {selected && (
        <AttendeeProfileSheet person={selected} onClose={() => setSelected(null)} />
      )}
    </div>
  )
}

export default EventAttendees
