import { describe, it, expect } from 'vitest'
import { NAV_ITEMS } from './navItems.js'

// The footer tabs (and the desktop top nav): Home · My Plans · Wallet · Profile.
// My Groups is parked (16 Nov 2026). Plans slice 1 (Dec 2026) made My Plans a
// tab and moved My Tickets to a row on the Profile page; /tickets still exists.

describe('NAV_ITEMS', () => {
  it('is Home · My Plans · Wallet · Profile', () => {
    expect(NAV_ITEMS.map((i) => i.label)).toEqual(['Home', 'My Plans', 'Wallet', 'Profile'])
    expect(NAV_ITEMS[1].to).toBe('/plans')
    expect(NAV_ITEMS[2].to).toBe('/wallet')
  })

  it('no longer routes to /groups or /tickets from the footer', () => {
    expect(NAV_ITEMS.some((i) => i.to === '/groups')).toBe(false)
    expect(NAV_ITEMS.some((i) => i.to === '/tickets')).toBe(false)
  })
})
