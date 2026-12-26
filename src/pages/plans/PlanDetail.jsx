import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { CalendarDays, MapPin, Pencil, ExternalLink, QrCode, Inbox, Loader2, Receipt, ReceiptText, CheckCircle2 } from 'lucide-react'
import { ApiError } from '../../lib/api.js'
import {
  getPlan, requestToJoin, rupees, partyText, formatPlanWhen, formatPlanTime, ACCESS_LABELS, initialOf, joinPricePaise,
} from '../../lib/plans.js'
import { formatEventDateTime } from '../../lib/format.js'
import { earnLine } from '../../lib/cashback.js'
import { usePlansStore } from '../../store/plansStore.js'
import { useGateStore } from '../../store/gateStore.js'
import { useBackOr } from '../../lib/navigation.js'
import PlanScreen from '../../components/plans/PlanScreen.jsx'
import PersonAvatar from '../../components/PersonAvatar.jsx'
import CompleteProfileDialog from '../../components/CompleteProfileDialog.jsx'
import AttendeeProfileSheet from '../../components/AttendeeProfileSheet.jsx'

export const REQUEST_GATE_MESSAGE = 'Complete your profile to ask to join. The poster sees your name and photo before deciding.'

/**
 * The plan page (PLANS.md §6). What everyone sees: the plan, the poster,
 * Who's going. Then by viewer (§6.2): the poster gets the edit banner while
 * nobody has joined or asked to, a Requests banner while requests wait, and
 * their party's pass; a member gets "You're going" and their pass; anyone
 * else gets Join on an open plan (slice 2), or on an invite-only one (slice
 * 3, §7.2) Request to join → Request sent → Pay to join or Not approved.
 * Pay bill lands here in slice 4.
 */
function Fact({ label, value, last }) {
  return (
    <div className={`flex items-start justify-between gap-4 py-2.5 font-body text-[14px] ${last ? '' : 'border-b border-cirkle-border'}`}>
      <span className="text-cirkle-text-muted shrink-0">{label}</span>
      <span className="font-semibold text-white text-right">{value}</span>
    </div>
  )
}

const friends = (n) => `${n} ${n === 1 ? 'friend' : 'friends'}`

const avatarOf = (p) => ({ firstName: p?.firstName, photos: p?.photos ?? (p?.photoUrl ? [{ url: p.photoUrl }] : []) })
const viewLabel = (p) => `View ${p?.firstName ?? 'this member'}’s profile`

/**
 * One row of Who's going: the person, and what they are to the plan. Anyone
 * but the viewer opens to their profile sheet (founder's call, 17 Dec 2026).
 */
function GoingRow({ person, note, you = false, onOpen }) {
  const body = (
    <>
      <PersonAvatar person={avatarOf(person)} size={40} />
      <span className="flex-1 min-w-0">
        <span className="block font-body text-[15px] font-semibold text-white truncate">
          {person.firstName ?? 'A Cirkle member'}{person.age ? `, ${person.age}` : ''}
          {you && <span className="font-medium text-cirkle-text-muted"> · you</span>}
        </span>
        <span className="block font-body text-[12.5px] text-cirkle-text-muted">{note}</span>
      </span>
    </>
  )
  return (
    <li>
      {onOpen && !you ? (
        <button type="button" onClick={onOpen} aria-label={viewLabel(person)} className="flex items-center gap-3 w-full text-left rounded-card hover:bg-white/5 transition-colors">{body}</button>
      ) : (
        <div className="flex items-center gap-3">{body}</div>
      )}
    </li>
  )
}

export function PlanDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const goBack = useBackOr('/plans')
  const cached = usePlansStore((s) => s.plansById[id])
  const putPlan = usePlansStore((s) => s.putPlan)
  const settings = usePlansStore((s) => s.settings)
  const fetchSettings = usePlansStore((s) => s.fetchSettings)
  const [plan, setPlan] = useState(cached ?? null)
  const [loadError, setLoadError] = useState('')
  const [notFound, setNotFound] = useState(false)
  const [requesting, setRequesting] = useState(false)
  const [requestError, setRequestError] = useState('')
  const [justRequested, setJustRequested] = useState(false)
  const [gateOpen, setGateOpen] = useState(false)
  const [selected, setSelected] = useState(null)  // the person whose profile is open

  useEffect(() => {
    fetchSettings()
  }, [fetchSettings])

  useEffect(() => {
    let active = true
    getPlan(id)
      .then(({ plan: fresh }) => { if (active) { setPlan(fresh); putPlan(fresh) } })
      .catch((err) => {
        if (!active) return
        if (err instanceof ApiError && err.status === 404) setNotFound(true)
        else if (!usePlansStore.getState().plansById[id]) setLoadError(err instanceof ApiError ? err.message : 'Could not load this plan.')
      })
    return () => { active = false }
  }, [id, putPlan])

  if (notFound) {
    return (
      <PlanScreen title="Plan" onBack={goBack}>
        <div className="px-6 py-16 text-center">
          <h2 className="font-display text-section-sm text-white uppercase">This plan isn’t available</h2>
          <p className="mt-2 font-body text-[14px] text-cirkle-text-muted">It may have been removed, or the link is wrong.</p>
          <button type="button" onClick={() => navigate('/plans', { replace: true })} className="btn-secondary px-6 py-3 mt-6">Go to My Plans</button>
        </div>
      </PlanScreen>
    )
  }

  if (!plan) {
    return (
      <PlanScreen title="Plan" onBack={goBack}>
        {loadError ? (
          <p className="px-6 py-8 font-body text-[14px] text-red-400">{loadError}</p>
        ) : (
          <div className="animate-pulse">
            <div className="h-[200px] bg-cirkle-input" />
            <div className="px-5 pt-5"><div className="h-6 w-2/3 rounded bg-cirkle-input" /><div className="mt-3 h-3 w-1/2 rounded bg-cirkle-input" /></div>
          </div>
        )}
      </PlanScreen>
    )
  }

  const photo = plan.poster?.photoUrl
  const posterFirst = plan.poster?.firstName ?? 'the poster'
  const posterName = plan.poster ? `${plan.poster.firstName}${plan.poster.age ? `, ${plan.poster.age}` : ''}` : 'A Cirkle member'
  const isMember = !!plan.isMember
  const hasPass = !!plan.viewer?.hasPass
  const inviteOnly = plan.accessType === 'invite_only'
  const request = plan.viewer?.request ?? null
  const joinEach = joinPricePaise(settings)
  const members = plan.members ?? []
  const pendingRequests = plan.pendingRequestCount ?? 0

  // Invite only, step 1 (§7.2): ask the poster. A complete profile first,
  // since the poster decides on the requester's name and photo.
  const sendRequest = async () => {
    if (requesting) return
    setRequestError('')
    setRequesting(true)
    try {
      const { profileComplete } = await useGateStore.getState().ensureKnown()
      if (profileComplete === false) { setGateOpen(true); return }
      const data = await requestToJoin(plan.id)
      setPlan(data.plan)
      putPlan(data.plan)
      setJustRequested(true)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'profile_incomplete') { setGateOpen(true); return }
      if (err instanceof ApiError && err.status === 409) {
        // Already asked, already in, or the plan moved on: show the real state.
        try { const { plan: fresh } = await getPlan(plan.id); setPlan(fresh); putPlan(fresh) } catch { /* keep what we have */ }
        if (err.code !== 'already_requested') setRequestError(err.message)
        return
      }
      setRequestError(err instanceof ApiError ? err.message : 'Could not send your request. Please try again.')
    } finally {
      setRequesting(false)
    }
  }

  const note = (text) => <p className="mt-2 text-center font-body text-[12px] leading-[1.45] text-cirkle-text-muted">{text}</p>

  // The call-to-action, by state (§6.2).
  let cta = null
  if (plan.joinable) {
    cta = (
      <div>
        <button type="button" onClick={() => navigate(`/plans/${plan.id}/join`)} className="btn-primary w-full px-8 py-3.5">
          {inviteOnly ? 'Pay to join' : 'Join'}{joinEach ? ` · ${rupees(joinEach)}` : ''}
        </button>
        {inviteOnly && note(`${posterFirst} accepted your request. Pay the token to confirm your spot.`)}
      </div>
    )
  } else if (plan.requestable) {
    cta = (
      <div>
        <button type="button" onClick={sendRequest} disabled={requesting} className="btn-primary w-full px-8 py-3.5 disabled:opacity-60">
          {requesting ? (
            <span className="inline-flex items-center gap-2"><Loader2 size={18} className="animate-spin" strokeWidth={2} />Sending…</span>
          ) : 'Request to join'}
        </button>
        {requestError ? <p className="mt-2 text-center font-body text-[12px] text-red-400">{requestError}</p>
          : note(`${posterFirst} decides who joins. We’ll message you on WhatsApp if they accept.`)}
      </div>
    )
  } else if (request?.status === 'pending') {
    cta = (
      <div>
        <button type="button" disabled className="btn-secondary w-full px-8 py-3.5 disabled:opacity-70 disabled:pointer-events-none">
          Request sent
        </button>
        {note(justRequested
          ? `Sent. ${posterFirst} will see your request. We’ll message you on WhatsApp if they accept.`
          : `Waiting for ${posterFirst}. We’ll message you on WhatsApp if they accept.`)}
      </div>
    )
  } else if (request?.status === 'declined') {
    cta = (
      <div>
        <button type="button" disabled className="btn-secondary w-full px-8 py-3.5 disabled:opacity-70 disabled:pointer-events-none">
          Not approved
        </button>
        {note(`${posterFirst} didn’t approve your request this time.`)}
      </div>
    )
  } else if (hasPass) {
    // In the plan (§6.2, §7.5): three buttons for the poster and every member from the start
    // (founder's call, 19 Dec 2026): the pass, Pay bill (decision 38), and Payments — so anyone
    // on the plan can see what the others have paid, whether or not they have paid themselves.
    const bill = plan.bill
    cta = (
      <div className="flex gap-2.5">
        <button
          type="button"
          onClick={() => navigate(`/plans/${plan.id}/pass`)}
          className="btn-secondary flex-1 px-3 py-3.5 inline-flex items-center justify-center gap-2"
          aria-label={isMember ? 'Show my pass' : 'Your party’s pass'}
        >
          <QrCode size={18} strokeWidth={2} />
          Pass
        </button>
        {bill?.settled ? (
          <span className="flex-1 px-3 py-3.5 inline-flex items-center justify-center gap-2 rounded-full font-body text-[14px] font-bold text-cirkle-yellow">
            <CheckCircle2 size={18} strokeWidth={2} />
            Settled
          </span>
        ) : (
          <button type="button" onClick={() => navigate(`/plans/${plan.id}/bill`)} className="btn-primary flex-1 px-3 py-3.5 inline-flex items-center justify-center gap-2">
            <Receipt size={18} strokeWidth={2} />
            Pay bill
          </button>
        )}
        <button type="button" onClick={() => navigate(`/plans/${plan.id}/payments`)} className="btn-secondary flex-1 px-3 py-3.5 inline-flex items-center justify-center gap-2">
          <ReceiptText size={18} strokeWidth={2} />
          Payments
        </button>
      </div>
    )
  }

  return (
    <PlanScreen title={plan.isPoster ? 'Your plan' : isMember ? 'You’re going' : 'Plan'} onBack={goBack} cta={cta}>
      {/* Hero: the poster's photo, or their initial */}
      <div className="relative h-[200px] bg-gradient-to-br from-cirkle-chip to-cirkle-black overflow-hidden">
        <div className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
          <span className="font-display text-[120px] leading-none text-white/15 uppercase select-none">{initialOf(plan.poster?.firstName ?? plan.name)}</span>
        </div>
        {photo && <img src={photo} alt="" className="absolute inset-0 w-full h-full object-cover" />}
        <div className="absolute left-4 bottom-3.5 flex gap-2">
          <span className="chip bg-cirkle-yellow text-cirkle-text-dark uppercase tracking-[.08em]">Plan</span>
          <span className="chip">{ACCESS_LABELS[plan.accessType] ?? plan.accessType}</span>
          {isMember && <span className="chip bg-cirkle-yellow text-cirkle-text-dark">You’re going</span>}
          {!isMember && request?.status === 'pending' && <span className="chip">Request sent</span>}
          {!isMember && request?.status === 'accepted' && !plan.isPast && <span className="chip bg-cirkle-yellow text-cirkle-text-dark">Accepted</span>}
          {plan.isPast && <span className="chip">Started</span>}
        </div>
      </div>

      {plan.editable && (
        <div className="mx-4 mt-3.5 flex items-center gap-3 px-3.5 py-3 rounded-[12px] bg-cirkle-yellow/10 border border-cirkle-yellow/40">
          <Pencil size={18} className="text-cirkle-yellow shrink-0" strokeWidth={2} />
          <p className="flex-1 font-body text-[13px] leading-[1.45] text-white">
            <span className="font-bold">Your plan · live, nobody has joined yet.</span>{' '}
            <span className="text-cirkle-text-light">Edit anything except the venue and party size until the first join.</span>
          </p>
          <button type="button" onClick={() => navigate(`/plans/${plan.id}/edit`)} className="btn-small px-3.5 py-2 shrink-0">
            Edit
          </button>
        </div>
      )}

      {plan.isPoster && pendingRequests > 0 && (
        <div className="mx-4 mt-3.5 flex items-center gap-3 px-3.5 py-3 rounded-[12px] bg-cirkle-yellow/10 border border-cirkle-yellow/40">
          <Inbox size={18} className="text-cirkle-yellow shrink-0" strokeWidth={2} />
          <p className="flex-1 font-body text-[13px] leading-[1.45] text-white">
            <span className="font-bold">{pendingRequests} {pendingRequests === 1 ? 'request' : 'requests'} waiting.</span>{' '}
            <span className="text-cirkle-text-light">Accept or decline on the Requests page.</span>
          </p>
          <button type="button" onClick={() => navigate('/plans/requests')} className="btn-small px-3.5 py-2 shrink-0">
            Review
          </button>
        </div>
      )}

      <div className="px-5 pt-4 flex flex-col gap-2.5">
        <h1 className="font-body text-[24px] font-bold leading-tight text-white">{plan.name}</h1>
        <div className="flex items-center gap-2 font-body text-[14px] text-cirkle-text-light">
          <CalendarDays size={16} className="text-cirkle-yellow shrink-0" strokeWidth={2} />
          <span>{formatPlanWhen(plan.startsAt)}</span>
          {plan.endsAt && <span className="text-cirkle-text-muted">to {formatPlanTime(plan.endsAt)}</span>}
        </div>
        <div className="flex items-center gap-2 font-body text-[14px] text-cirkle-text-light">
          <MapPin size={16} className="text-cirkle-yellow shrink-0" strokeWidth={2} />
          <span className="min-w-0">
            {plan.venue.name}, {plan.venue.area} <span className="text-cirkle-text-muted">· {plan.city.name}</span>
          </span>
          {plan.venue.mapUrl && (
            <a href={plan.venue.mapUrl} target="_blank" rel="noopener noreferrer" className="ml-auto inline-flex items-center gap-1 font-semibold text-cirkle-yellow hover:text-cirkle-yellow-hover shrink-0" aria-label="Open the venue in Maps">
              Map <ExternalLink size={14} strokeWidth={2} />
            </a>
          )}
        </div>
      </div>

      {!plan.isPoster && plan.poster && (
        <div className="px-5 pt-4">
          <button type="button" onClick={() => setSelected(plan.poster)} aria-label={viewLabel(plan.poster)}
            className="flex items-center gap-3 w-full text-left px-3.5 py-3 rounded-card bg-cirkle-card border border-cirkle-border-card hover:border-cirkle-yellow/50 transition-colors">
            <PersonAvatar person={avatarOf(plan.poster)} size={40} />
            <span className="flex-1 min-w-0">
              <span className="block font-body text-[11px] font-bold uppercase tracking-[.12em] text-cirkle-text-muted">Posted by</span>
              <span className="block font-body text-[15px] font-semibold text-white truncate">{posterName}</span>
            </span>
          </button>
        </div>
      )}

      <section className="px-5 pt-5">
        <h2 className="font-body text-[16px] font-bold text-white">About</h2>
        <p className="mt-2 font-body text-[15px] leading-[1.6] text-cirkle-text-light whitespace-pre-line">{plan.description}</p>
      </section>

      {/* Who's going (§7.3, decision 19): the poster's party, then every paid member. */}
      <section className="px-5 pt-5">
        <h2 className="font-body text-[16px] font-bold text-white">
          Who’s going <span className="font-medium text-[14px] text-cirkle-text-muted">· {plan.headcount}</span>
        </h2>
        <ul className="mt-3 flex flex-col gap-3">
          <GoingRow
            person={plan.poster ?? { firstName: null }}
            you={plan.isPoster}
            note={`Posted this${plan.partySize > 1 ? ` · with ${friends(plan.partySize - 1)}` : ''}`}
            onOpen={plan.poster ? () => setSelected(plan.poster) : undefined}
          />
          {members.map((m) => (
            <GoingRow key={m.id} person={m} you={m.isViewer} note={m.people > 1 ? `Joined · with ${friends(m.people - 1)}` : 'Joined'} onOpen={() => setSelected(m)} />
          ))}
        </ul>
        {plan.memberCount === 0 && <p className="mt-3 font-body text-[13px] text-cirkle-text-muted">No one else has joined yet.</p>}
        {plan.discountPct > 0 && (
          <p className="mt-3 font-body text-[13px] text-cirkle-yellow">
            {plan.discountPct}% off the bill at {plan.venue.name} for a group this size
            {plan.bill ? (plan.bill.discountUnlocked ? ' · unlocked, every pass scanned.' : ` · unlocks once every pass is scanned (${plan.bill.partiesScanned} of ${plan.bill.partiesTotal}).`) : '.'}
          </p>
        )}
        {plan.venue.cashback && (
          <p className="mt-3 font-body text-[13px] text-cirkle-yellow">
            {earnLine(plan.venue.cashback)} when you pay the bill at {plan.venue.name} in the app.
          </p>
        )}
      </section>

      {/* The bill (§7.5, §7.6): the poster and members see where it stands. */}
      {plan.bill && (
        <section className="px-5 pt-5">
          <h2 className="font-body text-[16px] font-bold text-white mb-1">The bill</h2>
          {plan.bill.settled ? (
            <>
              <Fact label="Bill at the venue" value={rupees(plan.bill.billPaise)} />
              {plan.bill.discountPaise > 0 && <Fact label="Group discount taken" value={`− ${rupees(plan.bill.discountPaise)}`} />}
              <Fact last label="Paid by the group" value={<>{rupees(plan.bill.paidPaise)} <span className="font-normal text-cirkle-yellow">· settled</span></>} />
            </>
          ) : plan.bill.billPaise !== null ? (
            <>
              <Fact label="Bill at the venue" value={rupees(plan.bill.billPaise)} />
              <Fact label="Paid so far" value={rupees(plan.bill.grossPaidPaise)} />
              <Fact last label="Left to pay" value={rupees(plan.bill.remainingPaise)} />
            </>
          ) : (
            <p className="font-body text-[13px] leading-[1.5] text-cirkle-text-muted">
              {plan.venue.name} enters the bill on its dashboard when it’s ready. Anyone going can pay any part of it from Pay bill.
              {plan.bill.grossPaidPaise > 0 ? ` ${rupees(plan.bill.grossPaidPaise)} paid so far.` : ''}
            </p>
          )}
        </section>
      )}

      {plan.isPoster && (
        <section className="px-5 pt-5 pb-8">
          <h2 className="font-body text-[16px] font-bold text-white mb-1">Posting</h2>
          <Fact label="Posted on" value={plan.publishedAt ? formatEventDateTime(plan.publishedAt) : '—'} />
          <Fact label="Your party" value={partyText(plan.partySize)} />
          {plan.posting && (
            <Fact
              last
              label="Paid to post"
              value={
                <>
                  {rupees(plan.posting.totalPaise)}{' '}
                  <span className="font-normal text-cirkle-text-muted">({rupees(plan.posting.basePaise)} + {rupees(plan.posting.gstPaise)} GST)</span>
                </>
              }
            />
          )}
        </section>
      )}
      {isMember && (
        <section className="px-5 pt-5 pb-8">
          <h2 className="font-body text-[16px] font-bold text-white mb-1">Your spot</h2>
          <Fact label="Your party" value={partyText(plan.viewer?.people ?? 1)} />
          <Fact last label="Paid to join" value={plan.viewer?.paidPaise != null ? rupees(plan.viewer.paidPaise) : '—'} />
        </section>
      )}
      {!plan.isPoster && !isMember && <div className="h-8" />}

      {gateOpen && (
        <CompleteProfileDialog message={REQUEST_GATE_MESSAGE} returnTo={`/plans/${plan.id}`} onCancel={() => setGateOpen(false)} />
      )}
      {selected && <AttendeeProfileSheet person={selected} onClose={() => setSelected(null)} />}
    </PlanScreen>
  )
}

export default PlanDetail
