import { describe, it, expect } from 'vitest'
import {
  cardWhen,
  datesPath,
  departureBlock,
  departureGoing,
  departurePrice,
  departureReturn,
  departureWhen,
  eventWhen,
  groupByMonth,
  heldDatesNote,
  isDepartureProblem,
  ticketsPath,
} from './departures.js'

// 6:00 AM IST on Sat 16 Jan 2027 is 00:30Z.
const leaves = '2027-01-16T00:30:00.000Z'
const backNextDay = '2027-01-17T12:30:00.000Z' // Sun 6:00 PM IST
const backSameDay = '2027-01-16T12:30:00.000Z'

describe('the date line on cards and the event page', () => {
  it('reads "Multiple dates · from …" for a trip with several upcoming dates', () => {
    const event = { startsAt: '2026-12-01T00:30:00.000Z', departureCount: 3, nextDepartureAt: leaves, hasDepartures: true }
    expect(eventWhen(event)).toBe('Multiple dates · from Sat, 16 Jan')
    expect(cardWhen(event)).toBe('Multiple dates · from 16 Jan')
  })

  it('dates a trip with one upcoming departure by that departure, not the (older) first start', () => {
    const event = { startsAt: '2026-12-01T00:30:00.000Z', departureCount: 1, nextDepartureAt: leaves, hasDepartures: true }
    expect(eventWhen(event)).toBe('Sat, 16 Jan · 6:00 am')
    expect(cardWhen(event)).toBe('16 Jan · 6:00 am')
  })

  it('says so when every date has gone, and leaves ordinary events alone', () => {
    expect(eventWhen({ startsAt: leaves, departureCount: 0, nextDepartureAt: null, hasDepartures: true })).toBe('No upcoming dates')
    expect(eventWhen({ startsAt: leaves, departureCount: 0, nextDepartureAt: null })).toBe('Sat, 16 Jan · 6:00 am')
    expect(cardWhen({ startsAt: leaves })).toBe('16 Jan · 6:00 am')
    expect(eventWhen(null)).toBe('')
  })
})

describe('one departure', () => {
  it('says when it leaves and when it is back', () => {
    expect(departureWhen({ startsAt: leaves })).toBe('Sat, 16 Jan · 6:00 am')
    expect(departureReturn({ startsAt: leaves, endsAt: backNextDay })).toBe('Back Sun, 17 Jan · 6:00 pm')
    expect(departureReturn({ startsAt: leaves, endsAt: backSameDay })).toBe('Back 6:00 pm')
    expect(departureReturn({ startsAt: leaves })).toBe('')
  })

  it('prices from the cheapest tier and counts who is going', () => {
    expect(departurePrice({ fromPricePaise: 120000 })).toBe('From ₹1,200')
    expect(departurePrice({ fromPricePaise: 120000 }, 1)).toBe('₹1,200')
    expect(departurePrice({ fromPricePaise: null })).toBe('')
    expect(departureGoing({ goingCount: 0 })).toBe('Be the first')
    expect(departureGoing({ goingCount: 4 })).toBe('4 going')
    expect(departureGoing({ goingCount: null })).toBeNull()
  })

  it('knows why a date cannot be picked', () => {
    expect(departureBlock({ soldOut: true })).toBe('sold_out')
    expect(departureBlock({ userHasTicket: true, soldOut: true })).toBe('ticket')
    expect(departureBlock({})).toBeNull()
  })
})

describe('grouping, paths and errors', () => {
  it('groups dates under their month in order', () => {
    const groups = groupByMonth([
      { id: 'a', startsAt: '2027-01-16T00:30:00.000Z' },
      { id: 'b', startsAt: '2027-01-23T00:30:00.000Z' },
      { id: 'c', startsAt: '2027-02-06T00:30:00.000Z' },
    ])
    expect(groups.map((g) => [g.month, g.departures.map((d) => d.id)])).toEqual([
      ['January 2027', ['a', 'b']],
      ['February 2027', ['c']],
    ])
    expect(groupByMonth([])).toEqual([])
  })

  it('builds the paths with the chosen date on the query string', () => {
    expect(datesPath('e1')).toBe('/events/e1/dates')
    expect(ticketsPath('e1', 'd1')).toBe('/events/e1/tickets?departure=d1')
    expect(ticketsPath('e1')).toBe('/events/e1/tickets')
  })

  it('recognises the refusals that mean "choose a date again"', () => {
    for (const code of ['departure_required', 'departure_not_found', 'departure_cancelled', 'departure_not_applicable']) {
      expect(isDepartureProblem(code)).toBe(true)
    }
    expect(isDepartureProblem('category_sold_out')).toBe(false)
    expect(isDepartureProblem(null)).toBe(false)
  })

  it('notes the dates the user already holds', () => {
    expect(heldDatesNote({ hasDepartures: true, userTicketDepartureIds: ['d1'] })).toBe('You already have a ticket for one of these dates.')
    expect(heldDatesNote({ hasDepartures: true, userTicketDepartureIds: ['d1', 'd2'] })).toBe('You already have tickets for 2 of these dates.')
    expect(heldDatesNote({ hasDepartures: true, userTicketDepartureIds: [] })).toBeNull()
    expect(heldDatesNote({ hasDepartures: false, userTicketDepartureIds: ['d1'] })).toBeNull()
  })
})
