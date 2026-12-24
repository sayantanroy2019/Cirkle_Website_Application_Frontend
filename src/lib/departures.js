import { formatEventDate, formatEventDateTime, formatEventDay, formatEventTime, formatPrice } from './format.js'

// A trip that leaves on several dates (DEPARTURES.md). The server tells the
// app which events have them: the list carries `departureCount` and
// `nextDepartureAt`; the detail adds `hasDepartures`, the chosen `departure`
// (when ?departure= was asked for) and `userTicketDepartureIds`. Buying one
// goes Buy ticket → Choose your date → the ticket picker → checkout, and the
// chosen date's id rides along as `departureId` on the order.

export const DEPARTURE_ERROR_CODES = new Set([
  'departure_required',
  'departure_not_found',
  'departure_cancelled',
  'departure_not_applicable',
])

/** An order refusal that means "go back and choose a date". */
export const isDepartureProblem = (code) => DEPARTURE_ERROR_CODES.has(code)

export const datesPath = (eventId) => `/events/${eventId}/dates`

export const ticketsPath = (eventId, departureId) =>
  departureId ? `/events/${eventId}/tickets?departure=${encodeURIComponent(departureId)}` : `/events/${eventId}/tickets`

/**
 * The date line for an event card or the event page. A trip with several
 * upcoming dates reads "Multiple dates · from Sat, 16 Jan"; with exactly one
 * it reads like any other event, dated by that departure; a trip whose dates
 * have all gone says so. Anything else is the plain start.
 */
export function eventWhen(event) {
  const count = event?.departureCount ?? 0
  if (count > 1) return `Multiple dates · from ${formatEventDay(event.nextDepartureAt)}`
  if (count === 1 && event.nextDepartureAt) return departureWhen({ startsAt: event.nextDepartureAt })
  if (event?.hasDepartures) return 'No upcoming dates'
  return event?.startsAt ? departureWhen({ startsAt: event.startsAt }) : ''
}

/** The compact version for the home card: "Multiple dates · from 16 Jan". */
export function cardWhen(event) {
  const count = event?.departureCount ?? 0
  if (count > 1) return `Multiple dates · from ${formatEventDate(event.nextDepartureAt)}`
  if (count === 1 && event.nextDepartureAt) return formatEventDateTime(event.nextDepartureAt)
  return event?.startsAt ? formatEventDateTime(event.startsAt) : ''
}

/** "Sat, 16 Jan · 6:00 AM" — when one departure leaves. */
export const departureWhen = (departure) =>
  departure?.startsAt ? `${formatEventDay(departure.startsAt)} · ${formatEventTime(departure.startsAt)}` : ''

/**
 * "Back Sun, 17 Jan · 6:00 PM", or just "Back 6:00 PM" for a day trip that
 * returns the same day. Empty when the end is unknown.
 */
export function departureReturn(departure) {
  if (!departure?.endsAt) return ''
  const sameDay = formatEventDay(departure.endsAt) === formatEventDay(departure.startsAt)
  return sameDay
    ? `Back ${formatEventTime(departure.endsAt)}`
    : `Back ${formatEventDay(departure.endsAt)} · ${formatEventTime(departure.endsAt)}`
}

/** The price tag on a date: "From ₹1,200", or "₹1,200" when the trip has one tier. */
export function departurePrice(departure, tierCount = 2) {
  if (departure?.fromPricePaise === null || departure?.fromPricePaise === undefined) return ''
  const price = formatPrice(departure.fromPricePaise)
  return tierCount > 1 ? `From ${price}` : price
}

/** "4 going" per date; null while the organizer's threshold hides the count. */
export function departureGoing(departure) {
  const n = departure?.goingCount
  if (n === null || n === undefined) return null
  if (n === 0) return 'Be the first'
  return `${n} going`
}

/** What stands in the way of choosing a date, or null when it can be picked. */
export function departureBlock(departure) {
  if (departure?.userHasTicket) return 'ticket'
  if (departure?.soldOut) return 'sold_out'
  return null
}

const monthFmt = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' })

/** Dates grouped under their month, in order: [{ month: 'January 2027', departures }]. */
export function groupByMonth(departures = []) {
  const groups = []
  for (const d of departures) {
    const month = monthFmt.format(new Date(d.startsAt))
    const last = groups[groups.length - 1]
    if (last && last.month === month) last.departures.push(d)
    else groups.push({ month, departures: [d] })
  }
  return groups
}

/** Which of the trip's dates this user already holds, for the event page's note. */
export function heldDatesNote(event) {
  const n = event?.userTicketDepartureIds?.length ?? 0
  if (!event?.hasDepartures || n === 0) return null
  return n === 1 ? 'You already have a ticket for one of these dates.' : `You already have tickets for ${n} of these dates.`
}
