import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Info, Loader2, Users } from 'lucide-react'
import { ApiError } from '../../lib/api.js'
import { getPlan, updatePlan, validatePlanForm, splitDateTime, partyText, PLAN_LIMITS } from '../../lib/plans.js'
import { usePlansStore } from '../../store/plansStore.js'
import PlanScreen from '../../components/plans/PlanScreen.jsx'
import { PlanField, AccessPicker, VenuePin } from '../../components/plans/PlanFormParts.jsx'

/**
 * Edit a plan (PLANS.md decisions 25–26): the poster, while nobody has
 * joined and the plan has not started. The venue and the party size are
 * fixed: the venue because the plan is anchored to it, the party size
 * because it is what was paid for.
 */
const toForm = (plan) => {
  const start = splitDateTime(plan.startsAt)
  return {
    name: plan.name,
    description: plan.description,
    accessType: plan.accessType,
    partySize: plan.partySize,
    date: start.date,
    startTime: start.time,
    endTime: plan.endsAt ? splitDateTime(plan.endsAt).time : '',
  }
}

export function EditPlan() {
  const { id } = useParams()
  const navigate = useNavigate()
  const cached = usePlansStore((s) => s.plansById[id])
  const putPlan = usePlansStore((s) => s.putPlan)
  const [plan, setPlan] = useState(cached ?? null)
  const [form, setForm] = useState(cached ? toForm(cached) : null)
  const [errors, setErrors] = useState({})
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    let active = true
    getPlan(id)
      .then(({ plan: fresh }) => {
        if (!active) return
        setPlan(fresh); putPlan(fresh)
        setForm((f) => f ?? toForm(fresh))
      })
      .catch((err) => { if (active && !usePlansStore.getState().plansById[id]) setLoadError(err instanceof ApiError ? err.message : 'Could not load this plan.') })
    return () => { active = false }
  }, [id, putPlan])

  const set = (key) => (value) => {
    setForm((f) => ({ ...f, [key]: value }))
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }))
    setSaveError('')
  }
  const onInput = (key) => (e) => set(key)(e.target.value)

  const save = async () => {
    if (saving) return
    const { errors: errs, body } = validatePlanForm(form)
    setErrors(errs)
    if (Object.keys(errs).length) return
    setSaving(true)
    setSaveError('')
    try {
      // Party size is fixed; the server refuses it, so only the open fields go.
      const { name, description, accessType, startsAt, endsAt } = body
      const { plan: updated } = await updatePlan(id, { name, description, accessType, startsAt, endsAt })
      putPlan(updated)
      navigate(`/plans/${id}`, { replace: true })
    } catch (err) {
      if (err instanceof ApiError && err.code === 'not_editable') setSaveError('Someone joined, or the plan has started, so it can no longer be edited.')
      else if (err instanceof ApiError && err.code === 'invalid_plan' && err.data?.fields) setErrors(err.data.fields)
      else setSaveError(err instanceof ApiError ? err.message : 'Could not save your changes.')
    } finally {
      setSaving(false)
    }
  }

  if (!plan || !form) {
    return (
      <PlanScreen title="Edit plan" onBack={() => navigate(`/plans/${id}`)}>
        {loadError ? <p className="px-6 py-8 font-body text-[14px] text-red-400">{loadError}</p> : <div className="px-6 py-8 animate-pulse"><div className="h-16 rounded-card bg-cirkle-input" /></div>}
      </PlanScreen>
    )
  }

  if (!plan.editable) {
    return (
      <PlanScreen title="Edit plan" onBack={() => navigate(`/plans/${id}`)}>
        <div className="px-6 py-16 text-center">
          <h2 className="font-display text-section-sm text-white uppercase">This plan can’t be edited now</h2>
          <p className="mt-2 font-body text-[14px] text-cirkle-text-muted">
            {plan.isPast ? 'It has already started.' : plan.memberCount > 0 ? 'Someone has joined, so the details are locked for everyone.' : 'Only the poster can edit a plan.'}
          </p>
          <button type="button" onClick={() => navigate(`/plans/${id}`, { replace: true })} className="btn-secondary px-6 py-3 mt-6">Back to the plan</button>
        </div>
      </PlanScreen>
    )
  }

  const inputClass = 'input-dark [color-scheme:dark]'

  return (
    <PlanScreen
      title="Edit plan"
      onBack={() => navigate(`/plans/${id}`)}
      cta={
        <button type="button" onClick={save} disabled={saving} className="btn-primary w-full px-8 py-3.5 disabled:opacity-40 disabled:pointer-events-none">
          {saving ? <span className="inline-flex items-center gap-2"><Loader2 size={18} className="animate-spin" strokeWidth={2} />Saving…</span> : 'Save changes'}
        </button>
      }
    >
      <div className="px-6 pt-4 pb-6">
        <div className="flex items-center gap-3 px-3.5 py-3 rounded-[12px] bg-cirkle-yellow/10 border border-cirkle-yellow/40">
          <Info size={18} className="text-cirkle-yellow shrink-0" strokeWidth={2} />
          <p className="font-body text-[13px] leading-[1.45] text-white">
            <span className="font-bold">Free to edit, for now.</span>{' '}
            <span className="text-cirkle-text-light">Editing closes for good when the first person joins. The venue and party size are fixed.</span>
          </p>
        </div>

        <div className="mt-3"><VenuePin venue={{ ...plan.venue, city: plan.city }} locked /></div>
        <div className="mt-2 flex items-center gap-3 px-3.5 py-3 rounded-card bg-cirkle-card border border-cirkle-border-card opacity-75">
          <span className="w-9 h-9 shrink-0 rounded-[10px] bg-cirkle-chip text-cirkle-text-muted flex items-center justify-center" aria-hidden="true"><Users size={18} strokeWidth={2} /></span>
          <span className="flex-1 min-w-0">
            <span className="block font-body text-[11px] font-bold uppercase tracking-[.12em] text-cirkle-text-muted">Going · fixed at posting</span>
            <span className="block font-body text-[15px] font-semibold text-white">{partyText(plan.partySize)}</span>
          </span>
        </div>

        <div className="mt-5 flex flex-col gap-5">
          <PlanField label="Plan name" required error={errors.name} hint={`${form.name.length}/${PLAN_LIMITS.nameMax}`}>
            <input type="text" value={form.name} onChange={onInput('name')} maxLength={PLAN_LIMITS.nameMax} className={inputClass} aria-label="Plan name" />
          </PlanField>
          <PlanField label="What’s the plan?" required error={errors.description} hint={`${form.description.length}/${PLAN_LIMITS.descriptionMax}`}>
            <textarea value={form.description} onChange={onInput('description')} maxLength={PLAN_LIMITS.descriptionMax} rows={3} className={`${inputClass} resize-none leading-relaxed`} aria-label="What’s the plan?" />
          </PlanField>
          <AccessPicker value={form.accessType} onChange={set('accessType')} />
          <div className="grid grid-cols-2 gap-3">
            <PlanField label="Date" required error={errors.date}>
              <input type="date" value={form.date} onChange={onInput('date')} className={inputClass} aria-label="Date" />
            </PlanField>
            <PlanField label="Start time" required error={errors.startTime}>
              <input type="time" value={form.startTime} onChange={onInput('startTime')} className={inputClass} aria-label="Start time" />
            </PlanField>
          </div>
          <PlanField label="End time" optional error={errors.endTime}>
            <input type="time" value={form.endTime} onChange={onInput('endTime')} className={inputClass} aria-label="End time" />
          </PlanField>
        </div>

        {saveError && <p className="mt-4 font-body text-[13px] text-red-400">{saveError}</p>}
      </div>
    </PlanScreen>
  )
}

export default EditPlan
