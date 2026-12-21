import { describe, it, expect, vi, beforeEach } from 'vitest'

// The browsing city (PUBLIC-BROWSING.md, decision 1): a member starts in
// their profile city; a guest in the city they last picked on this device,
// else the server's default. A guest's pick is remembered on the device, a
// member's is per session.

const get = vi.fn()
vi.mock('../lib/api.js', () => ({ api: { get: (...a) => get(...a) } }))
const fetchProfile = vi.fn()
vi.mock('./profileStore.js', () => ({ useProfileStore: { getState: () => ({ fetchProfile }) } }))

import { useAuthStore } from './authStore.js'
import { useCityStore } from './cityStore.js'

const CITIES = {
  cities: [
    { id: 'del', name: 'Delhi NCR' },
    { id: 'kol', name: 'Kolkata' },
  ],
  defaultCityId: 'kol',
}

beforeEach(() => {
  get.mockReset()
  fetchProfile.mockReset()
  localStorage.clear()
  useAuthStore.getState().clearToken()
  useCityStore.getState().reset()
  get.mockResolvedValue(CITIES)
})

describe('cityStore', () => {
  it("a guest starts in the server's default city and never asks for a profile", async () => {
    await useCityStore.getState().ensureLoaded()
    expect(useCityStore.getState().activeCityId).toBe('kol')
    expect(useCityStore.getState().cities).toHaveLength(2)
    expect(fetchProfile).not.toHaveBeenCalled()
    expect(get).toHaveBeenCalledWith('/reference/cities', { auth: false })
  })

  it('a guest who switched city is remembered on the device', async () => {
    await useCityStore.getState().ensureLoaded()
    useCityStore.getState().setActiveCityId('del')
    expect(localStorage.getItem('cirkle-guest-city')).toBe('del')
    useCityStore.getState().reset()
    await useCityStore.getState().ensureLoaded()
    expect(useCityStore.getState().activeCityId).toBe('del')
  })

  it("a member browses their profile city; switching is per session, not remembered", async () => {
    useAuthStore.getState().setToken('test-token')
    fetchProfile.mockResolvedValue({ cityId: 'del' })
    await useCityStore.getState().ensureLoaded()
    expect(useCityStore.getState().activeCityId).toBe('del')
    expect(fetchProfile).toHaveBeenCalledTimes(1)
    useCityStore.getState().setActiveCityId('kol')
    expect(useCityStore.getState().activeCityId).toBe('kol')
    expect(localStorage.getItem('cirkle-guest-city')).toBeNull()
  })

  it('a member with no profile city yet falls back like a guest', async () => {
    useAuthStore.getState().setToken('test-token')
    fetchProfile.mockResolvedValue({ cityId: null })
    localStorage.setItem('cirkle-guest-city', 'del')
    await useCityStore.getState().ensureLoaded()
    expect(useCityStore.getState().activeCityId).toBe('del')
  })
})
