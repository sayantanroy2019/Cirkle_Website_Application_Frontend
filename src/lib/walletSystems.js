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

/**
 * The conditions of spending cashback, in the user's words, from the live
 * settings the server sends (WALLETSHOPS.md §4A.3, §4A.4; decisions 4, 9,
 * 10, 14, 15). The WhatsApp that announces earned cashback points here
 * ("Conditions apply … review them in your Cirkle wallet"), so this list is
 * the one place the rules are spelled out — and it always reflects what the
 * admin has set right now, never a stale copy.
 */
export function conditionLines(cashback) {
  if (!cashback) return []
  const spend = cashback.spend ?? { ticket: true, planHost: true, planJoiner: true }
  const places = []
  if (spend.ticket) places.push('event tickets')
  if (spend.planHost && spend.planJoiner) places.push('the bill of a plan at a partner venue')
  else if (spend.planHost) places.push('the bill of a plan you posted')
  else if (spend.planJoiner) places.push('the bill of a plan you joined')
  const lines = []
  lines.push(
    places.length
      ? `Spend it on ${places.join(' and ')}. Never on the token to post or join a plan.`
      : 'Right now cashback cannot be spent anywhere; it stays in your wallet until a place opens.',
  )
  if (cashback.capPercent != null) {
    lines.push(
      cashback.capPercent < 100
        ? `Cashback covers up to ${cashback.capPercent}% of a purchase; you pay the rest as usual.`
        : 'Cashback can cover a whole purchase.',
    )
  }
  if (cashback.minPurchasePaise > 0) lines.push(`It can be used on purchases of ${formatRupees(cashback.minPurchasePaise)} or more.`)
  if (cashback.expiryDays) lines.push(`Each amount you earn is yours for ${cashback.expiryDays} days, then it lapses.`)
  lines.push('It cannot be withdrawn, transferred or exchanged for cash.')
  lines.push('If a purchase paid with cashback is refunded, the cashback part returns to your wallet as cashback.')
  lines.push('Cirkle may change these conditions; the ones shown here are the ones that apply.')
  return lines
}
