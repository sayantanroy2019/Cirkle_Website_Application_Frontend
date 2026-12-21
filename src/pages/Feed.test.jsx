import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

// Home's two tabs (PUBLIC-BROWSING.md): a member lands on Plans, a guest on
// Events — the Plans tab is a wall for them — and either can switch.

vi.mock('../components/home/VibesTab.jsx', () => ({ default: () => <p>PLANS TAB</p> }))
vi.mock('../components/home/EventsTab.jsx', () => ({ default: () => <p>EVENTS TAB</p> }))
vi.mock('../store/cityStore.js', () => ({ useCityStore: (selector) => selector({ activeCityId: 'kol' }) }))
vi.mock('../store/eventsStore.js', () => ({ useEventsStore: (selector) => selector({ fetchEvents: () => {} }) }))

import { useAuthStore } from '../store/authStore.js'
import { Feed } from './Feed.jsx'

const renderAt = (path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/feed" element={<Feed />} />
      </Routes>
    </MemoryRouter>,
  )

beforeEach(() => useAuthStore.getState().clearToken())

describe('Feed', () => {
  it('a guest lands on Events', () => {
    renderAt('/feed')
    expect(screen.getByText('EVENTS TAB')).toBeInTheDocument()
  })

  it('a guest can open the Plans tab deliberately, and come back', async () => {
    renderAt('/feed?tab=plans')
    expect(screen.getByText('PLANS TAB')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Events' }))
    expect(screen.getByText('EVENTS TAB')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Plans' }))
    expect(screen.getByText('PLANS TAB')).toBeInTheDocument()
  })

  it('a member lands on Plans and switches to Events', async () => {
    useAuthStore.getState().setToken('test-token')
    renderAt('/feed')
    expect(screen.getByText('PLANS TAB')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Events' }))
    expect(screen.getByText('EVENTS TAB')).toBeInTheDocument()
  })

  it('a member opening ?tab=events lands on Events', () => {
    useAuthStore.getState().setToken('test-token')
    renderAt('/feed?tab=events')
    expect(screen.getByText('EVENTS TAB')).toBeInTheDocument()
  })
})
