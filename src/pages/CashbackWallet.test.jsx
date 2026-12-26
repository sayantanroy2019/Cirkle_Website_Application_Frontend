import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

// Wallet Cashback (WALLETSHOPS.md §4A): the cashback card with the amount
// and the soonest expiry, no Add money, the history with each entry's
// expiry, and never the word "balance" (decision 11).

let state
vi.mock('../store/walletSystemStore.js', () => ({ useWalletSystemStore: (selector) => selector(state) }))
const getCashbackHistory = vi.fn()
vi.mock('../lib/walletSystems.js', async (importOriginal) => {
  const mod = await importOriginal()
  return { ...mod, getCashbackHistory: (...a) => getCashbackHistory(...a) }
})
vi.mock('../lib/api.js', () => ({ api: { get: vi.fn() }, ApiError: class ApiError extends Error {} }))

import { CashbackWallet } from './CashbackWallet.jsx'

const soon = new Date(Date.now() + 10 * 86400000).toISOString()
const entries = [
  { id: 'e2', kind: 'adjustment', title: 'Adjustment', note: 'Granted to the wrong user', amountPaise: -20000, balanceAfterPaise: 50000, at: '2026-12-17T10:00:00Z', expiresAt: null },
  { id: 'e1', kind: 'cashback_grant', title: 'Cashback', note: 'Welcome to Cirkle', amountPaise: 70000, balanceAfterPaise: 70000, at: '2026-12-16T10:00:00Z', expiresAt: soon },
]

const renderPage = () => render(<MemoryRouter><CashbackWallet /></MemoryRouter>)

describe('Wallet Cashback', () => {
  beforeEach(() => {
    state = { info: { system: 'cashback', cashback: { availablePaise: 50000, nextExpiry: { at: soon, amountPaise: 50000 }, expiryDays: 180, capPercent: 50 }, money: { balancePaise: 0 } } }
    getCashbackHistory.mockReset()
    getCashbackHistory.mockResolvedValue({ data: entries, total: 2 })
  })

  it('shows the cashback, when it expires, no Add money, and the history with each grant’s expiry', async () => {
    renderPage()
    expect(screen.getByText('Cashback')).toBeInTheDocument()
    expect(screen.getByText('₹500')).toBeInTheDocument()
    expect(screen.getByText(/₹500 expires in 10 days/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /add money/i })).toBeNull()
    await waitFor(() => expect(screen.getByText('Welcome to Cirkle', { exact: false })).toBeInTheDocument())
    expect(screen.getByText('+₹700')).toBeInTheDocument()
    expect(screen.getByText('−₹200')).toBeInTheDocument()
    expect(screen.getAllByText(/expires/)).toHaveLength(2) // the card line and the grant row
    expect(getCashbackHistory).toHaveBeenCalledWith({ limit: 50 })
  })

  it('never says "balance"', async () => {
    renderPage()
    await waitFor(() => expect(screen.getByText('+₹700')).toBeInTheDocument())
    expect(document.body.textContent).not.toMatch(/balance/i)
  })

  it('explains an empty history and how long cashback lives', async () => {
    state.info.cashback = { availablePaise: 0, nextExpiry: null, expiryDays: 180, capPercent: 50 }
    getCashbackHistory.mockResolvedValue({ data: [], total: 0 })
    renderPage()
    expect(screen.getByText('₹0')).toBeInTheDocument()
    expect(screen.getByText('Cashback you earn is yours for 180 days.')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText(/No cashback yet/)).toBeInTheDocument())
  })

  it('shows the history error without hiding the cashback', async () => {
    getCashbackHistory.mockRejectedValue(new Error('boom'))
    renderPage()
    await waitFor(() => expect(screen.getByText('Could not load your history.')).toBeInTheDocument())
    expect(screen.getByText('₹500')).toBeInTheDocument()
  })
})

// The conditions (§4A.3, §4A.4): the WhatsApp that announces earned cashback
// says "review them in your Cirkle wallet", so they are spelled out here
// from the live settings.
describe('Wallet Cashback — how cashback works', () => {
  it('lists the conditions from the settings the server sent', async () => {
    state = { info: { system: 'cashback', cashback: { availablePaise: 50000, nextExpiry: null, expiryDays: 180, capPercent: 50, minPurchasePaise: 100000, spend: { ticket: true, planHost: true, planJoiner: true } }, money: { balancePaise: 0 } } }
    renderPage()
    expect(await screen.findByRole('heading', { name: 'How cashback works' })).toBeInTheDocument()
    expect(screen.getByText('Spend it on event tickets and the bill of a plan at a partner venue. Never on the token to post or join a plan.')).toBeInTheDocument()
    expect(screen.getByText('Cashback covers up to 50% of a purchase; you pay the rest as usual.')).toBeInTheDocument()
    expect(screen.getByText('It can be used on purchases of ₹1,000 or more.')).toBeInTheDocument()
    expect(screen.getByText('Each amount you earn is yours for 180 days, then it lapses.')).toBeInTheDocument()
    expect(screen.getByText('It cannot be withdrawn, transferred or exchanged for cash.')).toBeInTheDocument()
  })
})
