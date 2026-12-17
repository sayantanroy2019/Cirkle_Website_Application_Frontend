import { useEffect } from 'react'
import { Wallet as WalletIcon } from 'lucide-react'
import { useWalletSystemStore } from '../store/walletSystemStore.js'
import Wallet from './Wallet.jsx'
import CashbackWallet from './CashbackWallet.jsx'

/**
 * The Wallet tab (WALLETSHOPS.md §3): renders whichever wallet system the
 * admin switch points at. The event wallet page is untouched (decision 1);
 * this component only decides whether it is the one shown.
 *
 *   event        the F&B event wallet (pages/Wallet.jsx)
 *   cashback     Wallet Cashback (pages/CashbackWallet.jsx)
 *   walletshops  a placeholder until Add money exists (slice 5, gated by §8)
 */
function Skeleton() {
  return (
    <div className="space-y-4" aria-label="Loading your wallet">
      <div className="card-dark p-5 hover:translate-y-0">
        <div className="h-3 w-24 rounded bg-cirkle-input animate-pulse" />
        <div className="mt-4 h-12 w-40 rounded bg-cirkle-input animate-pulse" />
      </div>
      <div className="card-dark p-5 hover:translate-y-0">
        <div className="h-10 rounded bg-cirkle-input animate-pulse" />
      </div>
    </div>
  )
}

function WalletshopsPlaceholder() {
  return (
    <section className="card-dark p-5 hover:translate-y-0">
      <div className="flex items-center justify-between">
        <span className="font-body text-label uppercase tracking-[0.15em] text-cirkle-text-muted">Wallet</span>
        <WalletIcon size={20} className="text-cirkle-yellow" strokeWidth={2} aria-hidden="true" />
      </div>
      <p className="mt-3 font-body text-[14px] text-white font-semibold">Your Cirkle wallet is being set up.</p>
      <p className="mt-1 font-body text-[13px] text-cirkle-text-muted leading-relaxed">Check back soon.</p>
    </section>
  )
}

export function WalletSwitch() {
  const info = useWalletSystemStore((s) => s.info)
  const error = useWalletSystemStore((s) => s.error)
  const fetch = useWalletSystemStore((s) => s.fetch)
  useEffect(() => {
    fetch()
  }, [fetch])

  if (!info) {
    if (error) {
      return (
        <section className="card-dark p-5 hover:translate-y-0">
          <p className="font-body text-[13px] text-red-400">{error}</p>
          <button type="button" onClick={() => fetch({ force: true })} className="btn-primary mt-4 w-full py-3">
            Try again
          </button>
        </section>
      )
    }
    return <Skeleton />
  }
  if (info.system === 'cashback') return <CashbackWallet />
  if (info.system === 'walletshops') return <WalletshopsPlaceholder />
  return <Wallet />
}

export default WalletSwitch
