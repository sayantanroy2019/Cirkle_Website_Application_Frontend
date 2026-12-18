import { create } from 'zustand'
import { listVenues, getPlanSettings } from '../lib/plans.js'

// Plans (PLANS.md) — what the three posting steps share, plus the small
// caches the flow reads more than once (the venue list, the token). The
// draft lives here so a user can go back and forth between steps without
// losing what they typed; it is cleared when the plan goes live or the user
// leaves the flow from step 1.
export const EMPTY_DRAFT = Object.freeze({
  venue: null,          // the picked partner venue, as /plans/venues returned it
  name: '',
  description: '',
  accessType: 'open',
  partySize: 1,
  date: '',             // "YYYY-MM-DD" (local)
  startTime: '',        // "HH:mm" (local)
  endTime: '',
})

export const usePlansStore = create((set, get) => ({
  draft: { ...EMPTY_DRAFT },
  setDraft: (patch) => set((s) => ({ draft: { ...s.draft, ...patch } })),
  clearDraft: () => set({ draft: { ...EMPTY_DRAFT } }),

  venues: null,
  viewerCityId: null,
  venuesError: '',
  fetchVenues: async ({ force = false } = {}) => {
    if (get().venues && !force) return get().venues
    try {
      const data = await listVenues()
      set({ venues: data.venues, viewerCityId: data.viewerCityId, venuesError: '' })
      return data.venues
    } catch (err) {
      set({ venuesError: err?.message || 'Could not load venues.' })
      return null
    }
  },

  settings: null,
  fetchSettings: async () => {
    if (get().settings) return get().settings
    try {
      const settings = await getPlanSettings()
      set({ settings })
      return settings
    } catch {
      return null
    }
  },

  // Plans this user has opened, by id — the detail page renders from here
  // first and refreshes quietly.
  plansById: {},
  putPlan: (plan) => set((s) => ({ plansById: { ...s.plansById, [plan.id]: plan } })),

  reset: () => set({ draft: { ...EMPTY_DRAFT }, venues: null, viewerCityId: null, venuesError: '', settings: null, plansById: {} }),
}))
