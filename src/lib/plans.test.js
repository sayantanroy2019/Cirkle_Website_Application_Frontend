import { describe, it, expect } from 'vitest'
import {
  validatePlanForm, combineDateTime, splitDateTime, tierFor, partyCaption, partyText,
  estimatePosting, rupees, formatPlanWhen,
} from './plans.js'

// The posting form's rules mirror the backend (src/plans/validation.js):
// what passes here is accepted there, and the message the user reads is the
// same one the server would send back.

const NOW = new Date('2026-12-14T10:00:00+05:30')
const pad = (n) => String(n).padStart(2, '0')
const localDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const inDays = (n) => localDate(new Date(NOW.getTime() + n * 86400000))

const good = () => ({ name: 'Coffee and board games', description: 'Slow Saturday.', accessType: 'open', partySize: 3, date: inDays(2), startTime: '19:00', endTime: '' })

describe('validatePlanForm', () => {
  it('accepts a complete form and builds the API body', () => {
    const { errors, body } = validatePlanForm(good(), { now: NOW })
    expect(errors).toEqual({})
    expect(body).toMatchObject({ name: 'Coffee and board games', accessType: 'open', partySize: 3, endsAt: null })
    expect(new Date(body.startsAt).toISOString()).toBe(combineDateTime(inDays(2), '19:00'))
  })
  it('names every missing or over-long field', () => {
    const { errors } = validatePlanForm({ name: 'x'.repeat(61), description: '', accessType: 'friends', partySize: 11, date: '', startTime: '' }, { now: NOW })
    expect(Object.keys(errors).sort()).toEqual(['accessType', 'date', 'description', 'name', 'partySize', 'startTime'])
    expect(errors.name).toMatch(/60/)
  })
  it('needs an hour of lead time and at most 60 days ahead', () => {
    const soon = validatePlanForm({ ...good(), date: localDate(NOW), startTime: `${pad(NOW.getHours())}:${pad(NOW.getMinutes() + 10)}` }, { now: NOW })
    expect(soon.errors.startTime).toMatch(/an hour/)
    const far = validatePlanForm({ ...good(), date: inDays(61) }, { now: NOW })
    expect(far.errors.date).toMatch(/60 days/)
  })
  it('an end time before the start rolls to the next day (after midnight)', () => {
    const { body } = validatePlanForm({ ...good(), startTime: '22:00', endTime: '01:00' }, { now: NOW })
    expect(new Date(body.endsAt).getTime() - new Date(body.startsAt).getTime()).toBe(3 * 3600000)
  })
  it('an end time after the start stays on the same day', () => {
    const { body } = validatePlanForm({ ...good(), startTime: '19:00', endTime: '21:30' }, { now: NOW })
    expect(new Date(body.endsAt).getTime() - new Date(body.startsAt).getTime()).toBe(2.5 * 3600000)
  })
})

describe('date helpers', () => {
  it('splitDateTime round-trips combineDateTime', () => {
    const iso = combineDateTime('2026-12-20', '19:05')
    expect(splitDateTime(iso)).toEqual({ date: '2026-12-20', time: '19:05' })
    expect(splitDateTime(null)).toEqual({ date: '', time: '' })
  })
  it('formatPlanWhen renders in IST', () => {
    expect(formatPlanWhen('2026-12-19T13:30:00.000Z')).toBe('Sat, 19 Dec · 7:00 pm')
  })
})

describe('display helpers', () => {
  it('tierFor picks the highest tier reached', () => {
    const ladder = [{ people: 2, pct: 10 }, { people: 3, pct: 15 }, { people: 4, pct: 20 }]
    expect(tierFor(ladder, 1)).toBe(0)
    expect(tierFor(ladder, 3)).toBe(15)
    expect(tierFor(ladder, 9)).toBe(20)
  })
  it('party captions', () => {
    expect(partyCaption(1)).toBe('Just you')
    expect(partyCaption(2)).toBe('You + 1 friend')
    expect(partyCaption(4)).toBe('You + 3 friends')
    expect(partyText(1)).toBe('Just you')
    expect(partyText(3)).toBe('3 people · You + 2 friends')
  })
  it('estimatePosting mirrors the server: token × people, GST on top', () => {
    expect(estimatePosting(20000, 3, 18)).toMatchObject({ basePricePaise: 60000, gstPaise: 10800, totalPaise: 70800 })
  })
  it('rupees keeps whole rupees whole and shows paise when present', () => {
    expect(rupees(23600)).toBe('₹236')
    expect(rupees(2360)).toBe('₹23.60')
    expect(rupees(123456700)).toBe('₹12,34,567')
  })
})
