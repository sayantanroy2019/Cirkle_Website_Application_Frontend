import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

// My Wallet after the 16 Nov 2026 redesign: two cards. The balance card
// carries the total, one line per live event, Add money, then the permanent
// QR (tap to enlarge); the history card follows. The Top up / Show QR tiles
// and the Lock / Generate new QR rows are gone — the last two live in Profile.

vi.mock('../lib/api.js', () => ({ api: { get: vi.fn(), post: vi.fn() }, ApiError: class ApiError extends Error {} }))

const QR_URL = 'https://www.cirkle.live/w/abcdefghijklmnopqrstuvwxyz'
const PNG = 'data:image/png;base64,iVBORw0KGgo='
let state
vi.mock('../store/walletStore.js', () => ({ useWalletStore: (selector) => selector(state) }))
const maybeStartTour = vi.fn()
vi.mock('../store/tourStore.js', () => ({ useTourStore: (selector) => selector({ maybeStart: maybeStartTour }) }))

import { Wallet } from './Wallet.jsx'

const summaryWith = (over = {}) => ({
  hasWallet: true,
  phoneMasked: '+91 98••• ••321',
  locked: false,
  totalBalancePaise: 310000,
  active: [
    { eventId: 'e1', eventName: 'House of Dead', balancePaise: 240000, validTill: null },
    { eventId: 'e2', eventName: 'Shreya', balancePaise: 70000, validTill: null },
  ],
  qrUrl: QR_URL,
  qrGeneration: 1,
  rules: { minTopupPaise: 5000, maxTopupPaise: 1000000, quickAmountsPaise: [], expiryHoursAfterEnd: 24 },
  ...over,
})

function setState(summary, events = [{ id: 'e1', name: 'House of Dead' }]) {
  state = { summary, summaryError: '', qrDataUrl: PNG, qrForUrl: QR_URL, events, fetchSummary: vi.fn(), fetchEvents: vi.fn(), patchSummary: vi.fn() }
}

function renderWallet() {
  return render(
    <MemoryRouter initialEntries={['/wallet']}>
      <Routes>
        <Route path="/wallet" element={<Wallet />} />
        <Route path="/wallet/top-up" element={<p>TOP-UP PAGE</p>} />
        <Route path="/wallet/history" element={<p>HISTORY PAGE</p>} />
        <Route path="/profile" element={<p>PROFILE PAGE</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

const qrButton = () => screen.getByRole('button', { name: /show your wallet qr full screen/i })

describe('My Wallet page', () => {
  beforeEach(() => setState(summaryWith()))

  it('shows the total, one line per live event, Add money, the QR and Payment history — nothing else', () => {
    renderWallet()
    expect(screen.getByText('₹3,100')).toBeInTheDocument()
    expect(screen.getByText('House of Dead')).toBeInTheDocument()
    expect(screen.getByText('₹2,400')).toBeInTheDocument()
    expect(screen.getByText('Shreya')).toBeInTheDocument()
    expect(screen.getByText('₹700')).toBeInTheDocument()
    expect(screen.getAllByText('live now')).toHaveLength(2)
    expect(screen.getByRole('button', { name: /add money/i })).toBeEnabled()
    expect(screen.getByRole('img', { name: /wallet qr code/i })).toHaveAttribute('src', PNG)
    expect(screen.getByRole('button', { name: /payment history/i })).toBeEnabled()
    for (const gone of ['Top up', 'Show QR', 'Lock wallet', 'Unlock wallet', 'Generate new QR']) {
      expect(screen.queryByText(gone)).not.toBeInTheDocument()
    }
  })

  it('marks the balance, Add money and the QR for the walkthrough, and asks it to start once events are known', () => {
    renderWallet()
    for (const mark of ['balance', 'add-money', 'qr']) {
      expect(document.querySelector(`[data-tour="${mark}"]`)).not.toBeNull()
    }
    expect(maybeStartTour).toHaveBeenCalledWith({ hasLiveEvent: true })
  })

  it('tells the walkthrough when nothing is live', () => {
    setState(summaryWith({ totalBalancePaise: 0, active: [] }), [])
    renderWallet()
    expect(maybeStartTour).toHaveBeenCalledWith({ hasLiveEvent: false })
  })

  it('Add money sits above the QR and opens the top-up page', async () => {
    renderWallet()
    const add = screen.getByRole('button', { name: /add money/i })
    expect(add.compareDocumentPosition(qrButton()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await userEvent.click(add)
    expect(screen.getByText('TOP-UP PAGE')).toBeInTheDocument()
  })

  it('tapping the QR opens it full screen', async () => {
    renderWallet()
    await userEvent.click(qrButton())
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveTextContent('Your wallet QR')
    expect(within(dialog).getByRole('img', { name: /wallet qr code/i })).toHaveAttribute('src', PNG)
  })

  it('Payment history opens the history page', async () => {
    renderWallet()
    await userEvent.click(screen.getByRole('button', { name: /payment history/i }))
    expect(screen.getByText('HISTORY PAGE')).toBeInTheDocument()
  })

  it('a locked wallet keeps the QR, dimmed under a Locked band, keeps Add money, and points to Profile to unlock', async () => {
    setState(summaryWith({ locked: true }))
    renderWallet()
    expect(screen.getAllByText('Locked').length).toBeGreaterThanOrEqual(2) // header chip + band on the QR
    expect(screen.getByRole('img', { name: /wallet qr code/i })).toHaveClass('opacity-30')
    expect(screen.getByRole('button', { name: /add money/i })).toBeEnabled()
    await userEvent.click(screen.getByRole('button', { name: /unlock in profile/i }))
    expect(screen.getByText('PROFILE PAGE')).toBeInTheDocument()
  })

  it('with nothing live: ₹0, the counter hint, the QR still shown and Add money still there', () => {
    setState(summaryWith({ totalBalancePaise: 0, active: [] }))
    renderWallet()
    expect(screen.getByText('₹0')).toBeInTheDocument()
    expect(screen.getByText('No active balance. Add money by clicking the button below.')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /wallet qr code/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /add money/i })).toBeEnabled()
  })

  it('while the summary is still loading, the buttons wait', () => {
    state = { summary: null, summaryError: '', qrDataUrl: '', qrForUrl: '', events: null, fetchSummary: vi.fn(), fetchEvents: vi.fn(), patchSummary: vi.fn() }
    renderWallet()
    expect(screen.getByRole('button', { name: /add money/i })).toBeDisabled()
    expect(qrButton()).toBeDisabled()
    expect(screen.getByRole('button', { name: /payment history/i })).toBeDisabled()
  })
})
