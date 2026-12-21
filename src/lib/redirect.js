// Where to land after signing in, when the user arrived by deep link.
//
// sessionStorage, deliberately: OTP is a two-request flow with the code arriving
// in another app. People switch away, the tab gets evicted, they come back and
// finish. Component state and router state do not survive that — this is the
// single most likely way a deep link quietly loses its destination.
const KEY = 'cirkle-post-login-redirect'

// Only ever a same-origin path.
//
// A single leading slash, and specifically NOT "//" or "/\" — both are read as
// protocol-relative URLs by browsers, so "//evil.example" navigates off-site.
// A login flow that redirects to an attacker-chosen URL is the classic
// open-redirect, and this is exactly where it gets used against someone.
export function isSafeInternalPath(value) {
  return typeof value === 'string' && /^\/(?![/\\])/.test(value)
}

/**
 * First write wins.
 *
 * Now that every authenticated route is guarded, a logged-out user who taps a
 * ticket link and then wanders to /feed before signing in would hit a second
 * guard — and a plain setItem would overwrite the ticket with /feed, losing the
 * destination they were actually sent. The first place they tried to reach is
 * the one they meant.
 *
 * Safe against staleness because consumeRedirect() clears on every landing, so
 * a value can only outlive one sign-in if no sign-in happened.
 */
export function rememberRedirect(path) {
  if (!isSafeInternalPath(path)) return
  try {
    if (isSafeInternalPath(sessionStorage.getItem(KEY))) return
    sessionStorage.setItem(KEY, path)
  } catch {
    /* private mode / storage disabled — the deep link degrades to landing on Home */
  }
}

/**
 * Latest write wins — for an EXPLICIT tap (a guest's Log in button, Buy
 * ticket while browsing; PUBLIC-BROWSING.md). Each tap is a fresh
 * declaration of where to come back to, so a Log in from the shell a minute
 * ago must not pin the return to the home page once the person has tapped
 * Buy ticket on an event. rememberRedirect's first-write-wins is for the
 * guard bounce, where the first URL IS the intent; this is for the tap,
 * where the last one is. Same key, so one consumeRedirect() serves both.
 */
export function setRedirect(path) {
  if (!isSafeInternalPath(path)) return
  try {
    sessionStorage.setItem(KEY, path)
  } catch {
    /* private mode / storage disabled — the deep link degrades to landing on Home */
  }
}

/**
 * Reads and clears in one step. Consuming exactly once matters: a value left
 * behind means the next ordinary sign-in, days later, teleports the user to a
 * stale ticket instead of Home.
 *
 * Re-validates on the way out — sessionStorage is user-writable, so a value
 * that was safe when stored is not necessarily what comes back.
 */
export function consumeRedirect() {
  try {
    const value = sessionStorage.getItem(KEY)
    sessionStorage.removeItem(KEY)
    return isSafeInternalPath(value) ? value : null
  } catch {
    return null
  }
}

/**
 * Where to land after COMPLETING the deferred profile steps — a separate key
 * from the login redirect above, deliberately.
 *
 * Sharing the login key caused two bugs: first-write-wins pinned every
 * completion to a stale earlier destination, and an abandoned attempt's
 * value leaked into the NEXT login (sessionStorage outlives the session
 * server-side), landing a brand-new user on the dead user's return page.
 *
 * Rules for this key: latest write wins (each tap of an entry point is a
 * fresh declaration of intent), consumed by the walkthrough ahead of the
 * login redirect, and cleared on every login/logout (resetUserStores) so it
 * can never cross accounts.
 */
const COMPLETION_KEY = 'cirkle-completion-return'

export function setCompletionReturn(path) {
  if (!isSafeInternalPath(path)) return
  try {
    sessionStorage.setItem(COMPLETION_KEY, path)
  } catch {
    /* private mode / storage disabled — completion degrades to landing on Home */
  }
}

export function consumeCompletionReturn() {
  try {
    const value = sessionStorage.getItem(COMPLETION_KEY)
    sessionStorage.removeItem(COMPLETION_KEY)
    return isSafeInternalPath(value) ? value : null
  } catch {
    return null
  }
}

export function clearCompletionReturn() {
  try {
    sessionStorage.removeItem(COMPLETION_KEY)
  } catch {
    /* nothing to do */
  }
}

export function clearRedirect() {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    /* nothing to do */
  }
}
