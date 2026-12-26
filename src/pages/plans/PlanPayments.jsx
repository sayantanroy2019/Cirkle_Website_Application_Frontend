import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { CheckCircle2, RefreshCw, ShieldCheck } from 'lucide-react'
import QRCode from 'qrcode'
import { ApiError } from '../../lib/api.js'
import { getPlan, getPlanBill, rupees, formatPlanWhen, formatPlanTime, formatClock, billProofPayload } from '../../lib/plans.js'
import { usePlansStore } from '../../store/plansStore.js'
import { useBackOr } from '../../lib/navigation.js'
import PlanScreen from '../../components/plans/PlanScreen.jsx'

/**
 * Payments (PLANS.md §7.5, founder's call 19 Dec 2026): where the group's bill
 * stands right now and who has paid what, for everyone on the plan. Reached
 * two ways — the Payments button on the plan page, and straight after a
 * payment goes through (then the confirmation sits on top). It refreshes
 * itself while open, so people at one table see the total move, and it
 * carries a proof QR the venue scans to see the same figures from Cirkle's
 * records rather than from a screen.
 */
const REFRESH_MS = 10_000

function Row({ label, value, strong, muted }) {
  return (
    <div className={`flex items-center justify-between gap-4 py-1.5 font-body ${strong ? 'text-[16px] font-bold text-white' : 'text-[14px]'}`}>
      <span className={strong ? '' : muted ? 'text-cirkle-text-muted' : 'text-cirkle-text-light'}>{label}</span>
      <span className={strong ? 'text-[18px]' : muted ? 'text-cirkle-text-muted' : 'text-white'}>{value}</span>
    </div>
  )
}

const paidTime = (p) => p.paidAt ?? p.createdAt

export function PlanPayments() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { state } = useLocation()
  const justPaid = state?.payment ?? null
  const goBack = useBackOr(`/plans/${id}`)
  const cached = usePlansStore((s) => s.plansById[id])
  const putPlan = usePlansStore((s) => s.putPlan)

  const [plan, setPlan] = useState(cached ?? null)
  const [bill, setBill] = useState(state?.bill ?? null)
  const [updatedAt, setUpdatedAt] = useState(state?.bill ? new Date() : null)
  const [loadError, setLoadError] = useState('')
  const [forbidden, setForbidden] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [qrDataUrl, setQrDataUrl] = useState('')

  const applyBill = (fresh) => { setBill(fresh); setUpdatedAt(new Date()); setLoadError('') }
  const applyError = (err, quiet) => {
    if (err instanceof ApiError && err.status === 403) setForbidden(true)
    else if (!quiet) setLoadError(err instanceof ApiError ? err.message : 'Could not load the payments.')
  }
  // Refresh and the live tick; the first load is in the effect below, in promise callbacks.
  const load = useCallback(({ quiet = false } = {}) =>
    getPlanBill(id).then(({ bill: fresh }) => applyBill(fresh)).catch((err) => applyError(err, quiet)),
  [id])

  useEffect(() => {
    let active = true
    getPlan(id)
      .then(({ plan: fresh }) => { if (active) { setPlan(fresh); putPlan(fresh) } })
      .catch(() => { /* the bill call reports errors; the name is a nicety */ })
    getPlanBill(id)
      .then(({ bill: fresh }) => { if (active) applyBill(fresh) })
      .catch((err) => { if (active) applyError(err, false) })
    return () => { active = false }
  }, [id, putPlan])

  // Live while open: a tick every REFRESH_MS, and one the moment the tab comes back.
  const settled = !!bill?.settled
  useEffect(() => {
    if (settled) return undefined
    const tick = () => { if (document.visibilityState === 'visible') load({ quiet: true }) }
    const timer = setInterval(tick, REFRESH_MS)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick) }
  }, [load, settled])

  useEffect(() => {
    let active = true
    QRCode.toDataURL(billProofPayload(id), { width: 200, margin: 1, color: { dark: '#060606', light: '#FFFFFF' } })
      .then((url) => { if (active) setQrDataUrl(url) })
      .catch(() => { /* the text beside it still says what to do */ })
    return () => { active = false }
  }, [id])

  const refresh = async () => {
    setRefreshing(true)
    await load()
    setRefreshing(false)
  }

  if (forbidden) {
    return (
      <PlanScreen title="Payments" onBack={goBack}>
        <div className="px-6 py-16 text-center">
          <h2 className="font-display text-section-sm text-white uppercase">Only for people going</h2>
          <p className="mt-2 font-body text-[14px] text-cirkle-text-muted">Join this plan and you can see its payments here.</p>
          <button type="button" onClick={() => navigate(`/plans/${id}`, { replace: true })} className="btn-secondary px-6 py-3 mt-6">View the plan</button>
        </div>
      </PlanScreen>
    )
  }

  const venueName = plan?.venue?.name ?? 'the venue'
  const hasBill = !!bill && bill.billPaise !== null && bill.billPaise !== undefined
  const fullyPaid = hasBill && !settled && bill.remainingPaise === 0
  const payments = [...(bill?.payments ?? [])].sort((a, b) => new Date(paidTime(b)) - new Date(paidTime(a)))
  const showProof = hasBill || payments.length > 0
  const mine = payments.filter((p) => p.isViewer).reduce(
    (acc, p) => ({ count: acc.count + 1, paise: acc.paise + p.chargedPaise, gross: acc.gross + p.grossPaise, discount: acc.discount + p.discountPaise }),
    { count: 0, paise: 0, gross: 0, discount: 0 },
  )

  const cta = settled || fullyPaid ? (
    <button type="button" onClick={() => navigate(`/plans/${id}`, { replace: true })} className="btn-secondary w-full px-8 py-3.5">
      Back to the plan
    </button>
  ) : (
    <button type="button" onClick={() => navigate(`/plans/${id}/bill`)} className="btn-primary w-full px-8 py-3.5">
      Pay bill
    </button>
  )

  return (
    <PlanScreen title="Payments" onBack={goBack} cta={cta}>
      <div className="px-6 pt-4 pb-6">
        {plan && (
          <p className="font-body text-[14px] text-cirkle-text-light">
            <span className="font-semibold text-white">{plan.name}</span> at {plan.venue.name}
            <span className="text-cirkle-text-muted"> · {formatPlanWhen(plan.startsAt)}</span>
          </p>
        )}
        {loadError && <p className="mt-3 font-body text-[14px] text-red-400">{loadError}</p>}

        {!bill ? (
          <div className="mt-4 h-[140px] rounded-card bg-cirkle-input animate-pulse" />
        ) : (
          <>
            {/* 1. The whole table (founder's call, 19 Dec 2026): what the plan members have paid, then where the bill stands. */}
            <div className="mt-4 card-dark hover:translate-y-0 p-4">
              {settled ? (
                <div className="flex items-center gap-3 pb-3 mb-3 border-b border-cirkle-border">
                  <CheckCircle2 size={28} className="text-cirkle-yellow shrink-0" strokeWidth={2} />
                  <div>
                    <p className="font-body text-[16px] font-bold text-white">Bill settled</p>
                    <p className="font-body text-[13px] text-cirkle-text-muted">Confirmed by {venueName}{bill.billSettledAt ? ` · ${formatPlanTime(bill.billSettledAt)}` : ''}</p>
                  </div>
                </div>
              ) : fullyPaid ? (
                <div className="flex items-center gap-3 pb-3 mb-3 border-b border-cirkle-border">
                  <ShieldCheck size={28} className="text-cirkle-yellow shrink-0" strokeWidth={2} />
                  <div>
                    <p className="font-body text-[16px] font-bold text-white">Fully paid</p>
                    <p className="font-body text-[13px] text-cirkle-text-muted">Waiting for {venueName} to mark the bill settled.</p>
                  </div>
                </div>
              ) : null}

              <p className="font-body text-[11px] font-bold uppercase tracking-[.12em] text-cirkle-text-muted">Paid by the plan members</p>
              <p className="mt-1 font-body text-[32px] font-bold text-white leading-none">{rupees(bill.paidPaise)}</p>
              <p className="mt-1.5 font-body text-[13px] text-cirkle-text-muted">
                {payments.length === 0 ? 'No payments yet.' : `${payments.length} ${payments.length === 1 ? 'payment' : 'payments'}`}
                {bill.discountPaise > 0 ? ` · covers ${rupees(bill.grossPaidPaise)} of the bill after ${rupees(bill.discountPaise)} group discount` : ''}
              </p>

              <div className="mt-3 pt-2.5 border-t border-cirkle-border">
                {hasBill ? (
                  <>
                    <Row label={`Bill at ${venueName}`} value={rupees(bill.billPaise)} />
                    {bill.discountPaise > 0 && <Row label="Group discount taken" value={`− ${rupees(bill.discountPaise)}`} muted />}
                    {!settled && <Row label="Left to pay" value={bill.remainingPaise === 0 ? 'Nothing' : rupees(bill.remainingPaise)} strong />}
                  </>
                ) : (
                  <p className="font-body text-[13px] leading-[1.5] text-cirkle-text-muted">
                    {venueName} hasn’t entered the bill yet. Once it does, this page shows what is left.
                  </p>
                )}
              </div>

              <div className="mt-3 flex items-center justify-between gap-3">
                <p className="font-body text-[12px] text-cirkle-text-muted">
                  {updatedAt ? `Updated ${formatClock(updatedAt)}` : 'Updating…'}{settled ? '' : ' · refreshes on its own'}
                </p>
                <button type="button" onClick={refresh} disabled={refreshing}
                  className="inline-flex items-center gap-1.5 font-body text-[12px] font-semibold text-cirkle-yellow disabled:opacity-50" aria-label="Refresh">
                  <RefreshCw size={14} strokeWidth={2} className={refreshing ? 'animate-spin' : ''} />
                  Refresh
                </button>
              </div>
            </div>

            {/* 2. The viewer's own part; straight after paying, the confirmation sits on it (§7.5 step 3). */}
            <div className={`mt-3 card-dark hover:translate-y-0 p-4 ${justPaid ? 'border border-cirkle-yellow/40' : ''}`}>
              {justPaid && (
                <div className="flex items-center gap-2 pb-2.5 mb-2.5 border-b border-cirkle-border">
                  <CheckCircle2 size={20} className="text-cirkle-yellow shrink-0" strokeWidth={2} />
                  <p className="font-body text-[14px] font-bold text-white">Your payment of {rupees(justPaid.chargedPaise)} went through{justPaid.cashbackPaise > 0 ? ` · ${rupees(justPaid.cashbackPaise)} from your cashback` : ''}</p>
                </div>
              )}
              <p className="font-body text-[11px] font-bold uppercase tracking-[.12em] text-cirkle-text-muted">What you have paid</p>
              <p className="mt-1 font-body text-[26px] font-bold text-white leading-none">{rupees(mine.paise)}</p>
              <p className="mt-1.5 font-body text-[13px] text-cirkle-text-muted">
                {mine.count === 0
                  ? 'You haven’t paid anything yet.'
                  : `${mine.count} ${mine.count === 1 ? 'payment' : 'payments'}${mine.discount > 0 ? ` · covers ${rupees(mine.gross)} of the bill, ${rupees(mine.discount)} saved with the group discount` : ''}`}
              </p>
            </div>
          </>
        )}

        {/* Who has paid (decision 38: any member, any amount) — newest first, so the latest payer is on top. */}
        {bill && (
          <div className="mt-5">
            <h2 className="font-body text-[14px] font-bold text-white">
              Who has paid{payments.length > 0 ? <span className="text-cirkle-text-muted font-normal"> · {payments.length}</span> : null}
            </h2>
            {payments.length === 0 ? (
              <p className="mt-2 font-body text-[14px] text-cirkle-text-muted">No payments yet.</p>
            ) : (
              <ul className="mt-2 card-dark hover:translate-y-0 divide-y divide-cirkle-border">
                {payments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-4 px-4 py-3 font-body">
                    <div className="min-w-0">
                      <p className="text-[14px] text-white truncate">{p.firstName ?? 'A member'}{p.isViewer ? ' (you)' : ''}</p>
                      <p className="text-[12px] text-cirkle-text-muted">
                        {formatPlanTime(paidTime(p))}{p.discountPaise > 0 ? ` · covers ${rupees(p.grossPaise)} · ${p.discountPct}% off` : ''}{p.cashbackPaise > 0 ? ` · ${rupees(p.cashbackPaise)} cashback` : ''}
                      </p>
                    </div>
                    <span className="text-[15px] font-semibold text-white whitespace-nowrap">{rupees(p.chargedPaise)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Proof for the venue: the QR opens this bill in the venue's Cirkle app, which reads the figures from Cirkle. */}
        {showProof && (
          <div className="mt-5 card-dark hover:translate-y-0 p-4">
            <div className="flex items-center gap-2">
              <ShieldCheck size={18} className="text-cirkle-yellow shrink-0" strokeWidth={2} />
              <h2 className="font-body text-[14px] font-bold text-white">Show this to the venue</h2>
            </div>
            <div className="mt-3 flex items-center gap-4">
              <div className="w-[120px] h-[120px] shrink-0 rounded-lg bg-white flex items-center justify-center overflow-hidden">
                {qrDataUrl ? <img src={qrDataUrl} alt="Proof QR for the venue" width={120} height={120} /> : <span className="font-body text-[11px] text-black/60">QR</span>}
              </div>
              <p className="font-body text-[13px] leading-[1.5] text-cirkle-text-muted">
                {venueName} scans this with its Cirkle app and sees this bill’s status straight from Cirkle’s records — not from your screen.
                {settled ? ' It shows the bill as settled.' : fullyPaid ? ' It shows the bill as fully paid.' : ''}
              </p>
            </div>
          </div>
        )}
      </div>
    </PlanScreen>
  )
}

export default PlanPayments
