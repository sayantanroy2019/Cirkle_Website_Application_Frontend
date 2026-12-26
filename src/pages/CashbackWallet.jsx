import { useEffect, useState } from 'react'
import { Gift, Receipt, Info } from 'lucide-react'
import { ApiError } from '../lib/api.js'
import { useWalletSystemStore } from '../store/walletSystemStore.js'
import { getCashbackHistory, expiryLine, formatExpiryDate, conditionLines } from '../lib/walletSystems.js'
import { formatRupees, formatWhen } from '../lib/wallet.js'

/**
 * Wallet Cashback (WALLETSHOPS.md §4A, decision 8). The Wallet tab when the
 * switch points at cashback: the same two-card shape as the event wallet,
 * with no Add money.
 *
 *   1  Cashback — what the user can spend, and the soonest expiry
 *   2  History — every grant, spend, expiry and refund, newest first
 *   3  How cashback works — the conditions, from the live settings; the
 *      cashback_earned WhatsApp sends people here to read them
 *
 * Nobody adds money here. Cashback is Cirkle's promise, spendable on tickets
 * and bills, never on plan tokens, never withdrawable (§4A.4). The copy never
 * says "balance" (decision 11).
 */
function EntryRow({ entry }) {
  const credit = entry.amountPaise > 0
  return (
    <li className="flex items-center gap-3 py-3 border-b border-cirkle-border last:border-b-0">
      <span className="flex-1 min-w-0">
        <span className="block font-body text-[14px] font-semibold text-white truncate">{entry.title}</span>
        <span className="block font-body text-[12px] text-cirkle-text-muted truncate">
          {entry.note ? `${entry.note} · ` : ''}
          {formatWhen(entry.at)}
          {entry.expiresAt ? ` · expires ${formatExpiryDate(entry.expiresAt)}` : ''}
        </span>
      </span>
      <span className="text-right shrink-0">
        <span className={`block font-body text-[15px] font-bold tabular-nums ${credit ? 'text-cirkle-yellow' : 'text-white'}`}>
          {credit ? '+' : '−'}
          {formatRupees(Math.abs(entry.amountPaise))}
        </span>
        <span className="block font-body text-[11.5px] text-cirkle-text-muted tabular-nums">after {formatRupees(entry.balanceAfterPaise)}</span>
      </span>
    </li>
  )
}

export function CashbackWallet() {
  const info = useWalletSystemStore((s) => s.info)
  const cashback = info?.cashback
  const [history, setHistory] = useState(null)
  const [historyError, setHistoryError] = useState('')

  // Refetched whenever the switch's view refreshes, so a new grant shows on the next open.
  useEffect(() => {
    let active = true
    getCashbackHistory({ limit: 50 })
      .then((d) => {
        if (active) setHistory(d.data ?? [])
      })
      .catch((err) => {
        if (active) setHistoryError(err instanceof ApiError ? err.message : 'Could not load your history.')
      })
    return () => {
      active = false
    }
  }, [info])

  return (
    <div className="space-y-4">
      <section className="card-dark p-5 hover:translate-y-0 relative overflow-hidden">
        <span aria-hidden="true" className="pointer-events-none absolute -top-16 -right-16 w-44 h-44 rounded-full bg-cirkle-yellow/10 blur-2xl" />
        <div className="relative">
          <div className="flex items-center justify-between">
            <span className="font-body text-label uppercase tracking-[0.15em] text-cirkle-text-muted">Cashback</span>
            <Gift size={20} className="text-cirkle-yellow" strokeWidth={2} aria-hidden="true" />
          </div>
          <p className="mt-2 font-display text-section-lg leading-none text-cirkle-yellow">{formatRupees(cashback?.availablePaise ?? 0)}</p>
          <p className="mt-3 font-body text-[13px] text-cirkle-text-light">{expiryLine(cashback)}</p>
          <p className="mt-2 font-body text-[12.5px] text-cirkle-text-muted leading-relaxed">
            Earned on Cirkle. Spend it on tickets and bills at partner venues. It cannot be withdrawn or sent to anyone.
          </p>
        </div>
      </section>

      <section className="card-dark p-5 hover:translate-y-0">
        <div className="flex items-center gap-3">
          <span className="shrink-0 w-11 h-11 rounded-[12px] flex items-center justify-center bg-cirkle-yellow/12 text-cirkle-yellow" aria-hidden="true">
            <Receipt size={22} strokeWidth={2} />
          </span>
          <h2 className="font-body text-[15px] font-bold text-white">History</h2>
        </div>
        <div className="mt-3">
          {historyError && <p className="font-body text-[13px] text-red-400">{historyError}</p>}
          {history === null && !historyError && (
            <div className="space-y-2" aria-label="Loading history">
              <div className="h-10 rounded bg-cirkle-input animate-pulse" />
              <div className="h-10 rounded bg-cirkle-input animate-pulse" />
            </div>
          )}
          {history && history.length === 0 && (
            <p className="font-body text-[13px] text-cirkle-text-muted leading-relaxed">
              No cashback yet. When Cirkle grants you cashback it appears here, with the day it expires.
            </p>
          )}
          {history && history.length > 0 && (
            <ul>
              {history.map((e) => (
                <EntryRow key={e.id} entry={e} />
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="card-dark p-5 hover:translate-y-0" aria-labelledby="cashback-conditions">
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 rounded-full bg-cirkle-yellow/15 flex items-center justify-center shrink-0">
            <Info size={18} className="text-cirkle-yellow" strokeWidth={2} aria-hidden="true" />
          </span>
          <h2 id="cashback-conditions" className="font-body text-[15px] font-bold text-white">How cashback works</h2>
        </div>
        <ul className="mt-3 space-y-2">
          {conditionLines(cashback).map((line) => (
            <li key={line} className="flex gap-2 font-body text-[13px] leading-relaxed text-cirkle-text-light">
              <span aria-hidden="true" className="text-cirkle-yellow">•</span>
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

export default CashbackWallet
