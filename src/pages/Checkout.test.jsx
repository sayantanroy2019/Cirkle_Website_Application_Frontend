import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

// The price breakdown the attendee sees before paying must agree with what
// the server will charge (backend tests/platformFee.test.js worked examples):
// rows in order, the estimate before a coupon, the server's figures after,
// and a 100% coupon that still shows the fee + GST — never ₹0.

const EVENT = {
  id: 'ev1',
  name: 'Neon Lights',
  startsAt: '2026-11-20T15:30:00.000Z',
  venueName: 'Warehouse 7',
  platformFeePaise: 2000,
  maxPeoplePerOrder: 10,
  ticketCategories: [],
}
const stag = { id: 'c-stag', categoryName: 'Stag', pricePaise: 59900, admitsCount: 1 }
const couple = { id: 'c-couple', categoryName: 'Couple Pass', pricePaise: 89900, admitsCount: 2 }

const validateCoupon = vi.fn()
const getCashbackQuote = vi.fn()
vi.mock('../lib/walletSystems.js', () => ({ getCashbackQuote: (...a) => getCashbackQuote(...a) }))
vi.mock('../lib/payment.js', async (importOriginal) => {
  const mod = await importOriginal()
  return {
    ...mod,
    validateCoupon: (...a) => validateCoupon(...a),
    createOrder: vi.fn(),
    verifyPayment: vi.fn(),
    pollOrderUntilPaid: vi.fn(),
    openRazorpayCheckout: vi.fn(),
  }
})
vi.mock('../lib/api.js', () => ({
  api: { get: vi.fn(async () => ({ event: EVENT })), post: vi.fn() },
  ApiError: class ApiError extends Error {},
}))
vi.mock('../store/eventsStore.js', () => ({
  useEventsStore: (selector) => selector({}),
  selectEventById: () => () => EVENT,
}))
vi.mock('../store/profileStore.js', () => ({
  useProfileStore: (selector) =>
    selector({ profile: { firstName: 'Priya', lastName: 'S', email: 'p@example.com', socialHandles: {} }, fetchProfile: () => {} }),
}))
vi.mock('../lib/promo.js', () => ({ getPromoCode: () => null }))
vi.mock('../lib/metaPixel.js', () => ({ trackMetaEvent: () => {} }))
vi.mock('../lib/navigation.js', () => ({ useBackOr: () => () => {} }))
vi.mock('../components/SocialHandlesDialog.jsx', () => ({ default: () => null }))
vi.mock('../components/CompleteProfileDialog.jsx', () => ({ default: () => null }))

import { Checkout } from './Checkout.jsx'
import { createOrder, openRazorpayCheckout } from '../lib/payment.js'
import { ApiError } from '../lib/api.js'

function renderCheckout(cartLines) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/checkout/ev1', state: { cartLines } }]}>
      <Routes>
        <Route path="/checkout/:eventId" element={<Checkout />} />
      </Routes>
    </MemoryRouter>,
  )
}

/** The breakdown rows as [label, value] pairs, in document order. */
function rows() {
  const total = screen.getByText('Total')
  const block = total.closest('div').parentElement
  const labels = within(block).getAllByText(/^(Tickets|Discount|Platform fee|GST|Total)/)
  return labels.map((el) => {
    const value = el.parentElement.querySelector('span:last-child')?.textContent ?? ''
    return [el.textContent, value]
  })
}
const paise = (txt) => Math.round(Number(txt.replace(/[^\d.]/g, '')) * 100) * (txt.includes('−') ? -1 : 1)

beforeEach(() => {
  validateCoupon.mockReset()
})

describe('Checkout — the price breakdown', () => {
  it('worked example B before any coupon: ₹899 couple pass, fee ₹20 × 2 admits, GST 18%, in order', () => {
    renderCheckout([{ category: couple, quantity: 1 }])
    expect(rows()).toEqual([
      ['Tickets', '₹899'],
      ['Platform fee (2 people)', '₹40'],
      ['GST (18%)', '₹169.02'],
      ['Total', '₹1,108.02'],
    ])
    expect(screen.getByText('Final amount is confirmed at payment.')).toBeInTheDocument()
    expect(screen.queryByText('Discount')).not.toBeInTheDocument()
  })

  it('the total shown equals the sum of the rows shown (preview equals charge, front-end side)', () => {
    renderCheckout([{ category: stag, quantity: 2 }, { category: couple, quantity: 1 }])
    const r = rows()
    const total = paise(r.find(([l]) => l === 'Total')[1])
    const sum = r.filter(([l]) => l !== 'Total').reduce((s, [, v]) => s + paise(v), 0)
    expect(total).toBe(sum)
    expect(Number.isInteger(total)).toBe(true)
  })

  it("worked example A after a 20% coupon: the server's figures replace the estimate, with a Discount row", async () => {
    validateCoupon.mockResolvedValue({
      valid: true,
      couponCode: 'NEON20',
      discountPercent: 20,
      breakdown: { basePricePaise: 59900, discountPaise: 11980, subtotalPaise: 47920, platformFeePaise: 2000, gstPercentage: 18, gstPaise: 8986, totalPaise: 58906, estimated: false },
    })
    renderCheckout([{ category: stag, quantity: 1 }])
    const user = userEvent.setup()
    await user.type(screen.getByPlaceholderText('Enter code'), 'neon20')
    await user.click(screen.getByRole('button', { name: 'Apply' }))
    expect(await screen.findByText('Discount')).toBeInTheDocument()
    // The fourth argument is the departure on a multi-date trip — none here.
    expect(validateCoupon).toHaveBeenCalledWith('NEON20', 'ev1', [{ eventTicketCategoryId: 'c-stag', quantity: 1 }], undefined)
    expect(rows()).toEqual([
      ['Tickets', '₹599'],
      ['Discount', '− ₹119.80'],
      ['Platform fee (1 person)', '₹20'],
      ['GST (18%)', '₹89.86'],
      ['Total', '₹589.06'],
    ])
    expect(screen.queryByText('Final amount is confirmed at payment.')).not.toBeInTheDocument()
  })

  it('a 100% coupon never renders ₹0: the fee and its GST remain', async () => {
    validateCoupon.mockResolvedValue({
      valid: true,
      couponCode: 'FREE100',
      discountPercent: 100,
      breakdown: { basePricePaise: 59900, discountPaise: 59900, subtotalPaise: 0, platformFeePaise: 2000, gstPercentage: 18, gstPaise: 360, totalPaise: 2360, estimated: false },
    })
    renderCheckout([{ category: stag, quantity: 1 }])
    const user = userEvent.setup()
    await user.type(screen.getByPlaceholderText('Enter code'), 'FREE100')
    await user.click(screen.getByRole('button', { name: 'Apply' }))
    expect(await screen.findByText('Discount')).toBeInTheDocument()
    const total = rows().find(([l]) => l === 'Total')[1]
    expect(total).toBe('₹23.60')
    expect(total).not.toBe('₹0')
  })

  it('a rejected coupon keeps the estimate and shows the server’s reason', async () => {
    const { ApiError } = await import('../lib/api.js')
    validateCoupon.mockRejectedValue(new ApiError('This code has expired'))
    renderCheckout([{ category: stag, quantity: 1 }])
    const user = userEvent.setup()
    await user.type(screen.getByPlaceholderText('Enter code'), 'OLD')
    await user.click(screen.getByRole('button', { name: 'Apply' }))
    expect(await screen.findByText('This code has expired')).toBeInTheDocument()
    expect(rows().find(([l]) => l === 'Total')[1]).toBe('₹730.42') // 599 + 20 + 18% of 619
    expect(screen.queryByText('Discount')).not.toBeInTheDocument()
  })

  it('without a cart it sends the attendee back to pick tickets instead of rendering a ₹0 breakdown', () => {
    render(
      <MemoryRouter initialEntries={['/checkout/ev1']}>
        <Routes>
          <Route path="/checkout/:eventId" element={<Checkout />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByText('Choose your tickets first')).toBeInTheDocument()
    expect(screen.queryByText('Total')).not.toBeInTheDocument()
  })
})

// A trip that leaves on several dates (DEPARTURES.md): the date chosen on the
// picker rides along in router state, is named on this page, and its id goes
// with the order. A refusal about the date offers the date step, not a retry.
describe('Checkout — a trip with several dates (DEPARTURES.md)', () => {
  const departure = { id: 'd1', date: '2027-01-16', startsAt: '2027-01-16T00:30:00.000Z', endsAt: '2027-01-17T12:30:00.000Z' }

  function renderWithDate() {
    return render(
      <MemoryRouter initialEntries={[{ pathname: '/checkout/ev1', state: { cartLines: [{ category: stag, quantity: 1 }], departure } }]}>
        <Routes>
          <Route path="/checkout/:eventId" element={<Checkout />} />
          <Route path="/events/:id/dates" element={<p>DATES</p>} />
        </Routes>
      </MemoryRouter>,
    )
  }

  beforeEach(() => {
    createOrder.mockReset()
    openRazorpayCheckout.mockReset()
  })

  it('names the chosen date and sends its id with the order', async () => {
    createOrder.mockResolvedValue({ orderId: 'o1', razorpayOrderId: 'rzp_1', amount: 73082, resumed: false, items: [{ eventTicketCategoryId: 'c-stag', quantity: 1 }] })
    openRazorpayCheckout.mockRejectedValue({ dismissed: true })
    renderWithDate()
    expect(screen.getByText('Sat, 16 Jan · 6:00 am')).toBeInTheDocument()
    expect(screen.getByText('Back Sun, 17 Jan · 6:00 pm')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /^Pay/ }))
    await waitFor(() =>
      expect(createOrder).toHaveBeenCalledWith('ev1', [{ eventTicketCategoryId: 'c-stag', quantity: 1 }], undefined, 'd1', false),
    )
    expect(await screen.findByText('Payment cancelled. You can try again.')).toBeInTheDocument()
  })

  it('a refusal about the date offers to choose another one', async () => {
    const err = new ApiError('That date has been cancelled')
    err.status = 409
    err.code = 'departure_cancelled'
    createOrder.mockRejectedValue(err)
    renderWithDate()
    await userEvent.click(screen.getByRole('button', { name: /^Pay/ }))
    expect(await screen.findByText('This date can’t be booked')).toBeInTheDocument()
    expect(screen.getByText('That date has been cancelled')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Choose another date' }))
    expect(await screen.findByText('DATES')).toBeInTheDocument()
  })
})

// Paying with Cirkle cashback (WALLETSHOPS.md §4A.3): the server's quote
// decides whether the switch appears and how much it covers; on, the split
// shows and the order asks for cashback; a whole-price cover skips Razorpay;
// a stale quote at order time turns the switch off with the server's reason.
describe('Checkout — paying with cashback (WALLETSHOPS.md §4A.3)', () => {
  const items = [{ eventTicketCategoryId: 'c-stag', quantity: 1 }]
  const allowed = { allowed: true, reason: 'ok', availablePaise: 50000, usablePaise: 29500, capPercent: 50, minPurchasePaise: 0 }

  function renderWithSuccess() {
    return render(
      <MemoryRouter initialEntries={[{ pathname: '/checkout/ev1', state: { cartLines: [{ category: stag, quantity: 1 }] } }]}>
        <Routes>
          <Route path="/checkout/:eventId" element={<Checkout />} />
          <Route path="/payment/success" element={<p>SUCCESS</p>} />
        </Routes>
      </MemoryRouter>,
    )
  }

  beforeEach(() => {
    createOrder.mockReset()
    openRazorpayCheckout.mockReset()
    getCashbackQuote.mockReset()
  })

  it('offers the switch when the quote allows it; on, the split shows and the order asks for cashback', async () => {
    getCashbackQuote.mockResolvedValue({ quote: allowed })
    createOrder.mockResolvedValue({ orderId: 'o1', razorpayOrderId: 'rzp_1', amount: 43542, totalPaise: 73042, cashbackPaise: 29500, paid: false, resumed: false, items })
    openRazorpayCheckout.mockRejectedValue({ dismissed: true })
    renderWithSuccess()
    const toggle = await screen.findByRole('switch', { name: /Use Cirkle cashback/ })
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByText('₹295 of your ₹500 cashback goes on this.')).toBeInTheDocument()
    await waitFor(() => expect(getCashbackQuote).toHaveBeenCalledWith('ticket', 73042))
    expect(screen.queryByText('− ₹295')).not.toBeInTheDocument()

    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByText('− ₹295')).toBeInTheDocument()
    expect(screen.getByText('You pay')).toBeInTheDocument()
    expect(screen.getByText('₹435.42')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Pay ₹435.42' }))
    await waitFor(() => expect(createOrder).toHaveBeenCalledWith('ev1', items, undefined, undefined, true))
    await waitFor(() => expect(openRazorpayCheckout).toHaveBeenCalledWith(expect.objectContaining({ order: expect.objectContaining({ amount: 43542 }) })))
  })

  it('below the minimum the switch is shown but cannot be turned on, and says what unlocks it', async () => {
    getCashbackQuote.mockResolvedValue({ quote: { allowed: false, reason: 'below_minimum', availablePaise: 50000, usablePaise: 0, capPercent: 50, minPurchasePaise: 100000 } })
    renderWithSuccess()
    expect(await screen.findByText('Cashback can be used on purchases of ₹1,000 or more.')).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: /Use Cirkle cashback/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: /^Pay ₹/ })).toBeInTheDocument()
  })

  it('nothing is offered when tickets do not take cashback or the user holds none', async () => {
    getCashbackQuote.mockResolvedValue({ quote: { allowed: false, reason: 'avenue_off', availablePaise: 0, usablePaise: 0 } })
    const { unmount } = renderWithSuccess()
    await waitFor(() => expect(getCashbackQuote).toHaveBeenCalled())
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
    unmount()

    getCashbackQuote.mockReset()
    getCashbackQuote.mockResolvedValue({ quote: { allowed: false, reason: 'no_cashback', availablePaise: 0, usablePaise: 0 } })
    renderWithSuccess()
    await waitFor(() => expect(getCashbackQuote).toHaveBeenCalled())
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
  })

  it('cashback covering the whole price lands on the success page without Razorpay', async () => {
    getCashbackQuote.mockResolvedValue({ quote: { ...allowed, usablePaise: 100000, availablePaise: 100000, capPercent: 100 } })
    createOrder.mockResolvedValue({ orderId: 'o1', razorpayOrderId: 'cashback_1', amount: 0, totalPaise: 73042, cashbackPaise: 73042, paid: true, bookingRef: 'CRKL-1', resumed: false, items })
    renderWithSuccess()
    await userEvent.click(await screen.findByRole('switch', { name: /Use Cirkle cashback/ }))
    expect(screen.getByText('Nothing')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Pay with cashback' }))
    expect(await screen.findByText('SUCCESS')).toBeInTheDocument()
    expect(openRazorpayCheckout).not.toHaveBeenCalled()
  })

  it('a stale quote at order time turns the switch off and shows the server’s reason', async () => {
    getCashbackQuote.mockResolvedValueOnce({ quote: allowed }).mockResolvedValue({ quote: { allowed: false, reason: 'avenue_off', availablePaise: 50000, usablePaise: 0 } })
    const err = new ApiError('Cashback can’t be used on tickets right now.')
    err.status = 409
    err.code = 'cashback_unavailable'
    createOrder.mockRejectedValue(err)
    renderWithSuccess()
    await userEvent.click(await screen.findByRole('switch', { name: /Use Cirkle cashback/ }))
    await userEvent.click(screen.getByRole('button', { name: /^Pay/ }))
    expect(await screen.findByText('Cashback can’t be used on tickets right now.')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('switch')).not.toBeInTheDocument())
    expect(screen.queryByText('− ₹295')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pay ₹730.42' })).toBeInTheDocument()
  })
})
