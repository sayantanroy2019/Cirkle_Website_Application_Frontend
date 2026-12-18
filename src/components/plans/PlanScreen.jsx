import { ArrowLeft } from 'lucide-react'
import BottomNav from '../BottomNav.jsx'

/**
 * The frame every full-page Plans screen uses: a header with back + title,
 * one scroll area, an optional call-to-action bar pinned above the bottom
 * nav. Same shape as AppShell (flex column, no position:fixed) so iOS Chrome
 * cannot drift the bars while scrolling.
 */
export function PlanScreen({ title, onBack, children, cta = null, showNav = true, activeTo = '/plans' }) {
  return (
    <div className="h-[100dvh] flex flex-col overflow-hidden bg-cirkle-black">
      <header className="flex-none flex items-center gap-2 px-3 h-14 bg-cirkle-black border-b border-cirkle-border">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="w-9 h-9 flex items-center justify-center rounded-full text-white transition-all duration-200 hover:bg-white/10"
            aria-label="Back"
          >
            <ArrowLeft size={22} strokeWidth={2} />
          </button>
        )}
        <h1 className="font-body text-[17px] font-bold text-white truncate">{title}</h1>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto">
        <div className="max-w-[480px] mx-auto w-full">{children}</div>
      </main>

      {cta && (
        <div className="flex-none px-6 py-3 bg-cirkle-black border-t border-cirkle-border">
          <div className="max-w-[480px] mx-auto w-full">{cta}</div>
        </div>
      )}

      {showNav && <BottomNav activeTo={activeTo} />}
    </div>
  )
}

export default PlanScreen
