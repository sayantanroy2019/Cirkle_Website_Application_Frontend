import { describe, it, expect, vi } from 'vitest'

vi.mock('./api.js', () => ({ api: { get: vi.fn() } }))

import { daysUntil, expiryLine, conditionLines } from './walletSystems.js'

describe('walletSystems helpers', () => {
  const now = new Date('2026-12-17T10:00:00Z')

  it('counts whole days until an expiry and never goes negative', () => {
    expect(daysUntil('2026-12-27T10:00:00Z', now)).toBe(10)
    expect(daysUntil('2026-12-17T12:00:00Z', now)).toBe(1)
    expect(daysUntil('2026-12-01T00:00:00Z', now)).toBe(0)
  })

  it('names the soonest expiry when there is cashback to lose, and says how long cashback lives otherwise', () => {
    expect(expiryLine({ availablePaise: 50000, nextExpiry: { at: '2026-12-27T10:00:00Z', amountPaise: 20000 }, expiryDays: 180 }, now)).toMatch(/^₹200 expires in 10 days · /)
    expect(expiryLine({ availablePaise: 50000, nextExpiry: { at: '2026-12-17T18:00:00Z', amountPaise: 50000 }, expiryDays: 180 }, now)).toMatch(/^₹500 expires tomorrow/)
    expect(expiryLine({ availablePaise: 0, nextExpiry: null, expiryDays: 180 }, now)).toBe('Cashback you earn is yours for 180 days.')
    expect(expiryLine(null)).toBe('')
  })

  it('never says "balance"', () => {
    expect(expiryLine({ availablePaise: 1, nextExpiry: { at: '2027-01-01T00:00:00Z', amountPaise: 1 }, expiryDays: 90 }, now)).not.toMatch(/balance/i)
    expect(expiryLine({ availablePaise: 0, nextExpiry: null, expiryDays: 90 }, now)).not.toMatch(/balance/i)
  })
})

describe('the conditions of spending cashback (§4A.3, §4A.4)', () => {
  const base = { availablePaise: 0, nextExpiry: null, expiryDays: 180, capPercent: 50, minPurchasePaise: 0, spend: { ticket: true, planHost: true, planJoiner: true } }

  it('spells out where, how much, how long, and what cashback is not', () => {
    const lines = conditionLines(base)
    expect(lines[0]).toBe('Spend it on event tickets and the bill of a plan at a partner venue. Never on the token to post or join a plan.')
    expect(lines).toContain('Cashback covers up to 50% of a purchase; you pay the rest as usual.')
    expect(lines).toContain('Each amount you earn is yours for 180 days, then it lapses.')
    expect(lines).toContain('It cannot be withdrawn, transferred or exchanged for cash.')
    expect(lines.some((l) => /minimum|or more/.test(l))).toBe(false)
  })

  it('follows the admin’s switches, cap and minimum', () => {
    expect(conditionLines({ ...base, spend: { ticket: true, planHost: false, planJoiner: false } })[0]).toMatch(/^Spend it on event tickets\. Never/)
    expect(conditionLines({ ...base, spend: { ticket: false, planHost: false, planJoiner: true } })[0]).toMatch(/^Spend it on the bill of a plan you joined\./)
    expect(conditionLines({ ...base, spend: { ticket: false, planHost: false, planJoiner: false } })[0]).toMatch(/cannot be spent anywhere/)
    expect(conditionLines({ ...base, capPercent: 100 })).toContain('Cashback can cover a whole purchase.')
    expect(conditionLines({ ...base, minPurchasePaise: 100000 })).toContain('It can be used on purchases of ₹1,000 or more.')
  })

  it('says nothing without the settings, and never "balance"', () => {
    expect(conditionLines(null)).toEqual([])
    expect(conditionLines(base).join(' ')).not.toMatch(/balance/i)
  })
})
