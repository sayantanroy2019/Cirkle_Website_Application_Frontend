import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, Plus, CalendarPlus, Inbox, ChevronRight } from 'lucide-react'
import { ApiError } from '../../lib/api.js'
import { listMyPlans, checkPostAccess } from '../../lib/plans.js'
import { usePlansStore } from '../../store/plansStore.js'
import { useGateStore } from '../../store/gateStore.js'
import PlanCard from '../../components/plans/PlanCard.jsx'
import CompleteProfileDialog from '../../components/CompleteProfileDialog.jsx'
import PilotWaitlistDialog from '../../components/plans/PilotWaitlistDialog.jsx'

/**
 * My Plans (PLANS.md §4): the plans this user posted and, from slice 2, the
 * ones they are attending. Upcoming first, then past. Search by name
 * (decision 5). The only way into posting is the button at the bottom.
 */
const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'posted', label: 'Posted' },
  { id: 'attending', label: 'Attending' },
]

const EMPTY = {
  all: { title: 'No plans yet', text: 'Post a plan at a partner venue. Your friends and people in your city can join you there.' },
  posted: { title: 'Nothing posted yet', text: 'Pick a partner venue, say what the plan is, and it goes live the moment you pay.' },
  attending: { title: 'Not attending any plan yet', text: 'Join a plan from the Plans section of your home feed and it shows up here.' },
}

export const POST_GATE_MESSAGE =
  'A plan carries your name and photo, so people know who they’re meeting. Complete your profile to post one.'

function PlanCardSkeleton() {
  return (
    <div className="card-dark overflow-hidden animate-pulse">
      <div className="h-[120px] bg-cirkle-input" />
      <div className="px-4 py-3.5">
        <div className="h-4 w-2/3 rounded bg-cirkle-input" />
        <div className="mt-3 h-3 w-full rounded bg-cirkle-input" />
        <div className="mt-2 h-3 w-1/2 rounded bg-cirkle-input" />
      </div>
    </div>
  )
}

export function MyPlans() {
  const navigate = useNavigate()
  const clearDraft = usePlansStore((s) => s.clearDraft)
  const putPlan = usePlansStore((s) => s.putPlan)
  const [category, setCategory] = useState('all')
  const [q, setQ] = useState('')
  const [debouncedQ, setDebouncedQ] = useState('')
  // The list is keyed by what was asked for; "loading" is simply "the result
  // on screen is not for the current key", so no state is set in the effect
  // body itself.
  const [result, setResult] = useState({ key: null, plans: [], pendingRequests: 0, error: '' })
  const [gateOpen, setGateOpen] = useState(false)
  const [waitlist, setWaitlist] = useState(null)   // { alreadyWaitlisted } while the pilot's popup is up
  const [isStarting, setIsStarting] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q.trim()), 250)
    return () => clearTimeout(t)
  }, [q])

  // Landing here ends any posting flow that did not finish on the success
  // page (a payment left "confirming", a back-swipe out of the steps).
  useEffect(() => {
    clearDraft()
  }, [clearDraft])

  const key = `${category}|${debouncedQ}`
  useEffect(() => {
    let active = true
    listMyPlans({ category, q: debouncedQ })
      .then((data) => {
        if (!active) return
        data.plans.forEach(putPlan)
        setResult({ key, plans: data.plans, pendingRequests: data.pendingRequests ?? 0, error: '' })
      })
      .catch((err) => {
        if (active) setResult((r) => ({ key, plans: [], pendingRequests: r.pendingRequests, error: err instanceof ApiError ? err.message : 'Could not load your plans.' }))
      })
    return () => {
      active = false
    }
  }, [key, category, debouncedQ, putPlan])

  const isLoading = result.key !== key
  const plans = isLoading ? [] : result.plans
  const loadError = isLoading ? '' : result.error
  const pendingRequests = result.pendingRequests

  // Two gates before the flow starts, in this order: the pilot (PLANS.md §15 —
  // is this phone allowed to post at all?), then the complete profile. Both
  // are the server's word at pay time too; asking here spares the user typing
  // a whole plan they cannot post. If the pilot check itself fails (network),
  // carry on — the server refuses at pay time and that screen shows the popup.
  const startPosting = async () => {
    if (isStarting) return
    setIsStarting(true)
    try {
      try {
        const access = await checkPostAccess()
        if (access.allowed === false) {
          setWaitlist({ alreadyWaitlisted: Boolean(access.alreadyWaitlisted) })
          return
        }
      } catch {
        // fall through to the profile gate; the server has the last word
      }
      const { profileComplete } = await useGateStore.getState().ensureKnown()
      if (profileComplete === false) {
        setGateOpen(true)
        return
      }
      clearDraft()
      navigate('/plans/new')
    } finally {
      setIsStarting(false)
    }
  }

  const empty = EMPTY[category]
  const showEmpty = !isLoading && !loadError && plans.length === 0

  return (
    <div className="relative min-h-full px-6 pt-8 pb-28 max-w-[480px] mx-auto">
      <h1 className="font-display text-section-md text-white uppercase">My Plans</h1>

      <label htmlFor="my-plans-search" className="sr-only">Search your plans by name</label>
      <div className="mt-4 flex items-center gap-2.5 bg-cirkle-input border border-cirkle-border-card rounded-[10px] px-3.5 focus-within:border-cirkle-yellow transition-colors duration-200">
        <Search size={18} className="text-cirkle-text-muted shrink-0" strokeWidth={2} />
        <input
          id="my-plans-search"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search your plans by name"
          className="flex-1 min-w-0 bg-transparent py-3 font-body text-[16px] text-white outline-none placeholder:text-cirkle-text-placeholder"
        />
      </div>

      <div className="mt-3 flex gap-1 p-1 rounded-full bg-cirkle-input border border-cirkle-border-card" role="tablist" aria-label="Which plans">
        {CATEGORIES.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={category === id}
            onClick={() => setCategory(id)}
            className={`flex-1 py-2 rounded-full text-center font-body text-[13px] font-bold transition-all duration-200 ${
              category === id ? 'bg-cirkle-yellow text-cirkle-text-dark' : 'text-cirkle-text-muted hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* The Requests page's entry (PLANS.md §8, open question 1 as proposed): always here, the count when something waits. */}
      <button
        type="button"
        onClick={() => navigate('/plans/requests')}
        className="mt-3 w-full flex items-center gap-3 px-3.5 py-3 rounded-card bg-cirkle-card border border-cirkle-border-card text-left hover:border-cirkle-yellow/60 transition-colors duration-200"
        aria-label={pendingRequests > 0 ? `Requests, ${pendingRequests} waiting for you` : 'Requests'}
      >
        <Inbox size={20} className="text-cirkle-yellow shrink-0" strokeWidth={2} />
        <span className="flex-1 min-w-0">
          <span className="block font-body text-[15px] font-semibold text-white">Requests</span>
          <span className="block font-body text-[12.5px] text-cirkle-text-muted truncate">
            {pendingRequests > 0 ? `${pendingRequests} waiting for you` : 'Join requests to your invite-only plans, and the ones you sent'}
          </span>
        </span>
        {pendingRequests > 0 && <span className="chip bg-cirkle-yellow text-cirkle-text-dark">{pendingRequests}</span>}
        <ChevronRight size={18} className="text-cirkle-text-muted shrink-0" strokeWidth={2} />
      </button>

      <div className="mt-4 flex flex-col gap-4">
        {isLoading && Array.from({ length: 2 }).map((_, i) => <PlanCardSkeleton key={i} />)}
        {loadError && <p className="font-body text-[14px] text-red-400">{loadError}</p>}
        {!isLoading && !loadError && plans.map((plan) => (
          <PlanCard
            key={plan.id}
            plan={plan}
            label={plan.isPoster ? 'Posted' : 'Attending'}
            footer={
              plan.isPast ? 'Started'
                : plan.isPoster ? (plan.pendingRequestCount > 0 ? `${plan.pendingRequestCount} ${plan.pendingRequestCount === 1 ? 'request' : 'requests'} to decide` : 'View plan')
                : 'You’re going'
            }
            dim={plan.isPast}
            onClick={() => navigate(`/plans/${plan.id}`)}
          />
        ))}
        {showEmpty && (
          <div className="pt-8 px-2 text-center">
            <span className="w-16 h-16 rounded-full bg-cirkle-chip inline-flex items-center justify-center" aria-hidden="true">
              <CalendarPlus size={30} className="text-cirkle-yellow" strokeWidth={2} />
            </span>
            <h2 className="mt-5 font-display text-section-sm text-white uppercase">{debouncedQ ? 'No plan by that name' : empty.title}</h2>
            <p className="mt-2 font-body text-[15px] leading-relaxed text-cirkle-text-muted">
              {debouncedQ ? 'Try another name, or clear the search.' : empty.text}
            </p>
          </div>
        )}
      </div>

      {/* Post a plan — pinned above the bottom nav, inside the scroll area so it never drifts on iOS. */}
      <div className="sticky bottom-4 mt-6 flex justify-center pointer-events-none">
        <button
          type="button"
          onClick={startPosting}
          disabled={isStarting}
          className="btn-primary pointer-events-auto px-6 py-3.5 shadow-[0_10px_30px_rgba(0,0,0,0.5)] disabled:opacity-60"
        >
          <Plus size={18} strokeWidth={2.5} className="mr-1.5" />
          Post a plan
        </button>
      </div>

      {gateOpen && (
        <CompleteProfileDialog message={POST_GATE_MESSAGE} returnTo="/plans/new" onCancel={() => setGateOpen(false)} />
      )}
      {waitlist && (
        <PilotWaitlistDialog alreadyWaitlisted={waitlist.alreadyWaitlisted} onClose={() => setWaitlist(null)} />
      )}
    </div>
  )
}

export default MyPlans
