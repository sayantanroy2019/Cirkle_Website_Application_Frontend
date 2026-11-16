import { describe, it, expect, beforeEach } from 'vitest'
import { useTourStore } from './tourStore.js'

// The wallet walkthrough follows what the attendee actually does (F&B Part 5,
// 16 Nov 2026): it starts once, moves on when the real thing happens, hides
// while Razorpay is open, finishes on the balance, and never nags again.

const s = () => useTourStore.getState()
const saved = () => JSON.parse(localStorage.getItem('cirkle.walletTour'))

beforeEach(() => {
  localStorage.clear()
  s().reset()
})

describe('wallet tour store', () => {
  it('starts the full tour on the first wallet open while an event is live', () => {
    s().maybeStart({ hasLiveEvent: true })
    expect(s().active).toBe(true)
    expect(s().variant).toBe('full')
    expect(s().step).toBe('balance')
  })

  it('starts the short tour when nothing is live', () => {
    s().maybeStart({ hasLiveEvent: false })
    expect(s().variant).toBe('short')
    expect(s().step).toBe('balance')
  })

  it('follows the attendee: Add money tapped → event auto-picked → amount typed → Pay → hidden during Razorpay → finishes on the balance and the QR', () => {
    s().maybeStart({ hasLiveEvent: true })
    s().onRoute('/wallet')
    s().next()
    expect(s().step).toBe('add-money')

    s().onRoute('/wallet/top-up') // Add money tapped
    expect(s().step).toBe('event')
    s().report({ eventChosen: true }) // one live event: already selected
    expect(s().step).toBe('amount')
    s().report({ eventChosen: true, amountValid: true })
    expect(s().step).toBe('pay')
    s().report({ eventChosen: true, amountValid: true, paying: true }) // Razorpay open
    expect(s().paused).toBe(true)
    s().report({ eventChosen: true, amountValid: true, finished: true })
    expect(s().step).toBe('finish-balance')
    expect(s().paused).toBe(false)
    expect(saved().resume).toBe('finish-balance')

    s().onRoute('/wallet') // Back to wallet
    expect(s().step).toBe('finish-balance')
    s().next()
    expect(s().step).toBe('qr')
    s().next()
    expect(s().active).toBe(false)
    expect(saved().completedAt).toBeTruthy()
    expect(saved().resume).toBeNull()
  })

  it('an amount made invalid again steps back from Pay to the amount', () => {
    s().maybeStart({ hasLiveEvent: true })
    s().next()
    s().onRoute('/wallet/top-up')
    s().report({ eventChosen: true, amountValid: true })
    expect(s().step).toBe('pay')
    s().report({ eventChosen: true, amountValid: false })
    expect(s().step).toBe('amount')
  })

  it('backing out of Add money returns the tour to the Add money step', () => {
    s().maybeStart({ hasLiveEvent: true })
    s().next()
    s().onRoute('/wallet/top-up')
    s().report({ eventChosen: true })
    expect(s().step).toBe('amount')
    s().onRoute('/wallet')
    expect(s().step).toBe('add-money')
  })

  it('skip completes it and it never starts again on its own', () => {
    s().maybeStart({ hasLiveEvent: true })
    s().skip()
    expect(s().active).toBe(false)
    expect(saved().completedAt).toBeTruthy()
    s().maybeStart({ hasLiveEvent: true })
    expect(s().active).toBe(false)
  })

  it('a replay asked for from Profile runs even after completion', () => {
    s().maybeStart({ hasLiveEvent: false })
    s().skip()
    s().requestStart()
    s().maybeStart({ hasLiveEvent: false })
    expect(s().active).toBe(true)
    expect(s().requested).toBe(false)
  })

  it('resumes at the closing steps if the app was closed right after paying', () => {
    s().maybeStart({ hasLiveEvent: true })
    s().next()
    s().onRoute('/wallet/top-up')
    s().report({ eventChosen: true, amountValid: true, finished: true })
    s().reset() // the app was closed
    s().maybeStart({ hasLiveEvent: true })
    expect(s().active).toBe(true)
    expect(s().step).toBe('finish-balance')
  })

  it('reports while no tour is active change nothing', () => {
    s().report({ eventChosen: true, amountValid: true })
    s().onRoute('/wallet/top-up')
    expect(s().active).toBe(false)
    expect(s().step).toBeNull()
  })
})
