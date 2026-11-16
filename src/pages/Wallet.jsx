import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Wallet as WalletIcon, PlusCircle, Lock, Receipt, ChevronRight } from 'lucide-react'
import { useWalletStore } from '../store/walletStore.js'
import { useTourStore } from '../store/tourStore.js'
import { formatRupees, formatValidTill } from '../lib/wallet.js'
import { ShowQrDialog, WalletQrImage } from '../components/wallet/WalletDialogs.jsx'

/**
 * My Wallet — the attendee's Cirkle Wallet (F&B spec Part 5, §5.1; redesigned
 * by the founder on 16 Nov 2026). Two cards:
 *
 *   1  Total wallet balance — the total, one line per live event, Add money,
 *      then the permanent wallet QR (tap it to enlarge for the stall)
 *   2  Payment history
 *
 * A tab inside the AppShell since 16 Nov 2026 — the footer "Wallet" (in My
 * Groups' old slot), the desktop top nav, the wallet icon in the mobile top
 * bar and the Profile pill all open it — so it has no page background or back
 * arrow of its own. Lock / unlock and Generate new QR live in Profile →
 * Wallet security.
 */

const QR_SIZE = 200

function IconTile({ icon: Icon }) {
  return (
    <span className="shrink-0 w-11 h-11 rounded-[12px] flex items-center justify-center bg-cirkle-yellow/12 text-cirkle-yellow" aria-hidden="true">
      <Icon size={22} strokeWidth={2} />
    </span>
  )
}

/** A full-width action row: icon · title + one line · chevron. */
function ActionCard({ icon, title, description, onClick, disabled = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="card-dark w-full text-left p-4 flex items-center gap-3.5 disabled:opacity-60 disabled:hover:translate-y-0"
    >
      <IconTile icon={icon} />
      <span className="flex-1 min-w-0">
        <span className="block font-body text-[15px] font-bold text-white">{title}</span>
        <span className="block mt-0.5 font-body text-[12.5px] text-cirkle-text-muted leading-snug">{description}</span>
      </span>
      <ChevronRight size={18} className="shrink-0 text-cirkle-text-muted" strokeWidth={2} />
    </button>
  )
}

function BalanceCard({ summary, isLoading, loadError, qrDataUrl, onAddMoney, onShowQr, onUnlock }) {
  const active = summary?.active ?? []
  const locked = Boolean(summary?.locked)
  const ready = Boolean(summary)
  return (
    <section className="card-dark p-5 hover:translate-y-0 relative overflow-hidden">
      <span aria-hidden="true" className="pointer-events-none absolute -top-16 -right-16 w-44 h-44 rounded-full bg-cirkle-yellow/10 blur-2xl" />
      {/* data-tour markers are what the walkthrough overlay spotlights. */}
      <div data-tour="balance" className="relative">
        <div className="flex items-center justify-between">
          <span className="font-body text-label uppercase tracking-[0.15em] text-cirkle-text-muted">Total wallet balance</span>
          {locked ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-red-400/15 px-2.5 py-1 font-body text-[11px] font-bold uppercase tracking-wider text-red-300">
              <Lock size={12} strokeWidth={2.5} /> Locked
            </span>
          ) : (
            <WalletIcon size={20} className="text-cirkle-yellow" strokeWidth={2} />
          )}
        </div>

        {isLoading ? (
          <div className="mt-3 h-12 w-40 rounded bg-cirkle-input animate-pulse" />
        ) : (
          <p className="mt-2 font-display text-section-lg leading-none text-cirkle-yellow">{formatRupees(summary?.totalBalancePaise ?? 0)}</p>
        )}

        <div className="mt-3">
          {loadError && <p className="font-body text-[13px] text-red-400">{loadError}</p>}
          {!isLoading && !loadError && active.length === 0 && (
            <p className="font-body text-[13px] text-cirkle-text-muted leading-relaxed">
              No active balance. Add money by clicking the button below.
            </p>
          )}
          {!isLoading &&
            active.map((a) => (
              <div key={a.eventId} className="flex items-baseline justify-between gap-3 py-1">
                <span className="font-body text-[13.5px] font-semibold text-white truncate">{a.eventName}</span>
                <span className="shrink-0 font-body text-[12.5px] text-cirkle-text-muted">
                  {active.length > 1 && <span className="text-white font-semibold mr-2">{formatRupees(a.balancePaise)}</span>}
                  {a.validTill ? `valid till ${formatValidTill(a.validTill)}` : 'live now'}
                </span>
              </div>
            ))}
        </div>
      </div>

      {/* Add money — opens the top-up page, which explains itself when no
          event is live. Allowed while locked: money in always is. */}
      <button
        type="button"
        onClick={onAddMoney}
        disabled={!ready}
        data-tour="add-money"
        className="btn-primary w-full py-3.5 mt-4 disabled:opacity-50 disabled:hover:translate-y-0"
      >
        <PlusCircle size={18} strokeWidth={2.5} className="mr-2" />
        Add money
      </button>

      <div className="mt-5 border-t border-cirkle-border" />

      {/* The permanent wallet QR — the same one as on WhatsApp. Tap to enlarge. */}
      <div className="mt-5 flex flex-col items-center">
        <button
          type="button"
          onClick={onShowQr}
          disabled={!ready}
          aria-label="Show your wallet QR full screen"
          data-tour="qr"
          className="rounded-card transition-transform duration-200 active:scale-[0.98] disabled:cursor-default"
        >
          {ready ? (
            <WalletQrImage qrUrl={summary.qrUrl} size={QR_SIZE} locked={locked} prerendered={qrDataUrl} />
          ) : (
            <div className="rounded-card bg-cirkle-input animate-pulse" style={{ width: QR_SIZE + 32, height: QR_SIZE + 32 }} />
          )}
        </button>
        <p className="mt-3 text-center font-body text-[13px] text-cirkle-text-muted leading-relaxed">
          {locked ? (
            <>
              Nobody can pay with this QR until you unlock.{' '}
              <button type="button" onClick={onUnlock} className="font-semibold text-cirkle-yellow transition-colors hover:text-cirkle-yellow-hover">
                Unlock in Profile →
              </button>
            </>
          ) : (
            'Show this at any stall to pay.'
          )}
        </p>
      </div>
    </section>
  )
}

export function Wallet() {
  const navigate = useNavigate()
  const [showQr, setShowQr] = useState(false)

  // Rendered from the cache the app shell warmed at launch; refreshed
  // quietly on every open so the balance is never more than a tap old.
  const summary = useWalletStore((s) => s.summary)
  const summaryError = useWalletStore((s) => s.summaryError)
  const qrDataUrl = useWalletStore((s) => (s.summary && s.qrForUrl === s.summary.qrUrl ? s.qrDataUrl : ''))
  const fetchSummary = useWalletStore((s) => s.fetchSummary)
  const events = useWalletStore((s) => s.events)
  const fetchEvents = useWalletStore((s) => s.fetchEvents)
  useEffect(() => {
    fetchSummary({ force: true })
    fetchEvents()
  }, [fetchSummary, fetchEvents])

  // First visit: the walkthrough starts once we know whether an event is live
  // (the full journey) or not (the short tour). Idempotent after that.
  const maybeStartTour = useTourStore((s) => s.maybeStart)
  useEffect(() => {
    if (summary && events) maybeStartTour({ hasLiveEvent: events.length > 0 })
  }, [summary, events, maybeStartTour])

  const isLoading = !summary && !summaryError
  const loadError = summary ? '' : summaryError
  const locked = Boolean(summary?.locked)
  const ready = Boolean(summary)

  return (
    <div className="px-6 py-6 max-w-[480px] mx-auto">
      <h1 className="font-display text-section-md text-white uppercase">My Wallet</h1>
      <p className="mt-1 font-body text-[13.5px] text-cirkle-text-muted">Show your QR at any stall to pay.</p>

      <div className="mt-5 flex flex-col gap-4">
        {/* Card 1 — balance, Add money, the QR */}
        <BalanceCard
          summary={summary}
          isLoading={isLoading}
          loadError={loadError}
          qrDataUrl={qrDataUrl}
          onAddMoney={() => navigate('/wallet/top-up')}
          onShowQr={() => setShowQr(true)}
          onUnlock={() => navigate('/profile')}
        />

        {/* Card 2 — payment history */}
        <ActionCard icon={Receipt} title="Payment history" description="Every top-up and every bill, event by event." onClick={() => navigate('/wallet/history')} disabled={!ready} />
      </div>

      {showQr && summary && (
        <ShowQrDialog qrUrl={summary.qrUrl} qrDataUrl={qrDataUrl} phoneMasked={summary.phoneMasked} locked={locked} onClose={() => setShowQr(false)} />
      )}
    </div>
  )
}

export default Wallet
