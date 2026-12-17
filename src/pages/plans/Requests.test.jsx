import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

// The Requests page (PLANS.md §8): requests to my invite-only plans to
// accept or decline (once), the ones I sent with where they stand and Pay
// to join once accepted, decided ones kept as history.

const listRequests = vi.fn()
const decideRequest = vi.fn()
vi.mock('../../lib/plans.js', async (importOriginal) => {
  const mod = await importOriginal()
  return { ...mod, listRequests: (...a) => listRequests(...a), decideRequest: (...a) => decideRequest(...a) }
})
vi.mock('../../lib/api.js', () => ({
  api: {},
  ApiError: class ApiError extends Error {
    constructor(message, status, data) { super(message); this.status = status; this.data = data; this.code = data?.error ?? null }
  },
}))

import { Requests } from './Requests.jsx'

const plan = { id: 'p1', name: 'Invite only dinner', startsAt: '2026-12-21T13:30:00.000Z', isPast: false, venue: { name: 'Blue Tokai', area: 'Saket' } }
const incoming = (over = {}) => ({
  id: 'r1', status: 'pending', createdAt: '2026-12-17T10:00:00.000Z', decidedAt: null, paid: false,
  requester: { id: 'u-zoya', firstName: 'Zoya', age: 27, photoUrl: null, tagline: 'Board games and bad puns', photos: [], lifestyleTags: [{ label: 'Board games', category: 'hobbies' }] },
  plan, ...over,
})
const outgoing = (over = {}) => ({
  id: 'o1', status: 'pending', createdAt: '2026-12-16T10:00:00.000Z', decidedAt: null, paid: false,
  plan: { ...plan, id: 'p2', name: 'Late night ramen', poster: { id: 'u-riya', firstName: 'Riya', age: 28, photoUrl: null, tagline: 'Ramen first, questions later', photos: [], lifestyleTags: [] } },
  ...over,
})

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/plans/requests']}>
      <Routes>
        <Route path="/plans" element={<p>MY PLANS</p>} />
        <Route path="/plans/requests" element={<Requests />} />
        <Route path="/plans/:id" element={<p>PLAN PAGE</p>} />
        <Route path="/plans/:id/join" element={<p>JOIN PAGE</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  listRequests.mockReset()
  decideRequest.mockReset()
})

describe('Requests page', () => {
  it('lists requests to decide with the requester’s card, and accepts one', async () => {
    listRequests.mockResolvedValue({ incoming: [incoming()], outgoing: [], pendingCount: 1 })
    decideRequest.mockResolvedValue({ request: { id: 'r1', status: 'accepted', decidedAt: '2026-12-17T11:00:00.000Z' } })
    renderPage()
    expect(await screen.findByText('To decide')).toBeInTheDocument()
    expect(screen.getByText('Zoya, 27')).toBeInTheDocument()
    expect(screen.getByText('Board games and bad puns')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Invite only dinner' })).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Accept' }))
    expect(decideRequest).toHaveBeenCalledWith('r1', 'accept')
    expect(await screen.findByText('Earlier')).toBeInTheDocument()
    expect(screen.getByText('Accepted')).toBeInTheDocument()
    expect(screen.queryByText('To decide')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Decline' })).not.toBeInTheDocument()
  })

  it('the requester opens to their profile before deciding, and so does the poster of a plan I asked to join', async () => {
    listRequests.mockResolvedValue({ incoming: [incoming()], outgoing: [outgoing()], pendingCount: 1 })
    renderPage()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'View Zoya’s profile' }))
    let sheet = screen.getByRole('dialog', { name: "Zoya's profile" })
    expect(within(sheet).getByRole('heading', { name: 'Zoya, 27' })).toBeInTheDocument()
    expect(within(sheet).getByText('Board games and bad puns')).toBeInTheDocument()
    expect(within(sheet).getByText('Board games')).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    // Accept and Decline are still there: opening a profile decides nothing.
    expect(screen.getByRole('button', { name: 'Accept' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'View Riya’s profile' }))
    sheet = screen.getByRole('dialog', { name: "Riya's profile" })
    expect(within(sheet).getByRole('heading', { name: 'Riya, 28' })).toBeInTheDocument()
    expect(within(sheet).getByText('Ramen first, questions later')).toBeInTheDocument()
  })

  it('a decline is saved too; a request decided meanwhile is reloaded', async () => {
    listRequests.mockResolvedValueOnce({ incoming: [incoming()], outgoing: [], pendingCount: 1 })
    const { ApiError } = await import('../../lib/api.js')
    decideRequest.mockRejectedValueOnce(new ApiError('This request was already declined.', 409, { error: 'already_decided', status: 'declined' }))
    listRequests.mockResolvedValueOnce({ incoming: [incoming({ status: 'declined', decidedAt: '2026-12-17T11:00:00.000Z' })], outgoing: [], pendingCount: 0 })
    renderPage()
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Decline' }))
    expect(decideRequest).toHaveBeenCalledWith('r1', 'decline')
    await waitFor(() => expect(listRequests).toHaveBeenCalledTimes(2))
    expect(await screen.findByText('Not approved')).toBeInTheDocument()
  })

  it('my own requests: waiting, pay to join once accepted, going once paid', async () => {
    listRequests.mockResolvedValue({
      incoming: [],
      outgoing: [
        outgoing(),
        outgoing({ id: 'o2', status: 'accepted', decidedAt: '2026-12-17T11:00:00.000Z', plan: { ...outgoing().plan, id: 'p3', name: 'Sunday brunch' } }),
        outgoing({ id: 'o3', status: 'accepted', paid: true, plan: { ...outgoing().plan, id: 'p4', name: 'Pub quiz' } }),
        outgoing({ id: 'o4', status: 'expired', plan: { ...outgoing().plan, id: 'p5', name: 'Old one', isPast: true } }),
      ],
      pendingCount: 0,
    })
    renderPage()
    expect(await screen.findByText('Your requests')).toBeInTheDocument()
    expect(screen.getByText('Waiting for Riya')).toBeInTheDocument()
    expect(screen.getByText(/Riya accepted\. Pay the token/)).toBeInTheDocument()
    expect(screen.getByText('You’re going')).toBeInTheDocument()
    expect(screen.getByText('Going')).toBeInTheDocument()
    expect(screen.getByText('Expired when the plan started')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Pay to join' })).toHaveLength(1)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Pay to join' }))
    expect(screen.getByText('JOIN PAGE')).toBeInTheDocument()
  })

  it('says so when there is nothing', async () => {
    listRequests.mockResolvedValue({ incoming: [], outgoing: [], pendingCount: 0 })
    renderPage()
    expect(await screen.findByText('No requests yet')).toBeInTheDocument()
  })
})
