import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import QRCode from 'qrcode'
import { CalendarDays, MapPin, ScanLine } from 'lucide-react'
import { ApiError } from '../../lib/api.js'
import { getPlanPass, formatPlanWhen, formatPlanTime, peopleText } from '../../lib/plans.js'
import { formatEventDateTime } from '../../lib/format.js'
import { useBackOr } from '../../lib/navigation.js'
import PlanScreen from '../../components/plans/PlanScreen.jsx'

/**
 * The plan pass (PLANS.md §7.4, decisions 21, 30, 43, 47): one QR for the
 * holder's whole party, shown at the partner venue, which scans it. Lives
 * only inside My Plans — never in My Tickets. The payload is rendered
 * exactly as received, like a ticket's: re-encoding would make a QR that
 * looks right and fails at the venue.
 */
export function PlanPass() {
  const { id } = useParams()
  const navigate = useNavigate()
  const goBack = useBackOr(`/plans/${id}`)
  const [pass, setPass] = useState(null)
  const [noPass, setNoPass] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [qrDataUrl, setQrDataUrl] = useState('')

  useEffect(() => {
    let active = true
    getPlanPass(id)
      .then(({ pass: fresh }) => { if (active) setPass(fresh) })
      .catch((err) => {
        if (!active) return
        if (err instanceof ApiError && err.status === 404) setNoPass(true)
        else setLoadError(err instanceof ApiError ? err.message : 'Could not load your pass.')
      })
    return () => { active = false }
  }, [id])

  // Drawn from the payload exactly as received (see the note above). A pass
  // is loaded once and never changes, so there is nothing to clear.
  const qrPayload = pass?.qrPayload
  useEffect(() => {
    if (!qrPayload) return undefined
    let active = true
    QRCode.toDataURL(qrPayload, { width: 240, margin: 1, color: { dark: '#060606', light: '#FFFFFF' } })
      .then((url) => { if (active) setQrDataUrl(url) })
      .catch(() => { /* the text below the frame stands in */ })
    return () => { active = false }
  }, [qrPayload])

  if (noPass) {
    return (
      <PlanScreen title="Your pass" onBack={goBack}>
        <div className="px-6 py-16 text-center">
          <h2 className="font-display text-section-sm text-white uppercase">No pass yet</h2>
          <p className="mt-2 font-body text-[14px] text-cirkle-text-muted">You’re not going to this plan. Join it and your pass appears here.</p>
          <button type="button" onClick={() => navigate(`/plans/${id}`, { replace: true })} className="btn-secondary px-6 py-3 mt-6">View the plan</button>
        </div>
      </PlanScreen>
    )
  }

  if (!pass) {
    return (
      <PlanScreen title="Your pass" onBack={goBack}>
        {loadError ? (
          <p className="px-6 py-8 font-body text-[14px] text-red-400">{loadError}</p>
        ) : (
          <div className="px-6 pt-6 animate-pulse">
            <div className="h-6 w-2/3 rounded bg-cirkle-input" />
            <div className="mt-6 h-[320px] rounded-card bg-cirkle-input" />
          </div>
        )}
      </PlanScreen>
    )
  }

  const { plan } = pass
  const party = pass.people === 1 ? 'Just you' : `You + ${pass.people - 1} ${pass.people - 1 === 1 ? 'friend' : 'friends'}`

  return (
    <PlanScreen title="Your pass" onBack={goBack}>
      <div className="px-6 pt-5 pb-10">
        <p className="font-body text-label font-bold uppercase tracking-[.12em] text-cirkle-text-muted">
          {pass.kind === 'post' ? 'Your plan' : 'You’re going'}
        </p>
        <h1 className="mt-1.5 font-body text-[22px] font-bold leading-tight text-white">{plan.name}</h1>
        <div className="mt-2.5 flex items-center gap-2 font-body text-[14px] text-cirkle-text-light">
          <CalendarDays size={16} className="text-cirkle-yellow shrink-0" strokeWidth={2} />
          <span>{formatPlanWhen(plan.startsAt)}</span>
          {plan.endsAt && <span className="text-cirkle-text-muted">to {formatPlanTime(plan.endsAt)}</span>}
        </div>
        <div className="mt-1.5 flex items-center gap-2 font-body text-[14px] text-cirkle-text-light">
          <MapPin size={16} className="text-cirkle-yellow shrink-0" strokeWidth={2} />
          <span>{plan.venue.name}, {plan.venue.area} <span className="text-cirkle-text-muted">· {plan.city.name}</span></span>
        </div>

        {/* The QR, on white so a phone camera reads it off a dim screen. */}
        <div className="mt-6 rounded-card bg-white p-5 flex flex-col items-center">
          {qrDataUrl ? (
            <img src={qrDataUrl} alt="Plan pass QR code" className="w-[240px] h-[240px]" />
          ) : (
            <div className="w-[240px] h-[240px] flex items-center justify-center text-center font-body text-[13px] text-cirkle-text-dark/70 px-4">
              Your QR could not be drawn. Give your name at the venue.
            </div>
          )}
          <p className="mt-3 font-body text-[15px] font-bold text-cirkle-text-dark">
            Admits {peopleText(pass.people)}
          </p>
          <p className="font-body text-[13px] text-cirkle-text-dark/70">
            {pass.holder?.firstName ? `${pass.holder.firstName} · ` : ''}{party}
          </p>
        </div>

        <div className="mt-4 flex items-start gap-3 px-3.5 py-3 rounded-[12px] bg-cirkle-input border border-cirkle-border-card">
          <ScanLine size={18} className="text-cirkle-yellow shrink-0 mt-0.5" strokeWidth={2} />
          <p className="font-body text-[13px] leading-[1.5] text-cirkle-text-light">
            Show this at {plan.venue.name}. Staff scan it when you arrive. One pass covers your whole party.
          </p>
        </div>

        <div className="mt-4 flex items-center justify-between font-body text-[13px]">
          <span className="text-cirkle-text-muted">Status</span>
          <span className={`font-semibold ${pass.scannedAt ? 'text-cirkle-yellow' : 'text-white'}`}>
            {pass.scannedAt ? `Scanned · ${formatEventDateTime(pass.scannedAt)}` : 'Not scanned yet'}
          </span>
        </div>
      </div>
    </PlanScreen>
  )
}

export default PlanPass
