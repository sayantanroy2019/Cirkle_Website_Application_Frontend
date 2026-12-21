import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

// The shell is open to guests (PUBLIC-BROWSING.md): the same tabs, a Log in
// button where a member's wallet sits, and nothing fetched that needs a
// session. Log in remembers the page so the OTP brings them back to it.

vi.mock('../store/cityStore.js', () => ({ useActiveCity: () => ({ activeCityName: 'Kolkata' }) }))
const prefetch = vi.fn()
vi.mock('../store/walletStore.js', () => ({ useWalletStore: (selector) => selector({ prefetch }) }))

import { useAuthStore } from '../store/authStore.js'
import { AppShell } from './AppShell.jsx'

function renderShell(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/feed" element={<p>HOME</p>} />
        </Route>
        <Route path="/phone" element={<p>PHONE</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  prefetch.mockReset()
  sessionStorage.clear()
  useAuthStore.getState().clearToken()
})

describe('AppShell', () => {
  it('a guest gets Log in where the wallet sits, and no wallet prefetch', async () => {
    renderShell('/feed?tab=events')
    expect(screen.getByText('HOME')).toBeInTheDocument()
    expect(screen.queryByLabelText('My wallet')).not.toBeInTheDocument()
    expect(prefetch).not.toHaveBeenCalled()
    // One for the phone bar, one for the desktop bar; either works.
    await userEvent.click(screen.getAllByRole('button', { name: 'Log in' })[0])
    expect(screen.getByText('PHONE')).toBeInTheDocument()
    expect(sessionStorage.getItem('cirkle-post-login-redirect')).toBe('/feed?tab=events')
  })

  it('a member gets the wallet button and the prefetch, and no Log in', () => {
    useAuthStore.getState().setToken('test-token')
    renderShell('/feed')
    expect(screen.getByLabelText('My wallet')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Log in' })).not.toBeInTheDocument()
    expect(prefetch).toHaveBeenCalledTimes(1)
  })
})
