import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

// My Plans (PLANS.md §4): Posted / Attending cards, search, the three
// categories, the empty states, and the one way into posting — which asks
// for a complete profile first.

const listMyPlans = vi.fn()
const checkPostAccess = vi.fn()
vi.mock('../../lib/plans.js', async (importOriginal) => {
  const mod = await importOriginal()
  return { ...mod, listMyPlans: (...a) => listMyPlans(...a), checkPostAccess: (...a) => checkPostAccess(...a) }
})
vi.mock('../../lib/api.js', () => ({ api: {}, ApiError: class ApiError extends Error {} }))
const ensureKnown = vi.fn()
vi.mock('../../store/gateStore.js', () => ({ useGateStore: { getState: () => ({ ensureKnown }) } }))
vi.mock('../../components/CompleteProfileDialog.jsx', () => ({ default: ({ message }) => <p>GATE: {message}</p> }))

import { MyPlans } from './MyPlans.jsx'

const venue = { id: 'v1', name: 'Third Wave', area: 'Indiranagar', mapUrl: null }
const city = { id: 'blr', name: 'Bengaluru' }
const plan = (over = {}) => ({
  id: 'p1', name: 'Coffee and board games', description: 'Slow Saturday evening.', accessType: 'open',
  partySize: 3, headcount: 3, memberCount: 0, startsAt: '2026-12-19T13:30:00.000Z', endsAt: null,
  status: 'live', isPast: false, isPoster: true, editable: true, venue, city, discountTiers: [], maxDiscountPct: 0, discountPct: 0,
  poster: { id: 'u1', firstName: 'Riya', age: 28, photoUrl: null },
  ...over,
})

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/plans']}>
      <Routes>
        <Route path="/plans" element={<MyPlans />} />
        <Route path="/plans/new" element={<p>STEP 1</p>} />
        <Route path="/plans/requests" element={<p>REQUESTS PAGE</p>} />
        <Route path="/plans/:id" element={<p>PLAN PAGE</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  listMyPlans.mockReset()
  ensureKnown.mockReset()
  ensureKnown.mockResolvedValue({ profileComplete: true })
  checkPostAccess.mockReset()
  checkPostAccess.mockResolvedValue({ allowed: true, mode: 'pilot' })
})

describe('My Plans', () => {
  it('lists posted plans as cards, past ones dimmed and marked Started', async () => {
    listMyPlans.mockResolvedValue({ category: 'all', plans: [plan(), plan({ id: 'p2', name: 'Old sunset', isPast: true, startsAt: '2026-11-01T13:30:00.000Z' })] })
    renderPage()
    expect(await screen.findByText('Coffee and board games')).toBeInTheDocument()
    // Two "Posted" chips (one per card); the third match is the category tab.
    expect(screen.getAllByText('Posted').filter((el) => el.getAttribute('role') !== 'tab')).toHaveLength(2)
    expect(screen.getByText('View plan')).toBeInTheDocument()
    expect(screen.getByText('Started')).toBeInTheDocument()
    expect(screen.getByText('Sat, 19 Dec · 7:00 pm')).toBeInTheDocument()
    expect(screen.getAllByText(/Third Wave, Indiranagar · Bengaluru/)).toHaveLength(2)
    expect(listMyPlans).toHaveBeenCalledWith({ category: 'all', q: '' })
  })

  it('the Requests entry shows the pending count and opens the Requests page; cards say how many wait', async () => {
    listMyPlans.mockResolvedValue({ category: 'all', pendingRequests: 3, plans: [plan({ accessType: 'invite_only', editable: false, pendingRequestCount: 2 })] })
    renderPage()
    expect(await screen.findByText('3 waiting for you')).toBeInTheDocument()
    expect(screen.getByText('2 requests to decide')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Requests, 3 waiting/ }))
    expect(screen.getByText('REQUESTS PAGE')).toBeInTheDocument()
  })

  it('opens a plan when its card is tapped', async () => {
    listMyPlans.mockResolvedValue({ category: 'all', plans: [plan()] })
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: /Coffee and board games/ }))
    expect(screen.getByText('PLAN PAGE')).toBeInTheDocument()
  })

  it('switches category and searches by name', async () => {
    listMyPlans.mockResolvedValue({ category: 'all', plans: [] })
    renderPage()
    await userEvent.click(screen.getByRole('tab', { name: 'Posted' }))
    await waitFor(() => expect(listMyPlans).toHaveBeenLastCalledWith({ category: 'posted', q: '' }))
    await userEvent.type(screen.getByLabelText('Search your plans by name'), 'sunset')
    await waitFor(() => expect(listMyPlans).toHaveBeenLastCalledWith({ category: 'posted', q: 'sunset' }))
    expect(await screen.findByText('No plan by that name')).toBeInTheDocument()
  })

  it('shows a category-specific empty state', async () => {
    listMyPlans.mockResolvedValue({ category: 'attending', plans: [] })
    renderPage()
    await userEvent.click(screen.getByRole('tab', { name: 'Attending' }))
    expect(await screen.findByText('Not attending any plan yet')).toBeInTheDocument()
  })

  it('Post a plan goes to step 1 when the profile is complete', async () => {
    listMyPlans.mockResolvedValue({ category: 'all', plans: [] })
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: /post a plan/i }))
    expect(await screen.findByText('STEP 1')).toBeInTheDocument()
  })

  it('Post a plan asks to complete the profile first when it is not', async () => {
    listMyPlans.mockResolvedValue({ category: 'all', plans: [] })
    ensureKnown.mockResolvedValue({ profileComplete: false })
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: /post a plan/i }))
    expect(await screen.findByText(/GATE: A plan carries your name and photo/)).toBeInTheDocument()
    expect(screen.queryByText('STEP 1')).not.toBeInTheDocument()
  })

  // The pilot (PLANS.md §15, decision 57): the pilot check comes first.
  it('Post a plan shows the waitlist popup when this phone is not on the pilot, and does not start the flow', async () => {
    listMyPlans.mockResolvedValue({ category: 'all', plans: [] })
    checkPostAccess.mockResolvedValue({ allowed: false, mode: 'pilot', reason: 'pilot_waitlist', alreadyWaitlisted: false })
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Post a plan' }))
    expect(await screen.findByRole('heading', { name: 'You’re on the waitlist' })).toBeInTheDocument()
    expect(screen.getByText(/We’ve added you to the waitlist/)).toBeInTheDocument()
    expect(screen.queryByText('STEP 1')).not.toBeInTheDocument()
    expect(ensureKnown).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Got it' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('a repeat tap says they are already on the waitlist, even when the profile is incomplete', async () => {
    listMyPlans.mockResolvedValue({ category: 'all', plans: [] })
    checkPostAccess.mockResolvedValue({ allowed: false, mode: 'pilot', reason: 'pilot_waitlist', alreadyWaitlisted: true })
    ensureKnown.mockResolvedValue({ profileComplete: false })
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Post a plan' }))
    expect(await screen.findByRole('heading', { name: 'You’re already on the waitlist' })).toBeInTheDocument()
    expect(screen.queryByText(/GATE:/)).not.toBeInTheDocument()
  })

  it('if the pilot check itself fails, posting goes on and the server decides at pay time', async () => {
    listMyPlans.mockResolvedValue({ category: 'all', plans: [] })
    checkPostAccess.mockRejectedValue(new Error('offline'))
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Post a plan' }))
    expect(await screen.findByText('STEP 1')).toBeInTheDocument()
  })
})
