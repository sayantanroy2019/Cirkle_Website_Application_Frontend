import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Inbox, Loader2 } from 'lucide-react'
import { ApiError } from '../../lib/api.js'
import { listRequests, decideRequest, formatPlanWhen, REQUEST_STATUS_LABELS } from '../../lib/plans.js'
import { formatEventDateTime } from '../../lib/format.js'
import { useBackOr } from '../../lib/navigation.js'
import PlanScreen from '../../components/plans/PlanScreen.jsx'
import PersonAvatar from '../../components/PersonAvatar.jsx'
import AttendeeProfileSheet from '../../components/AttendeeProfileSheet.jsx'

/**
 * The Requests page (PLANS.md §8, open question 1 as proposed: reached from
 * the top of My Plans). Top: requests to the plans this user posted, the
 * ones to decide first, each with the requester's card and Accept /
 * Decline; decided and expired ones stay below as history. Bottom: the
 * requests this user sent, with where each stands, and Pay to join once
 * accepted. Tapping a person opens their profile, the same sheet as an
 * event's Who's going (founder's call, 17 Dec 2026).
 */
const personOf = (p) => ({ firstName: p?.firstName, photos: p?.photos ?? (p?.photoUrl ? [{ url: p.photoUrl }] : []) })
const nameAge = (p) => (p?.firstName ? `${p.firstName}${p.age ? `, ${p.age}` : ''}` : 'A Cirkle member')
const viewLabel = (p) => `View ${p?.firstName ?? 'this member'}’s profile`

function SectionTitle({ children, count }) {
  return (
    <h2 className="font-body text-[16px] font-bold text-white">
      {children}
      {count !== undefined && <span className="font-medium text-[14px] text-cirkle-text-muted"> · {count}</span>}
    </h2>
  )
}

function StatusChip({ status, paid }) {
  if (status === 'accepted' && paid) return <span className="chip bg-cirkle-yellow text-cirkle-text-dark">Going</span>
  const label = REQUEST_STATUS_LABELS[status] ?? status
  return <span className={`chip ${status === 'accepted' ? 'bg-cirkle-yellow text-cirkle-text-dark' : ''}`}>{label}</span>
}

/** A request to one of my plans. */
function IncomingRow({ req, busy, error, onDecide, onOpenPlan, onOpenPerson }) {
  const pending = req.status === 'pending'
  return (
    <li className="card-dark hover:translate-y-0 p-3.5">
      <div className="flex items-start gap-3">
        <button type="button" onClick={onOpenPerson} aria-label={viewLabel(req.requester)} className="shrink-0 rounded-full">
          <PersonAvatar person={personOf(req.requester)} size={44} />
        </button>
        <div className="flex-1 min-w-0">
          <button type="button" onClick={onOpenPerson} className="block max-w-full text-left">
            <span className="block font-body text-[15px] font-semibold text-white truncate hover:text-cirkle-yellow">{nameAge(req.requester)}</span>
            {req.requester.tagline && <span className="block font-body text-[12.5px] text-cirkle-text-light truncate">{req.requester.tagline}</span>}
          </button>
          <p className="mt-1 font-body text-[13px] text-cirkle-text-muted">
            wants to join{' '}
            <button type="button" onClick={onOpenPlan} className="font-semibold text-cirkle-yellow hover:text-cirkle-yellow-hover">{req.plan.name}</button>
            <span className="block">{formatPlanWhen(req.plan.startsAt)} · asked {formatEventDateTime(req.createdAt)}</span>
          </p>
        </div>
        {!pending && <StatusChip status={req.status} paid={req.paid} />}
      </div>
      {pending && (
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={() => onDecide('accept')} disabled={!!busy} className="btn-primary flex-1 py-2.5 disabled:opacity-60">
            {busy === 'accept' ? <Loader2 size={16} className="animate-spin" strokeWidth={2} /> : 'Accept'}
          </button>
          <button type="button" onClick={() => onDecide('decline')} disabled={!!busy} className="btn-secondary flex-1 py-2.5 disabled:opacity-60">
            {busy === 'decline' ? <Loader2 size={16} className="animate-spin" strokeWidth={2} /> : 'Decline'}
          </button>
        </div>
      )}
      {error && <p className="mt-2 font-body text-[12.5px] text-red-400">{error}</p>}
    </li>
  )
}

/** A request I sent to someone else's plan. */
function OutgoingRow({ req, onOpenPlan, onPay, onOpenPerson }) {
  const poster = req.plan.poster
  const payable = req.status === 'accepted' && !req.paid && !req.plan.isPast
  let line
  if (req.status === 'pending') line = `Waiting for ${poster?.firstName ?? 'the poster'}`
  else if (req.status === 'accepted' && req.paid) line = 'You’re going'
  else if (req.status === 'accepted' && req.plan.isPast) line = 'Accepted, but the plan has started'
  else if (req.status === 'accepted') line = `${poster?.firstName ?? 'The poster'} accepted. Pay the token to confirm your spot.`
  else if (req.status === 'declined') line = `${poster?.firstName ?? 'The poster'} didn’t approve this one`
  else line = 'Expired when the plan started'
  return (
    <li className="card-dark hover:translate-y-0 p-3.5">
      <div className="flex items-start gap-3">
        <button type="button" onClick={onOpenPerson} aria-label={viewLabel(poster)} className="shrink-0 rounded-full">
          <PersonAvatar person={personOf(poster)} size={44} />
        </button>
        <div className="flex-1 min-w-0">
          <button type="button" onClick={onOpenPlan} className="block font-body text-[15px] font-semibold text-white truncate text-left hover:text-cirkle-yellow">{req.plan.name}</button>
          <p className="font-body text-[12.5px] text-cirkle-text-muted">by {poster?.firstName ?? 'a Cirkle member'} · {formatPlanWhen(req.plan.startsAt)}</p>
          <p className="mt-1 font-body text-[13px] text-cirkle-text-light">{line}</p>
        </div>
        <StatusChip status={req.status} paid={req.paid} />
      </div>
      {payable && (
        <button type="button" onClick={onPay} className="btn-primary w-full mt-3 py-2.5">Pay to join</button>
      )}
    </li>
  )
}

export function Requests() {
  const navigate = useNavigate()
  const goBack = useBackOr('/plans')
  const [data, setData] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [busy, setBusy] = useState({})      // requestId → 'accept' | 'decline'
  const [errors, setErrors] = useState({})  // requestId → message
  const [selected, setSelected] = useState(null)  // the person whose profile is open

  const load = useCallback(async () => {
    try {
      setData(await listRequests())
      setLoadError('')
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : 'Could not load your requests.')
    }
  }, [])

  useEffect(() => { load() }, [load])

  const decide = async (req, decision) => {
    if (busy[req.id]) return
    setBusy((b) => ({ ...b, [req.id]: decision }))
    setErrors((e) => ({ ...e, [req.id]: '' }))
    try {
      const { request } = await decideRequest(req.id, decision)
      setData((d) => ({
        ...d,
        incoming: d.incoming.map((r) => (r.id === req.id ? { ...r, status: request.status, decidedAt: request.decidedAt } : r)),
      }))
    } catch (err) {
      // Decided elsewhere, or expired meanwhile: show what the server has.
      if (err instanceof ApiError && err.status === 409) await load()
      setErrors((e) => ({ ...e, [req.id]: err instanceof ApiError ? err.message : 'Could not save your decision. Please try again.' }))
    } finally {
      setBusy((b) => { const next = { ...b }; delete next[req.id]; return next })
    }
  }

  const incoming = data?.incoming ?? []
  const outgoing = data?.outgoing ?? []
  const toDecide = incoming.filter((r) => r.status === 'pending')
  const earlier = incoming.filter((r) => r.status !== 'pending')
  const empty = data && incoming.length === 0 && outgoing.length === 0

  return (
    <PlanScreen title="Requests" onBack={goBack}>
      <div className="px-5 pt-4 pb-10 flex flex-col gap-6">
        {loadError && <p className="font-body text-[14px] text-red-400">{loadError}</p>}
        {!data && !loadError && (
          <div className="flex flex-col gap-3 animate-pulse">
            <div className="h-24 rounded-card bg-cirkle-input" />
            <div className="h-24 rounded-card bg-cirkle-input" />
          </div>
        )}

        {empty && (
          <div className="pt-10 px-2 text-center">
            <span className="w-16 h-16 rounded-full bg-cirkle-chip inline-flex items-center justify-center" aria-hidden="true">
              <Inbox size={30} className="text-cirkle-yellow" strokeWidth={2} />
            </span>
            <h2 className="mt-5 font-display text-section-sm text-white uppercase">No requests yet</h2>
            <p className="mt-2 font-body text-[15px] leading-relaxed text-cirkle-text-muted">
              When someone asks to join one of your invite-only plans, or you ask to join someone else’s, it shows up here.
            </p>
          </div>
        )}

        {toDecide.length > 0 && (
          <section>
            <SectionTitle count={toDecide.length}>To decide</SectionTitle>
            <p className="mt-1 font-body text-[13px] text-cirkle-text-muted">Accept or decline. Either is final. Requests expire when the plan starts.</p>
            <ul className="mt-3 flex flex-col gap-3">
              {toDecide.map((r) => (
                <IncomingRow key={r.id} req={r} busy={busy[r.id]} error={errors[r.id]} onDecide={(d) => decide(r, d)} onOpenPlan={() => navigate(`/plans/${r.plan.id}`)} onOpenPerson={() => setSelected(r.requester)} />
              ))}
            </ul>
          </section>
        )}

        {outgoing.length > 0 && (
          <section>
            <SectionTitle count={outgoing.length}>Your requests</SectionTitle>
            <ul className="mt-3 flex flex-col gap-3">
              {outgoing.map((r) => (
                <OutgoingRow key={r.id} req={r} onOpenPlan={() => navigate(`/plans/${r.plan.id}`)} onPay={() => navigate(`/plans/${r.plan.id}/join`)} onOpenPerson={() => r.plan.poster && setSelected(r.plan.poster)} />
              ))}
            </ul>
          </section>
        )}

        {earlier.length > 0 && (
          <section>
            <SectionTitle count={earlier.length}>Earlier</SectionTitle>
            <ul className="mt-3 flex flex-col gap-3">
              {earlier.map((r) => (
                <IncomingRow key={r.id} req={r} onDecide={() => {}} onOpenPlan={() => navigate(`/plans/${r.plan.id}`)} onOpenPerson={() => setSelected(r.requester)} />
              ))}
            </ul>
          </section>
        )}
      </div>
      {selected && <AttendeeProfileSheet person={selected} onClose={() => setSelected(null)} />}
    </PlanScreen>
  )
}

export default Requests
