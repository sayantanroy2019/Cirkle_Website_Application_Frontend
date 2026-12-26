import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

// The plan page (PLANS.md §6): the one button changes with who is looking
// (§6.2) — Join for an outsider on an open plan; on an invite-only one
// Request to join, then Request sent, then Pay to join or Not approved
// (§7.2); the pass for a member and for the poster; the edit banner only
// while nobody has joined or asked — and Who's going lists the poster's
// party and every paid member (§7.3).

const getPlan = vi.fn()
const requestToJoin = vi.fn()
vi.mock('../../lib/plans.js', async (importOriginal) => {
  const mod = await importOriginal()
  return {
    ...mod,
    getPlan: (...a) => getPlan(...a),
    requestToJoin: (...a) => requestToJoin(...a),
    getPlanSettings: vi.fn(async () => ({ tokenPaise: 20000, gstPercentage: 18, limits: {} })),
  }
})
const ensureKnown = vi.fn()
vi.mock('../../store/gateStore.js', () => ({ useGateStore: { getState: () => ({ ensureKnown }) } }))
vi.mock('../../components/CompleteProfileDialog.jsx', () => ({ default: ({ message }) => <p>GATE: {message}</p> }))
vi.mock('../../lib/api.js', () => ({
  api: {},
  ApiError: class ApiError extends Error {
    constructor(message, status, data) { super(message); this.status = status; this.data = data; this.code = data?.error ?? null }
  },
}))

import { usePlansStore } from '../../store/plansStore.js'
import { PlanDetail } from './PlanDetail.jsx'

const venue = { id: 'v1', name: 'Blue Tokai', area: 'Saket', mapUrl: 'https://maps.example/x' }
const city = { id: 'del', name: 'Delhi' }
const poster = { id: 'u-arjun', firstName: 'Arjun', age: 28, photoUrl: null, tagline: 'Brunch evangelist', photos: [], lifestyleTags: [{ label: 'Board games', category: 'hobbies' }] }
const base = {
  id: 'p1', name: 'Sunday brunch and board games', description: 'Lazy brunch, then Catan.', accessType: 'open',
  partySize: 3, headcount: 3, memberCount: 0, startsAt: '2026-12-21T07:30:00.000Z', endsAt: null,
  status: 'live', isPast: false, publishedAt: '2026-12-17T10:00:00.000Z', venue, city,
  discountTiers: [], maxDiscountPct: 0, discountPct: 0, poster,
  isPoster: false, isMember: false, editable: false, joinable: true, requestable: false,
  viewer: { isPoster: false, isMember: false, hasPass: false, passId: null, people: null, paidPaise: null, request: null },
  members: [],
}
const inviteOnly = { ...base, accessType: 'invite_only', joinable: false, requestable: true }
const withRequest = (status) => ({
  ...inviteOnly, requestable: false, joinable: status === 'accepted',
  viewer: { ...base.viewer, request: { id: 'r1', status, createdAt: '2026-12-17T12:00:00.000Z', decidedAt: status === 'pending' ? null : '2026-12-17T13:00:00.000Z' } },
})
const member = { id: 'u-sam', firstName: 'Sam', age: 30, photoUrl: null, tagline: 'Will bring the dice', photos: [], lifestyleTags: [], people: 2, joinedAt: '2026-12-17T12:00:00.000Z', isViewer: false }

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/plans/p1']}>
      <Routes>
        <Route path="/plans" element={<p>MY PLANS</p>} />
        <Route path="/plans/:id" element={<PlanDetail />} />
        <Route path="/plans/:id/join" element={<p>JOIN PAGE</p>} />
        <Route path="/plans/:id/pass" element={<p>PASS PAGE</p>} />
        <Route path="/plans/:id/edit" element={<p>EDIT PAGE</p>} />
        <Route path="/plans/requests" element={<p>REQUESTS PAGE</p>} />
        <Route path="/plans/:id/bill" element={<p>BILL PAGE</p>} />
        <Route path="/plans/:id/payments" element={<p>PAYMENTS PAGE</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  getPlan.mockReset()
  requestToJoin.mockReset()
  ensureKnown.mockReset()
  ensureKnown.mockResolvedValue({ profileComplete: true })
  usePlansStore.setState({ plansById: {}, settings: null })
})

describe('Plan page', () => {
  it('an outsider on an open plan sees the poster, Who’s going, and Join priced per person', async () => {
    getPlan.mockResolvedValue({ plan: base })
    renderPage()
    expect(await screen.findByText('Sunday brunch and board games')).toBeInTheDocument()
    expect(screen.getByText('Posted by')).toBeInTheDocument()
    expect(screen.getAllByText('Arjun, 28').length).toBeGreaterThan(0)
    expect(screen.getByText('Posted this · with 2 friends')).toBeInTheDocument()
    expect(screen.getByText('No one else has joined yet.')).toBeInTheDocument()
    const join = await screen.findByRole('button', { name: 'Join · ₹236' })   // ₹200 + 18% GST, from settings
    await userEvent.setup().click(join)
    expect(screen.getByText('JOIN PAGE')).toBeInTheDocument()
  })

  it('an invite-only plan: Request to join sends the request and the button becomes Request sent', async () => {
    getPlan.mockResolvedValue({ plan: inviteOnly })
    requestToJoin.mockResolvedValue({ request: { id: 'r1', status: 'pending' }, plan: withRequest('pending') })
    renderPage()
    const btn = await screen.findByRole('button', { name: 'Request to join' })
    expect(btn).toBeEnabled()
    expect(screen.getByText(/Arjun decides who joins/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Join/ })).not.toBeInTheDocument()
    await userEvent.setup().click(btn)
    expect(requestToJoin).toHaveBeenCalledWith('p1')
    expect(await screen.findByRole('button', { name: 'Request sent' })).toBeDisabled()
    expect(screen.getByText(/Sent\. Arjun will see your request/)).toBeInTheDocument()
    expect(screen.getAllByText('Request sent').length).toBeGreaterThan(1)   // the hero chip too
    expect(usePlansStore.getState().plansById.p1.viewer.request.status).toBe('pending')
  })

  it('Request to join asks for a complete profile first', async () => {
    getPlan.mockResolvedValue({ plan: inviteOnly })
    ensureKnown.mockResolvedValue({ profileComplete: false })
    renderPage()
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Request to join' }))
    expect(await screen.findByText(/GATE: Complete your profile to ask to join/)).toBeInTheDocument()
    expect(requestToJoin).not.toHaveBeenCalled()
  })

  it('an accepted request reads Pay to join; a declined one Not approved; a pending one waits', async () => {
    getPlan.mockResolvedValue({ plan: withRequest('accepted') })
    const { unmount } = renderPage()
    const pay = await screen.findByRole('button', { name: 'Pay to join · ₹236' })
    expect(screen.getByText(/Arjun accepted your request/)).toBeInTheDocument()
    expect(screen.getByText('Accepted')).toBeInTheDocument()
    await userEvent.setup().click(pay)
    expect(screen.getByText('JOIN PAGE')).toBeInTheDocument()
    unmount()

    getPlan.mockResolvedValue({ plan: withRequest('declined') })
    usePlansStore.setState({ plansById: {} })
    const second = renderPage()
    expect(await screen.findByRole('button', { name: 'Not approved' })).toBeDisabled()
    expect(screen.getByText(/didn’t approve your request/)).toBeInTheDocument()
    second.unmount()

    getPlan.mockResolvedValue({ plan: withRequest('pending') })
    usePlansStore.setState({ plansById: {} })
    renderPage()
    expect(await screen.findByRole('button', { name: 'Request sent' })).toBeDisabled()
    expect(screen.getByText(/Waiting for Arjun/)).toBeInTheDocument()
  })

  it('the poster sees how many requests wait, with a way to the Requests page', async () => {
    getPlan.mockResolvedValue({
      plan: { ...inviteOnly, isPoster: true, requestable: false, editable: false, pendingRequestCount: 2,
        viewer: { ...base.viewer, isPoster: true, hasPass: true, passId: 'post1', people: 3, paidPaise: 70800 } },
    })
    renderPage()
    expect(await screen.findByText('2 requests waiting.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Review' }))
    expect(screen.getByText('REQUESTS PAGE')).toBeInTheDocument()
  })

  it('the poster and anyone in Who’s going open to their profile; the viewer’s own row does not', async () => {
    getPlan.mockResolvedValue({ plan: { ...base, memberCount: 1, headcount: 5, members: [member] } })
    renderPage()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'View Sam’s profile' }))
    let sheet = screen.getByRole('dialog', { name: "Sam's profile" })
    expect(within(sheet).getByRole('heading', { name: 'Sam, 30' })).toBeInTheDocument()
    expect(within(sheet).getByText('Will bring the dice')).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    // The poster: once from the "Posted by" card, once from Who's going. Either opens the sheet.
    const posterButtons = screen.getAllByRole('button', { name: 'View Arjun’s profile' })
    expect(posterButtons).toHaveLength(2)
    await user.click(posterButtons[1])
    sheet = screen.getByRole('dialog', { name: "Arjun's profile" })
    expect(within(sheet).getByText('Brunch evangelist')).toBeInTheDocument()
    expect(within(sheet).getByText('Board games')).toBeInTheDocument()
  })

  it('a member sees You’re going, their spot, the members with "you", and the pass button', async () => {
    getPlan.mockResolvedValue({
      plan: {
        ...base, isMember: true, joinable: false, memberCount: 1, headcount: 5,
        viewer: { isPoster: false, isMember: true, hasPass: true, passId: 'pay1', people: 2, paidPaise: 47200 },
        members: [{ ...member, isViewer: true }],
      },
    })
    renderPage()
    expect(await screen.findByRole('heading', { name: 'You’re going' })).toBeInTheDocument()
    expect(screen.getByText('Sam, 30')).toBeInTheDocument()
    expect(screen.getByText('· you')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'View Sam’s profile' })).not.toBeInTheDocument()
    expect(screen.getByText('Joined · with 1 friend')).toBeInTheDocument()
    expect(screen.getByText('Paid to join')).toBeInTheDocument()
    expect(screen.getByText('₹472')).toBeInTheDocument()
    expect(screen.queryByText('No one else has joined yet.')).not.toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Show my pass' }))
    expect(screen.getByText('PASS PAGE')).toBeInTheDocument()
  })

  it('people in the plan get Pay bill beside the pass, and see where the bill stands; settled shows as such', async () => {
    const bill = { billPaise: 300000, billEnteredAt: '2026-12-21T15:00:00.000Z', billSettledAt: null, settled: false, headcount: 5, discountPct: 20,
      partiesTotal: 2, partiesScanned: 1, discountUnlocked: false, allScanned: false, grossPaidPaise: 100000, discountPaise: 0, paidPaise: 100000, paymentCount: 1, remainingPaise: 200000, differencePaise: 200000 }
    getPlan.mockResolvedValue({
      plan: { ...base, isMember: true, joinable: false, memberCount: 1, headcount: 5, discountPct: 20, members: [{ ...member, isViewer: true }],
        viewer: { ...base.viewer, isMember: true, hasPass: true, passId: 'pay1', people: 2, paidPaise: 47200 }, bill },
    })
    const first = renderPage()
    expect(await screen.findByText('Left to pay')).toBeInTheDocument()
    expect(screen.getByText('₹2,000')).toBeInTheDocument()
    expect(screen.getByText(/unlocks once every pass is scanned \(1 of 2\)/)).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Pay bill' }))
    expect(screen.getByText('BILL PAGE')).toBeInTheDocument()
    first.unmount()

    getPlan.mockResolvedValue({
      plan: { ...base, isMember: true, joinable: false, memberCount: 1, headcount: 5, members: [{ ...member, isViewer: true }],
        viewer: { ...base.viewer, isMember: true, hasPass: true, passId: 'pay1', people: 2, paidPaise: 47200 },
        bill: { ...bill, settled: true, billSettledAt: '2026-12-21T17:00:00.000Z', grossPaidPaise: 300000, discountPaise: 40000, paidPaise: 260000, remainingPaise: 0, differencePaise: 0 } },
    })
    usePlansStore.setState({ plansById: {} })
    renderPage()
    expect(await screen.findByText('Settled')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pay bill' })).not.toBeInTheDocument()
    expect(screen.getByText('Group discount taken')).toBeInTheDocument()
    expect(screen.getByText('− ₹400')).toBeInTheDocument()
  })

  it('the poster: Edit while nobody has joined; once someone has, no edit and their party’s pass instead', async () => {
    getPlan.mockResolvedValue({
      plan: { ...base, isPoster: true, editable: true, joinable: false, posting: { totalPaise: 70800, basePaise: 60000, gstPaise: 10800 },
        viewer: { isPoster: true, isMember: false, hasPass: true, passId: 'post1', people: 3, paidPaise: 70800 } },
    })
    const { unmount } = renderPage()
    expect(await screen.findByText(/nobody has joined yet/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Your party’s pass/ })).toBeInTheDocument()
    expect(screen.getByText('Paid to post')).toBeInTheDocument()
    unmount()

    getPlan.mockResolvedValue({
      plan: { ...base, isPoster: true, editable: false, joinable: false, memberCount: 1, headcount: 5, members: [member],
        posting: { totalPaise: 70800, basePaise: 60000, gstPaise: 10800 },
        viewer: { isPoster: true, isMember: false, hasPass: true, passId: 'post1', people: 3, paidPaise: 70800 } },
    })
    usePlansStore.setState({ plansById: {} })
    renderPage()
    expect(await screen.findByText('Sam, 30')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.queryByText(/nobody has joined yet/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Join/ })).not.toBeInTheDocument()
  })

  it('a started plan offers nothing to an outsider', async () => {
    getPlan.mockResolvedValue({ plan: { ...base, isPast: true, joinable: false } })
    renderPage()
    expect(await screen.findByText('Started')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Join/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /pass/i })).not.toBeInTheDocument()
  })
})

describe('Plan page · Payments (19 Dec 2026)', () => {
  const bill = { billPaise: 300000, billEnteredAt: '2026-12-21T15:00:00.000Z', billSettledAt: null, settled: false, headcount: 5, discountPct: 20,
    discountUnlocked: false, partiesScanned: 1, partiesTotal: 3, grossPaidPaise: 100000, discountPaise: 0, paidPaise: 100000, paymentCount: 1, remainingPaise: 200000, differencePaise: -200000 }

  it('Payments sits beside the pass and Pay bill and opens the payments page', async () => {
    getPlan.mockResolvedValue({ plan: { ...base, isMember: true, joinable: false,
      viewer: { ...base.viewer, isMember: true, hasPass: true, passId: 'pay1', people: 2, paidPaise: 47200 }, bill } })
    renderPage()
    expect(await screen.findByRole('button', { name: 'Pay bill' })).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Payments' }))
    expect(screen.getByText('PAYMENTS PAGE')).toBeInTheDocument()
  })

  it('all three buttons are there from the start, before any bill or payment (founder’s call, 19 Dec 2026)', async () => {
    getPlan.mockResolvedValue({ plan: { ...base, isMember: true, joinable: false,
      viewer: { ...base.viewer, isMember: true, hasPass: true, passId: 'pay1', people: 2, paidPaise: 47200 },
      bill: { ...bill, billPaise: null, billEnteredAt: null, grossPaidPaise: 0, paidPaise: 0, paymentCount: 0, remainingPaise: null } } })
    renderPage()
    expect(await screen.findByRole('button', { name: 'Pay bill' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Show my pass' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Payments' })).toBeInTheDocument()
  })

  it('after settlement, Payments stays so the proof stays reachable', async () => {
    getPlan.mockResolvedValue({ plan: { ...base, isMember: true, joinable: false,
      viewer: { ...base.viewer, isMember: true, hasPass: true, passId: 'pay1', people: 2, paidPaise: 47200 },
      bill: { ...bill, settled: true, billSettledAt: '2026-12-21T17:00:00.000Z', grossPaidPaise: 300000, discountPaise: 40000, paidPaise: 260000, paymentCount: 3, remainingPaise: 0, differencePaise: 0 } } })
    renderPage()
    expect(await screen.findByText('Settled')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Payments' })).toBeInTheDocument()
  })
})

describe('Plan page · cashback at the venue (WALLETSHOPS.md §4A.2)', () => {
  it("reads the venue's rule as a reason to pay the bill in the app; none, nothing", async () => {
    getPlan.mockResolvedValue({ plan: { ...base, venue: { ...venue, cashback: { type: 'percent', percent: 10 } } } })
    const first = renderPage()
    expect(await screen.findByText('Earn 10% back as Cirkle cashback when you pay the bill at Blue Tokai in the app.')).toBeInTheDocument()
    first.unmount()

    getPlan.mockResolvedValue({ plan: base })
    usePlansStore.setState({ plansById: {} })
    renderPage()
    expect(await screen.findByText('Sunday brunch and board games')).toBeInTheDocument()
    expect(screen.queryByText(/Cirkle cashback/)).not.toBeInTheDocument()
  })
})
