import { create } from 'zustand'
import { STEPS, WALLET_TOUR_STEPS } from '../components/tour/walletTourSteps.js'

/**
 * Wallet walkthrough state (F&B Part 5, 16 Nov 2026). The overlay
 * (components/tour/WalletTour.jsx) reads `step`; the wallet pages mark their
 * elements with data-tour and report what is really happening here, so the
 * tour follows what the attendee does rather than a fixed script. Completion
 * is remembered per device in localStorage; an account-level flag is a later
 * backend addition.
 */

const KEY = 'cirkle.walletTour'
const TOPUP_PATH = '/wallet/top-up'
const WALLET_PATH = '/wallet'

function readSaved() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {}
  } catch {
    return {}
  }
}
function save(patch) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readSaved(), ...patch }))
  } catch {
    /* private mode or storage blocked: the tour simply shows again next time */
  }
}

const emptyPage = { eventChosen: false, amountValid: false, paying: false, finished: false }
const idle = { active: false, variant: null, step: null, paused: false, page: emptyPage, pathname: '' }

export const useTourStore = create((set, get) => ({
  ...idle,
  requested: false, // a replay asked for from Profile → Help and support

  // The wallet page calls this once it knows whether an event is live.
  maybeStart: ({ hasLiveEvent }) => {
    const s = get()
    if (s.active) return
    const variant = hasLiveEvent ? 'full' : 'short'
    if (s.requested) {
      set({ requested: false })
      return s.start(variant)
    }
    const saved = readSaved()
    if (saved.resume && STEPS[saved.resume]) {
      // The payment went through but the app was closed before the last steps.
      return set({ active: true, variant: 'full', step: saved.resume, paused: false, page: emptyPage })
    }
    if (saved.completedAt) return
    s.start(variant)
  },

  start: (variant) => set({ active: true, variant, step: WALLET_TOUR_STEPS[variant][0], paused: false, page: emptyPage }),

  next: () => {
    const { variant, step } = get()
    const order = WALLET_TOUR_STEPS[variant] ?? []
    const i = order.indexOf(step)
    if (i < 0 || i === order.length - 1) return get().complete()
    set({ step: order[i + 1], paused: false })
  },

  skip: () => get().complete(),

  complete: () => {
    save({ completedAt: new Date().toISOString(), resume: null })
    set({ ...idle })
  },

  requestStart: () => set({ requested: true }),

  // The Add money page reports its real state on every change.
  report: (page) => {
    set({ page: { ...emptyPage, ...page } })
    get().reconcile()
  },

  // The overlay reports the route. Leaving the Add money page forgets its
  // state, except that a finished payment is remembered until the tour ends.
  onRoute: (pathname) => {
    const { page } = get()
    set({ pathname, page: pathname === TOPUP_PATH ? page : { ...emptyPage, finished: page.finished } })
    get().reconcile()
  },

  // One place decides the step from what is known: the route and the page's
  // state. Tapping Add money moves on; backing out returns; an auto-picked
  // event skips its step; a valid amount moves to Pay; Razorpay's own screen
  // pauses the overlay; a finished payment jumps to the closing steps.
  reconcile: () => {
    const { active, step, page, pathname, paused } = get()
    if (!active) return
    let s = step
    let pause = false
    if (page.finished && s !== 'finish-balance' && s !== 'qr') {
      save({ resume: 'finish-balance' })
      s = 'finish-balance'
    } else {
      if (s === 'add-money' && pathname === TOPUP_PATH) s = 'event'
      if ((s === 'event' || s === 'amount' || s === 'pay') && pathname === WALLET_PATH) s = 'add-money'
      if (s === 'event' && page.eventChosen) s = 'amount'
      if (s === 'amount' && page.amountValid) s = 'pay'
      if (s === 'pay' && !page.amountValid && !page.paying) s = 'amount'
      pause = s === 'pay' && page.paying
    }
    if (s !== step || pause !== paused) set({ step: s, paused: pause })
  },

  reset: () => set({ ...idle, requested: false }),
}))
