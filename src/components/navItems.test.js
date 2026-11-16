import { describe, it, expect } from 'vitest'
import { NAV_ITEMS } from './navItems.js'

// The footer tabs (and the desktop top nav): Home · Wallet · Tickets · Profile.
// My Groups is parked (16 Nov 2026) and the Wallet tab took its slot, pointing
// at the same My Wallet page the wallet icon in the top bar opens.

describe('NAV_ITEMS', () => {
  it('has Wallet in My Groups’ old slot, pointing at /wallet', () => {
    expect(NAV_ITEMS.map((i) => i.label)).toEqual(['Home', 'Wallet', 'Tickets', 'Profile'])
    expect(NAV_ITEMS[1].to).toBe('/wallet')
  })

  it('no longer routes to /groups', () => {
    expect(NAV_ITEMS.some((i) => i.to === '/groups')).toBe(false)
  })
})
