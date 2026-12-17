import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

// The Wallet tab renders whichever system the admin switch points at
// (WALLETSHOPS.md §3): the untouched event wallet, Wallet Cashback, or the
// Walletshops placeholder; a skeleton while unknown and a retry on error.

let state
vi.mock('../store/walletSystemStore.js', () => ({ useWalletSystemStore: (selector) => selector(state) }))
vi.mock('./Wallet.jsx', () => ({ default: () => <p>EVENT WALLET</p> }))
vi.mock('./CashbackWallet.jsx', () => ({ default: () => <p>CASHBACK WALLET</p> }))

import { WalletSwitch } from './WalletSwitch.jsx'

const renderSwitch = () => render(<MemoryRouter><WalletSwitch /></MemoryRouter>)

describe('the Wallet tab switch', () => {
  beforeEach(() => {
    state = { info: null, error: '', fetch: vi.fn() }
  })

  it('fetches the switch and shows a skeleton while it is unknown', () => {
    renderSwitch()
    expect(state.fetch).toHaveBeenCalled()
    expect(screen.getByLabelText(/loading your wallet/i)).toBeInTheDocument()
  })

  it('renders the event wallet when the switch points at event', () => {
    state.info = { system: 'event' }
    renderSwitch()
    expect(screen.getByText('EVENT WALLET')).toBeInTheDocument()
  })

  it('renders Wallet Cashback when the switch points at cashback', () => {
    state.info = { system: 'cashback' }
    renderSwitch()
    expect(screen.getByText('CASHBACK WALLET')).toBeInTheDocument()
    expect(screen.queryByText('EVENT WALLET')).toBeNull()
  })

  it('renders the placeholder for Walletshops', () => {
    state.info = { system: 'walletshops' }
    renderSwitch()
    expect(screen.getByText(/being set up/i)).toBeInTheDocument()
  })

  it('offers a retry when the switch could not be read', () => {
    state.error = 'Could not load your wallet.'
    renderSwitch()
    expect(screen.getByText('Could not load your wallet.')).toBeInTheDocument()
    screen.getByRole('button', { name: /try again/i }).click()
    expect(state.fetch).toHaveBeenCalledWith({ force: true })
  })
})
