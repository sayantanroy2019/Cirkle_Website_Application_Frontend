import { Check } from 'lucide-react'
import { spendLine, spendOffered } from '../../lib/cashback.js'

/**
 * The Use cashback switch on a checkout (WALLETSHOPS.md §4A.3; decisions 5,
 * 10, 14, 15). Shown only when the server's quote says this place takes
 * cashback and the user holds some; the line under it is the quote's own
 * word. Below the minimum purchase it stays visible but cannot be turned on,
 * so the user learns what would unlock it.
 */
export default function UseCashback({ quote, on, onChange, disabled = false }) {
  if (!spendOffered(quote)) return null
  const usable = quote.allowed === true
  const checked = on && usable
  return (
    <div className="mt-4 card-dark hover:translate-y-0 p-4">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled || !usable}
        onClick={() => onChange(!on)}
        className="w-full flex items-center justify-between gap-3 text-left disabled:opacity-60 disabled:pointer-events-none"
      >
        <span className="min-w-0">
          <span className="block font-body text-[14px] font-semibold text-white">Use Cirkle cashback</span>
          <span className="block mt-0.5 font-body text-[12.5px] leading-[1.45] text-cirkle-text-muted">{spendLine(quote)}</span>
        </span>
        <span
          aria-hidden="true"
          className={`w-6 h-6 shrink-0 rounded-[7px] border flex items-center justify-center transition-colors ${
            checked ? 'bg-cirkle-yellow border-cirkle-yellow text-cirkle-text-dark' : 'border-cirkle-border-card'
          }`}
        >
          {checked && <Check size={16} strokeWidth={3} />}
        </span>
      </button>
    </div>
  )
}
