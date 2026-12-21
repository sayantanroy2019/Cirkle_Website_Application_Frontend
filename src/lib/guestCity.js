import { api } from './api.js'

// Where a GUEST browses (PUBLIC-BROWSING.md, decision 1).
//
// A member browses their profile city. A guest has no profile, so the city
// they pick while browsing lives on the device — localStorage, not
// sessionStorage, because the gap between a first look and the sign-up is
// days, not minutes. It is also what lets sign-up skip the city screen:
// the question was already answered.
const KEY = 'cirkle-guest-city'

export function readGuestCityId() {
  try {
    return localStorage.getItem(KEY) || null
  } catch {
    return null
  }
}

export function writeGuestCityId(id) {
  try {
    if (id) localStorage.setItem(KEY, id)
    else localStorage.removeItem(KEY)
  } catch {
    /* private mode / storage disabled — the choice lasts the session only */
  }
}

/**
 * Sign-up (OtpVerification): a city picked while browsing answers the city
 * screen, so a new user goes phone → OTP → straight to where they were.
 * Resolves true once the city is saved on the profile; false means there
 * was no browsing city, or saving failed, and the screen has to ask.
 */
export async function adoptGuestCity() {
  const cityId = readGuestCityId()
  if (!cityId) return false
  try {
    await api.patch('/onboarding/city', { cityId })
    return true
  } catch {
    return false
  }
}
