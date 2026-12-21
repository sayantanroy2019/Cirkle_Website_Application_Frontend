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
