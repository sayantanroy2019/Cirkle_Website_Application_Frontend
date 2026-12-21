import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

// Post a plan · step 3 (PLANS.md §4.3, decisions 13–15, 37): the server's
// quote drives the breakdown (token × party + GST), Pay creates the draft and
// opens Razorpay, the verify relay publishes, a dismissed checkout is a
// cancellation, and a stale client's profile_incomplete opens the gate.

const quotePosting = vi.fn()
const createPlan = vi.fn()
const verifyPlanPayment = vi.fn()
const pollPlanUntilLive = vi.fn()
vi.mock('../../lib/plans.js', async (importOriginal) => {
  const mod = await importOriginal()
  return {
    ...mod,
    quotePosting: (...a) => quotePosting(...a),
    createPlan: (...a) => createPlan(...a),
    verifyPlanPayment: (...a) => verifyPlanPayment(...a),
    pollPlanUntilLive: (...a) => pollPlanUntilLive(...a),
    getPlanSettings: vi.fn(async () => ({ tokenPaise: 20000, gstPercentage: 18, limits: {} })),
  }
})
// vi.mock factories are hoisted, so the class lives inside the factory and
// the tests import it back from the mocked module.
vi.mock('../../lib/api.js', () => ({
  api: {},
  ApiError: class ApiError extends Error {
    constructor(message, status, data) { super(message); this.status = status; this.data = data; this.code = data?.error ?? null }
  },
}))
const openRazorpayCheckout = vi.fn()
vi.mock('../../lib/payment.js', () => ({ openRazorpayCheckout: (...a) => openRazorpayCheckout(...a) }))
vi.mock('../../store/profileStore.js', () => ({
  useProfileStore: (selector) => selector({ profile: { firstName: 'Riya', lastName: 'S', email: 'r@example.com', photos: [] }, fetchProfile: () => {} }),
}))
vi.mock('../../components/CompleteProfileDialog.jsx', () => ({ default: ({ message }) => <p>GATE: {message}</p> }))

import { ApiError } from '../../lib/api.js'
import { usePlansStore, EMPTY_DRAFT } from '../../store/plansStore.js'
import { PostPlanPay } from './PostPlanPay.jsx'

const venue = { id: 'v1', name: 'Third Wave', area: 'Indiranagar', city: { id: 'blr', name: 'Bengaluru' }, mapUrl: null, discountTiers: [], maxDiscountPct: 0 }
const pad = (n) => String(n).padStart(2, '0')
const inDays = (n) => { const d = new Date(Date.now() + n * 86400000); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const draft = { ...EMPTY_DRAFT, venue, name: 'Coffee and board games', description: 'Slow Saturday evening.', accessType: 'open', partySize: 3, date: inDays(2), startTime: '19:00' }
const quote = { people: 3, tokenPaise: 20000, gstPercentage: 18, basePricePaise: 60000, gstPaise: 10800, totalPaise: 70800 }
const livePlan = { id: 'p1', status: 'live', name: 'Coffee and board games', posting: { totalPaise: 70800 } }
const order = { razorpayOrderId: 'order_1', razorpayKeyId: 'rzp_test', amount: 70800, currency: 'INR' }

function renderPay() {
  return render(
    <MemoryRouter initialEntries={['/plans/new/pay']}>
      <Routes>
        <Route path="/plans/new/details" element={<p>STEP 2</p>} />
        <Route path="/plans/new/pay" element={<PostPlanPay />} />
        <Route path="/plans/new/live/:id" element={<p>LIVE PAGE</p>} />
        <Route path="/plans" element={<p>MY PLANS</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  for (const m of [quotePosting, createPlan, verifyPlanPayment, pollPlanUntilLive, openRazorpayCheckout]) m.mockReset()
  quotePosting.mockResolvedValue({ quote })
  usePlansStore.setState({ draft: { ...draft }, settings: null, plansById: {} })
})

describe('Post a plan · pay', () => {
  it('shows the plan as others see it and the server-priced breakdown', async () => {
    renderPay()
    expect(screen.getByText('Coffee and board games')).toBeInTheDocument()
    expect(screen.getByText('3 going · You + 2 friends')).toBeInTheDocument()
    expect(await screen.findByText('Token × 3 people')).toBeInTheDocument()
    expect(screen.getByText('₹600')).toBeInTheDocument()
    expect(screen.getByText('GST (18%)')).toBeInTheDocument()
    expect(screen.getByText('₹108')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pay ₹708 to post' })).toBeEnabled()
    expect(quotePosting).toHaveBeenCalledWith(3)
  })

  it('pays: creates the draft from the form, opens Razorpay, verifies, lands on the live page', async () => {
    createPlan.mockResolvedValue({ plan: { id: 'p1', status: 'draft' }, order })
    openRazorpayCheckout.mockResolvedValue({ razorpay_order_id: 'order_1', razorpay_payment_id: 'pay_1', razorpay_signature: 'sig' })
    verifyPlanPayment.mockResolvedValue({ plan: livePlan })
    renderPay()
    await userEvent.click(await screen.findByRole('button', { name: 'Pay ₹708 to post' }))
    await waitFor(() => expect(screen.getByText('LIVE PAGE')).toBeInTheDocument())

    expect(createPlan).toHaveBeenCalledTimes(1)
    const body = createPlan.mock.calls[0][0]
    expect(body).toMatchObject({ venueId: 'v1', name: 'Coffee and board games', accessType: 'open', partySize: 3, endsAt: null })
    expect(typeof body.startsAt).toBe('string')
    expect(openRazorpayCheckout).toHaveBeenCalledWith(expect.objectContaining({ order, prefill: expect.objectContaining({ name: 'Riya S' }) }))
    expect(verifyPlanPayment).toHaveBeenCalledWith('p1', expect.objectContaining({ razorpay_payment_id: 'pay_1' }))
    expect(usePlansStore.getState().plansById.p1.status).toBe('live')
    // The draft is cleared by the success page on mount, not here (see goLive).
  })

  it('a dismissed checkout is a cancellation, not an error', async () => {
    createPlan.mockResolvedValue({ plan: { id: 'p1', status: 'draft' }, order })
    openRazorpayCheckout.mockRejectedValue({ dismissed: true })
    renderPay()
    await userEvent.click(await screen.findByRole('button', { name: 'Pay ₹708 to post' }))
    expect(await screen.findByText('Payment cancelled. You can try again.')).toBeInTheDocument()
    expect(verifyPlanPayment).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Pay ₹708 to post' })).toBeEnabled()
  })

  it('falls back to polling when the relay fails, then waits on the webhook', async () => {
    createPlan.mockResolvedValue({ plan: { id: 'p1', status: 'draft' }, order })
    openRazorpayCheckout.mockResolvedValue({ razorpay_order_id: 'order_1', razorpay_payment_id: 'pay_1', razorpay_signature: 'sig' })
    verifyPlanPayment.mockRejectedValue(new ApiError('relay down', 500))
    pollPlanUntilLive.mockResolvedValue(null)
    renderPay()
    await userEvent.click(await screen.findByRole('button', { name: 'Pay ₹708 to post' }))
    expect(await screen.findByText(/We’re confirming this payment/)).toBeInTheDocument()
    expect(pollPlanUntilLive).toHaveBeenCalledWith('p1')
    await userEvent.click(screen.getByRole('button', { name: 'Go to My Plans' }))
    expect(screen.getByText('MY PLANS')).toBeInTheDocument()
  })

  it('a profile_incomplete refusal opens the gate instead of an error', async () => {
    createPlan.mockRejectedValue(new ApiError('Complete your profile to continue.', 403, { error: 'profile_incomplete' }))
    renderPay()
    await userEvent.click(await screen.findByRole('button', { name: 'Pay ₹708 to post' }))
    expect(await screen.findByText(/GATE:/)).toBeInTheDocument()
    expect(openRazorpayCheckout).not.toHaveBeenCalled()
  })

  it('a pilot_waitlist refusal shows the waitlist popup and Got it leads back to My Plans', async () => {
    createPlan.mockRejectedValue(new ApiError('Posting plans is open to a small pilot group right now.', 403, { error: 'pilot_waitlist', alreadyWaitlisted: true }))
    renderPay()
    await userEvent.click(await screen.findByRole('button', { name: 'Pay ₹708 to post' }))
    expect(await screen.findByRole('heading', { name: 'You’re already on the waitlist' })).toBeInTheDocument()
    expect(openRazorpayCheckout).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Got it' }))
    expect(screen.getByText('MY PLANS')).toBeInTheDocument()
  })

  it('with no details in the draft it goes back to step 2', () => {
    usePlansStore.setState({ draft: { ...EMPTY_DRAFT, venue } })
    renderPay()
    expect(screen.getByText('STEP 2')).toBeInTheDocument()
  })
})
