import { X } from 'lucide-react'

/**
 * The plans pilot (PLANS.md §15, decision 57): shown when someone not on the
 * pilot list taps Post a plan. The tap has already been recorded by the
 * server, so the Cirkle team sees who wanted in; this just says so. No
 * message goes out automatically — the team contacts people themselves.
 */
export function PilotWaitlistDialog({ alreadyWaitlisted = false, onClose }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pilot-waitlist-title"
    >
      <div className="w-full sm:max-w-[420px] bg-cirkle-card border border-cirkle-border-card rounded-t-[20px] sm:rounded-[20px] p-6">
        <div className="flex items-start justify-between gap-4">
          <h2 id="pilot-waitlist-title" className="font-body text-[20px] font-bold text-white leading-snug">
            {alreadyWaitlisted ? 'You’re already on the waitlist' : 'You’re on the waitlist'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 -mr-1 -mt-1 flex-shrink-0 flex items-center justify-center rounded-full text-cirkle-text-muted transition-all duration-200 hover:bg-white/10 hover:text-white"
            aria-label="Close"
          >
            <X size={20} strokeWidth={2} />
          </button>
        </div>

        <p className="mt-2 font-body text-[14px] text-cirkle-text-muted leading-relaxed">
          Posting plans is open to a small pilot group right now. {alreadyWaitlisted ? 'You’re on the waitlist, and' : 'We’ve added you to the waitlist, and'} the Cirkle team will let you know when it’s your turn.
        </p>

        <button type="button" onClick={onClose} className="btn-primary w-full px-8 py-3.5 mt-6">
          Got it
        </button>
      </div>
    </div>
  )
}

export default PilotWaitlistDialog
