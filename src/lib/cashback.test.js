import { describe, it, expect } from 'vitest'
import { cashbackLabel, cashbackFor, earnLine, spendOffered, spendLine, cashbackPart } from './cashback.js'

describe('cashback rules (WALLETSHOPS.md §4A.2)', () => {
  it('labels a rule in rupees or percent, and nothing for no rule', () => {
    expect(cashbackLabel({ type: 'flat', amountPaise: 5000 })).toBe('₹50')
    expect(cashbackLabel({ type: 'flat', amountPaise: 12550 })).toBe('₹125.50')
    expect(cashbackLabel({ type: 'percent', percent: 10 })).toBe('10%')
    expect(cashbackLabel(null)).toBeNull()
    expect(cashbackLabel({ type: 'weird', percent: 10 })).toBeNull()
  })

  it('previews what a payment earns like the server does: percent floored, flat capped at the payment', () => {
    expect(cashbackFor({ type: 'percent', percent: 10 }, 59000)).toBe(5900)
    expect(cashbackFor({ type: 'percent', percent: 7 }, 999)).toBe(69)
    expect(cashbackFor({ type: 'flat', amountPaise: 5000 }, 20000)).toBe(5000)
    expect(cashbackFor({ type: 'flat', amountPaise: 5000 }, 3000)).toBe(3000)
    expect(cashbackFor({ type: 'flat', amountPaise: 5000 }, 0)).toBe(0)
    expect(cashbackFor(null, 5000)).toBe(0)
  })

  it('writes the one line the screens share', () => {
    expect(earnLine({ type: 'percent', percent: 10 })).toBe('Earn 10% back as Cirkle cashback')
    expect(earnLine({ type: 'flat', amountPaise: 5000 })).toBe('Earn ₹50 back as Cirkle cashback')
    expect(earnLine(null)).toBeNull()
  })
})

describe('spending cashback (WALLETSHOPS.md §4A.3)', () => {
  const ok = { allowed: true, reason: 'ok', availablePaise: 50000, usablePaise: 29500, capPercent: 50, minPurchasePaise: 0 }

  it('offers the control only when the user holds cashback and this place takes it, or would above the minimum', () => {
    expect(spendOffered(ok)).toBe(true)
    expect(spendOffered({ allowed: false, reason: 'below_minimum', availablePaise: 50000, usablePaise: 0, minPurchasePaise: 100000 })).toBe(true)
    expect(spendOffered({ allowed: false, reason: 'avenue_off', availablePaise: 0, usablePaise: 0 })).toBe(false)
    expect(spendOffered({ allowed: false, reason: 'wallet_system_off', availablePaise: 0, usablePaise: 0 })).toBe(false)
    expect(spendOffered({ allowed: false, reason: 'no_cashback', availablePaise: 0, usablePaise: 0 })).toBe(false)
    expect(spendOffered(null)).toBe(false)
  })

  it("the line is the quote's word: the usable share, or the minimum that unlocks it", () => {
    expect(spendLine(ok)).toBe('₹295 of your ₹500 cashback goes on this.')
    expect(spendLine({ allowed: false, reason: 'below_minimum', availablePaise: 50000, minPurchasePaise: 100000 })).toBe('Cashback can be used on purchases of ₹1,000 or more.')
    expect(spendLine({ allowed: false, reason: 'avenue_off' })).toBeNull()
    expect(spendLine(null)).toBeNull()
  })

  it('the cashback part is the usable figure when the switch is on, never more than the purchase, nothing when off or refused', () => {
    expect(cashbackPart(ok, true, 59000)).toBe(29500)
    expect(cashbackPart({ ...ok, usablePaise: 100000 }, true, 59000)).toBe(59000)
    expect(cashbackPart(ok, false, 59000)).toBe(0)
    expect(cashbackPart({ allowed: false, reason: 'below_minimum', availablePaise: 50000, usablePaise: 0 }, true, 59000)).toBe(0)
    expect(cashbackPart(null, true, 59000)).toBe(0)
  })
})
