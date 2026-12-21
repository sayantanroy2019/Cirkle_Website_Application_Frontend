import { useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import VibesTab from '../components/home/VibesTab.jsx'
import EventsTab from '../components/home/EventsTab.jsx'
import { useCityStore } from '../store/cityStore.js'
import { useEventsStore } from '../store/eventsStore.js'
import { useAuthStore } from '../store/authStore.js'

const TABS = [
  // "Plans" since Plans slice 2 (PLANS.md §2.2): the same deck of people,
  // now going to plans as well as events. The id stays 'vibes' so old links
  // and the store keep working.
  { id: 'vibes', label: 'Plans' },
  { id: 'events', label: 'Events' },
]

export function Feed() {
  // Keep the active sub-tab in the URL so returning here (e.g. back from an
  // event detail) restores the tab the user was on instead of resetting.
  const [searchParams, setSearchParams] = useSearchParams()
  // A member lands on Plans. A guest (PUBLIC-BROWSING.md) lands on Events —
  // the Plans tab is a wall for them — and can still open it deliberately
  // with ?tab=plans. Each side's default is the bare /feed.
  const token = useAuthStore((s) => s.token)
  const requested = searchParams.get('tab')
  const tab =
    requested === 'events' ? 'events' : requested === 'plans' ? 'vibes' : token ? 'vibes' : 'events'
  const setTab = (id) => {
    const isDefault = token ? id === 'vibes' : id === 'events'
    setSearchParams(isDefault ? {} : { tab: id === 'vibes' ? 'plans' : 'events' }, { replace: true })
  }

  // Prefetch events in the background so the Events tab is ready when tapped.
  const activeCityId = useCityStore((s) => s.activeCityId)
  const fetchEvents = useEventsStore((s) => s.fetchEvents)
  useEffect(() => {
    fetchEvents(activeCityId)
  }, [activeCityId, fetchEvents])

  return (
    <div className="h-full flex flex-col">
      {/* Sub-tab toggle — fixed at the top of the feed area */}
      <div className="flex-none bg-cirkle-black px-6 py-3">
        <div className="flex gap-1 p-1 rounded-full bg-cirkle-input border border-cirkle-border-card max-w-[340px] mx-auto">
          {TABS.map(({ id, label }) => {
            const isActive = tab === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex-1 py-2.5 rounded-full text-center font-body text-[14px] font-bold transition-all duration-200 ${
                  isActive
                    ? 'bg-cirkle-yellow text-cirkle-text-dark'
                    : 'text-cirkle-text-muted hover:text-white'
                }`}
              >
                {label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Tab content fills the rest; each tab manages its own scroll */}
      <div className="flex-1 min-h-0">
        {tab === 'vibes' ? <VibesTab /> : <EventsTab />}
      </div>
    </div>
  )
}

export default Feed
