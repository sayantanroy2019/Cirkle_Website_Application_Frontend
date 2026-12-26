import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

// Pay bill (PLANS.md §7.5): the bill the venue entered and what is left,
// the amount defaulting to what is left, the discount locked until every
// pass is scanned and applied with one tap once unlocked, the Razorpay
// round trip to the Payments page.

const getPlan = vi.fn()
const getPlanBill = vi.fn()
const payBill = vi.fn()
const verifyBillPayment = vi.fn()
vi.mock('../../lib/plans.js', async (importOriginal) => {
  const mod = await importOriginal()
  return {
    ...mod,
    getPlan: (...a) => getPlan(...a),
    getPlanBill: (...a) => getPlanBill(...a),
    payBill: (...a) => payBill(...a),
    verifyBillPayment: (...a) => verifyBillPayment(...a),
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
const getCashbackQuote = vi.fn()
vi.mock('../../lib/walletSystems.js', () => ({ getCashbackQuote: (...a) => getCashbackQuote(...a) }))
vi.mock('../../store/profileStore.js', () => ({ useProfileStore: (sel) => sel({ profile: { firstName: 'Sam' }, fetchProfile: () => {} }) }))

import { usePlansStore } from '../../store/plansStore.js'
import { PayBill } from './PayBill.jsx'

const plan = { id: 'p1', name: 'Sunday brunch', venue: { id: 'v1', name: 'Blue Tokai', area: 'Saket' }, city: { id: 'del', name: 'Delhi' }, headcount: 5, viewer: { hasPass: true } }
const passes = [
  { passId: 'a', firstName: 'Arjun', people: 3, kind: 'post', scanned: true, isViewer: false },
  { passId: 'b', firstName: 'Sam', people: 2, kind: 'join', scanned: false, isViewer: true },
]
const bill = (over = {}) => ({
  billPaise: 300000, billEnteredAt: '2026-12-21T15:00:00.000Z', billSettledAt: null, settled: false, headcount: 5, discountPct: 20,
  partiesTotal: 2, partiesScanned: 1, discountUnlocked: false, allScanned: false, grossPaidPaise: 100000, discountPaise: 0, paidPaise: 100000,
  paymentCount: 1, remainingPaise: 200000, differencePaise: 200000, passes, payments: [{ id: 'bp1', firstName: 'Arjun', grossPaise: 100000, discountPct: 0, discountPaise: 0, chargedPaise: 100000, isViewer: false }],
  ...over,
})

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/plans/p1/bill']}>
      <Routes>
        <Route path="/plans/:id" element={<p>PLAN PAGE</p>} />
        <Route path="/plans/:id/bill" element={<PayBill />} />
        <Route path="/plans/:id/payments" element={<p>PAYMENTS PAGE</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  getPlan.mockReset(); getPlanBill.mockReset(); payBill.mockReset(); verifyBillPayment.mockReset(); openRazorpayCheckout.mockReset(); getCashbackQuote.mockReset()
  getPlan.mockResolvedValue({ plan })
  getCashbackQuote.mockResolvedValue({ quote: null })
  usePlansStore.setState({ plansById: {} })
})

describe('Pay bill', () => {
  it('shows the bill and what is left, defaults the amount to it, and keeps the discount locked with the scans listed', async () => {
    getPlanBill.mockResolvedValue({ bill: bill() })
    renderPage()
    expect(await screen.findByText('Left to pay')).toBeInTheDocument()
    expect(screen.getByLabelText('How much are you paying?')).toHaveValue('2000')
    expect(screen.getByText(/20% group discount/)).toBeInTheDocument()
    expect(screen.getByText(/· locked/)).toBeInTheDocument()
    expect(screen.getByText(/1 of 2 passes scanned/)).toBeInTheDocument()
    expect(screen.getByText('Sam (you) · party of 2')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Apply discount' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Pay ₹2,000' })).toBeEnabled()
  })

  it('once unlocked, Apply discount takes it off the total; paying goes through Razorpay to Bill paid', async () => {
    getPlanBill.mockResolvedValue({ bill: bill({ partiesScanned: 2, discountUnlocked: true, allScanned: true, passes: passes.map((p) => ({ ...p, scanned: true })) }) })
    payBill.mockResolvedValue({ payment: { id: 'bp2', grossPaise: 200000, discountPct: 20, discountPaise: 40000, chargedPaise: 160000, status: 'created' }, order: { razorpayOrderId: 'order_1', amount: 160000 } })
    openRazorpayCheckout.mockResolvedValue({ razorpay_order_id: 'order_1', razorpay_payment_id: 'pay_1', razorpay_signature: 'sig' })
    verifyBillPayment.mockResolvedValue({
      payment: { id: 'bp2', grossPaise: 200000, discountPct: 20, discountPaise: 40000, chargedPaise: 160000, status: 'paid' },
      bill: bill({ grossPaidPaise: 300000, discountPaise: 40000, paidPaise: 260000, remainingPaise: 0, differencePaise: 0 }),
    })
    renderPage()
    const apply = await screen.findByRole('button', { name: 'Apply discount' })
    expect(apply).toBeEnabled()
    const user = userEvent.setup()
    await user.click(apply)
    expect(screen.getByRole('button', { name: 'Discount applied' })).toBeInTheDocument()
    expect(screen.getByText('− ₹400')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Pay ₹1,600' }))
    await waitFor(() => expect(payBill).toHaveBeenCalledWith('p1', { amountPaise: 200000, applyDiscount: true, useCashback: false }))
    expect(await screen.findByText('PAYMENTS PAGE')).toBeInTheDocument()   // the figures are the Payments page's own tests
    expect(screen.queryByRole('button', { name: 'Pay more' })).not.toBeInTheDocument()
  })

  it('before the venue enters the bill the member types the amount; a settled bill offers nothing to pay', async () => {
    getPlanBill.mockResolvedValue({ bill: bill({ billPaise: null, billEnteredAt: null, remainingPaise: null, differencePaise: null, grossPaidPaise: 0, paidPaise: 0, paymentCount: 0, payments: [] }) })
    const first = renderPage()
    expect(await screen.findByText('The venue hasn’t entered the bill yet')).toBeInTheDocument()
    expect(screen.getByLabelText('How much are you paying?')).toHaveValue('')
    expect(screen.getByRole('button', { name: /^Pay/ })).toBeDisabled()
    await userEvent.setup().type(screen.getByLabelText('How much are you paying?'), '750')
    expect(screen.getByRole('button', { name: 'Pay ₹750' })).toBeEnabled()
    first.unmount()

    getPlanBill.mockResolvedValue({ bill: bill({ settled: true, billSettledAt: '2026-12-21T17:00:00.000Z', grossPaidPaise: 300000, paidPaise: 300000, remainingPaise: 0, differencePaise: 0 }) })
    renderPage()
    expect(await screen.findByText('Bill settled')).toBeInTheDocument()
    expect(screen.queryByLabelText('How much are you paying?')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Back to the plan' })).toBeInTheDocument()
  })

  it('an outsider is told the page is only for people going', async () => {
    const { ApiError } = await import('../../lib/api.js')
    getPlanBill.mockRejectedValue(new ApiError('Only people going to this plan can see its bill.', 403, { error: 'not_in_plan' }))
    renderPage()
    expect(await screen.findByText('Only for people going')).toBeInTheDocument()
  })
})

describe('Pay bill · cashback (WALLETSHOPS.md §4A.2)', () => {
  it("says what this payment earns under the total — the venue's rule on what is charged — and nothing without a rule", async () => {
    getPlan.mockResolvedValue({ plan: { ...plan, venue: { ...plan.venue, cashback: { type: 'flat', amountPaise: 5000 } } } })
    getPlanBill.mockResolvedValue({ bill: bill() })
    const first = renderPage()
    expect(await screen.findByText('Left to pay')).toBeInTheDocument()
    // ₹2,000 left, paid in full: the flat ₹50.
    expect(await screen.findByText('You earn ₹50 back as Cirkle cashback on this payment.')).toBeInTheDocument()
    // ₹30 of it: capped at what is paid.
    await userEvent.setup().clear(screen.getByLabelText('How much are you paying?'))
    await userEvent.setup().type(screen.getByLabelText('How much are you paying?'), '30')
    expect(screen.getByText('You earn ₹30 back as Cirkle cashback on this payment.')).toBeInTheDocument()
    first.unmount()

    getPlan.mockResolvedValue({ plan })
    usePlansStore.setState({ plansById: {} })
    renderPage()
    expect(await screen.findByText('Left to pay')).toBeInTheDocument()
    expect(screen.queryByText(/Cirkle cashback/)).not.toBeInTheDocument()
  })
})

// Paying the bill with Cirkle cashback (WALLETSHOPS.md §4A.3, decisions 13
// and 14): the poster is quoted under the host switch and everyone else under
// the joiner's; on, the split shows and the payment asks for cashback; a
// wholly covered share skips Razorpay; what is earned is on the money part.
describe('Pay bill — paying with cashback (WALLETSHOPS.md §4A.3)', () => {
  const allowed = { allowed: true, reason: 'ok', availablePaise: 150000, usablePaise: 100000, capPercent: 50, minPurchasePaise: 0 }

  it('quotes the joiner for the amount being paid, shows the split when on, and asks for cashback', async () => {
    getPlanBill.mockResolvedValue({ bill: bill() })
    getCashbackQuote.mockResolvedValue({ quote: allowed })
    payBill.mockResolvedValue({
      payment: { id: 'bp2', grossPaise: 200000, discountPct: 0, discountPaise: 0, chargedPaise: 200000, cashbackPaise: 100000, moneyPaise: 100000, status: 'created' },
      order: { razorpayOrderId: 'order_1', amount: 100000, currency: 'INR' }, paid: false,
    })
    openRazorpayCheckout.mockResolvedValue({ razorpay_order_id: 'order_1', razorpay_payment_id: 'pay_1', razorpay_signature: 'sig' })
    verifyBillPayment.mockResolvedValue({ payment: { id: 'bp2', chargedPaise: 200000, cashbackPaise: 100000, status: 'paid' }, bill: bill({ paidPaise: 300000, remainingPaise: 0 }) })
    renderPage()
    const toggle = await screen.findByRole('switch', { name: /Use Cirkle cashback/ })
    await waitFor(() => expect(getCashbackQuote).toHaveBeenCalledWith('planJoiner', 200000))
    expect(screen.getByText('₹1,000 of your ₹1,500 cashback goes on this.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pay ₹2,000' })).toBeInTheDocument()

    const user = userEvent.setup()
    await user.click(toggle)
    expect(screen.getByText('− ₹1,000')).toBeInTheDocument()
    expect(screen.getByText('You pay now')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Pay ₹1,000' }))
    await waitFor(() => expect(payBill).toHaveBeenCalledWith('p1', { amountPaise: 200000, applyDiscount: false, useCashback: true }))
    await waitFor(() => expect(openRazorpayCheckout).toHaveBeenCalledWith(expect.objectContaining({ order: expect.objectContaining({ amount: 100000 }) })))
    expect(await screen.findByText('PAYMENTS PAGE')).toBeInTheDocument()
  })

  it('the poster is quoted under the host switch', async () => {
    getPlan.mockResolvedValue({ plan: { ...plan, isPoster: true } })
    getPlanBill.mockResolvedValue({ bill: bill() })
    renderPage()
    await waitFor(() => expect(getCashbackQuote).toHaveBeenCalledWith('planHost', 200000))
  })

  it('a share covered wholly by cashback is paid without Razorpay', async () => {
    getPlanBill.mockResolvedValue({ bill: bill() })
    getCashbackQuote.mockResolvedValue({ quote: { ...allowed, usablePaise: 200000, availablePaise: 250000, capPercent: 100 } })
    payBill.mockResolvedValue({
      payment: { id: 'bp3', chargedPaise: 200000, cashbackPaise: 200000, moneyPaise: 0, status: 'paid' },
      order: null, paid: true, bill: bill({ paidPaise: 300000, remainingPaise: 0 }),
    })
    renderPage()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('switch', { name: /Use Cirkle cashback/ }))
    expect(screen.getByText('Nothing')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Pay with cashback' }))
    expect(await screen.findByText('PAYMENTS PAGE')).toBeInTheDocument()
    expect(openRazorpayCheckout).not.toHaveBeenCalled()
  })

  it('what the payment earns is on the money part only (decision 13)', async () => {
    getPlan.mockResolvedValue({ plan: { ...plan, venue: { ...plan.venue, cashback: { type: 'percent', percent: 10 } } } })
    getPlanBill.mockResolvedValue({ bill: bill() })
    getCashbackQuote.mockResolvedValue({ quote: allowed })
    renderPage()
    expect(await screen.findByText('You earn ₹200 back as Cirkle cashback on this payment.')).toBeInTheDocument()
    await userEvent.setup().click(await screen.findByRole('switch', { name: /Use Cirkle cashback/ }))
    expect(screen.getByText('You earn ₹100 back as Cirkle cashback on this payment.')).toBeInTheDocument()
  })
})
