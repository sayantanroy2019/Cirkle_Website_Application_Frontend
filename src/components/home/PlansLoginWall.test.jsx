import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

// The Plans tab's empty state for a guest (PUBLIC-BROWSING.md): what plans
// are, the partner venues in the city, and a Log in button.

const navigate = vi.fn()
vi.mock('react-router-dom', () => ({
  useNavigate: () => navigate,
  useLocation: () => ({ pathname: '/feed', search: '?tab=plans' }),
}))
const getPlansPublicSummary = vi.fn()
vi.mock('../../lib/plans.js', async (importOriginal) => {
  const mod = await importOriginal()
  return { ...mod, getPlansPublicSummary: (...a) => getPlansPublicSummary(...a) }
})
vi.mock('../../store/cityStore.js', () => ({
  useActiveCity: () => ({ activeCityId: 'kol', activeCityName: 'Kolkata' }),
}))

import { PlansLoginWall } from './PlansLoginWall.jsx'
import { venuesTeaserLine as venuesLine } from '../../lib/plans.js'

const city = { id: 'kol', name: 'Kolkata' }
const venues = [
  { id: 'a', name: 'Thirg wave', area: 'Salt Lake' },
  { id: 'b', name: 'Blue Tokai', area: 'Park Street' },
  { id: 'c', name: 'Olypub', area: 'Park Street' },
  { id: 'd', name: 'Sienna', area: 'Hindustan Park' },
]

beforeEach(() => {
  navigate.mockReset()
  getPlansPublicSummary.mockReset()
  sessionStorage.clear()
})

describe('PlansLoginWall', () => {
  it('names the city and the partner venues', async () => {
    getPlansPublicSummary.mockResolvedValue({ city, planCount: 12, venues })
    render(<PlansLoginWall />)
    expect(await screen.findByText('At Thirg wave, Blue Tokai, Olypub and 1 more.')).toBeInTheDocument()
    expect(screen.getByText(/Nobody has posted a plan in Kolkata yet/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'No plans yet' })).toBeInTheDocument()
    expect(getPlansPublicSummary).toHaveBeenCalledWith('kol')
    // Numbers are not shown here: with cards in the city there is no empty state.
    expect(screen.queryByText(/coming up/)).not.toBeInTheDocument()
  })

  it('stands without a teaser when the summary fails', async () => {
    getPlansPublicSummary.mockRejectedValue(new Error('offline'))
    render(<PlansLoginWall />)
    expect(screen.getByRole('heading', { name: 'No plans yet' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Log in' })).toBeInTheDocument()
    expect(screen.queryByText(/^At /)).not.toBeInTheDocument()
  })

  it('Log in remembers the Plans tab and goes to the phone screen', async () => {
    getPlansPublicSummary.mockResolvedValue({ city, planCount: null, venues: [] })
    render(<PlansLoginWall />)
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }))
    expect(navigate).toHaveBeenCalledWith('/phone')
    expect(sessionStorage.getItem('cirkle-post-login-redirect')).toBe('/feed?tab=plans')
  })

  it('venuesLine reads naturally for one, two, three and more venues', () => {
    expect(venuesLine([])).toBeNull()
    expect(venuesLine(venues.slice(0, 1))).toBe('At Thirg wave.')
    expect(venuesLine(venues.slice(0, 2))).toBe('At Thirg wave and Blue Tokai.')
    expect(venuesLine(venues.slice(0, 3))).toBe('At Thirg wave, Blue Tokai and Olypub.')
    expect(venuesLine(venues)).toBe('At Thirg wave, Blue Tokai, Olypub and 1 more.')
  })
})
