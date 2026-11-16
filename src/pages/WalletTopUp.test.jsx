import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

// Add money (F&B Part 5, §5.2 as of 16 Nov 2026): the attendee types the
// amount — no preset chips — and, on a cover-charge event, is told before Pay
// that GST is charged on top and never enters the wallet. The figures shown
// must agree with topupCharge, which mirrors the server (backend gst.js).

vi.mock('../lib/api.js', () => ({ api: { get: vi.fn(), post: vi.fn() }, ApiError: class ApiError extends Error {} }))
vi.mock('../lib/payment.js', () => ({ openRazorpayCheckout: vi.fn() }))
vi.mock('../store/profileStore.js', () => ({
  useProfileStore: (selector) => selector({ profile: { firstName: 'Priya', lastName: 'S', email: 'p@example.com' } }),
}))

let state
vi.mock('../store/walletStore.js', () => ({ useWalletStore: (selector) => selector(state) }))
const reportTour = vi.fn()
vi.mock('../store/tourStore.js', () => ({ useTourStore: (selector) => selector({ report: reportTour }) }))

import { WalletTopUp } from './WalletTopUp.jsx'

const RULES = { minTopupPaise: 5000, maxTopupPaise: 1000000, quickAmountsPaise: [10000, 20000, 50000, 100000], expiryHoursAfterEnd: 24 }
const gstEvent = { id: 'e1', name: 'House Party', venueName: 'Villa 9', expiryHoursAfterEnd: 24, walletGstEnabled: true, gstPercentage: 18 }
const plainEvent = { id: 'e2', name: 'Neon Lights', venueName: null, expiryHoursAfterEnd: 24, walletGstEnabled: false, gstPercentage: 0 }

function setState(events) {
  state = {
    events,
    eventsError: '',
    summary: { rules: RULES },
    fetchEvents: vi.fn(),
    fetchSummary: vi.fn(),
    fetchHistory: vi.fn(),
    setSummary: vi.fn(),
  }
}

const renderPage = () =>
  render(
    <MemoryRouter>
      <WalletTopUp />
    </MemoryRouter>,
  )
const amountBox = () => screen.getByRole('textbox', { name: /amount in rupees/i })

describe('Add money page', () => {
  beforeEach(() => setState([gstEvent]))

  it('is titled Add money and offers no preset amounts — the attendee types the amount', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/add money/i)
    expect(amountBox()).toBeInTheDocument()
    for (const chip of ['₹100', '₹200', '₹500', '₹1,000']) {
      expect(screen.queryByRole('button', { name: chip })).not.toBeInTheDocument()
    }
    expect(screen.getByText(/between ₹50 and ₹10,000 at a time/i)).toBeInTheDocument()
  })

  it('on a cover-charge event, warns that GST is charged on top, then shows What you pay once an amount is typed', async () => {
    renderPage()
    expect(screen.getByRole('note')).toHaveTextContent('Important: 18% GST is charged on top')
    expect(screen.getByRole('note')).toHaveTextContent('GST is calculated on the amount you add and charged on top of it. It does not go into your wallet.')
    expect(screen.queryByRole('region', { name: /what you pay/i })).not.toBeInTheDocument()

    await userEvent.type(amountBox(), '1000')
    const box = screen.getByRole('region', { name: /what you pay/i })
    expect(box).toHaveTextContent('Goes into your wallet₹1,000')
    expect(box).toHaveTextContent('GST (18%), charged on top+ ₹180')
    expect(box).toHaveTextContent('You pay₹1,180')
    expect(box).toHaveTextContent('₹1,000 is added to your wallet for House Party. ₹180 is GST and is not added to your balance.')
    expect(screen.getByRole('button', { name: 'Pay ₹1,180' })).toBeEnabled()
  })

  it('an ordinary event shows no GST note or GST row, and You pay is the amount itself', async () => {
    setState([plainEvent])
    renderPage()
    expect(screen.queryByRole('note')).not.toBeInTheDocument()
    await userEvent.type(amountBox(), '1000')
    const box = screen.getByRole('region', { name: /what you pay/i })
    expect(box).toHaveTextContent('You pay₹1,000')
    expect(box).not.toHaveTextContent('GST')
    expect(screen.getByRole('button', { name: 'Pay ₹1,000' })).toBeEnabled()
  })

  it('refuses an amount under the minimum and shows no What you pay box for it', async () => {
    renderPage()
    await userEvent.type(amountBox(), '20')
    expect(screen.getByText(/minimum top-up is ₹50/i)).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /what you pay/i })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^pay/i })).toBeDisabled()
  })

  it('reports the real state to the walkthrough: event picked, then a valid amount', async () => {
    renderPage()
    expect(reportTour).toHaveBeenLastCalledWith({ eventChosen: true, amountValid: false, paying: false, finished: false })
    await userEvent.type(amountBox(), '1000')
    expect(reportTour).toHaveBeenLastCalledWith({ eventChosen: true, amountValid: true, paying: false, finished: false })
    for (const mark of ['event', 'amount', 'pay']) {
      expect(document.querySelector(`[data-tour="${mark}"]`)).not.toBeNull()
    }
  })

  it('with no live event, says so and offers no amount box', () => {
    setState([])
    renderPage()
    expect(screen.getByText(/no event is open right now/i)).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })
})
