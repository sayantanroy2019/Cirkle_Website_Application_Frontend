import { formatRupees } from './wallet.js'

/**
 * Cashback earning rules as the API spells them (WALLETSHOPS.md §4A.2,
 * decisions 16 and 17): { type: 'flat', amountPaise } | { type: 'percent',
 * percent } | null. The server sends a rule only while the wallet switch is
 * at Wallet Cashback, so a non-null rule is always worth showing. The grant
 * itself is computed server-side when the payment lands; these helpers only
 * describe it and preview it.
 */

/** '₹50' | '10%' | null */
export function cashbackLabel(rule) {
  if (!rule) return null
  if (rule.type === 'flat') return rule.amountPaise > 0 ? formatRupees(rule.amountPaise) : null
  if (rule.type === 'percent') return rule.percent > 0 ? `${rule.percent}%` : null
  return null
}

/** What a payment of `paise` would earn — the server's own arithmetic: percent floored, flat capped at what is paid. 0 for nothing. */
export function cashbackFor(rule, paise) {
  if (!rule || !Number.isInteger(paise) || paise <= 0) return 0
  const raw = rule.type === 'flat' ? rule.amountPaise : rule.type === 'percent' ? Math.floor((paise * rule.percent) / 100) : 0
  if (!Number.isFinite(raw) || raw <= 0) return 0
  return Math.min(raw, paise)
}

/** 'Earn ₹50 back as Cirkle cashback' / 'Earn 10% back as Cirkle cashback' / null */
export function earnLine(rule) {
  const label = cashbackLabel(rule)
  return label ? `Earn ${label} back as Cirkle cashback` : null
}

/**
 * Spending (WALLETSHOPS.md §4A.3). The server's quote is the only word on
 * whether cashback can go on a purchase: `allowed` with `usablePaise`, or a
 * reason. The user is shown the control only when they hold cashback and
 * this place takes it — a switch elsewhere, a place turned off or an empty
 * wallet all render nothing. Below the minimum the control stays, off, so
 * they learn what would unlock it.
 */
export function spendOffered(quote) {
  if (!quote || !(quote.availablePaise > 0)) return false
  return quote.allowed === true || quote.reason === 'below_minimum'
}

/** The one line under "Use Cirkle cashback". */
export function spendLine(quote) {
  if (!quote) return null
  if (quote.allowed) return `${formatRupees(quote.usablePaise)} of your ${formatRupees(quote.availablePaise)} cashback goes on this.`
  if (quote.reason === 'below_minimum') return `Cashback can be used on purchases of ${formatRupees(quote.minPurchasePaise)} or more.`
  return null
}

/** The cashback part of a purchase once the switch is on: the quote's figure, never more than the purchase. */
export function cashbackPart(quote, on, totalPaise) {
  if (!on || !quote?.allowed || !(totalPaise > 0)) return 0
  return Math.min(quote.usablePaise, totalPaise)
}
