import { CalendarDays, MapPin, ChevronRight } from 'lucide-react'
import { ACCESS_LABELS, formatPlanWhen, initialOf } from '../../lib/plans.js'

/**
 * A plan as a card (PLANS.md §3.2): the hero carries the poster's first photo
 * when there is one, otherwise their initial over a gradient; then the name,
 * two lines of description, when and where. `label` is the top-left chip
 * ("Plan", "Posted", "Attending"); `footer` the bottom strip's prompt.
 */
export function PlanCard({ plan, label = 'Plan', footer = 'View plan', onClick, dim = false, className = '' }) {
  const photo = plan.poster?.photoUrl
  const initial = initialOf(plan.poster?.firstName ?? plan.name)
  const inner = (
    <>
      <div className="relative h-[120px] bg-gradient-to-br from-cirkle-chip to-cirkle-black overflow-hidden">
        <div className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
          <span className="font-display text-[96px] leading-none text-white/14 uppercase select-none">{initial}</span>
        </div>
        {photo && <img src={photo} alt="" className="absolute inset-0 w-full h-full object-cover" />}
        <span className="chip absolute top-3 left-3 bg-cirkle-yellow text-cirkle-text-dark uppercase tracking-[.08em]">{label}</span>
        <span className="chip absolute top-3 right-3">{ACCESS_LABELS[plan.accessType] ?? plan.accessType}</span>
      </div>
      <div className="px-4 py-3.5">
        <p className="font-body text-[16px] font-bold text-white">{plan.name}</p>
        <p className="mt-1 font-body text-[13px] leading-[1.45] text-cirkle-text-light line-clamp-2">{plan.description}</p>
        <div className="mt-2 flex items-center gap-1.5 font-body text-[13px] text-cirkle-text-muted">
          <CalendarDays size={14} className="text-cirkle-yellow shrink-0" strokeWidth={2} />
          <span>{formatPlanWhen(plan.startsAt)}</span>
        </div>
        <div className="mt-1 flex items-center gap-1.5 font-body text-[13px] text-cirkle-text-muted">
          <MapPin size={14} className="text-cirkle-yellow shrink-0" strokeWidth={2} />
          <span className="truncate">{plan.venue.name}, {plan.venue.area} · {plan.city.name}</span>
        </div>
      </div>
      {footer && (
        <>
          <div className="border-t border-dashed border-cirkle-border-card" />
          <div className="px-4 py-3 flex items-center justify-between">
            <span className="font-body text-[13px] font-semibold text-cirkle-yellow">{footer}</span>
            <ChevronRight size={18} className="text-cirkle-text-muted" strokeWidth={2} />
          </div>
        </>
      )}
    </>
  )
  const classes = `w-full text-left card-dark overflow-hidden ${dim ? 'opacity-60' : ''} ${className}`
  if (!onClick) return <div className={classes}>{inner}</div>
  return (
    <button type="button" onClick={onClick} className={classes}>
      {inner}
    </button>
  )
}

export default PlanCard
