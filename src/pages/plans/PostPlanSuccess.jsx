import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle2 } from 'lucide-react'
import { ApiError } from '../../lib/api.js'
import { getPlan, rupees, partyText, ACCESS_LABELS } from '../../lib/plans.js'
import { usePlansStore } from '../../store/plansStore.js'
import PlanCard from '../../components/plans/PlanCard.jsx'

/**
 * Post a plan · done (PLANS.md §4.3): the plan is live. Shows the card
 * exactly as others will see it, and what was paid.
 */
function Fact({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-4 font-body text-[14px]">
      <span className="text-cirkle-text-muted">{label}</span>
      <span className="font-semibold text-white text-right">{value}</span>
    </div>
  )
}

export function PostPlanSuccess() {
  const { id } = useParams()
  const navigate = useNavigate()
  const cached = usePlansStore((s) => s.plansById[id])
  const putPlan = usePlansStore((s) => s.putPlan)
  const settings = usePlansStore((s) => s.settings)
  const fetchSettings = usePlansStore((s) => s.fetchSettings)
  const clearDraft = usePlansStore((s) => s.clearDraft)
  const [plan, setPlan] = useState(cached ?? null)
  const [loadError, setLoadError] = useState('')

  // The posting flow ends here: the typed draft has become this plan.
  useEffect(() => {
    clearDraft()
  }, [clearDraft])

  useEffect(() => {
    fetchSettings()
    let active = true
    getPlan(id)
      .then(({ plan: fresh }) => { if (active) { setPlan(fresh); putPlan(fresh) } })
      .catch((err) => { if (active && !usePlansStore.getState().plansById[id]) setLoadError(err instanceof ApiError ? err.message : 'Could not load your plan.') })
    return () => { active = false }
  }, [id, putPlan, fetchSettings])

  const joinEach = settings ? rupees(settings.tokenPaise + Math.round((settings.tokenPaise * settings.gstPercentage) / 100)) : null

  return (
    <div className="min-h-screen flex flex-col px-6 py-6 bg-cirkle-black">
      <button
        type="button"
        onClick={() => navigate('/plans', { replace: true })}
        className="w-9 h-9 flex items-center justify-center rounded-full text-white transition-all duration-200 hover:bg-white/10 -ml-1.5"
        aria-label="Back to My Plans"
      >
        <ArrowLeft size={22} strokeWidth={2} />
      </button>

      <div className="flex-1 flex flex-col items-center max-w-[420px] w-full mx-auto pt-6">
        <span className="w-16 h-16 rounded-full bg-cirkle-yellow/15 flex items-center justify-center">
          <CheckCircle2 size={40} className="text-cirkle-yellow" strokeWidth={2} />
        </span>
        <h1 className="mt-6 font-display text-section-lg text-white uppercase text-center">Your plan is live</h1>

        {loadError && <p className="mt-6 font-body text-[14px] text-red-400">{loadError}</p>}

        {plan && (
          <>
            <p className="mt-6 self-start font-body text-label font-bold uppercase tracking-[.12em] text-cirkle-text-muted">How others see it</p>
            <div className="mt-2.5 w-full">
              <PlanCard plan={plan} footer={null} className="hover:translate-y-0" />
            </div>

            <div className="mt-6 w-full card-dark hover:translate-y-0 px-4 py-3.5 flex flex-col gap-2.5">
              {plan.posting && <Fact label="Paid to post" value={rupees(plan.posting.totalPaise)} />}
              <Fact label="Going" value={partyText(plan.partySize)} />
              <Fact label="Who can join" value={`${ACCESS_LABELS[plan.accessType]}${joinEach ? ` · ${joinEach} each` : ''}`} />
              <Fact label="Editable until" value="the first person joins" />
            </div>
          </>
        )}

        <div className="mt-8 flex flex-col gap-3 w-full">
          <button type="button" onClick={() => navigate(`/plans/${id}`, { replace: true })} className="btn-primary w-full px-8 py-3.5">
            View my plan
          </button>
          <button type="button" onClick={() => navigate('/plans', { replace: true })} className="btn-secondary w-full px-8 py-3.5">
            Go to My Plans
          </button>
        </div>
      </div>
    </div>
  )
}

export default PostPlanSuccess
