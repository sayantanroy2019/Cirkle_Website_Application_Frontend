import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Loader2, Lock, Unlock, Check, CheckCircle2 } from 'lucide-react'
import { ApiError } from '../../lib/api.js'
import { getPlan, getPlanBill, payBill, verifyBillPayment, pollBillUntilPaid, rupees, rupeeInputToPaise, paiseToRupeeInput } from '../../lib/plans.js'
import { openRazorpayCheckout } from '../../lib/payment.js'
import { usePlansStore } from '../../store/plansStore.js'
import { useProfileStore } from '../../store/profileStore.js'
import { useBackOr } from '../../lib/navigation.js'
import { cashbackFor, cashbackPart } from '../../lib/cashback.js'
import { getCashbackQuote } from '../../lib/walletSystems.js'
import UseCashback from '../../components/wallet/UseCashback.jsx'
import { useWalletSystemStore } from '../../store/walletSystemStore.js'
import PlanScreen from '../../components/plans/PlanScreen.jsx'

/**
 * Pay bill (PLANS.md §7.5; decisions 38, 39, 41, 44): the bill the venue
 * entered, what the group has paid, what is left; the amount this person
 * is paying (defaults to what is left); the group discount, locked until
 * every pass is scanned at the venue, applied with one tap once unlocked;
 * Razorpay; then the "Bill paid" page.
 */
function Row({ label, value, muted, strong }) {
  return (
    <div className={`flex items-center justify-between gap-4 py-1.5 font-body ${strong ? 'text-[16px] font-bold text-white' : 'text-[14px]'}`}>
      <span className={strong ? '' : muted ? 'text-cirkle-text-muted' : 'text-cirkle-text-light'}>{label}</span>
      <span className={strong ? 'text-[18px]' : muted ? 'text-cirkle-text-muted' : 'text-white'}>{value}</span>
    </div>
  )
}

export function PayBill() {
  const { id } = useParams()
  const navigate = useNavigate()
  const goBack = useBackOr(`/plans/${id}`)
  const cached = usePlansStore((s) => s.plansById[id])
  const putPlan = usePlansStore((s) => s.putPlan)
  const profile = useProfileStore((s) => s.profile)
  const fetchProfile = useProfileStore((s) => s.fetchProfile)

  const [plan, setPlan] = useState(cached ?? null)
  const [bill, setBill] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [forbidden, setForbidden] = useState(false)
  const [typed, setTyped] = useState(null)          // rupees as typed; null until the user touches the field
  const [applyDiscount, setApplyDiscount] = useState(false)
  // Paying with Cirkle cashback (WALLETSHOPS.md §4A.3): the server's quote
  // for what is being paid, and the user's choice. The payment carries the
  // final split; these only preview it.
  const [quote, setQuote] = useState(null)
  const [useCashback, setUseCashback] = useState(false)
  // idle | creating | awaiting | verifying | polling | pending
  const [phase, setPhase] = useState('idle')
  const [payError, setPayError] = useState('')
  const [cancelled, setCancelled] = useState(false)

  useEffect(() => { fetchProfile() }, [fetchProfile])

  useEffect(() => {
    let active = true
    getPlan(id)
      .then(({ plan: fresh }) => { if (active) { setPlan(fresh); putPlan(fresh) } })
      .catch(() => { /* the bill call below reports the error */ })
    getPlanBill(id)
      .then(({ bill: fresh }) => { if (active) setBill(fresh) })
      .catch((err) => {
        if (!active) return
        if (err instanceof ApiError && err.status === 403) setForbidden(true)
        else setLoadError(err instanceof ApiError ? err.message : 'Could not load the bill.')
      })
    return () => { active = false }
  }, [id, putPlan])

  // The amount field starts at what is left of the bill (§7.5), until the user types.
  const remaining = bill?.remainingPaise ?? null
  const amount = typed ?? (remaining !== null && remaining > 0 ? paiseToRupeeInput(remaining) : '')
  const amountPaise = rupeeInputToPaise(amount)
  const unlocked = !!bill?.discountUnlocked
  const pct = applyDiscount && unlocked ? bill.discountPct : 0
  const discountPaise = amountPaise ? Math.round((amountPaise * pct) / 100) : 0
  const toPay = amountPaise ? amountPaise - discountPaise : 0
  // The poster spends under the host switch, everyone else under the
  // joiner's (decision 14). The quote is for the amount after the discount,
  // which is what the bill is charged.
  const avenue = plan ? (plan.isPoster ? 'planHost' : 'planJoiner') : null
  const quotable = !!avenue && toPay >= 100 && !bill?.settled
  // The last quote stands while a new amount is being typed; the part it
  // yields is clamped to what is being paid, so the figures never overshoot.
  const cashbackQuote = quotable ? quote : null
  const cashbackPaise = cashbackPart(cashbackQuote, useCashback, toPay)
  const moneyPaise = toPay - cashbackPaise
  // What this payment earns back (WALLETSHOPS.md decisions 13 and 16): the
  // venue's rule on what Razorpay will collect, never on the cashback part.
  // The plan carries the rule only while the wallet switch is at Wallet
  // Cashback, so 0 means nothing to say.
  const earnPaise = cashbackFor(plan?.venue?.cashback, moneyPaise)
  const amountError = amount !== '' && (amountPaise === null || amountPaise < 100) ? 'Enter at least ₹1.' : ''
  const isBusy = phase !== 'idle' && phase !== 'pending'
  const settled = !!bill?.settled

  // Ask the server about cashback for this amount, a moment after the user
  // stops typing. A failed quote means no cashback control, never a blocked
  // payment.
  useEffect(() => {
    if (!quotable) return undefined
    let active = true
    const t = setTimeout(() => {
      Promise.resolve()
        .then(() => getCashbackQuote(avenue, toPay))
        .then((res) => { if (active) setQuote(res?.quote ?? null) })
        .catch(() => { if (active) setQuote(null) })
    }, 300)
    return () => { active = false; clearTimeout(t) }
  }, [quotable, avenue, toPay])

  const paid = (payment, freshBill) => {
    setBill(freshBill)
    // Cashback may have landed: the Wallet tab refetches on its next open.
    useWalletSystemStore.getState().invalidate()
    navigate(`/plans/${id}/payments`, { replace: true, state: { payment, bill: freshBill } })
  }

  const pay = async () => {
    if (isBusy || !bill || !amountPaise || amountError) return
    setPayError('')
    setCancelled(false)
    setPhase('creating')
    let created
    try {
      created = await payBill(id, { amountPaise, applyDiscount: applyDiscount && unlocked, useCashback: cashbackPaise > 0 })
    } catch (err) {
      setPhase('idle')
      if (err instanceof ApiError && (err.code === 'discount_locked' || err.code === 'settled')) {
        try { const { bill: fresh } = await getPlanBill(id); setBill(fresh) } catch { /* keep what we have */ }
        if (err.code === 'discount_locked') setApplyDiscount(false)
      }
      if (err instanceof ApiError && err.code === 'cashback_unavailable') {
        // The quote went stale — a switch flipped, the minimum changed, the
        // cashback was spent elsewhere. Turn it off and ask again.
        setUseCashback(false)
        getCashbackQuote(avenue, toPay).then((res) => setQuote(res?.quote ?? null)).catch(() => setQuote(null))
      }
      setPayError(err instanceof ApiError ? err.message : 'Could not start payment. Please try again.')
      return
    }
    const { order, payment } = created
    // Cashback covered the whole share (the cap is off): the server recorded
    // the payment on the spot and there is nothing for Razorpay to collect.
    if (created.paid || !order) { paid(payment, created.bill); return }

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
      const v = await verifyBillPayment(id, handlerRes)
      paid(v.payment, v.bill)
      return
    } catch {
      setPhase('polling')
      const fresh = await pollBillUntilPaid(id, payment.id)
      if (fresh) paid({ ...payment, status: 'paid' }, fresh)
      else setPhase('pending')
    }
  }

  if (forbidden) {
    return (
      <PlanScreen title="Pay bill" onBack={goBack}>
        <div className="px-6 py-16 text-center">
          <h2 className="font-display text-section-sm text-white uppercase">Only for people going</h2>
          <p className="mt-2 font-body text-[14px] text-cirkle-text-muted">Join this plan and you can pay the bill from here.</p>
          <button type="button" onClick={() => navigate(`/plans/${id}`, { replace: true })} className="btn-secondary px-6 py-3 mt-6">View the plan</button>
        </div>
      </PlanScreen>
    )
  }

  const cta = settled ? (
    <button type="button" onClick={() => navigate(`/plans/${id}`, { replace: true })} className="btn-secondary w-full px-8 py-3.5">
      Back to the plan
    </button>
  ) : phase === 'pending' ? (
    <button type="button" onClick={() => navigate(`/plans/${id}`, { replace: true })} className="btn-primary w-full px-8 py-3.5">
      Back to the plan
    </button>
  ) : (
    <button type="button" onClick={pay} disabled={isBusy || !bill || !amountPaise || !!amountError}
      className="btn-primary w-full px-8 py-3.5 disabled:opacity-40 disabled:pointer-events-none">
      {isBusy ? (
        <span className="inline-flex items-center gap-2">
          <Loader2 size={18} className="animate-spin" strokeWidth={2} />
          {phase === 'verifying' || phase === 'polling' ? 'Confirming your payment…' : 'Starting…'}
        </span>
      ) : cashbackPaise > 0 && moneyPaise === 0 ? 'Pay with cashback' : `Pay ${toPay > 0 ? rupees(moneyPaise) : ''}`}
    </button>
  )

  return (
    <PlanScreen title="Pay bill" onBack={goBack} cta={cta}>
      <div className="px-6 pt-4 pb-6">
        {loadError && <p className="font-body text-[14px] text-red-400">{loadError}</p>}
        {plan && (
          <p className="font-body text-[14px] text-cirkle-text-light">
            <span className="font-semibold text-white">{plan.name}</span> at {plan.venue.name}
          </p>
        )}

        {!bill ? (
          <div className="mt-4 h-[120px] rounded-card bg-cirkle-input animate-pulse" />
        ) : (
          <>
            {/* The bill, as the venue entered it (decision 41) */}
            <div className="mt-4 card-dark hover:translate-y-0 p-4">
              {settled ? (
                <div className="flex items-center gap-3">
                  <CheckCircle2 size={28} className="text-cirkle-yellow shrink-0" strokeWidth={2} />
                  <div>
                    <p className="font-body text-[16px] font-bold text-white">Bill settled</p>
                    <p className="font-body text-[13px] text-cirkle-text-muted">{rupees(bill.billPaise)} bill · {rupees(bill.paidPaise)} paid{bill.discountPaise > 0 ? ` · ${rupees(bill.discountPaise)} saved` : ''}</p>
                  </div>
                </div>
              ) : bill.billPaise !== null ? (
                <>
                  <p className="font-body text-[11px] font-bold uppercase tracking-[.12em] text-cirkle-text-muted">The bill</p>
                  <Row label="Bill at the venue" value={rupees(bill.billPaise)} />
                  <Row label={`Paid so far${bill.discountPaise > 0 ? ` (after ${rupees(bill.discountPaise)} off)` : ''}`} value={rupees(bill.grossPaidPaise)} muted />
                  <div className="mt-1.5 pt-2.5 border-t border-cirkle-border">
                    <Row label="Left to pay" value={rupees(bill.remainingPaise)} strong />
                  </div>
                </>
              ) : (
                <>
                  <p className="font-body text-[15px] font-semibold text-white">The venue hasn’t entered the bill yet</p>
                  <p className="mt-1 font-body text-[13px] leading-[1.5] text-cirkle-text-muted">
                    Type what you’re paying. Once {plan?.venue?.name ?? 'the venue'} enters the bill, this page shows what’s left.
                    {bill.grossPaidPaise > 0 ? ` The group has paid ${rupees(bill.grossPaidPaise)} so far.` : ''}
                  </p>
                </>
              )}
            </div>

            {!settled && (
              <>
                {/* The amount (decision 39: any member, any amount) */}
                <section className="mt-5">
                  <label htmlFor="bill-amount" className="font-body text-label font-bold uppercase tracking-[.12em] text-cirkle-text-muted">How much are you paying?</label>
                  <div className={`mt-2.5 flex items-center gap-2 bg-cirkle-input border rounded-[10px] px-3.5 focus-within:border-cirkle-yellow transition-colors ${amountError ? 'border-red-400' : 'border-cirkle-border-card'}`}>
                    <span className="font-body text-[18px] text-cirkle-text-muted">₹</span>
                    <input id="bill-amount" type="text" inputMode="decimal" value={amount} disabled={isBusy}
                      onChange={(e) => setTyped(e.target.value.replace(/[^\d.]/g, ''))}
                      className="flex-1 min-w-0 bg-transparent py-3 font-body text-[20px] font-semibold text-white outline-none placeholder:text-cirkle-text-placeholder" placeholder="0" />
                  </div>
                  {amountError && <p className="mt-1.5 font-body text-[12.5px] text-red-400">{amountError}</p>}
                  {bill.billPaise !== null && amountPaise > bill.remainingPaise && (
                    <p className="mt-1.5 font-body text-[12.5px] text-cirkle-text-muted">That’s more than what’s left ({rupees(bill.remainingPaise)}).</p>
                  )}
                </section>

                {/* The group discount (decision 44) */}
                <section className="mt-5 card-dark hover:translate-y-0 p-4">
                  <div className="flex items-start gap-3">
                    {unlocked ? <Unlock size={20} className="text-cirkle-yellow shrink-0 mt-0.5" strokeWidth={2} /> : <Lock size={20} className="text-cirkle-text-muted shrink-0 mt-0.5" strokeWidth={2} />}
                    <div className="flex-1 min-w-0">
                      <p className="font-body text-[15px] font-semibold text-white">
                        {bill.discountPct > 0 ? `${bill.discountPct}% group discount` : 'No group discount'}
                        {bill.discountPct > 0 && <span className="font-medium text-cirkle-text-muted"> · {unlocked ? 'unlocked' : 'locked'}</span>}
                      </p>
                      <p className="mt-0.5 font-body text-[12.5px] leading-[1.5] text-cirkle-text-muted">
                        {bill.discountPct === 0
                          ? `${plan?.venue?.name ?? 'This venue'} gives no discount for a group this size.`
                          : unlocked ? 'Every pass has been scanned at the venue. Apply it to what you’re paying.'
                            : `${bill.partiesScanned} of ${bill.partiesTotal} passes scanned at the venue. It unlocks when every pass is scanned.`}
                      </p>
                    </div>
                  </div>
                  {bill.discountPct > 0 && (
                    <>
                      <ul className="mt-3 flex flex-col gap-1.5">
                        {bill.passes.map((p) => (
                          <li key={p.passId} className="flex items-center justify-between font-body text-[13px]">
                            <span className="text-cirkle-text-light">{p.firstName ?? 'A member'}{p.isViewer ? ' (you)' : ''}{p.people > 1 ? ` · party of ${p.people}` : ''}</span>
                            <span className={p.scanned ? 'text-cirkle-yellow inline-flex items-center gap-1' : 'text-cirkle-text-muted'}>
                              {p.scanned && <Check size={14} strokeWidth={2.5} />}{p.scanned ? 'Scanned' : 'Not yet'}
                            </span>
                          </li>
                        ))}
                      </ul>
                      <button type="button" disabled={!unlocked || isBusy} onClick={() => setApplyDiscount((v) => !v)}
                        aria-pressed={applyDiscount && unlocked}
                        className={`${applyDiscount && unlocked ? 'btn-primary' : 'btn-secondary'} w-full mt-3 py-2.5 disabled:opacity-40 disabled:pointer-events-none`}>
                        {applyDiscount && unlocked ? 'Discount applied' : 'Apply discount'}
                      </button>
                    </>
                  )}
                </section>

                {/* What you pay */}
                <div className="mt-4 card-dark hover:translate-y-0 p-4">
                  <p className="font-body text-[11px] font-bold uppercase tracking-[.12em] text-cirkle-text-muted">What you pay</p>
                  <div className="mt-2">
                    <Row label="Your part of the bill" value={amountPaise ? rupees(amountPaise) : '—'} />
                    {pct > 0 && <Row label={`Group discount (${pct}%)`} value={`− ${rupees(discountPaise)}`} muted />}
                    <div className="mt-1.5 pt-3 border-t border-cirkle-border">
                      <Row label="Total" value={toPay > 0 ? rupees(toPay) : '—'} strong />
                    </div>
                    {cashbackPaise > 0 && (
                      <div className="mt-1">
                        <Row label="Cirkle cashback" value={`− ${rupees(cashbackPaise)}`} muted />
                        <Row label="You pay now" value={moneyPaise > 0 ? rupees(moneyPaise) : 'Nothing'} strong />
                      </div>
                    )}
                    {earnPaise > 0 && (
                      <p className="mt-2 font-body text-[12.5px] text-cirkle-yellow">You earn {rupees(earnPaise)} back as Cirkle cashback on this payment.</p>
                    )}
                  </div>
                </div>

                {/* Use cashback (WALLETSHOPS.md §4A.3) — only where the switch is on and the user holds some. */}
                <UseCashback quote={cashbackQuote} on={useCashback} onChange={setUseCashback} disabled={isBusy} />
              </>
            )}

            {bill.payments.length > 0 && (
              <section className="mt-5">
                <h2 className="font-body text-[14px] font-bold text-white">Paid so far</h2>
                <ul className="mt-2 flex flex-col gap-1.5">
                  {bill.payments.map((p) => (
                    <li key={p.id} className="flex items-center justify-between font-body text-[13px]">
                      <span className="text-cirkle-text-light">{p.firstName ?? 'A member'}{p.isViewer ? ' (you)' : ''}{p.discountPaise > 0 ? ` · ${p.discountPct}% off` : ''}</span>
                      <span className="text-white">{rupees(p.chargedPaise)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {cancelled && <p className="mt-4 font-body text-[13px] text-cirkle-text-muted">Payment cancelled. You can try again.</p>}
            {payError && <p className="mt-4 font-body text-[13px] text-red-400">{payError}</p>}
            {phase === 'pending' && (
              <p className="mt-4 font-body text-[14px] text-white">We’re confirming this payment. It will show here and on the venue’s dashboard shortly.</p>
            )}
          </>
        )}
      </div>
    </PlanScreen>
  )
}

export default PayBill
