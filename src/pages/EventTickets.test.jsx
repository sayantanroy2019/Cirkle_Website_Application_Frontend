import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

// The ticket picker on a trip that leaves on several dates (DEPARTURES.md):
// it needs the chosen date on the query string, fetches the tiers priced for
// that date, names it, and hands it on to checkout with the cart.

const get = vi.fn()
vi.mock('../lib/api.js', () => ({
  api: { get: (...a) => get(...a), post: vi.fn() },
  ApiError: class ApiError extends Error {
    constructor(message, status, data) {
      super(message)
      this.status = status
      this.code = data?.error ?? null
    }
  },
}))

import { EventTickets } from './EventTickets.jsx'
import { ApiError } from '../lib/api.js'

const CATS = [{ id: 'c1', categoryName: 'Single Pass', pricePaise: 120000, admitsCount: 1, available: true, soldOut: false, maxQuantity: 5 }]
const TRIP = {
  id: 'e1',
  name: 'Rishikesh Rafting Weekend',
  venueName: 'Shivpuri, Rishikesh',
  startsAt: '2027-01-16T00:30:00.000Z',
  eventType: 'open',
  singleTicketOnly: false,
  maxPeoplePerOrder: 6,
  soldOut: false,
  hasDepartures: true,
  departureCount: 2,
  ticketCategories: CATS,
  departure: null,
}
const D1 = { id: 'd1', date: '2027-01-16', startsAt: '2027-01-16T00:30:00.000Z', endsAt: '2027-01-17T12:30:00.000Z' }

function CheckoutStub() {
  const { state } = useLocation()
  return (
    <p>
      CHECKOUT {state?.departure?.id ?? 'no-date'} {state?.cartLines?.length ?? 0}
    </p>
  )
}

function renderPage(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/events/:id/tickets" element={<EventTickets />} />
        <Route path="/events/:id/dates" element={<p>DATES</p>} />
        <Route path="/checkout/:eventId" element={<CheckoutStub />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  get.mockReset()
  get.mockImplementation((url, config) => {
    if (url !== '/events/e1') return Promise.reject(new Error(`unexpected ${url}`))
    const departure = config?.params?.departure
    if (!departure) return Promise.resolve({ event: TRIP })
    if (departure === 'd1') {
      // The second tier's price is this date's override.
      return Promise.resolve({ event: { ...TRIP, departure: D1, ticketCategories: [{ ...CATS[0], pricePaise: 150000 }] } })
    }
    return Promise.reject(new ApiError('That date is not on this trip', 404, { error: 'departure_not_found' }))
  })
})

describe('Ticket picker · a trip with several dates (DEPARTURES.md)', () => {
  it('without a chosen date it goes to the date step', async () => {
    renderPage('/events/e1/tickets')
    expect(await screen.findByText('DATES')).toBeInTheDocument()
  })

  it('with a date it fetches the tiers priced for that date, names it, and offers to change it', async () => {
    renderPage('/events/e1/tickets?departure=d1')
    expect(await screen.findByText('Sat, 16 Jan · 6:00 am')).toBeInTheDocument()
    expect(screen.getByText('Back Sun, 17 Jan · 6:00 pm')).toBeInTheDocument()
    expect(get).toHaveBeenCalledWith('/events/e1', { params: { departure: 'd1' } })
    expect(screen.getByText(/₹1,500/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Change date' }))
    expect(await screen.findByText('DATES')).toBeInTheDocument()
  })

  it('Continue carries the date to checkout with the cart', async () => {
    renderPage('/events/e1/tickets?departure=d1')
    await userEvent.click(await screen.findByRole('button', { name: 'Add one Single Pass' }))
    await userEvent.click(screen.getByRole('button', { name: /^Continue/ }))
    expect(await screen.findByText('CHECKOUT d1 1')).toBeInTheDocument()
  })

  it('a stale link to a removed date goes back to the date step', async () => {
    renderPage('/events/e1/tickets?departure=gone')
    expect(await screen.findByText('DATES')).toBeInTheDocument()
  })
})
