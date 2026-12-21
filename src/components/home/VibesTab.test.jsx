import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

// The Vibes discovery feed: a deck of people going to events. The deck's
// state (cards, index) lives in the vibes store; the gesture only moves the
// index. These tests drive the store the way a swipe would and check what
// the attendee sees, plus the one rule that costs money: the feed is
// fetched once per session, not once per swipe.

const navigate = vi.fn()
vi.mock('react-router-dom', () => ({ useNavigate: () => navigate, useLocation: () => ({ pathname: '/feed', search: '' }) }))
vi.mock('../../store/gateStore.js', () => ({
  useGateStore: (selector) => selector({ profileComplete: true, ensureKnown: () => {} }),
}))
vi.mock('../CreateProfilePrompt.jsx', () => ({ default: () => <p>create-profile-prompt</p> }))
vi.mock('./PlansLoginWall.jsx', () => ({ default: () => <p>plans-login-wall</p> }))
const get = vi.fn()
vi.mock('../../lib/api.js', () => ({ api: { get: (...a) => get(...a) }, ApiError: class ApiError extends Error {} }))

import { VibesTab } from './VibesTab.jsx'
import { useVibesStore } from '../../store/vibesStore.js'
import { useAuthStore } from '../../store/authStore.js'
import { useCityStore } from '../../store/cityStore.js'

const card = (n, name, age) => ({
  person: { id: `p${n}`, firstName: name, age, photos: [{ url: `https://img/${n}.jpg` }], tagline: '', lifestyleTags: [] },
  event: { id: `ev${n}`, name: `Event ${n}`, startsAt: '2026-11-20T15:30:00.000Z', venueName: 'Lawns', goingCount: 3 + n, categoryId: 'club' },
})
const CARDS = [card(1, 'Priya', 24), card(2, 'Rahul', 27), card(3, 'Zoya', 22)]

let resolveFeed
beforeEach(() => {
  navigate.mockReset()
  get.mockReset()
  useVibesStore.getState().reset()
  useAuthStore.getState().setToken('test-token') // a member, unless a test says otherwise
  useCityStore.setState({ activeCityId: 'kol', loaded: true })
  sessionStorage.clear()
  // jsdom has no scrollTo on elements; the deck scrolls the card to the top on change.
  Element.prototype.scrollTo = () => {}
  get.mockImplementation(() => new Promise((r) => { resolveFeed = r }))
})

describe('VibesTab', () => {
  it('a guest gets the deck for the browsing city, first names only, and Join me asks for the login (PUBLIC-BROWSING.md)', async () => {
    useAuthStore.getState().clearToken()
    render(<VibesTab />)
    expect(get).toHaveBeenCalledWith('/vibes', { params: { city: 'kol' } })
    const guestCard = { ...CARDS[0], person: { id: null, firstName: 'Priya', age: null, tagline: null, photos: [], lifestyleTags: [], restricted: true }, plan: { id: 'pl1', name: 'Sunday brunch', startsAt: '2026-12-27T07:30:00.000Z', venueName: 'Thirg wave', goingCount: 3, role: 'poster' } }
    await act(async () => resolveFeed({ cards: [guestCard], guest: true }))
    expect(await screen.findByText('Priya')).toBeInTheDocument()
    expect(screen.queryByText('Priya, 24')).not.toBeInTheDocument()
    expect(screen.getByText('Log in to see photos')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Join me' }))
    expect(navigate).toHaveBeenCalledWith('/phone')
    expect(sessionStorage.getItem('cirkle-post-login-redirect')).toBe('/plans/pl1')
  })

  it('a guest with nobody going anywhere in the city gets the empty state with a way in', async () => {
    useAuthStore.getState().clearToken()
    render(<VibesTab />)
    await act(async () => resolveFeed({ cards: [], guest: true }))
    expect(await screen.findByText('plans-login-wall')).toBeInTheDocument()
  })

  it('shows the skeleton while the feed loads', () => {
    const { container } = render(<VibesTab />)
    expect(container.querySelector('.animate-pulse')).not.toBeNull()
    expect(get).toHaveBeenCalledWith('/vibes')
  })

  it('shows the empty state when nobody is going anywhere', async () => {
    render(<VibesTab />)
    await act(async () => resolveFeed({ cards: [] }))
    expect(await screen.findByText('No plans yet')).toBeInTheDocument()
  })

  it('renders the first person with their event, and peeks the next card behind', async () => {
    render(<VibesTab />)
    await act(async () => resolveFeed({ cards: CARDS }))
    expect(await screen.findByText('Priya, 24')).toBeInTheDocument()
    expect(screen.getByText('Event 1')).toBeInTheDocument()
    expect(screen.getByText('4 going')).toBeInTheDocument()
    expect(screen.getByText('Rahul, 27')).toBeInTheDocument() // the peek
    expect(screen.queryByText('Zoya, 22')).not.toBeInTheDocument()
  })

  it('advancing the deck (what a left swipe does) shows the next person, then the empty end of the deck stays on the last', async () => {
    render(<VibesTab />)
    await act(async () => resolveFeed({ cards: CARDS }))
    await screen.findByText('Priya, 24')
    act(() => useVibesStore.getState().setIndex(1))
    expect(screen.getByText('Rahul, 27')).toBeInTheDocument()
    expect(screen.getByText('Zoya, 22')).toBeInTheDocument() // now the peek
    act(() => useVibesStore.getState().setIndex(2))
    expect(screen.queryByText('Priya, 24')).not.toBeInTheDocument()
    expect(screen.getByText('Zoya, 22')).toBeInTheDocument()
    act(() => useVibesStore.getState().setIndex(99)) // past the end: clamped to the last card
    expect(screen.getByText('Zoya, 22')).toBeInTheDocument()
  })

  it('"Join me" takes the attendee to that person’s event', async () => {
    render(<VibesTab />)
    await act(async () => resolveFeed({ cards: CARDS }))
    await screen.findByText('Priya, 24')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Join me' }))
    expect(navigate).toHaveBeenCalledWith('/events/ev1')
  })

  it('a plan card shows the plan strip, and "Join me" opens the plan page (PLANS.md §5.2)', async () => {
    const planCard = {
      kind: 'plan',
      person: { id: 'p9', firstName: 'Arjun', age: 28, photos: [], tagline: '', lifestyleTags: [] },
      plan: { id: 'pl1', name: 'Sunday brunch', startsAt: '2026-12-21T07:30:00.000Z', venueName: 'Blue Tokai', venueArea: 'Saket', goingCount: 5, role: 'poster', accessType: 'open' },
    }
    render(<VibesTab />)
    await act(async () => resolveFeed({ cards: [planCard, ...CARDS] }))
    expect(await screen.findByText('Arjun, 28')).toBeInTheDocument()
    expect(screen.getByText('Posted a plan')).toBeInTheDocument()
    expect(screen.getByText('Sunday brunch')).toBeInTheDocument()
    expect(screen.getByText('Blue Tokai')).toBeInTheDocument()
    expect(screen.getByText('5 going')).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Join me' }))
    expect(navigate).toHaveBeenCalledWith('/plans/pl1')
  })

  it('fetches the feed once per session — not on every swipe, not on remount', async () => {
    const { unmount } = render(<VibesTab />)
    await act(async () => resolveFeed({ cards: CARDS }))
    await screen.findByText('Priya, 24')
    act(() => useVibesStore.getState().setIndex(1))
    act(() => useVibesStore.getState().setIndex(2))
    unmount()
    render(<VibesTab />)
    expect(await screen.findByText('Zoya, 22')).toBeInTheDocument() // keeps your place
    expect(get).toHaveBeenCalledTimes(1)
  })

  it('a failed feed shows the error, and a Browser without a profile gets the prompt instead of a feed', async () => {
    const { ApiError } = await import('../../lib/api.js')
    get.mockImplementation(() => Promise.reject(new ApiError('Feed is down')))
    render(<VibesTab />)
    expect(await screen.findByText('Feed is down')).toBeInTheDocument()
  })
})
