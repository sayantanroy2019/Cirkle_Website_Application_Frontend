import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Loader2, Users } from 'lucide-react'
import { ApiError } from '../../lib/api.js'
import {
  validatePlanForm, createPlan, verifyPlanPayment, pollPlanUntilLive, quotePosting,
  estimatePosting, rupees, partyCaption,
} from '../../lib/plans.js'
import { openRazorpayCheckout } from '../../lib/payment.js'
import { usePlansStore } from '../../store/plansStore.js'
import { useProfileStore } from '../../store/profileStore.js'
import PlanScreen from '../../components/plans/PlanScreen.jsx'
import PlanCard from '../../components/plans/PlanCard.jsx'
import CompleteProfileDialog from '../../components/CompleteProfileDialog.jsx'
import PilotWaitlistDialog from '../../components/plans/PilotWaitlistDialog.jsx'
import { POST_GATE_MESSAGE } from './MyPlans.jsx'

/**
 * Post a plan · step 3 of 3 (PLANS.md §4.3, decisions 13–15, 37): see the
 * plan as others will, see what posting costs, pay. The server prices it
 * (token × party + GST); the figure here is its quote, with a local estimate
 * until the quote lands. Same two-channel confirmation as tickets: the
 * Checkout handler's relay first, the webhook via polling as the backstop.
 */
function Row({ label, value, muted }) {
  return (
    <div className="flex items-center justify-between py-1.5 font-body text-[14px]">
      <span className={muted ? 'text-cirkle-text-muted' : 'text-cirkle-text-light'}>{label}</span>
      <span className={muted ? 'text-cirkle-text-muted' : 'text-white'}>{value}</span>
    </div>
  )
}

export function PostPlanPay() {
  const navigate = useNavigate()
  const draft = usePlansStore((s) => s.draft)
  const settings = usePlansStore((s) => s.settings)
  const fetchSettings = usePlansStore((s) => s.fetchSettings)
  const putPlan = usePlansStore((s) => s.putPlan)
  const profile = useProfileStore((s) => s.profile)
  const fetchProfile = useProfileStore((s) => s.fetchProfile)

  const [quote, setQuote] = useState(null)
  // idle | creating | awaiting | verifying | polling | pending
  const [phase, setPhase] = useState('idle')
  const [payError, setPayError] = useState('')
  const [cancelled, setCancelled] = useState(false)
  const [profileGateOpen, setProfileGateOpen] = useState(false)
  const [waitlist, setWaitlist] = useState(null)
  const [pendingPlanId, setPendingPlanId] = useState(null)

  useEffect(() => {
    fetchSettings()
    fetchProfile()
  }, [fetchSettings, fetchProfile])

  const party = draft.partySize
  useEffect(() => {
    if (!draft.venue) return
    let active = true
    quotePosting(party)
      .then((d) => { if (active) setQuote(d.quote) })
      .catch(() => { /* the estimate stands until Pay, when the server prices it anyway */ })
    return () => { active = false }
  }, [party, draft.venue])

  const { body } = draft.venue ? validatePlanForm(draft) : { body: null }
  if (!draft.venue || !body) return <Navigate to={draft.venue ? '/plans/new/details' : '/plans/new'} replace />

  const breakdown = quote ?? (settings ? estimatePosting(settings.tokenPaise, party, settings.gstPercentage) : null)
  const isBusy = phase !== 'idle' && phase !== 'pending'

  const preview = {
    ...body,
    venue: draft.venue,
    city: draft.venue.city,
    poster: profile ? { firstName: profile.firstName, photoUrl: profile.photos?.[0]?.url ?? null } : null,
  }

  // The draft is NOT cleared here: a store update re-renders this screen
  // synchronously, and with no venue it would redirect to step 1 before the
  // navigation below lands. The success page and My Plans clear it on mount.
  const goLive = (plan) => {
    putPlan(plan)
    navigate(`/plans/new/live/${plan.id}`, { replace: true })
  }

  const pay = async () => {
    if (isBusy) return
    setPayError('')
    setCancelled(false)
    setPhase('creating')

    let created
    try {
      created = await createPlan({ venueId: draft.venue.id, ...body })
    } catch (err) {
      setPhase('idle')
      if (err instanceof ApiError && err.code === 'profile_incomplete') { setProfileGateOpen(true); return }
      // The pilot (PLANS.md §15): not on the list. The popup, then back to My Plans.
      if (err instanceof ApiError && err.code === 'pilot_waitlist') { setWaitlist({ alreadyWaitlisted: Boolean(err.data?.alreadyWaitlisted) }); return }
      if (err instanceof ApiError && err.code === 'invalid_plan') {
        setPayError(`${err.message} Edit the details and try again.`)
        return
      }
      setPayError(err instanceof ApiError ? err.message : 'Could not start payment. Please try again.')
      return
    }
    const { plan, order } = created
    putPlan(plan)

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
      const v = await verifyPlanPayment(plan.id, handlerRes)
      goLive(v.plan)
      return
    } catch {
      // The relay failed, not the payment: wait for the webhook.
      setPhase('polling')
      const live = await pollPlanUntilLive(plan.id)
      if (live) goLive(live)
      else { setPendingPlanId(plan.id); setPhase('pending') }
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
      disabled={isBusy || !breakdown}
      className="btn-primary w-full px-8 py-3.5 disabled:opacity-40 disabled:pointer-events-none"
    >
      {isBusy ? (
        <span className="inline-flex items-center gap-2">
          <Loader2 size={18} className="animate-spin" strokeWidth={2} />
          {phase === 'verifying' || phase === 'polling' ? 'Confirming your payment…' : 'Starting…'}
        </span>
      ) : (
        `Pay ${breakdown ? rupees(breakdown.totalPaise) : ''} to post`
      )}
    </button>
  )

  return (
    <PlanScreen title="Post a plan" onBack={() => navigate('/plans/new/details')} cta={cta}>
      <div className="px-6 pt-4 pb-6">
        <p className="font-body text-label font-bold uppercase tracking-[.12em] text-cirkle-text-muted">Step 3 of 3 · Pay to post</p>

        <div className="mt-3.5">
          <PlanCard plan={preview} footer={null} className="hover:translate-y-0" />
        </div>
        <div className="mt-2 flex items-center gap-1.5 px-1 font-body text-[13px] text-cirkle-text-muted">
          <Users size={14} className="text-cirkle-yellow shrink-0" strokeWidth={2} />
          <span>{party} going · {partyCaption(party)}</span>
        </div>
        <button
          type="button"
          onClick={() => navigate('/plans/new/details')}
          disabled={isBusy}
          className="mt-2 font-body text-[13px] font-semibold text-cirkle-yellow hover:text-cirkle-yellow-hover disabled:opacity-40"
        >
          Edit details
        </button>

        <div className="mt-4 card-dark hover:translate-y-0 p-4">
          <p className="font-body text-[11px] font-bold uppercase tracking-[.12em] text-cirkle-text-muted">What you pay to post</p>
          {breakdown ? (
            <div className="mt-2">
              <Row label={`Token × ${party} ${party === 1 ? 'person' : 'people'}`} value={rupees(breakdown.basePricePaise)} />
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

        {cancelled && <p className="mt-4 font-body text-[13px] text-cirkle-text-muted">Payment cancelled. You can try again.</p>}
        {payError && <p className="mt-4 font-body text-[13px] text-red-400">{payError}</p>}
        {phase === 'pending' && (
          <p className="mt-4 font-body text-[14px] text-white">
            We’re confirming this payment. Your plan will appear in My Plans shortly.
            {pendingPlanId && ' '}
          </p>
        )}
      </div>

      {profileGateOpen && (
        <CompleteProfileDialog message={POST_GATE_MESSAGE} returnTo="/plans/new/pay" onCancel={() => setProfileGateOpen(false)} />
      )}
      {waitlist && (
        <PilotWaitlistDialog alreadyWaitlisted={waitlist.alreadyWaitlisted} onClose={() => navigate('/plans')} />
      )}
    </PlanScreen>
  )
}

export default PostPlanPay
