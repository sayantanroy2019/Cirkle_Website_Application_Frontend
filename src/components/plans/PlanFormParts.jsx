import { Minus, Plus, MapPin } from 'lucide-react'
import { ACCESS_LABELS, PLAN_LIMITS, partyCaption, tierFor } from '../../lib/plans.js'

/** Label + input/textarea, dark theme, error under it. */
export function PlanField({ label, required, optional, hint, error, children }) {
  return (
    <div>
      <span className="block font-body text-[13px] font-semibold text-cirkle-text-light">
        {label}
        {required && <span className="text-cirkle-yellow"> *</span>}
        {optional && <span className="font-medium text-cirkle-text-muted"> (optional)</span>}
      </span>
      <div className="mt-1.5">{children}</div>
      {error ? (
        <p className="mt-1.5 font-body text-[13px] text-red-400">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 font-body text-[12px] text-cirkle-text-muted">{hint}</p>
      ) : null}
    </div>
  )
}

/** "Open to all" / "Invite only" (PLANS.md decision 11). */
export function AccessPicker({ value, onChange, disabled }) {
  return (
    <fieldset className="border-0 p-0 m-0">
      <legend className="block font-body text-[13px] font-semibold text-cirkle-text-light mb-1.5">
        Who can join? <span className="text-cirkle-yellow">*</span>
      </legend>
      <div className="flex flex-col gap-2">
        {Object.entries(ACCESS_LABELS).map(([id, label]) => {
          const on = value === id
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChange(id)}
              disabled={disabled}
              aria-pressed={on}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-[12px] border text-left transition-all duration-200 ${
                on ? 'border-cirkle-yellow bg-cirkle-yellow/10' : 'border-cirkle-border-card bg-cirkle-input hover:border-cirkle-text-muted/50'
              } disabled:opacity-60`}
            >
              <span
                className={`w-[18px] h-[18px] rounded-full border-2 shrink-0 ${on ? 'border-cirkle-yellow bg-cirkle-yellow shadow-[inset_0_0_0_3px_#1A1A1A]' : 'border-cirkle-text-muted'}`}
                aria-hidden="true"
              />
              <span className="font-body text-[15px] font-semibold text-white">{label}</span>
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

/** The party counter (decision 37): the poster plus friends, 1–10, one token each. */
export function PartyCounter({ value, onChange, disabled }) {
  const dec = () => onChange(Math.max(PLAN_LIMITS.partyMin, value - 1))
  const inc = () => onChange(Math.min(PLAN_LIMITS.partyMax, value + 1))
  const btn = 'w-10 h-10 flex items-center justify-center rounded-full bg-cirkle-chip text-white transition-all duration-200 hover:bg-cirkle-border-card disabled:opacity-40 disabled:pointer-events-none'
  return (
    <div className="flex items-center gap-3 bg-cirkle-input border border-cirkle-border-card rounded-[10px] px-2.5 py-2">
      <button type="button" onClick={dec} disabled={disabled || value <= PLAN_LIMITS.partyMin} className={btn} aria-label="One fewer">
        <Minus size={18} strokeWidth={2.5} />
      </button>
      <span className="flex-1 text-center">
        <span className="block font-body text-[22px] font-bold leading-none text-white" aria-live="polite">{value}</span>
        <span className="block mt-1 font-body text-[12px] text-cirkle-text-muted">{partyCaption(value)}</span>
      </span>
      <button type="button" onClick={inc} disabled={disabled || value >= PLAN_LIMITS.partyMax} className={btn} aria-label="One more">
        <Plus size={18} strokeWidth={2.5} />
      </button>
    </div>
  )
}

/** The venue's ladder (§7.7), the reached tier highlighted for `people`. */
export function DiscountLadder({ venueName, tiers, people }) {
  if (!tiers?.length) return null
  const reached = tierFor(tiers, people)
  return (
    <div className="card-dark hover:translate-y-0 px-3.5 py-3">
      <p className="font-body text-[11px] font-bold uppercase tracking-[.12em] text-cirkle-text-muted">Group discount at {venueName}</p>
      <ul className="mt-2 flex flex-col gap-1.5">
        {tiers.map((t) => {
          const on = people >= t.people && t.pct === reached && reached > 0
          return (
            <li key={t.people} className={`flex items-center justify-between font-body text-[13px] ${on ? 'text-cirkle-yellow' : 'text-cirkle-text-light'}`}>
              <span>{t.people} {t.people === 1 ? 'person' : 'people'}</span>
              <span className="font-bold">{t.pct}% off</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** The picked venue pinned above the form, with a way back to step 1. */
export function VenuePin({ venue, onChange, locked = false }) {
  return (
    <div className={`flex items-center gap-3 px-3.5 py-3 rounded-card border ${locked ? 'border-cirkle-border-card bg-cirkle-card opacity-75' : 'border-cirkle-yellow bg-cirkle-card'}`}>
      <span className="w-9 h-9 shrink-0 rounded-[10px] bg-cirkle-yellow/12 text-cirkle-yellow flex items-center justify-center" aria-hidden="true">
        <MapPin size={18} strokeWidth={2} />
      </span>
      <span className="flex-1 min-w-0">
        {locked && <span className="block font-body text-[11px] font-bold uppercase tracking-[.12em] text-cirkle-text-muted">Venue · fixed at posting</span>}
        <span className="block font-body text-[15px] font-semibold text-white truncate">{venue.name}</span>
        <span className="block font-body text-[12.5px] text-cirkle-text-muted truncate">{venue.area} · {venue.city.name}</span>
      </span>
      {onChange && !locked && (
        <button type="button" onClick={onChange} className="font-body text-[13px] font-semibold text-cirkle-yellow hover:text-cirkle-yellow-hover">
          Change
        </button>
      )}
    </div>
  )
}
