import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

// The event page for a GUEST (PUBLIC-BROWSING.md): everything about the
// event reads without a login; the going count shows; the people, Buy
// ticket and Request invite send them to log in and remember where to come
// back — and, for an action, what to resume.

const get = vi.fn()
vi.mock('../lib/api.js', () => ({
  api: { get: (...a) => get(...a), post: vi.fn() },
  ApiError: class ApiError extends Error {
    constructor(message, status, data) {
      super(message)
      this.status = status
      this.data = data
      this.code = data?.error ?? null
    }
  },
}))
vi.mock('../lib/metaPixel.js', () => ({ trackMetaEvent: () => {} }))
// The deferred-onboarding gate says "complete" so a member's Buy ticket goes
// through to the next step; guests never reach it (they log in first).
vi.mock('../store/gateStore.js', () => {
  const state = { profileComplete: true, currentStep: 7, ensureKnown: async () => ({ profileComplete: true }) }
  const useGateStore = (selector) => (selector ? selector(state) : state)
  useGateStore.getState = () => state
  return { useGateStore }
})

import { useAuthStore } from '../store/authStore.js'
import { EventDetail } from './EventDetail.jsx'

const EVENT = {
  id: 'e1',
  name: 'Jazz night',
  categoryId: 'club',
  cityId: 'kol',
  startsAt: '2027-01-10T14:30:00.000Z',
  endsAt: null,
  venueName: 'Olypub',
  venueAddress: 'Park Street',
  description: 'A night of jazz.',
  bannerUrl: null,
  itineraryUrl: null,
  gallery: [],
  artists: [],
  ticketCategories: [{ id: 'c1', name: 'Early bird', pricePaise: 50000, soldOut: false }],
  organizerInstagram: null,
  requireFacebook: false,
  requireInstagram: false,
  requireLinkedin: false,
  googleFormUrl: null,
  whatsappGroupUrl: null,
  hasWhatsappGroup: false,
  promoPopup: null,
  userHasTicket: false,
  soldOut: false,
  eventType: 'open',
  cancelledAt: null,
  shortCode: 'abc123',
  platformFeePaise: 0,
  maxPeoplePerOrder: 5,
  singleTicketOnly: false,
  invitationStatus: null,
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/events/e1']}>
      <Routes>
        <Route path="/events/:id" element={<EventDetail />} />
        <Route path="/phone" element={<p>PHONE</p>} />
        <Route path="/events/:id/tickets" element={<p>TICKETS</p>} />
        <Route path="/events/:id/dates" element={<p>DATES</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  get.mockReset()
  sessionStorage.clear()
  useAuthStore.getState().clearToken()
  get.mockImplementation((url) => {
    if (url === '/events/e1') return Promise.resolve({ event: EVENT })
    if (url === '/events/e1/attendees')
      return Promise.resolve({ data: [], total: 4, loginRequired: true, profileRequired: false, whosGoingHidden: false })
    return Promise.reject(new Error(`unexpected ${url}`))
  })
})

describe('Event page · a guest (PUBLIC-BROWSING.md)', () => {
  it('reads the event, sees the going count, and is asked to log in for the people', async () => {
    renderPage()
    expect(await screen.findByText('Jazz night')).toBeInTheDocument()
    expect(await screen.findByText('4 attending')).toBeInTheDocument()
    expect(screen.getByText(/Log in to see who's going/)).toBeInTheDocument()
  })

  it('Buy ticket sends them to log in and remembers to resume the purchase here', async () => {
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Buy ticket' }))
    expect(await screen.findByText('PHONE')).toBeInTheDocument()
    expect(sessionStorage.getItem('cirkle-post-login-redirect')).toBe('/events/e1?resume=buy')
  })

  it("Request invite on an invite-only event does the same, resuming the request", async () => {
    get.mockImplementation((url) => {
      if (url === '/events/e1') return Promise.resolve({ event: { ...EVENT, eventType: 'invite_only' } })
      return Promise.resolve({ data: [], total: 0, loginRequired: true, profileRequired: false, whosGoingHidden: false })
    })
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Request invite' }))
    expect(await screen.findByText('PHONE')).toBeInTheDocument()
    expect(sessionStorage.getItem('cirkle-post-login-redirect')).toBe('/events/e1?resume=invite')
  })

  it("Who's Going's Log in comes back to the event itself", async () => {
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Log in' }))
    expect(await screen.findByText('PHONE')).toBeInTheDocument()
    expect(sessionStorage.getItem('cirkle-post-login-redirect')).toBe('/events/e1')
  })

  it('the latest tap wins: Log in from the people, then Buy ticket, resumes the purchase', async () => {
    renderPage()
    await screen.findByText('4 attending')
    // The first tap would have gone to /phone; simulate having come back
    // without logging in by writing what that tap wrote.
    sessionStorage.setItem('cirkle-post-login-redirect', '/events/e1')
    await userEvent.click(screen.getByRole('button', { name: 'Buy ticket' }))
    expect(sessionStorage.getItem('cirkle-post-login-redirect')).toBe('/events/e1?resume=buy')
  })
})

// The event's WhatsApp group (24 Dec 2026): a button right under the hero. A
// logged-in user gets the invite link; a guest sees the same button and is
// sent to log in, coming back to the event. No group, no button.
describe('Event page · the WhatsApp group', () => {
  it('a guest sees the button and is sent to log in, coming back to the event', async () => {
    get.mockImplementation((url) => {
      if (url === '/events/e1') return Promise.resolve({ event: { ...EVENT, whatsappGroupUrl: null, hasWhatsappGroup: true } })
      return Promise.resolve({ data: [], total: 0, loginRequired: true, profileRequired: false, whosGoingHidden: false })
    })
    renderPage()
    const button = await screen.findByRole('button', { name: /^Join WhatsApp group/ })
    expect(button).toHaveTextContent('Log in to get the invite link.')
    await userEvent.click(button)
    expect(await screen.findByText('PHONE')).toBeInTheDocument()
    expect(sessionStorage.getItem('cirkle-post-login-redirect')).toBe('/events/e1')
  })

  it('a logged-in user gets the invite link itself, opening outside the app', async () => {
    useAuthStore.getState().setToken('member-token')
    get.mockImplementation((url) => {
      if (url === '/events/e1') {
        return Promise.resolve({ event: { ...EVENT, whatsappGroupUrl: 'https://chat.whatsapp.com/Kx9bT2pQrS7LmN4vWy8Zab', hasWhatsappGroup: true } })
      }
      if (url === '/events/e1/attendees') return Promise.resolve({ data: [], total: 0, loginRequired: false, profileRequired: false, whosGoingHidden: false })
      return Promise.resolve({})
    })
    renderPage()
    const link = await screen.findByRole('link', { name: /^Join WhatsApp group/ })
    expect(link).toHaveAttribute('href', 'https://chat.whatsapp.com/Kx9bT2pQrS7LmN4vWy8Zab')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'))
    expect(link).toHaveTextContent('Meet the people going before the night.')
  })

  // The founder's rule (24 Dec 2026): the button exists only when an admin
  // has filled the field. An empty field means nothing on the page, for a
  // member and for a guest alike.
  it('no group, no button — for a guest', async () => {
    renderPage()
    await screen.findByText('Jazz night')
    expect(screen.queryByText(/WhatsApp group/)).not.toBeInTheDocument()
  })

  it('no group, no button — for a logged-in user', async () => {
    useAuthStore.getState().setToken('member-token')
    get.mockImplementation((url) => {
      if (url === '/events/e1') return Promise.resolve({ event: EVENT })
      if (url === '/events/e1/attendees') return Promise.resolve({ data: [], total: 0, loginRequired: false, profileRequired: false, whosGoingHidden: false })
      return Promise.resolve({})
    })
    renderPage()
    await screen.findByText('Jazz night')
    expect(screen.queryByText(/WhatsApp group/)).not.toBeInTheDocument()
  })
})

// A trip that leaves on several dates (DEPARTURES.md): the page says so
// instead of naming one date, Buy ticket goes to the date step, and a
// ticket already held does not close the button — tickets are per date.
describe('Event page · a trip with several dates (DEPARTURES.md)', () => {
  const TRIP = {
    ...EVENT,
    categoryId: 'trip',
    hasDepartures: true,
    departureCount: 3,
    nextDepartureAt: '2027-01-16T00:30:00.000Z',
    departure: null,
    userTicketDepartureIds: [],
  }
  const member = (event) => {
    useAuthStore.getState().setToken('member-token')
    get.mockImplementation((url) => {
      if (url === '/events/e1') return Promise.resolve({ event })
      if (url === '/events/e1/attendees')
        return Promise.resolve({ data: [], total: 2, loginRequired: false, profileRequired: false, whosGoingHidden: false })
      return Promise.resolve({})
    })
  }

  it('reads "Multiple dates · from …" where a single date would be', async () => {
    member(TRIP)
    renderPage()
    expect(await screen.findByText('Multiple dates · from Sat, 16 Jan')).toBeInTheDocument()
  })

  it('Buy ticket takes a member to the date step, not the ticket picker', async () => {
    member(TRIP)
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Buy ticket' }))
    expect(await screen.findByText('DATES')).toBeInTheDocument()
  })

  it('a ticket already held leaves Buy ticket open and says which dates are held', async () => {
    member({ ...TRIP, userHasTicket: true, userTicketDepartureIds: ['d1'] })
    renderPage()
    expect(await screen.findByRole('button', { name: 'Buy ticket' })).toBeInTheDocument()
    expect(screen.getByText(/You already have a ticket for one of these dates/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /You have a ticket/ })).not.toBeInTheDocument()
  })

  it('a trip whose dates have all gone sells nothing', async () => {
    member({ ...TRIP, departureCount: 0, nextDepartureAt: null })
    renderPage()
    expect(await screen.findByText('No upcoming dates')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'No dates yet' })).toBeDisabled()
  })

  it('an ordinary event still reads its one date, with the weekday', async () => {
    member(EVENT)
    renderPage()
    expect(await screen.findByText('Sun, 10 Jan · 8:00 pm')).toBeInTheDocument()
  })
})

describe('Event page · cashback on the ticket (WALLETSHOPS.md §4A.2)', () => {
  const member = (event) => {
    useAuthStore.getState().setToken('member-token')
    get.mockImplementation((url) => {
      if (url === '/events/e1') return Promise.resolve({ event })
      if (url === '/events/e1/attendees')
        return Promise.resolve({ data: [], total: 2, loginRequired: false, profileRequired: false, whosGoingHidden: false })
      return Promise.resolve({})
    })
  }

  it('a rule on the event reads under the price; without one, nothing', async () => {
    member({ ...EVENT, cashback: { type: 'percent', percent: 10 } })
    const first = renderPage()
    expect(await screen.findByText('Earn 10% back as Cirkle cashback on this ticket.')).toBeInTheDocument()
    first.unmount()

    member({ ...EVENT, cashback: null })
    renderPage()
    expect(await screen.findByText('Jazz night')).toBeInTheDocument()
    expect(screen.queryByText(/Cirkle cashback/)).not.toBeInTheDocument()
  })
})
