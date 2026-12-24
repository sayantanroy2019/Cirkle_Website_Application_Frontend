import { lazy, Suspense, useEffect, useRef } from 'react'
import { Routes, Route, Outlet, Navigate, useLocation } from 'react-router-dom'
import { initMetaPixel, trackPageView } from './lib/metaPixel.js'
import { useTourStore } from './store/tourStore.js'
import PhoneEntry from './pages/onboarding/PhoneEntry.jsx'
import OtpVerification from './pages/onboarding/OtpVerification.jsx'
import SignupCity from './pages/onboarding/SignupCity.jsx'
import OnboardingIntro from './pages/onboarding/OnboardingIntro.jsx'
import OnboardingVibe from './pages/onboarding/OnboardingVibe.jsx'
import NameStep from './pages/onboarding/steps/NameStep.jsx'
import DobStep from './pages/onboarding/steps/DobStep.jsx'
import GenderStep from './pages/onboarding/steps/GenderStep.jsx'
import CityStep from './pages/onboarding/steps/CityStep.jsx'
import TagsStep from './pages/onboarding/steps/TagsStep.jsx'
import PhotosStep from './pages/onboarding/steps/PhotosStep.jsx'
import EmailStep from './pages/onboarding/steps/EmailStep.jsx'
import Walkthrough from './pages/onboarding/Walkthrough.jsx'
import AppShell from './components/AppShell.jsx'
import RequireAuth from './components/RequireAuth.jsx'
import Feed from './pages/Feed.jsx'
// import MyGroups from './pages/MyGroups.jsx' // parked (16 Nov 2026) — the Wallet tab took its slot
import MyTickets from './pages/MyTickets.jsx'
import Profile from './pages/Profile.jsx'
import CitySwitcher from './pages/CitySwitcher.jsx'
import EventDetail from './pages/EventDetail.jsx'
import EventShortLink from './pages/EventShortLink.jsx'
import EventAttendees from './pages/EventAttendees.jsx'
import EventTickets from './pages/EventTickets.jsx'
import EventDates from './pages/EventDates.jsx'
import EditProfile from './pages/EditProfile.jsx'
import Checkout from './pages/Checkout.jsx'
import PaymentSuccess from './pages/PaymentSuccess.jsx'
import TicketDetail from './pages/TicketDetail.jsx'
import WalletSwitch from './pages/WalletSwitch.jsx'
import EventWalletOnly from './components/EventWalletOnly.jsx'
import WalletTopUp from './pages/WalletTopUp.jsx'
import WalletHistory from './pages/WalletHistory.jsx'
import MyPlans from './pages/plans/MyPlans.jsx'
import PostPlanVenue from './pages/plans/PostPlanVenue.jsx'
import PostPlanDetails from './pages/plans/PostPlanDetails.jsx'
import PostPlanPay from './pages/plans/PostPlanPay.jsx'
import PostPlanSuccess from './pages/plans/PostPlanSuccess.jsx'
import PlanDetail from './pages/plans/PlanDetail.jsx'
import EditPlan from './pages/plans/EditPlan.jsx'
import JoinPlan from './pages/plans/JoinPlan.jsx'
import JoinPlanSuccess from './pages/plans/JoinPlanSuccess.jsx'
import PlanPass from './pages/plans/PlanPass.jsx'
import Requests from './pages/plans/Requests.jsx'
import PayBill from './pages/plans/PayBill.jsx'
import PlanPayments from './pages/plans/PlanPayments.jsx'
import PrivacyPolicy from './pages/legal/PrivacyPolicy.jsx'
import TermsOfUse from './pages/legal/TermsOfUse.jsx'
import SafetyGuidelines from './pages/legal/SafetyGuidelines.jsx'

// The wallet walkthrough's code is fetched only while a tour is active, so an
// attendee who has done it (or never opens the wallet) downloads none of it.
const WalletTour = lazy(() => import('./components/tour/WalletTour.jsx'))

function WalletTourMount() {
  const active = useTourStore((s) => s.active)
  if (!active) return null
  return (
    <Suspense fallback={null}>
      <WalletTour />
    </Suspense>
  )
}

// The Pixel's eyes on the SPA: init once (fires the first PageView), then
// one PageView per route change — the base snippet alone would report a
// single page per visit. Renders nothing.
function MetaPixelTracker() {
  const { pathname } = useLocation()
  const firstRender = useRef(true)
  useEffect(() => {
    initMetaPixel()
  }, [])
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false // init already tracked the landing page
      return
    }
    trackPageView()
  }, [pathname])
  return null
}

function App() {
  return (
    <>
    <MetaPixelTracker />
    <Routes>
      {/* cirkle.live lands on Home (PUBLIC-BROWSING.md, decision 2): the
          catalogue for a guest, the feed for a member. The old splash page
          is gone — a visitor from Instagram came to see events. */}
      <Route path="/" element={<Navigate to="/feed" replace />} />
      <Route path="/phone" element={<PhoneEntry />} />
      <Route path="/otp" element={<OtpVerification />} />
      {/* Sign-up's only screen beyond the phone (deferred onboarding): pick a
          city, land on the feed. capture={false} — a remembered URL is
          consumed by this screen itself, not re-captured. */}
      <Route
        path="/signup/city"
        element={
          <RequireAuth capture={false}>
            <SignupCity />
          </RequireAuth>
        }
      />
      {/* Authenticated, but capture={false}: the resume point comes from the
          verify response, so a remembered onboarding URL would only mislead. */}
      <Route path="/onboarding" element={<RequireAuth capture={false}><Outlet /></RequireAuth>}>
        <Route path="intro" element={<OnboardingIntro />} />
        <Route path="name" element={<NameStep />} />
        <Route path="dob" element={<DobStep />} />
        <Route path="gender" element={<GenderStep />} />
        <Route path="city" element={<CityStep />} />
        <Route path="tags" element={<TagsStep />} />
        <Route path="vibe" element={<OnboardingVibe />} />
        <Route path="photos" element={<PhotosStep />} />
        <Route path="email" element={<EmailStep />} />
      </Route>
      <Route
        path="/walkthrough"
        element={
          <RequireAuth capture={false}>
            <Walkthrough />
          </RequireAuth>
        }
      />
      {/* The shell is open to guests (PUBLIC-BROWSING.md): Home — the Events
          catalogue, and the Plans tab as a wall — reads without a session.
          The tabs that are about the person are guarded one by one, AT the
          route, so they never mount tokenless and fire a request that is
          certain to 401 — which showed as a flash of empty state before the
          redirect. A guest's tap on one captures the tab and comes back to
          it after the OTP. */}
      <Route element={<AppShell />}>
        <Route path="/feed" element={<Feed />} />
        {/* <Route path="/groups" element={<MyGroups />} /> — My Groups parked (16 Nov 2026) */}
        {/* My Wallet (F&B Part 5) is a tab since 16 Nov 2026: the footer "Wallet"
            (in My Groups' slot), the desktop top nav, the wallet icon in the
            mobile top bar and the Profile pill all land here. Since Walletshops
            (Dec 2026) the tab renders whichever system the admin switch points at. */}
        <Route path="/wallet" element={<RequireAuth><WalletSwitch /></RequireAuth>} />
        {/* My Plans (PLANS.md §4) is a tab since slice 1 (Dec 2026); My Tickets
            keeps its page, reached from a row on Profile. */}
        <Route path="/plans" element={<RequireAuth><MyPlans /></RequireAuth>} />
        <Route path="/tickets" element={<RequireAuth><MyTickets /></RequireAuth>} />
        <Route path="/profile" element={<RequireAuth><Profile /></RequireAuth>} />
      </Route>
      {/* Plans — full-page screens with their own back header (PLANS.md §4.3, §6).
          /plans/new/* is static so it never parses as a plan id. */}
      <Route path="/plans/new" element={<RequireAuth><PostPlanVenue /></RequireAuth>} />
      <Route path="/plans/new/details" element={<RequireAuth><PostPlanDetails /></RequireAuth>} />
      <Route path="/plans/new/pay" element={<RequireAuth><PostPlanPay /></RequireAuth>} />
      <Route path="/plans/new/live/:id" element={<RequireAuth><PostPlanSuccess /></RequireAuth>} />
      {/* The Requests page (PLANS.md §8): static, so it never parses as a plan id. */}
      <Route path="/plans/requests" element={<RequireAuth><Requests /></RequireAuth>} />
      {/* Deep-link target from the WhatsApp "your plan is live" message. */}
      <Route path="/plans/:id" element={<RequireAuth><PlanDetail /></RequireAuth>} />
      <Route path="/plans/:id/edit" element={<RequireAuth><EditPlan /></RequireAuth>} />
      {/* Slice 2: joining (§7.1) and the pass (§7.4). */}
      <Route path="/plans/:id/join" element={<RequireAuth><JoinPlan /></RequireAuth>} />
      <Route path="/plans/:id/joined" element={<RequireAuth><JoinPlanSuccess /></RequireAuth>} />
      <Route path="/plans/:id/pass" element={<RequireAuth><PlanPass /></RequireAuth>} />
      <Route path="/plans/:id/bill" element={<RequireAuth><PayBill /></RequireAuth>} />
      {/* Payments (§7.5): the group's position and who paid what; also where a payment lands. */}
      <Route path="/plans/:id/payments" element={<RequireAuth><PlanPayments /></RequireAuth>} />
      <Route path="/plans/:id/bill/paid" element={<RequireAuth><PlanPayments /></RequireAuth>} />
      {/* Open to guests (PUBLIC-BROWSING.md): the city switcher, an event's
          page and a shared short link. Buying, requesting and the people on
          the page ask for the login themselves, and come back. */}
      <Route path="/city" element={<CitySwitcher />} />
      <Route path="/events/:id" element={<EventDetail />} />

      {/* Short share link: cirkle.live/e/<code> → resolves and lands on the event. */}
      <Route path="/e/:code" element={<EventShortLink />} />
      <Route path="/events/:id/attendees" element={<RequireAuth><EventAttendees /></RequireAuth>} />
      <Route path="/events/:id/dates" element={<RequireAuth><EventDates /></RequireAuth>} />
      <Route path="/events/:id/tickets" element={<RequireAuth><EventTickets /></RequireAuth>} />
      <Route path="/profile/edit" element={<RequireAuth><EditProfile /></RequireAuth>} />
      {/* The wallet's sub-pages stay full-page, with a back arrow to the wallet. */}
      <Route path="/wallet/top-up" element={<RequireAuth><EventWalletOnly><WalletTopUp /></EventWalletOnly></RequireAuth>} />
      <Route path="/wallet/history" element={<RequireAuth><EventWalletOnly><WalletHistory /></EventWalletOnly></RequireAuth>} />
      {/* The wallet QR encodes cirkle.live/w/<token>. A human who scans it with
          a phone camera lands on their wallet after the normal login; the token
          itself grants nothing and is never read here. */}
      <Route path="/w/:token" element={<RequireAuth><Navigate to="/wallet" replace /></RequireAuth>} />
      <Route path="/checkout/:eventId" element={<RequireAuth><Checkout /></RequireAuth>} />
      <Route path="/payment/success" element={<RequireAuth><PaymentSuccess /></RequireAuth>} />
      {/* Deep-link target from the WhatsApp ticket message. Guarded so a tap
          while logged out captures this path, runs OTP, and comes back here. */}
      <Route
        path="/tickets/:id"
        element={
          <RequireAuth>
            <TicketDetail />
          </RequireAuth>
        }
      />
      <Route path="/legal/privacy" element={<PrivacyPolicy />} />
      <Route path="/legal/terms" element={<TermsOfUse />} />
      <Route path="/legal/safety" element={<SafetyGuidelines />} />
    </Routes>
    <WalletTourMount />
    </>
  )
}

export default App
