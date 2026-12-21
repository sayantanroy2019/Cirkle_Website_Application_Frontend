import { useEffect, useState } from 'react'
import { useActiveCity } from '../../store/cityStore.js'
import { getPlansPublicSummary, venuesTeaserLine } from '../../lib/plans.js'
import LoginPrompt from '../LoginPrompt.jsx'

// The Plans tab's EMPTY state for a GUEST (PUBLIC-BROWSING.md). A guest
// sees the deck like a member does (first names only); this is what they
// see when nobody in the browsing city is going anywhere yet — what plans
// are, the partner venues they happen at, and the way in.

export function PlansLoginWall() {
  const { activeCityId, activeCityName } = useActiveCity()
  const [summary, setSummary] = useState(null)

  useEffect(() => {
    if (!activeCityId) return undefined
    let active = true
    getPlansPublicSummary(activeCityId)
      .then((s) => {
        if (active) setSummary(s)
      })
      .catch(() => {
        /* the wall stands without its teaser */
      })
    return () => {
      active = false
    }
  }, [activeCityId])

  const where = summary?.city?.name ?? activeCityName
  const venues = summary ? venuesTeaserLine(summary.venues) : null

  return (
    <LoginPrompt
      title="No plans yet"
      message={`Nobody has posted a plan${where ? ` in ${where}` : ''} yet. Plans are outings people post at partner venues — a brunch, a gig, a night out. Log in to post the first one.`}
      returnTo="/feed?tab=plans"
    >
      {venues && (
        <div className="mt-5 rounded-[14px] bg-cirkle-card border border-cirkle-border-card px-5 py-4 max-w-[320px]">
          <p className="font-body text-[13px] text-cirkle-text-muted">{venues}</p>
        </div>
      )}
    </LoginPrompt>
  )
}

export default PlansLoginWall
