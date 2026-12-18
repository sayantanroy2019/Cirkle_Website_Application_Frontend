import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

// Join a plan (PLANS.md §7.1, decisions 15, 29, 47): the party counter
// re-prices through the server's quote, Pay creates the join order and opens
// Razorpay, the verify relay confirms and lands on "You're going", a
// dismissed checkout is a cancellation, already-a-member goes to the pass,
// and a member who lands here is sent to their pass.

const getPlan = vi.fn()
const quotePosting = vi.fn()
const joinPlan = vi.fn()
const verifyJoinPayment = vi.fn()
const pollPlanUntilMember = vi.fn()
vi.mock('../../lib/plans.js', async (importOriginal) => {
  const mod = await importOriginal()
  return {
    ...mod,
    getPlan: (...a) => getPlan(...a),
    quotePosting: (...a) => quotePosting(...a),
    joinPlan: (...a) => joinPlan(...a),
    verifyJoinPayment: (...a) => verifyJoinPayment(...a),
    pollPlanUntilMember: (...a) => pollPlanUntilMember(...a),
    getPlanSettings: vi.fn(async () => ({ tokenPaise: 20000, gstPercentage: 18, limits: {} })),
  }
})
vi.mock('../../lib/api.js', () => ({
  api: {},
  ApiError: class ApiError extends Error {
    constructor(message, status, data) { super(message); this.status = status; this.data = data; this.code = data?.error ?? null }
  },
}))
const openRazorpayCheckout = vi.fn()
vi.mock('../../lib/payment.js', () => ({ openRazorpayCheckout: (...a) => openRazorpayCheckout(...a) }))
vi.mock('../../store/profileStore.js', () => ({
  useProfileStore: (selector) => selector({ profile: { firstName: 'Zoya', lastName: 'K', email: 'z@example.com', photos: [] }, fetchProfile: () => {} }),
}))
vi.mock('../../components/CompleteProfileDialog.jsx', () => ({ default: ({ message }) => <p>GATE: {message}</p> }))

import { ApiError } from '../../lib/api.js'
import { usePlansStore } from '../../store/plansStore.js'
import { JoinPlan } from './JoinPlan.jsx'

const venue = { id: 'v1', name: 'Blue Tokai', area: 'Saket', mapUrl: null }
const city = { id: 'del', name: 'Delhi' }
const plan = {
  id: 'p1', name: 'Sunday brunch and board games', description: 'Lazy brunch, then Catan.', accessType: 'open',
  partySize: 3, headcount: 3, memberCount: 0, startsAt: '2026-12-21T07:30:00.000Z', endsAt: null, status: 'live', isPast: false,
  venue, city, discountTiers: [], maxDiscountPct: 0, discountPct: 0, poster: { id: 'u1', firstName: 'Arjun', age: 28, photoUrl: null },
  isPoster: false, isMember: false, editable: false, joinable: true, requestable: false,
  viewer: { isPoster: false, isMember: false, hasPass: false, passId: null, people: null, paidPaise: null }, members: [],
}
const quoteFor = (n) => ({ people: n, tokenPaise: 20000, gstPercentage: 18, basePricePaise: 20000 * n, gstPaise: Math.round(20000 * n * 0.18), totalPaise: 20000 * n + Math.round(20000 * n * 0.18) })
const order = { razorpayOrderId: 'order_j1', razorpayKeyId: 'rzp_test', amount: 47200, currency: 'INR' }
const joinedPlan = { ...plan, isMember: true, joinable: false, memberCount: 1, headcount: 5, viewer: { isPoster: false, isMember: true, hasPass: true, passId: 'pay1', people: 2, paidPaise: 47200 } }

function renderJoin() {
  return render(
    <MemoryRouter initialEntries={['/plans/p1/join']}>
      <Routes>
        <Route path="/plans" element={<p>MY PLANS</p>} />
        <Route path="/plans/:id" element={<p>PLAN PAGE</p>} />
        <Route path="/plans/:id/join" element={<JoinPlan />} />
        <Route path="/plans/:id/joined" element={<p>JOINED PAGE</p>} />
        <Route path="/plans/:id/pass" element={<p>PASS PAGE</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  for (const m of [getPlan, quotePosting, joinPlan, verifyJoinPayment, pollPlanUntilMember, openRazorpayCheckout]) m.mockReset()
  getPlan.mockResolvedValue({ plan })
  quotePosting.mockImplementation(async (n) => ({ quote: quoteFor(n) }))
  usePlansStore.setState({ plansById: {}, settings: null })
})

describe('Join a plan', () => {
  it('shows the plan, who is going, and the price for one — then re-prices for two', async () => {
    renderJoin()
    expect(await screen.findByText('Sunday brunch and board games')).toBeInTheDocument()
    expect(screen.getByText('3 going · Arjun and 2 friends')).toBeInTheDocument()
    expect(await screen.findByText('Token × 1 person')).toBeInTheDocument()
    expect(screen.getByText('₹200')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pay ₹236 to join' })).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'One more' }))
    expect(await screen.findByText('Token × 2 people')).toBeInTheDocument()
    await waitFor(() => expect(quotePosting).toHaveBeenLastCalledWith(2))
    expect(await screen.findByRole('button', { name: 'Pay ₹472 to join' })).toBeInTheDocument()
    expect(screen.getAllByText(/You \+ 1 friend/).length).toBeGreaterThan(0)   // the counter's caption and the note
  })

  it('Pay creates the join order for the party, opens Razorpay, verifies, and lands on You’re going', async () => {
    joinPlan.mockResolvedValue({ payment: { id: 'pay1', kind: 'join', status: 'created', people: 2 }, order })
    openRazorpayCheckout.mockResolvedValue({ razorpay_order_id: 'order_j1', razorpay_payment_id: 'pay_x', razorpay_signature: 'sig' })
    verifyJoinPayment.mockResolvedValue({ plan: joinedPlan })
    renderJoin()
    await screen.findByText('Token × 1 person')
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'One more' }))
    await user.click(await screen.findByRole('button', { name: 'Pay ₹472 to join' }))
    await waitFor(() => expect(joinPlan).toHaveBeenCalledWith('p1', { people: 2 }))
    expect(openRazorpayCheckout).toHaveBeenCalledWith(expect.objectContaining({ order }))
    await waitFor(() => expect(verifyJoinPayment).toHaveBeenCalledWith('p1', { razorpay_order_id: 'order_j1', razorpay_payment_id: 'pay_x', razorpay_signature: 'sig' }))
    expect(await screen.findByText('JOINED PAGE')).toBeInTheDocument()
    expect(usePlansStore.getState().plansById.p1.isMember).toBe(true)
  })

  it('a dismissed checkout is a cancellation, not an error', async () => {
    joinPlan.mockResolvedValue({ payment: {}, order })
    openRazorpayCheckout.mockRejectedValue({ dismissed: true })
    renderJoin()
    await screen.findByText('Token × 1 person')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Pay ₹236 to join' }))
    expect(await screen.findByText('Payment cancelled. You can try again.')).toBeInTheDocument()
    expect(verifyJoinPayment).not.toHaveBeenCalled()
  })

  it('a failed relay falls back to the webhook, then lands on You’re going', async () => {
    joinPlan.mockResolvedValue({ payment: {}, order })
    openRazorpayCheckout.mockResolvedValue({ razorpay_order_id: 'order_j1', razorpay_payment_id: 'pay_x', razorpay_signature: 'sig' })
    verifyJoinPayment.mockRejectedValue(new Error('network'))
    pollPlanUntilMember.mockResolvedValue(joinedPlan)
    renderJoin()
    await screen.findByText('Token × 1 person')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Pay ₹236 to join' }))
    expect(await screen.findByText('JOINED PAGE')).toBeInTheDocument()
    expect(pollPlanUntilMember).toHaveBeenCalledWith('p1')
  })

  it('already a member (a stale page) goes straight to the pass; an incomplete profile opens the gate', async () => {
    joinPlan.mockRejectedValueOnce(new ApiError('You are already going to this plan.', 409, { error: 'already_member' }))
    renderJoin()
    await screen.findByText('Token × 1 person')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Pay ₹236 to join' }))
    expect(await screen.findByText('PASS PAGE')).toBeInTheDocument()
  })

  it('a stale client without a profile is asked to complete it', async () => {
    joinPlan.mockRejectedValueOnce(new ApiError('Complete your profile to continue.', 403, { error: 'profile_incomplete' }))
    renderJoin()
    await screen.findByText('Token × 1 person')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Pay ₹236 to join' }))
    expect(await screen.findByText(/GATE: Complete your profile to join a plan/)).toBeInTheDocument()
  })

  it('a member who opens the join page is sent to their pass', async () => {
    getPlan.mockResolvedValue({ plan: joinedPlan })
    renderJoin()
    expect(await screen.findByText('PASS PAGE')).toBeInTheDocument()
    expect(joinPlan).not.toHaveBeenCalled()
  })
})
