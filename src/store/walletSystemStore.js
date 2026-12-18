import { create } from 'zustand'
import { ApiError } from '../lib/api.js'
import { getWalletSystems } from '../lib/walletSystems.js'

/**
 * Which wallet system the switch points at, and this user's cashback and
 * money (WALLETSHOPS.md §3). Fetched when the Wallet tab opens, cached
 * briefly, shared by the switch page, the cashback wallet and the guards on
 * the event wallet's sub-pages. Reset on login/logout (session.js).
 */
const FRESH_MS = 30 * 1000
const initial = { info: null, infoAt: 0, error: '' }
let inFlight = null

export const useWalletSystemStore = create((set, get) => ({
  ...initial,

  // Never throws — errors land in `error`.
  fetch: async ({ force = false } = {}) => {
    const { info, infoAt } = get()
    if (!force && info && Date.now() - infoAt < FRESH_MS) return info
    if (inFlight) return inFlight
    inFlight = getWalletSystems()
      .then((data) => {
        set({ info: data, infoAt: Date.now(), error: '' })
        return data
      })
      .catch((err) => {
        set({ error: err instanceof ApiError ? err.message : 'Could not load your wallet.' })
        return null
      })
      .finally(() => {
        inFlight = null
      })
    return inFlight
  },

  // Cashback moved (a payment, slices 2 and 3): the next open refetches.
  invalidate: () => set({ infoAt: 0 }),

  reset: () => set({ ...initial }),
}))
