import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

// The date step on a trip that leaves on several dates (DEPARTURES.md):
// every upcoming date with its price, who's going, sold out, and the dates
// this person already holds; choosing one carries its id to the picker.

const get = vi.fn()
vi.mock('../lib/api.js', () => ({
  api: { get: (...a) => get(...a), post: vi.fn() },
  ApiError: class ApiError extends Error {},
}))

import { EventDates } from './EventDates.jsx'

const TRIP = {
  id: 'e1',
  name: 'Rishikesh Rafting Weekend',
  venueName: 'Shivpuri, Rishikesh',
  hasDepartures: true,
  ticketCategories: [
    { id: 'c1', categoryName: 'Single Pass', pricePaise: 120000 },
    { id: 'c2', categoryName: 'Group of 4', pricePaise: 400000 },
  ],
}
const DATES = [
  { id: 'd1', date: '2027-01-16', startsAt: '2027-01-16T00:30:00.000Z', endsAt: '2027-01-17T12:30:00.000Z', soldOut: false, fromPricePaise: 120000, goingCount: 4, userHasTicket: false },
  { id: 'd2', date: '2027-01-23', startsAt: '2027-01-23T00:30:00.000Z', endsAt: '2027-01-24T12:30:00.000Z', soldOut: true, fromPricePaise: 120000, goingCount: 12, userHasTicket: false },
  { id: 'd3', date: '2027-02-06', startsAt: '2027-02-06T00:30:00.000Z', endsAt: '2027-02-07T12:30:00.000Z', soldOut: false, fromPricePaise: 150000, goingCount: null, userHasTicket: true },
]

function Tickets() {
  const { search } = useLocation()
  return <p>TICKETS {search}</p>
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/events/e1/dates']}>
      <Routes>
        <Route path="/events/:id/dates" element={<EventDates />} />
        <Route path="/events/:id/tickets" element={<Tickets />} />
        <Route path="/tickets" element={<p>MY TICKETS</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  get.mockReset()
  get.mockImplementation((url) => {
    if (url === '/events/e1') return Promise.resolve({ event: TRIP })
    if (url === '/events/e1/departures') return Promise.resolve({ departures: DATES })
    return Promise.reject(new Error(`unexpected ${url}`))
  })
})

describe('Choose your date', () => {
  it('lists the dates under their months with price, going count and what blocks a date', async () => {
    renderPage()
    expect(await screen.findByText('January 2027')).toBeInTheDocument()
    expect(screen.getByText('February 2027')).toBeInTheDocument()
    expect(screen.getByText('Sat, 16 Jan · 6:00 am')).toBeInTheDocument()
    expect(screen.getByText('Back Sun, 17 Jan · 6:00 pm')).toBeInTheDocument()
    expect(screen.getByText('From ₹1,200')).toBeInTheDocument()
    expect(screen.getByText('4 going')).toBeInTheDocument()
    expect(screen.getByText('Sold out')).toBeInTheDocument()
    expect(screen.getByText('You have a ticket')).toBeInTheDocument()
    // The organizer's threshold hides the third date's count — nothing is shown.
    expect(screen.queryByText('0 going')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /23 Jan.*sold out/ })).toBeDisabled()
  })

  it('choosing a date carries it to the ticket picker', async () => {
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: /^Sat, 16 Jan/ }))
    expect(await screen.findByText('TICKETS ?departure=d1')).toBeInTheDocument()
  })

  it('a date already held opens My Tickets instead', async () => {
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: /6 Feb.*you have a ticket/ }))
    expect(await screen.findByText('MY TICKETS')).toBeInTheDocument()
  })

  it('says so when no dates are left', async () => {
    get.mockImplementation((url) =>
      url === '/events/e1' ? Promise.resolve({ event: TRIP }) : Promise.resolve({ departures: [] }),
    )
    renderPage()
    expect(await screen.findByText('No upcoming dates')).toBeInTheDocument()
  })
})
