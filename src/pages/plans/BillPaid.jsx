import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle2 } from 'lucide-react'
import { rupees } from '../../lib/plans.js'

/**
 * Bill paid (PLANS.md §7.5 step 3): what was paid, what the discount saved,
 * and what is left of the bill. State arrives from the Pay bill page; a
 * refresh here just offers the way back.
 */
function Fact({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-4 font-body text-[14px]">
      <span className="text-cirkle-text-muted">{label}</span>
      <span className="font-semibold text-white text-right">{value}</span>
    </div>
  )
}

export function BillPaid() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { state } = useLocation()
  const payment = state?.payment
  const bill = state?.bill

  return (
    <div className="min-h-screen flex flex-col px-6 py-6 bg-cirkle-black">
      <button type="button" onClick={() => navigate(`/plans/${id}`, { replace: true })}
        className="w-9 h-9 flex items-center justify-center rounded-full text-white transition-all duration-200 hover:bg-white/10 -ml-1.5" aria-label="Back to the plan">
        <ArrowLeft size={22} strokeWidth={2} />
      </button>
      <div className="flex-1 flex flex-col items-center max-w-[420px] w-full mx-auto pt-6">
        <span className="w-16 h-16 rounded-full bg-cirkle-yellow/15 flex items-center justify-center">
          <CheckCircle2 size={40} className="text-cirkle-yellow" strokeWidth={2} />
        </span>
        <h1 className="mt-6 font-display text-section-lg text-white uppercase text-center">Bill paid</h1>
        {payment ? (
          <>
            <p className="mt-2 font-body text-[32px] font-bold text-white">{rupees(payment.chargedPaise)}</p>
            <p className="font-body text-[14px] text-cirkle-text-muted text-center">
              {state?.planName ? `${state.planName} · ` : ''}{state?.venueName ?? 'the venue'}
            </p>
            <div className="mt-6 w-full card-dark hover:translate-y-0 px-4 py-3.5 flex flex-col gap-2.5">
              <Fact label="Your part of the bill" value={rupees(payment.grossPaise)} />
              {payment.discountPaise > 0 && <Fact label={`Saved with the ${payment.discountPct}% group discount`} value={rupees(payment.discountPaise)} />}
              {bill && bill.billPaise !== null && (
                <Fact label="Left on the bill" value={bill.remainingPaise === 0 ? 'Nothing — all paid' : rupees(bill.remainingPaise)} />
              )}
              {bill && <Fact label="Paid by the group" value={rupees(bill.paidPaise)} />}
            </div>
            <p className="mt-4 font-body text-[13px] leading-[1.5] text-cirkle-text-muted text-center">
              The venue sees this on its dashboard and marks the bill settled once everything is paid.
            </p>
          </>
        ) : (
          <p className="mt-4 font-body text-[14px] text-cirkle-text-muted text-center">Your payment went through. The plan page has the details.</p>
        )}
        <div className="mt-8 flex flex-col gap-3 w-full">
          {bill && !bill.settled && bill.remainingPaise !== 0 && (
            <button type="button" onClick={() => navigate(`/plans/${id}/bill`, { replace: true })} className="btn-secondary w-full px-8 py-3.5">Pay more</button>
          )}
          <button type="button" onClick={() => navigate(`/plans/${id}`, { replace: true })} className="btn-primary w-full px-8 py-3.5">View the plan</button>
        </div>
      </div>
    </div>
  )
}

export default BillPaid
