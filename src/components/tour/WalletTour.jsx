import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { X } from 'lucide-react'
import { useTourStore } from '../../store/tourStore.js'
import { STEPS, WALLET_TOUR_STEPS } from './walletTourSteps.js'

/**
 * The wallet walkthrough overlay (F&B Part 5, 16 Nov 2026). App.jsx loads it
 * lazily, only while a tour is active. It finds the current step's element by
 * its data-tour attribute, scrolls it into view, draws a dark veil with a
 * cut-out and a pulsing ring around it (CSS, transform and opacity only), and
 * a small card beside it. The veil never blocks taps: action steps need the
 * attendee to tap the glowing element itself, and the pages report that.
 */

const PAD = 8
const CARD_W = 320
const CARD_H_GUESS = 190
const FIND_TRIES = 90 // ~1.5 s at 60 fps for a target to mount after a route change

export default function WalletTour() {
  const { pathname } = useLocation()
  const active = useTourStore((s) => s.active)
  const step = useTourStore((s) => s.step)
  const variant = useTourStore((s) => s.variant)
  const paused = useTourStore((s) => s.paused)
  const next = useTourStore((s) => s.next)
  const skip = useTourStore((s) => s.skip)
  const onRoute = useTourStore((s) => s.onRoute)

  useEffect(() => {
    onRoute(pathname)
  }, [pathname, onRoute])

  const def = step ? STEPS[step] : null
  const [rect, setRect] = useState(null) // { step, top, left, width, height } of the target, viewport coords
  const scrolledFor = useRef(null)

  useEffect(() => {
    if (!active || !def || paused) return undefined
    let frame = 0
    let tries = 0
    let el = null
    const measure = () => {
      if (!el || !el.isConnected) return
      const r = el.getBoundingClientRect()
      setRect({ step, top: r.top, left: r.left, width: r.width, height: r.height })
    }
    const find = () => {
      el = document.querySelector(`[data-tour="${def.target}"]`)
      if (!el) {
        if (tries++ < FIND_TRIES) frame = requestAnimationFrame(find)
        return
      }
      if (scrolledFor.current !== step) {
        scrolledFor.current = step
        el.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
      }
      measure()
    }
    frame = requestAnimationFrame(find)
    window.addEventListener('scroll', measure, true)
    window.addEventListener('resize', measure)
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    ro?.observe(document.body)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', measure, true)
      window.removeEventListener('resize', measure)
      ro?.disconnect()
    }
  }, [active, def, step, paused, pathname])

  if (!active || !def || paused || !rect || rect.step !== step) return null

  const order = WALLET_TOUR_STEPS[variant] ?? []
  const index = Math.max(0, order.indexOf(step))
  const last = index === order.length - 1
  const vw = window.innerWidth
  const vh = window.innerHeight
  const w = Math.min(CARD_W, vw - 32)
  const left = Math.max(16, Math.min(rect.left + rect.width / 2 - w / 2, vw - w - 16))
  const spaceBelow = vh - (rect.top + rect.height + PAD)
  const spaceAbove = rect.top - PAD
  let place
  if (spaceBelow >= CARD_H_GUESS + 12) place = { top: rect.top + rect.height + PAD + 12 }
  else if (spaceAbove >= CARD_H_GUESS + 12) place = { bottom: vh - rect.top + PAD + 12 }
  else place = { bottom: 16 } // a target taller than the room: sit at the foot of the screen
  const cardStyle = { ...place, left, width: w }

  return (
    <div className="fixed inset-0 z-[70] pointer-events-none">
      <div
        aria-hidden="true"
        className="tour-spotlight absolute rounded-[16px]"
        style={{ top: rect.top - PAD, left: rect.left - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 }}
      />
      <section
        role="dialog"
        aria-labelledby="wallet-tour-title"
        className="absolute pointer-events-auto card-dark p-4 hover:translate-y-0 shadow-[0_12px_40px_rgba(0,0,0,0.6)]"
        style={cardStyle}
      >
        <div className="flex items-center justify-between gap-3">
          <p className="font-body text-label uppercase tracking-[0.15em] text-cirkle-yellow">
            Step {index + 1} of {order.length}
          </p>
          <button
            type="button"
            onClick={skip}
            aria-label="Close tour"
            className="-mr-2 w-8 h-8 flex items-center justify-center rounded-full text-cirkle-text-muted transition-colors hover:bg-white/10 hover:text-white"
          >
            <X size={16} strokeWidth={2} />
          </button>
        </div>
        <h2 id="wallet-tour-title" className="mt-1 font-body text-[16px] font-bold text-white">
          {def.title}
        </h2>
        <p className="mt-1 font-body text-[13.5px] text-cirkle-text-light leading-relaxed">{def.text}</p>
        <div className="mt-3 flex items-center justify-between gap-3">
          <button type="button" onClick={skip} className="font-body text-[13px] font-semibold text-cirkle-text-muted transition-colors hover:text-white">
            Skip tour
          </button>
          {def.advance === 'next' ? (
            <button type="button" onClick={next} className="btn-primary px-5 py-2 text-[13px]">
              {last ? 'Done' : 'Next'}
            </button>
          ) : (
            <span className="font-body text-[12.5px] font-semibold text-cirkle-yellow">Tap the glowing part</span>
          )}
        </div>
      </section>
    </div>
  )
}
