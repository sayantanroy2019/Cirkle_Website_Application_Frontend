import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { usePlansStore, EMPTY_DRAFT } from '../../store/plansStore.js'
import { PostPlanDetails } from './PostPlanDetails.jsx'

// Post a plan · step 2 (PLANS.md §4.3): the pinned venue and its ladder, the
// party counter (decision 37), validation before step 3, and the draft
// surviving in the store so Back loses nothing.

const venue = {
  id: 'v1', name: 'Third Wave', area: 'Indiranagar', city: { id: 'blr', name: 'Bengaluru' }, mapUrl: null,
  discountTiers: [{ people: 2, pct: 10 }, { people: 3, pct: 15 }, { people: 4, pct: 20 }], maxDiscountPct: 20,
}
const pad = (n) => String(n).padStart(2, '0')
const inDays = (n) => { const d = new Date(Date.now() + n * 86400000); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }

function renderStep() {
  return render(
    <MemoryRouter initialEntries={['/plans/new/details']}>
      <Routes>
        <Route path="/plans/new" element={<p>STEP 1</p>} />
        <Route path="/plans/new/details" element={<PostPlanDetails />} />
        <Route path="/plans/new/pay" element={<p>STEP 3</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  usePlansStore.setState({ draft: { ...EMPTY_DRAFT, venue } })
})

describe('Post a plan · details', () => {
  it('goes back to step 1 when no venue was picked', () => {
    usePlansStore.setState({ draft: { ...EMPTY_DRAFT } })
    renderStep()
    expect(screen.getByText('STEP 1')).toBeInTheDocument()
  })

  it('pins the venue and shows its ladder, highlighting the tier the party reaches', async () => {
    renderStep()
    expect(screen.getByText('Third Wave')).toBeInTheDocument()
    expect(screen.getByText('Group discount at Third Wave')).toBeInTheDocument()
    expect(screen.getByText('Just you')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'One fewer' })).toBeDisabled()

    await userEvent.click(screen.getByRole('button', { name: 'One more' }))
    await userEvent.click(screen.getByRole('button', { name: 'One more' }))
    expect(screen.getByText('You + 2 friends')).toBeInTheDocument()
    expect(screen.getByText('15% off').closest('li')).toHaveClass('text-cirkle-yellow')
    expect(screen.getByText('10% off').closest('li')).not.toHaveClass('text-cirkle-yellow')
    expect(usePlansStore.getState().draft.partySize).toBe(3)
  })

  it('caps the party at 10', async () => {
    usePlansStore.setState({ draft: { ...EMPTY_DRAFT, venue, partySize: 10 } })
    renderStep()
    expect(screen.getByRole('button', { name: 'One more' })).toBeDisabled()
  })

  it('refuses to continue with an empty form and names the fields', async () => {
    renderStep()
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByText('Give the plan a name.')).toBeInTheDocument()
    expect(screen.getByText('Say what the plan is.')).toBeInTheDocument()
    expect(screen.getByText('Pick a date.')).toBeInTheDocument()
    expect(screen.getByText('Pick a start time.')).toBeInTheDocument()
    expect(screen.queryByText('STEP 3')).not.toBeInTheDocument()
  })

  it('a valid form is kept in the draft and moves to step 3', async () => {
    renderStep()
    await userEvent.type(screen.getByLabelText('Plan name'), 'Coffee and board games')
    await userEvent.type(screen.getByLabelText('What’s the plan?'), 'Slow Saturday evening.')
    await userEvent.click(screen.getByRole('button', { name: 'Invite only' }))
    const date = screen.getByLabelText('Date')
    await userEvent.clear(date)
    await userEvent.type(date, inDays(2))
    await userEvent.type(screen.getByLabelText('Start time'), '19:00')
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByText('STEP 3')).toBeInTheDocument()
    const d = usePlansStore.getState().draft
    expect(d).toMatchObject({ name: 'Coffee and board games', description: 'Slow Saturday evening.', accessType: 'invite_only', startTime: '19:00', date: inDays(2) })
  })
})
