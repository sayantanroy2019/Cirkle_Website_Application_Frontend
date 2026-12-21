import { useEffect } from 'react'
import { create } from 'zustand'
import { api } from '../lib/api.js'
import { useProfileStore } from './profileStore.js'
import { useAuthStore } from './authStore.js'
import { readGuestCityId, writeGuestCityId } from '../lib/guestCity.js'

// Active browsing city + the city catalogue. Defaults to the user's profile
// city; changing it only affects the browsing filter, not the saved profile.
//
// A GUEST (PUBLIC-BROWSING.md, decision 1) browses too: the city they last
// picked on this device, else the server's default — the city with the most
// upcoming events, so a visitor from Instagram sees a full catalogue. No
// profile is fetched for a guest: there is none, and the 401 would be noise.
export const useCityStore = create((set, get) => ({
  cities: [],
  activeCityId: '',
  isLoading: false,
  loaded: false,

  // Load the city list once, and default the active city from the shared
  // profile store (no separate /profile/me fetch here).
  ensureLoaded: async () => {
    if (get().loaded || get().isLoading) return
    set({ isLoading: true })
    try {
      const token = useAuthStore.getState().token
      const [profile, citiesRes] = await Promise.all([
        token ? useProfileStore.getState().fetchProfile() : Promise.resolve(null),
        api.get('/reference/cities', { auth: false }),
      ])
      set({
        cities: citiesRes.cities,
        activeCityId: profile?.cityId ?? readGuestCityId() ?? citiesRes.defaultCityId ?? '',
        loaded: true,
      })
    } catch {
      /* consumers degrade gracefully to empty */
    } finally {
      set({ isLoading: false })
    }
  },

  setActiveCityId: (id) => {
    // Remembered on the device for a guest only: it is what sign-up skips
    // the city screen with, and where they start next visit. A member's
    // browsing choice stays per session, as before — their profile city is
    // the default.
    if (!useAuthStore.getState().token) writeGuestCityId(id)
    set({ activeCityId: id })
  },

  reset: () => set({ cities: [], activeCityId: '', isLoading: false, loaded: false }),
}))

// Drop-in replacement for the old context hook. Triggers the one-time load and
// returns the same shape, including the derived active city name.
export function useActiveCity() {
  const cities = useCityStore((s) => s.cities)
  const activeCityId = useCityStore((s) => s.activeCityId)
  const isLoading = useCityStore((s) => s.isLoading)
  const setActiveCityId = useCityStore((s) => s.setActiveCityId)
  const ensureLoaded = useCityStore((s) => s.ensureLoaded)

  useEffect(() => {
    ensureLoaded()
  }, [ensureLoaded])

  const activeCityName = cities.find((c) => c.id === activeCityId)?.name ?? ''

  return { cities, activeCityId, activeCityName, setActiveCityId, isLoading }
}
