import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

// A deep link to the event wallet's sub-pages lands on the Wallet tab when
// the switch points elsewhere (WALLETSHOPS.md §3).

let state
vi.mock('../store/walletSystemStore.js', () => ({ useWalletSystemStore: (selector) => selector(state) }))

import { EventWalletOnly } from './EventWalletOnly.jsx'

const renderAt = () =>
  render(
    <MemoryRouter initialEntries={['/wallet/top-up']}>
      <Routes>
        <Route path="/wallet" element={<p>WALLET TAB</p>} />
        <Route path="/wallet/top-up" element={<EventWalletOnly><p>TOP-UP PAGE</p></EventWalletOnly>} />
      </Routes>
    </MemoryRouter>,
  )

describe('EventWalletOnly', () => {
  it('renders the page while the switch is unknown, and asks for it', () => {
    state = { info: null, fetch: vi.fn() }
    renderAt()
    expect(screen.getByText('TOP-UP PAGE')).toBeInTheDocument()
    expect(state.fetch).toHaveBeenCalled()
  })

  it('renders the page when the switch points at the event wallet', () => {
    state = { info: { system: 'event' }, fetch: vi.fn() }
    renderAt()
    expect(screen.getByText('TOP-UP PAGE')).toBeInTheDocument()
  })

  it('redirects to the Wallet tab when it points at cashback', () => {
    state = { info: { system: 'cashback' }, fetch: vi.fn() }
    renderAt()
    expect(screen.getByText('WALLET TAB')).toBeInTheDocument()
    expect(screen.queryByText('TOP-UP PAGE')).toBeNull()
  })
})
