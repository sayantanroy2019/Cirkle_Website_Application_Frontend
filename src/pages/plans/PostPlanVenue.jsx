import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, MapPin, ChevronRight, Check } from 'lucide-react'
import { usePlansStore } from '../../store/plansStore.js'
import { checkPostAccess } from '../../lib/plans.js'
import { cashbackLabel } from '../../lib/cashback.js'
import PlanScreen from '../../components/plans/PlanScreen.jsx'
import PilotWaitlistDialog from '../../components/plans/PilotWaitlistDialog.jsx'

/**
 * Post a plan · step 1 of 3 (PLANS.md §4.3, decisions 35–36): pick the
 * partner venue. The viewer's city comes first, then every other city. Each
 * tile says the most the venue's group discount can reach.
 */
export function PostPlanVenue() {
  const navigate = useNavigate()
  const venues = usePlansStore((s) => s.venues)
  const viewerCityId = usePlansStore((s) => s.viewerCityId)
  const venuesError = usePlansStore((s) => s.venuesError)
  const fetchVenues = usePlansStore((s) => s.fetchVenues)
  const draft = usePlansStore((s) => s.draft)
  const setDraft = usePlansStore((s) => s.setDraft)
  const clearDraft = usePlansStore((s) => s.clearDraft)
  const [q, setQ] = useState('')
  const [waitlist, setWaitlist] = useState(null)

  useEffect(() => {
    fetchVenues({ force: true })
  }, [fetchVenues])

  // The pilot (PLANS.md §15): My Plans checks before sending anyone here, but a
  // deep link or a stale tab arrives unchecked. A failed check lets the flow
  // continue — the server refuses at pay time.
  useEffect(() => {
    let active = true
    checkPostAccess()
      .then((access) => { if (active && access.allowed === false) setWaitlist({ alreadyWaitlisted: Boolean(access.alreadyWaitlisted) }) })
      .catch(() => {})
    return () => { active = false }
  }, [])

  const groups = useMemo(() => {
    if (!venues) return []
    const needle = q.trim().toLowerCase()
    const matching = venues.filter((v) => !needle || v.name.toLowerCase().includes(needle) || v.area.toLowerCase().includes(needle))
    const mine = matching.filter((v) => v.city.id === viewerCityId)
    const others = matching.filter((v) => v.city.id !== viewerCityId)
    const out = []
    if (mine.length) out.push({ id: 'mine', label: `In ${mine[0].city.name}`, venues: mine })
    // Other cities, grouped, in the order the API gave (by city name).
    const byCity = new Map()
    for (const v of others) {
      if (!byCity.has(v.city.id)) byCity.set(v.city.id, { id: v.city.id, label: v.city.name, venues: [] })
      byCity.get(v.city.id).venues.push(v)
    }
    return [...out, ...byCity.values()]
  }, [venues, viewerCityId, q])

  const pick = (venue) => {
    setDraft({ venue })
    navigate('/plans/new/details')
  }
  const leave = () => {
    clearDraft()
    navigate('/plans')
  }

  return (
    <PlanScreen title="Post a plan" onBack={leave}>
      {waitlist && <PilotWaitlistDialog alreadyWaitlisted={waitlist.alreadyWaitlisted} onClose={leave} />}
      <div className="px-6 pt-4 pb-6">
        <p className="font-body text-label font-bold uppercase tracking-[.12em] text-cirkle-text-muted">Step 1 of 3 · Venue</p>

        <label htmlFor="venue-search" className="sr-only">Search partner venues</label>
        <div className="mt-3.5 flex items-center gap-2.5 bg-cirkle-input border border-cirkle-border-card rounded-[10px] px-3.5 focus-within:border-cirkle-yellow transition-colors duration-200">
          <Search size={18} className="text-cirkle-text-muted shrink-0" strokeWidth={2} />
          <input
            id="venue-search"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by name or area"
            className="flex-1 min-w-0 bg-transparent py-3 font-body text-[16px] text-white outline-none placeholder:text-cirkle-text-placeholder"
          />
        </div>

        {!venues && !venuesError && (
          <div className="mt-5 flex flex-col gap-2 animate-pulse">
            {Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-[68px] rounded-card bg-cirkle-input" />)}
          </div>
        )}
        {venuesError && <p className="mt-5 font-body text-[14px] text-red-400">{venuesError}</p>}

        {groups.map((g) => (
          <section key={g.id} className="mt-5">
            <p className="font-body text-[11px] font-bold uppercase tracking-[.12em] text-cirkle-text-muted">{g.label}</p>
            <ul className="mt-2 flex flex-col gap-2">
              {g.venues.map((v) => {
                const selected = draft.venue?.id === v.id
                return (
                  <li key={v.id}>
                    <button
                      type="button"
                      onClick={() => pick(v)}
                      className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-card bg-cirkle-card border text-left transition-all duration-200 hover:border-cirkle-text-muted/50 ${
                        selected ? 'border-cirkle-yellow' : 'border-cirkle-border-card'
                      }`}
                    >
                      <span className="w-9 h-9 shrink-0 rounded-[10px] bg-cirkle-yellow/12 text-cirkle-yellow flex items-center justify-center" aria-hidden="true">
                        <MapPin size={18} strokeWidth={2} />
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block font-body text-[15px] font-semibold text-white truncate">{v.name}</span>
                        <span className="block font-body text-[12.5px] text-cirkle-text-muted truncate">
                          {v.area}
                          {v.cashback && <span className="text-cirkle-yellow"> · {cashbackLabel(v.cashback)} back on the bill</span>}
                        </span>
                      </span>
                      {v.maxDiscountPct > 0 && (
                        <span className="chip bg-cirkle-yellow text-cirkle-text-dark shrink-0">Up to {v.maxDiscountPct}% off</span>
                      )}
                      {selected ? (
                        <Check size={18} className="text-cirkle-yellow shrink-0" strokeWidth={2.5} />
                      ) : (
                        <ChevronRight size={18} className="text-cirkle-text-muted shrink-0" strokeWidth={2} />
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}

        {venues && venues.length > 0 && groups.length === 0 && (
          <p className="mt-5 font-body text-[14px] text-cirkle-text-muted">No partner venue matches that. Try another name or area.</p>
        )}
        {venues && venues.length === 0 && (
          <p className="mt-5 font-body text-[14px] text-cirkle-text-muted">No partner venues yet. Check back soon.</p>
        )}

        <p className="mt-6 font-body text-[12px] leading-relaxed text-cirkle-text-muted">
          Don’t see the place you mean? Only partner venues can host a plan. The list grows as Cirkle signs more venues.
        </p>
      </div>
    </PlanScreen>
  )
}

export default PostPlanVenue
