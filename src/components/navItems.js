import { Home, CalendarDays, Wallet, User } from 'lucide-react'

// Footer tabs on phones, top nav on desktop. My Groups is parked until its own
// phase (founder, 16 Nov 2026). Plans (PLANS.md, Dec 2026) takes the Tickets
// slot: My Plans is a tab, and My Tickets moves to a row on the Profile page
// (the /tickets page itself is unchanged, and the WhatsApp ticket links still
// land on /tickets/:id).
export const NAV_ITEMS = [
  { to: '/feed', label: 'Home', icon: Home },
  // { to: '/groups', label: 'MyGroups', icon: Users }, // parked — see pages/MyGroups.jsx
  { to: '/plans', label: 'My Plans', icon: CalendarDays },
  { to: '/wallet', label: 'Wallet', icon: Wallet },
  { to: '/profile', label: 'Profile', icon: User },
]
