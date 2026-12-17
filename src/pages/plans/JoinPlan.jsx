import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { Loader2, Users } from 'lucide-react'
import { ApiError } from '../../lib/api.js'
import {
  getPlan, joinPlan, verifyJoinPayment, pollPlanUntilMember, quotePosting, estimatePosting,
  rupees, peopleText, partyCaption,
} from '../../lib/plans.js'
import { openRazorpayCheckout } from '../../lib/payment.js'
import { usePlansStore } from '../../store/plansStore.js'
import { useProfileStore } from '../../store/profileStore.js'
import { useBackOr } from '../../lib/navigation.js'
import PlanScreen from '../../components/plans/PlanScreen.jsx'
import PlanCard from '../../components/plans/PlanCard.jsx'
import { PartyCounter } from '../../components/plans/PlanFormParts.jsx'
import CompleteProfileDialog from '../../components/CompleteProfileDialog.jsx'

export const JOIN_GATE_MESSAGE = 'Complete your profile to join a plan. The people going see your name and photo.'

/**
 * Join a plan (PLANS.md §7.1, decisions 15, 29, 47): say how many of you
 * are coming, see what it costs (token × people + GST, priced by the
 * server), pay. One pass for the whole party. Same two-channel confirmation
 * as posting: the Checkout handler's relay first, the webhook via polling
 * as the backstop.
 */
function Row({ label, value, muted }) {
  return (
    <div className="flex items-center justify-between py-1.5 font-body text-[14px]">
      <span className={muted ? 'text-cirkle-text-muted' : 'text-cirkle-text-light'}>{label}</span>
      <span className={muted ? 'text-cirkle-text-muted' : 'text-white'}>{value}</span>
    </div>
  )
}

export function JoinPlan() {
  const { id } = useParams()
  const navigate = useNavigate()
  const goBack = useBackOr(`/plans/${id}`)
  const cached = usePlansStore((s) => s.plansById[id])
  const putPlan = usePlansStore((s) => s.putPlan)
  const settings = usePlansStore((s) => s.settings)
  const fetchSettings = usePlansStore((s) => s.fetchSettings)
  const profile = useProfileStore((s) => s.profile)
  const fetchProfile = useProfileStore((s) => s.fetchProfile)

  const [plan, setPlan] = useState(cached ?? null)
  const [loadError, setLoadError] = useState('')
  const [people, setPeople] = useState(1)
  const [quote, setQuote] = useState(null)
  // idle | creating | awaiting | verifying | polling | pending
  const [phase, setPhase] = useState('idle')
  const [payError, setPayError] = useState('')
  const [cancelled, setCancelled] = useState(false)
  const [profileGateOpen, setProfileGateOpen] = useState(false)

  useEffect(() => {
    fetchSettings()
    fetchProfile()
  }, [fetchSettings, fetchProfile])

  useEffect(() => {
    let active = true
    getPlan(id)
      .then(({ plan: fresh }) => { if (active) { setPlan(fresh); putPlan(fresh) } })
      .catch((err) => { if (active && !usePlansStore.getState().plansById[id]) setLoadError(err instanceof ApiError ? err.message : 'Could not load this plan.') })
    return () => { active = false }
  }, [id, putPlan])

  // Joining costs the same per head as posting, so the posting quote prices it.
  useEffect(() => {
    let active = true
    quotePosting(people)
      .then((d) => { if (active) setQuote(d.quote) })
      .catch(() => { /* the estimate stands until Pay, when the server prices it anyway */ })
    return () => { active = false }
  }, [people])

  // Nothing to join: a member goes to their pass, everyone else back to the plan.
  if (plan && !plan.joinable && phase === 'idle') {
    return <Navigate to={plan.isMember ? `/plans/${id}/pass` : `/plans/${id}`} replace />
  }

  const breakdown = quote ?? (settings ? estimatePosting(settings.tokenPaise, people, settings.gstPercentage) : null)
  const isBusy = phase !== 'idle' && phase !== 'pending'

  const joined = (fresh) => {
    putPlan(fresh)
    navigate(`/plans/${id}/joined`, { replace: true })
  }

  const pay = async () => {
    if (isBusy || !plan) return
    setPayError('')
    setCancelled(false)
    setPhase('creating')

    let created
    try {
      created = await joinPlan(id, { people })
    } catch (err) {
      setPhase('idle')
      if (err instanceof ApiError && err.code === 'profile_incomplete') { setProfileGateOpen(true); return }
      if (err instanceof ApiError && err.code === 'already_member') { navigate(`/plans/${id}/pass`, { replace: true }); return }
      setPayError(err instanceof ApiError ? err.message : 'Could not start payment. Please try again.')
      return
    }
    const { order } = created

    setPhase('awaiting')
    let handlerRes
    try {
      handlerRes = await openRazorpayCheckout({
        order,
        prefill: { name: profile ? `${profile.firstName ?? ''} ${profile.lastName ?? ''}`.trim() : undefined, email: profile?.email },
      })
    } catch (e) {
      setPhase('idle')
      if (e && e.dismissed) { setCancelled(true); return }
      setPayError(e?.message || 'Payment could not start.')
      return
    }

    setPhase('verifying')
    try {
      const v = await verifyJoinPayment(id, handlerRes)
      joined(v.plan)
      return
    } catch {
      // The relay failed, not the payment: wait for the webhook.
      setPhase('polling')
      const fresh = await pollPlanUntilMember(id)
      if (fresh) joined(fresh)
      else setPhase('pending')
    }
  }

  const cta = phase === 'pending' ? (
    <button type="button" onClick={() => navigate('/plans', { replace: true })} className="btn-primary w-full px-8 py-3.5">
      Go to My Plans
    </button>
  ) : (
    <button
      type="button"
      onClick={pay}
      disabled={isBusy || !breakdown || !plan}
      className="btn-primary w-full px-8 py-3.5 disabled:opacity-40 disabled:pointer-events-none"
    >
      {isBusy ? (
        <span className="inline-flex items-center gap-2">
          <Loader2 size={18} className="animate-spin" strokeWidth={2} />
          {phase === 'verifying' || phase === 'polling' ? 'Confirming your payment…' : 'Starting…'}
        </span>
      ) : (
        `Pay ${breakdown ? rupees(breakdown.totalPaise) : ''} to join`
      )}
    </button>
  )

  return (
    <PlanScreen title="Join this plan" onBack={goBack} cta={cta}>
      <div className="px-6 pt-4 pb-6">
        {loadError && <p className="font-body text-[14px] text-red-400">{loadError}</p>}
        {plan ? (
          <>
            <PlanCard plan={plan} footer={null} className="hover:translate-y-0" />
            <div className="mt-2 flex items-center gap-1.5 px-1 font-body text-[13px] text-cirkle-text-muted">
              <Users size={14} className="text-cirkle-yellow shrink-0" strokeWidth={2} />
              <span>
                {plan.headcount} going · {plan.poster?.firstName ?? 'the poster'}
                {plan.partySize > 1 ? ` and ${plan.partySize - 1} ${plan.partySize - 1 === 1 ? 'friend' : 'friends'}` : ''}
                {plan.memberCount > 0 ? `, ${plan.memberCount} joined` : ''}
              </span>
            </div>
          </>
        ) : (
          <div className="h-[230px] rounded-card bg-cirkle-input animate-pulse" />
        )}

        <section className="mt-5">
          <p className="font-body text-label font-bold uppercase tracking-[.12em] text-cirkle-text-muted">How many of you are going?</p>
          <div className="mt-2.5">
            <PartyCounter value={people} onChange={setPeople} disabled={isBusy} />
          </div>
          <p className="mt-2 font-body text-[12.5px] leading-[1.5] text-cirkle-text-muted">
            One pass for your whole party. You pay a token for each person.
          </p>
        </section>

        <div className="mt-4 card-dark hover:translate-y-0 p-4">
          <p className="font-body text-[11px] font-bold uppercase tracking-[.12em] text-cirkle-text-muted">What you pay to join</p>
          {breakdown ? (
            <div className="mt-2">
              <Row label={`Token × ${peopleText(people)}`} value={rupees(breakdown.basePricePaise)} />
              <Row label={`GST (${breakdown.gstPercentage}%)`} value={rupees(breakdown.gstPaise)} muted />
              <div className="mt-1.5 pt-3 border-t border-cirkle-border flex items-center justify-between">
                <span className="font-body text-[16px] font-bold text-white">Total</span>
                <span className="font-body text-[18px] font-bold text-white">{rupees(breakdown.totalPaise)}</span>
              </div>
              {breakdown.estimated && <p className="mt-1 font-body text-[12px] text-cirkle-text-muted">Final amount is confirmed at payment.</p>}
            </div>
          ) : (
            <div className="mt-3 h-16 rounded bg-cirkle-input animate-pulse" />
          )}
        </div>
        <p className="mt-3 font-body text-[12.5px] text-cirkle-text-muted">{partyCaption(people)}. The token is kept by Cirkle and is not refunded.</p>

        {cancelled && <p className="mt-4 font-body text-[13px] text-cirkle-text-muted">Payment cancelled. You can try again.</p>}
        {payError && <p className="mt-4 font-body text-[13px] text-red-400">{payError}</p>}
        {phase === 'pending' && (
          <p className="mt-4 font-body text-[14px] text-white">
            We’re confirming this payment. The plan will appear under Attending in My Plans shortly.
          </p>
        )}
      </div>

      {profileGateOpen && (
        <CompleteProfileDialog message={JOIN_GATE_MESSAGE} returnTo={`/plans/${id}/join`} onCancel={() => setProfileGateOpen(false)} />
      )}
    </PlanScreen>
  )
}

export default JoinPlan
