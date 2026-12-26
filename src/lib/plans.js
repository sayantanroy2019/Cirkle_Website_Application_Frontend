import { api } from './api.js'

/**
 * Plans (PLANS.md) — the consumer side of backend src/plans. Slice 1: posting.
 * Money is paise. Dates are ISO from the API; the posting form speaks the
 * browser's local date and time, converted here.
 */

/* ── API ────────────────────────────────────────────────────────────── */

/** → { viewerCityId, venues: [{ id, name, area, city, mapUrl, discountTiers, maxDiscountPct }] } */
export const listVenues = () => api.get('/plans/venues')

// The Plans tab's teaser for a GUEST (PUBLIC-BROWSING.md): how many plans are
// coming up in the city (null below the server's floor) and the partner
// venues. The one plans route that answers without a login.
export const getPlansPublicSummary = (cityId) =>
  api.get('/plans/public-summary', { params: { city: cityId }, auth: false })

// "At Thirg wave, Blue Tokai and Olypub." — the teaser's venues line, for up
// to three names and a count of the rest.
export function venuesTeaserLine(venues) {
  const names = (venues ?? []).map((v) => v.name).filter(Boolean)
  if (names.length === 0) return null
  const shown = names.slice(0, 3)
  const more = names.length - shown.length
  if (more > 0) return `At ${shown.join(', ')} and ${more} more.`
  if (shown.length === 1) return `At ${shown[0]}.`
  return `At ${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}.`
}
/** → { tokenPaise, gstPercentage, limits } */
export const getPlanSettings = () => api.get('/plans/settings')
/** → { quote: { people, tokenPaise, gstPercentage, basePricePaise, gstPaise, totalPaise } } */
export const quotePosting = (partySize) => api.get(`/plans/quote?partySize=${partySize}`)
/**
 * The tap on Post a plan (PLANS.md §15, the pilot): may this user post?
 * → { allowed: true, mode } or { allowed: false, mode, reason: 'pilot_waitlist', alreadyWaitlisted }.
 * The server records the tap when the answer is no.
 */
export const checkPostAccess = () => api.post('/plans/post-access')
/** Step 3: draft + Razorpay order. → { plan, order } ; 400 { error:'invalid_plan', fields } ; 403 profile_incomplete | pilot_waitlist */
export const createPlan = (body) => api.post('/plans', body)
/** The Checkout handler's relay. → { plan } */
export const verifyPlanPayment = (planId, { razorpay_order_id, razorpay_payment_id, razorpay_signature }) =>
  api.post(`/plans/${planId}/pay/verify`, { razorpay_order_id, razorpay_payment_id, razorpay_signature })
/** → { plan } (drafts: poster only) */
export const getPlan = (id) => api.get(`/plans/${id}`)
/** → { category, plans } */
export const listMyPlans = ({ category = 'all', q = '' } = {}) =>
  api.get(`/plans/mine?category=${encodeURIComponent(category)}&q=${encodeURIComponent(q)}`)
/** Poster-only edit. → { plan } */
export const updatePlan = (id, body) => api.patch(`/plans/${id}`, body)

/* Slice 2: joining (PLANS.md §7.1) and the pass (§7.4). */

/**
 * Join an open plan: Razorpay order for token × people. → { payment, order }
 * 409 is_poster | already_member | request_required | plan_started | not_live ; 403 profile_incomplete
 */
export const joinPlan = (id, { people = 1 } = {}) => api.post(`/plans/${id}/join`, { people })
/** The Checkout handler's relay for a join. → { plan } (now with isMember and the viewer's pass) */
export const verifyJoinPayment = (id, { razorpay_order_id, razorpay_payment_id, razorpay_signature }) =>
  api.post(`/plans/${id}/join/verify`, { razorpay_order_id, razorpay_payment_id, razorpay_signature })
/** The viewer's pass for a plan. → { pass } ; 404 no_pass */
export const getPlanPass = (id) => api.get(`/plans/${id}/pass`)

/* Slice 3: invite only (PLANS.md §7.2, §8). */

/**
 * Ask the poster of an invite-only plan. → { request, plan }
 * 409 is_poster | already_member | open_plan | plan_started | already_requested ; 403 profile_incomplete
 */
export const requestToJoin = (id) => api.post(`/plans/${id}/request`)
/** The Requests page. → { incoming, outgoing, pendingCount } */
export const listRequests = () => api.get('/plans/requests')
/** The poster decides, once. → { request } ; 409 already_decided | expired */
export const decideRequest = (requestId, decision) => api.post(`/plans/requests/${requestId}/decide`, { decision })

export const REQUEST_STATUS_LABELS = { pending: 'Waiting', accepted: 'Accepted', declined: 'Not approved', expired: 'Expired' }

/* Slice 4: the bill at the venue (PLANS.md §7.5, §7.6). */

/** → { bill } for the poster and members; 403 not_in_plan otherwise. */
export const getPlanBill = (id) => api.get(`/plans/${id}/bill`)
/** → { payment, order } ; 400 invalid_amount | amount_too_small ; 409 discount_locked | settled */
export const payBill = (id, { amountPaise, applyDiscount, useCashback = false }) =>
  api.post(`/plans/${id}/bill/pay`, { amountPaise, applyDiscount, ...(useCashback ? { useCashback: true } : {}) })
/** The Checkout handler's relay for a bill payment. → { payment, bill } */
export const verifyBillPayment = (id, { razorpay_order_id, razorpay_payment_id, razorpay_signature }) =>
  api.post(`/plans/${id}/bill/pay/verify`, { razorpay_order_id, razorpay_payment_id, razorpay_signature })

/**
 * Verify-fallback for a bill payment: poll the bill until the webhook
 * records this order as paid, or time out. Resolves with the bill, or null.
 */
export async function pollBillUntilPaid(planId, paymentId, { intervalMs = 2000, timeoutMs = 15000 } = {}) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const { bill } = await getPlanBill(planId)
      if (bill.payments.some((p) => p.id === paymentId)) return bill
    } catch {
      /* keep polling */
    }
    await new Promise((r) => setTimeout(r, intervalMs))
  }
  return null
}

/** "500" or "500.50" → 50000 / 50050 paise; null when unparseable or negative. */
export function rupeeInputToPaise(value) {
  const trimmed = String(value ?? '').trim()
  if (!trimmed) return null
  const r = Number(trimmed)
  if (Number.isNaN(r) || r < 0) return null
  return Math.round(r * 100)
}
/** 50000 → "500" for a rupee input. */
export const paiseToRupeeInput = (paise) => (paise === null || paise === undefined ? '' : String(paise % 100 === 0 ? paise / 100 : (paise / 100).toFixed(2)))

/**
 * Verify-fallback for joining: poll the plan until the webhook records the
 * membership, or time out. Resolves with the plan, or null.
 */
export async function pollPlanUntilMember(planId, { intervalMs = 2000, timeoutMs = 15000 } = {}) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const { plan } = await getPlan(planId)
      if (plan.isMember) return plan
    } catch {
      /* keep polling */
    }
    await new Promise((r) => setTimeout(r, intervalMs))
  }
  return null
}

/**
 * Verify-fallback: poll the plan until the webhook publishes it, or time out.
 * Resolves with the live plan, or null.
 */
export async function pollPlanUntilLive(planId, { intervalMs = 2000, timeoutMs = 15000 } = {}) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const { plan } = await getPlan(planId)
      if (plan.status === 'live') return plan
    } catch {
      /* keep polling */
    }
    await new Promise((r) => setTimeout(r, intervalMs))
  }
  return null
}

/* ── The form's rules (mirror backend src/plans/validation.js) ─────── */

export const PLAN_LIMITS = Object.freeze({
  nameMax: 60,
  descriptionMax: 500,
  partyMin: 1,
  partyMax: 10,
  minLeadMinutes: 60,
  maxAheadDays: 60,
})

export const ACCESS_LABELS = { open: 'Open to all', invite_only: 'Invite only' }

/** Local "YYYY-MM-DD" + "HH:mm" → ISO, or null when either is missing or unparseable. */
export function combineDateTime(date, time) {
  if (!date || !time) return null
  const d = new Date(`${date}T${time}`)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

/** ISO → { date: "YYYY-MM-DD", time: "HH:mm" } in the browser's zone, for the edit form. */
export function splitDateTime(iso) {
  if (!iso) return { date: '', time: '' }
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return { date: '', time: '' }
  const pad = (n) => String(n).padStart(2, '0')
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  }
}

/**
 * Validates the posting form. Returns { errors, body } where body is the
 * API payload (without venueId) when there are no errors.
 */
export function validatePlanForm(form, { now = new Date() } = {}) {
  const errors = {}
  const name = (form.name ?? '').trim()
  const description = (form.description ?? '').trim()
  if (!name) errors.name = 'Give the plan a name.'
  else if (name.length > PLAN_LIMITS.nameMax) errors.name = `At most ${PLAN_LIMITS.nameMax} characters.`
  if (!description) errors.description = 'Say what the plan is.'
  else if (description.length > PLAN_LIMITS.descriptionMax) errors.description = `At most ${PLAN_LIMITS.descriptionMax} characters.`
  if (!['open', 'invite_only'].includes(form.accessType)) errors.accessType = 'Choose who can join.'
  const party = Number(form.partySize)
  if (!Number.isInteger(party) || party < PLAN_LIMITS.partyMin || party > PLAN_LIMITS.partyMax) {
    errors.partySize = `Between ${PLAN_LIMITS.partyMin} and ${PLAN_LIMITS.partyMax} people.`
  }

  const startsAt = combineDateTime(form.date, form.startTime)
  if (!form.date) errors.date = 'Pick a date.'
  if (!form.startTime) errors.startTime = 'Pick a start time.'
  if (form.date && form.startTime) {
    if (!startsAt) errors.date = 'That date and time don’t make sense.'
    else {
      const t = new Date(startsAt).getTime()
      if (t < now.getTime() + PLAN_LIMITS.minLeadMinutes * 60000) errors.startTime = 'A plan must start at least an hour from now.'
      else if (t > now.getTime() + PLAN_LIMITS.maxAheadDays * 86400000) errors.date = `A plan can be at most ${PLAN_LIMITS.maxAheadDays} days ahead.`
    }
  }

  let endsAt = null
  if (form.endTime) {
    endsAt = combineDateTime(form.date, form.endTime)
    // An end time earlier than the start means "after midnight": roll it to the next day.
    if (endsAt && startsAt && new Date(endsAt).getTime() <= new Date(startsAt).getTime()) {
      const rolled = new Date(endsAt)
      rolled.setDate(rolled.getDate() + 1)
      endsAt = rolled.toISOString()
    }
  }

  return {
    errors,
    body: Object.keys(errors).length
      ? null
      : { name, description, accessType: form.accessType, partySize: party, startsAt, endsAt },
  }
}

/* ── Display helpers ────────────────────────────────────────────────── */

// Whole rupees stay whole (₹236); paise show two digits.
export const rupees = (paise) =>
  `₹${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: paise % 100 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`

const dayFmt = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })
const timeFmt = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' })

/** "Sat, 20 Dec · 7:00 pm" — the plan's start, in IST like every other time in the app. */
export function formatPlanWhen(startsAt) {
  const d = new Date(startsAt)
  return `${dayFmt.format(d)} · ${timeFmt.format(d).toLowerCase()}`
}
/** "9:00 pm" */
export function formatPlanTime(iso) {
  return timeFmt.format(new Date(iso)).toLowerCase()
}

const clockFmt = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' })
/** "9:42:10 pm" — with seconds, for "updated at" lines people compare across phones. */
export function formatClock(date) {
  return clockFmt.format(date).toLowerCase()
}

/**
 * The proof QR on the Payments page (PLANS.md §7.5): the venue scans it with
 * its Cirkle app, which then shows the bill's status from Cirkle's records.
 * It carries only the plan id — the venue app fetches the truth; the code
 * itself proves nothing and cannot be forged into proving anything.
 */
export const BILL_PROOF_KIND = 'plan-bill'
export const billProofPayload = (planId) => JSON.stringify({ v: 1, k: BILL_PROOF_KIND, p: planId })

/** The percent a group of `people` earns on a ladder; 0 when no tier is reached. */
export function tierFor(tiers, people) {
  let pct = 0
  for (const t of tiers ?? []) if (people >= t.people && t.pct > pct) pct = t.pct
  return pct
}

/** "Just you" / "You + 2 friends" — the party counter's caption. */
export function partyCaption(n) {
  if (n <= 1) return 'Just you'
  return `You + ${n - 1} ${n - 1 === 1 ? 'friend' : 'friends'}`
}

/** "3 going · You + 2 friends" style text for cards and the success screen. */
export function partyText(n) {
  return n === 1 ? 'Just you' : `${n} people · ${partyCaption(n)}`
}

/** Local estimate for the breakdown before the server quote arrives (the server's figures replace it). */
export function estimatePosting(tokenPaise, people, gstPercentage) {
  const basePricePaise = tokenPaise * people
  const gstPaise = Math.round((basePricePaise * gstPercentage) / 100)
  return { people, tokenPaise, gstPercentage, basePricePaise, gstPaise, totalPaise: basePricePaise + gstPaise, estimated: true }
}

/** "1 person" / "3 people" */
export const peopleText = (n) => `${n} ${n === 1 ? 'person' : 'people'}`

/** What one person pays to join at today's token and GST, from /plans/settings. */
export const joinPricePaise = (settings) =>
  settings ? settings.tokenPaise + Math.round((settings.tokenPaise * settings.gstPercentage) / 100) : null

/** The first letter the hero shows when there is no photo. */
export const initialOf = (name) => name?.trim()?.[0]?.toUpperCase() ?? '?'
