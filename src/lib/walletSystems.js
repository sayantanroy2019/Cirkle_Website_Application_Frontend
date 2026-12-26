import { api } from './api.js'
import { formatRupees } from './wallet.js'

/**
 * Wallet systems (WALLETSHOPS.md §3, §4A) — the switch's state and the
 * user's cashback, one function per /wallet-systems endpoint, plus the
 * formatters the cashback screens share. The event wallet keeps lib/wallet.js.
 */
export const getWalletSystems = () => api.get('/wallet-systems')
export const getCashbackHistory = (params = {}) => api.get('/wallet-systems/history', { params: { bucket: 'cashback', ...params } })
/**
 * Whether, and how much, cashback can go on a purchase of `totalPaise` at
 * this place (WALLETSHOPS.md §4A.3): 'ticket' | 'planHost' | 'planJoiner'.
 * → { quote: { allowed, reason, availablePaise, usablePaise, capPercent, minPurchasePaise } }
 */
export const getCashbackQuote = (avenue, totalPaise) => api.get('/wallet-systems/quote', { params: { avenue, totalPaise } })

export function formatExpiryDate(iso) {
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** Whole days from now until an ISO instant; never negative. */
export function daysUntil(iso, now = new Date()) {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - now.getTime()) / 86400000))
}

/**
 * The one line under the cashback amount: the soonest expiry when there is
 * cashback to lose, otherwise how long cashback lives. Never the word
 * "balance" (decision 11).
 */
export function expiryLine(cashback, now = new Date()) {
  if (!cashback) return ''
  if (cashback.nextExpiry) {
    const days = daysUntil(cashback.nextExpiry.at, now)
    const when = days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`
    return `${formatRupees(cashback.nextExpiry.amountPaise)} expires ${when} · ${formatExpiryDate(cashback.nextExpiry.at)}`
  }
  return `Cashback you earn is yours for ${cashback.expiryDays} days.`
}
