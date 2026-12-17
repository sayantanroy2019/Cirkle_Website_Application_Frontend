import { useEffect } from 'react'
import { Navigate } from 'react-router-dom'
import { useWalletSystemStore } from '../store/walletSystemStore.js'

/**
 * Wraps the event wallet's sub-pages (Add money, Payment history). When the
 * switch points at another system, a deep link to them lands on the Wallet
 * tab instead (WALLETSHOPS.md §3). While the switch is still unknown the
 * page renders; the backend refuses a top-up either way.
 */
export function EventWalletOnly({ children }) {
  const info = useWalletSystemStore((s) => s.info)
  const fetch = useWalletSystemStore((s) => s.fetch)
  useEffect(() => {
    fetch()
  }, [fetch])
  if (info && info.system !== 'event') return <Navigate to="/wallet" replace />
  return children
}

export default EventWalletOnly
