import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

// Payments (PLANS.md §7.5, 19 Dec 2026): where the bill stands, who paid what
// (newest first, the viewer marked), the proof QR for the venue, the
// confirmation on top when arriving from a payment, and the fully-paid and
// settled states.

const getPlan = vi.fn()
const getPlanBill = vi.fn()
vi.mock('../../lib/plans.js', async (importOriginal) => {
  const mod = await importOriginal()
  return { ...mod, getPlan: (...a) => getPlan(...a), getPlanBill: (...a) => getPlanBill(...a) }
})
vi.mock('../../lib/api.js', () => ({
  api: {},
  ApiError: class ApiError extends Error {
    constructor(message, status, data) { super(message); this.status = status; this.data = data; this.code = data?.error ?? null }
  },
}))
vi.mock('qrcode', () => ({ default: { toDataURL: vi.fn().mockResolvedValue('data:image/png;base64,QUJD') } }))

import { ApiError } from '../../lib/api.js'
import { usePlansStore } from '../../store/plansStore.js'
import { PlanPayments } from './PlanPayments.jsx'

const plan = { id: 'p1', name: 'Sunday brunch and board games', startsAt: '2026-12-21T07:30:00.000Z', venue: { name: 'Thirg wave' } }
const payments = [
  { id: 'b1', grossPaise: 100000, discountPct: 20, discountPaise: 20000, chargedPaise: 80000, status: 'paid', paidAt: '2026-12-21T15:10:00.000Z', createdAt: '2026-12-21T15:09:00.000Z', firstName: 'Sam', isViewer: false },
  { id: 'b2', grossPaise: 50000, discountPct: 0, discountPaise: 0, chargedPaise: 50000, status: 'paid', paidAt: '2026-12-21T15:20:00.000Z', createdAt: '2026-12-21T15:19:00.000Z', firstName: 'Riya', isViewer: true },
]
const bill = (over = {}) => ({
  billPaise: 300000, billEnteredAt: '2026-12-21T15:00:00.000Z', billSettledAt: null, settled: false, headcount: 5,
  discountPct: 20, discountUnlocked: true, partiesScanned: 3, partiesTotal: 3,
  grossPaidPaise: 150000, discountPaise: 20000, paidPaise: 130000, paymentCount: 2, remainingPaise: 150000, differencePaise: -150000,
  payments, ...over,
})

function renderPage(entry = { pathname: '/plans/p1/payments' }) {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/plans/:id" element={<p>PLAN PAGE</p>} />
        <Route path="/plans/:id/bill" element={<p>BILL PAGE</p>} />
        <Route path="/plans/:id/payments" element={<PlanPayments />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  getPlan.mockReset(); getPlanBill.mockReset()
  getPlan.mockResolvedValue({ plan })
  usePlansStore.setState({ plansById: {}, settings: null })
})

describe('Payments page', () => {
  it('shows what the plan members paid, the viewer’s own total, where the bill stands, who paid what newest first, the proof QR, and Pay bill', async () => {
    getPlanBill.mockResolvedValue({ bill: bill() })
    renderPage()
    expect(await screen.findByText('Paid by the plan members')).toBeInTheDocument()
    expect(screen.getByText('₹1,300')).toBeInTheDocument()
    expect(screen.getByText(/2 payments · covers ₹1,500 of the bill after ₹200 group discount/)).toBeInTheDocument()
    expect(screen.getByText('What you have paid')).toBeInTheDocument()
    expect(screen.getAllByText('₹500')).toHaveLength(2)   // the viewer’s total, and Riya’s row
    expect(screen.getByText('Bill at Thirg wave')).toBeInTheDocument()
    expect(screen.getByText('₹3,000')).toBeInTheDocument()
    expect(screen.getByText('Left to pay')).toBeInTheDocument()
    expect(screen.getByText('₹1,500')).toBeInTheDocument()
    expect(screen.getByText('Group discount taken')).toBeInTheDocument()

    const rows = screen.getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(within(rows[0]).getByText('Riya (you)')).toBeInTheDocument()   // 8:50 pm IST, the later one, first
    expect(within(rows[1]).getByText('Sam')).toBeInTheDocument()
    expect(within(rows[1]).getByText('₹800')).toBeInTheDocument()
    expect(within(rows[1]).getByText(/covers ₹1,000 · 20% off/)).toBeInTheDocument()

    expect(await screen.findByAltText('Proof QR for the venue')).toBeInTheDocument()
    expect(screen.getByText(/Updated \d/)).toBeInTheDocument()

    await userEvent.setup().click(screen.getByRole('button', { name: 'Pay bill' }))
    expect(screen.getByText('BILL PAGE')).toBeInTheDocument()
  })

  it('arriving from a payment puts the confirmation on top, then the group’s position', async () => {
    getPlanBill.mockResolvedValue({ bill: bill() })
    renderPage({ pathname: '/plans/p1/payments', state: { payment: { id: 'b2', grossPaise: 50000, discountPct: 20, discountPaise: 10000, chargedPaise: 40000 }, bill: bill() } })
    expect(await screen.findByText('Your payment of ₹400 went through')).toBeInTheDocument()
    expect(screen.getByText('What you have paid')).toBeInTheDocument()
    expect(screen.getByText('Paid by the plan members')).toBeInTheDocument()
    expect(screen.getByText('Who has paid')).toBeInTheDocument()
  })

  it('fully paid: says so, offers no Pay bill, and the proof text says the bill is fully paid', async () => {
    getPlanBill.mockResolvedValue({ bill: bill({ grossPaidPaise: 300000, discountPaise: 40000, paidPaise: 260000, remainingPaise: 0, differencePaise: 0 }) })
    renderPage()
    expect(await screen.findByText('Fully paid')).toBeInTheDocument()
    expect(screen.getByText(/Waiting for Thirg wave to mark the bill settled/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pay bill' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Back to the plan' })).toBeInTheDocument()
    expect(screen.getByText(/It shows the bill as fully paid/)).toBeInTheDocument()
  })

  it('settled: shows the venue’s confirmation and stops refreshing', async () => {
    getPlanBill.mockResolvedValue({ bill: bill({ settled: true, billSettledAt: '2026-12-21T17:00:00.000Z', grossPaidPaise: 300000, discountPaise: 40000, paidPaise: 260000, remainingPaise: 0, differencePaise: 0 }) })
    renderPage()
    expect(await screen.findByText('Bill settled')).toBeInTheDocument()
    expect(screen.getByText(/Confirmed by Thirg wave · 10:30 pm/)).toBeInTheDocument()
    expect(screen.queryByText('Left to pay')).not.toBeInTheDocument()
    expect(screen.queryByText(/refreshes on its own/)).not.toBeInTheDocument()
  })

  it('no bill yet: the members’ total still leads, and the page says the venue has not entered the bill', async () => {
    getPlanBill.mockResolvedValue({ bill: bill({ billPaise: null, billEnteredAt: null, grossPaidPaise: 50000, discountPaise: 0, paidPaise: 50000, paymentCount: 1, remainingPaise: null, payments: [payments[1]] }) })
    renderPage()
    expect(await screen.findByText(/Thirg wave hasn’t entered the bill yet/)).toBeInTheDocument()
    expect(screen.getByText('Paid by the plan members')).toBeInTheDocument()
    expect(screen.getAllByText('₹500').length).toBeGreaterThanOrEqual(2)   // the members’ total and the viewer’s own
    expect(screen.getAllByText('1 payment')).toHaveLength(2)   // the members’ count and the viewer’s own
    expect(screen.queryByText('Left to pay')).not.toBeInTheDocument()
  })

  it('an outsider is told the page is only for people going', async () => {
    getPlanBill.mockRejectedValue(new ApiError('Forbidden', 403, { error: 'forbidden' }))
    renderPage()
    expect(await screen.findByText('Only for people going')).toBeInTheDocument()
  })
})

// Paid partly with Cirkle cashback (WALLETSHOPS.md §4A.3): the confirmation
// and the payer's row both say so; the figures the venue sees do not change.
describe('Payments page — a payment made partly with cashback', () => {
  it('names the cashback part on the confirmation and on the row', async () => {
    const withCashback = { ...payments[1], cashbackPaise: 30000, moneyPaise: 20000 }
    getPlanBill.mockResolvedValue({ bill: bill({ payments: [payments[0], withCashback] }) })
    renderPage({ pathname: '/plans/p1/payments', state: { payment: { ...withCashback }, bill: bill({ payments: [payments[0], withCashback] }) } })
    expect(await screen.findByText('Your payment of ₹500 went through · ₹300 from your cashback')).toBeInTheDocument()
    expect(screen.getByText(/· ₹300 cashback$/)).toBeInTheDocument()
    expect(screen.getAllByText('₹500').length).toBeGreaterThan(0)
  })
})
