import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { useTourStore } from '../../store/tourStore.js'
import WalletTour from './WalletTour.jsx'

// The walkthrough overlay spotlights the current step's data-tour element and
// shows a card: a step counter, the title, the text, Skip, and Next on steps
// that wait for a tap (action steps say to tap the glowing element instead).

beforeEach(() => {
  localStorage.clear()
  useTourStore.getState().reset()
  Element.prototype.scrollIntoView = vi.fn() // jsdom has none
})

function renderTour() {
  return render(
    <MemoryRouter initialEntries={['/wallet']}>
      <div data-tour="balance">balance</div>
      <button type="button" data-tour="add-money">
        Add money
      </button>
      <button type="button" data-tour="qr">
        qr
      </button>
      <WalletTour />
    </MemoryRouter>,
  )
}

describe('WalletTour overlay', () => {
  it('spotlights the current step with a counter, title and Next; an action step asks for a tap instead', async () => {
    useTourStore.getState().start('full')
    renderTour()
    expect(await screen.findByRole('dialog')).toHaveTextContent('Step 1 of 7')
    expect(screen.getByRole('heading', { name: 'Your wallet balance' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByRole('heading', { name: 'Add money' })).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toHaveTextContent('Step 2 of 7')
    expect(screen.getByText('Tap the glowing part')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument()
  })

  it('the short tour ends with Done on the QR and is remembered on the device', async () => {
    useTourStore.getState().start('short')
    renderTour()
    await userEvent.click(await screen.findByRole('button', { name: 'Next' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Next' }))
    expect(await screen.findByRole('heading', { name: 'Pay with this QR' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(useTourStore.getState().active).toBe(false)
    expect(JSON.parse(localStorage.getItem('cirkle.walletTour')).completedAt).toBeTruthy()
  })

  it('Skip tour ends it at once', async () => {
    useTourStore.getState().start('full')
    renderTour()
    await userEvent.click(await screen.findByRole('button', { name: 'Skip tour' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(useTourStore.getState().active).toBe(false)
  })

  it('hides while Razorpay is open', async () => {
    useTourStore.getState().start('full')
    renderTour()
    await screen.findByRole('dialog')
    act(() => useTourStore.setState({ paused: true }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
