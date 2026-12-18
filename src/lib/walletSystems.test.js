import { describe, it, expect, vi } from 'vitest'

vi.mock('./api.js', () => ({ api: { get: vi.fn() } }))

import { daysUntil, expiryLine } from './walletSystems.js'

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
