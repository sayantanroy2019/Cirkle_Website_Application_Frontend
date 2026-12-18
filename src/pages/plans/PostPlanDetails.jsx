import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { PLAN_LIMITS, validatePlanForm } from '../../lib/plans.js'
import { usePlansStore } from '../../store/plansStore.js'
import PlanScreen from '../../components/plans/PlanScreen.jsx'
import { PlanField, AccessPicker, PartyCounter, DiscountLadder, VenuePin } from '../../components/plans/PlanFormParts.jsx'

/**
 * Post a plan · step 2 of 3 (PLANS.md §4.3): the details. Everything typed
 * lives in the draft store, so going back to change the venue, or forward to
 * the pay step and back, loses nothing. Validation mirrors the server's.
 */
const today = () => {
  const d = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function PostPlanDetails() {
  const navigate = useNavigate()
  const draft = usePlansStore((s) => s.draft)
  const setDraft = usePlansStore((s) => s.setDraft)
  const [errors, setErrors] = useState({})

  if (!draft.venue) return <Navigate to="/plans/new" replace />

  const set = (key) => (value) => {
    setDraft({ [key]: value })
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }))
  }
  const onInput = (key) => (e) => set(key)(e.target.value)

  const next = () => {
    const { errors: errs } = validatePlanForm(draft)
    setErrors(errs)
    if (Object.keys(errs).length) {
      document.getElementById(`plan-field-${Object.keys(errs)[0]}`)?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
      return
    }
    navigate('/plans/new/pay')
  }

  const inputClass = 'input-dark [color-scheme:dark]'

  return (
    <PlanScreen
      title="Post a plan"
      onBack={() => navigate('/plans/new')}
      cta={
        <button type="button" onClick={next} className="btn-primary w-full px-8 py-3.5">
          Continue
        </button>
      }
    >
      <div className="px-6 pt-4 pb-6">
        <p className="font-body text-label font-bold uppercase tracking-[.12em] text-cirkle-text-muted">Step 2 of 3 · Details</p>

        <div className="mt-3">
          <VenuePin venue={draft.venue} onChange={() => navigate('/plans/new')} />
        </div>
        <div className="mt-3">
          <DiscountLadder venueName={draft.venue.name} tiers={draft.venue.discountTiers} people={draft.partySize} />
        </div>

        <div className="mt-5 flex flex-col gap-5">
          <div id="plan-field-name">
            <PlanField label="Plan name" required error={errors.name} hint={`${draft.name.length}/${PLAN_LIMITS.nameMax}`}>
              <input
                type="text"
                value={draft.name}
                onChange={onInput('name')}
                maxLength={PLAN_LIMITS.nameMax}
                placeholder="Sunset drinks at Thalassa"
                className={inputClass}
                aria-label="Plan name"
              />
            </PlanField>
          </div>

          <div id="plan-field-description">
            <PlanField label="What’s the plan?" required error={errors.description} hint={`${draft.description.length}/${PLAN_LIMITS.descriptionMax}`}>
              <textarea
                value={draft.description}
                onChange={onInput('description')}
                maxLength={PLAN_LIMITS.descriptionMax}
                rows={3}
                placeholder="What, who it’s for, what to bring."
                className={`${inputClass} resize-none leading-relaxed`}
                aria-label="What’s the plan?"
              />
            </PlanField>
          </div>

          <div id="plan-field-accessType">
            <AccessPicker value={draft.accessType} onChange={set('accessType')} />
            {errors.accessType && <p className="mt-1.5 font-body text-[13px] text-red-400">{errors.accessType}</p>}
          </div>

          <div id="plan-field-partySize">
            <PlanField label="How many of you are going?" required error={errors.partySize} hint="You and the friends coming with you. One token each.">
              <PartyCounter value={draft.partySize} onChange={set('partySize')} />
            </PlanField>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div id="plan-field-date">
              <PlanField label="Date" required error={errors.date}>
                <input type="date" value={draft.date} min={today()} onChange={onInput('date')} className={inputClass} aria-label="Date" />
              </PlanField>
            </div>
            <div id="plan-field-startTime">
              <PlanField label="Start time" required error={errors.startTime}>
                <input type="time" value={draft.startTime} onChange={onInput('startTime')} className={inputClass} aria-label="Start time" />
              </PlanField>
            </div>
          </div>

          <div id="plan-field-endTime">
            <PlanField label="End time" optional error={errors.endTime}>
              <input type="time" value={draft.endTime} onChange={onInput('endTime')} className={inputClass} aria-label="End time" />
            </PlanField>
          </div>
        </div>
      </div>
    </PlanScreen>
  )
}

export default PostPlanDetails
