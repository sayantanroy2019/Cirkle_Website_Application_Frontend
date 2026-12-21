import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PilotWaitlistDialog } from './PilotWaitlistDialog.jsx'

// The pilot's popup (PLANS.md §15): first tap vs repeat tap, and Got it closes it.
describe('PilotWaitlistDialog', () => {
  it('tells a first-time tapper they have been added to the waitlist', async () => {
    const onClose = vi.fn()
    render(<PilotWaitlistDialog onClose={onClose} />)
    expect(screen.getByRole('dialog', { name: 'You’re on the waitlist' })).toBeInTheDocument()
    expect(screen.getByText(/We’ve added you to the waitlist, and the Cirkle team will let you know/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Got it' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('tells a repeat tapper they are already on it', () => {
    render(<PilotWaitlistDialog alreadyWaitlisted onClose={() => {}} />)
    expect(screen.getByRole('dialog', { name: 'You’re already on the waitlist' })).toBeInTheDocument()
    expect(screen.getByText(/You’re on the waitlist, and the Cirkle team/)).toBeInTheDocument()
  })
})
