import { Home, Wallet, Ticket, User } from 'lucide-react'

// Footer tabs on phones, top nav on desktop. My Groups is parked until its own
// phase (founder, 16 Nov 2026); the Wallet tab took its slot and opens the
// same My Wallet page as the wallet icon in the mobile top bar.
export const NAV_ITEMS = [
  { to: '/feed', label: 'Home', icon: Home },
  // { to: '/groups', label: 'MyGroups', icon: Users }, // parked — see pages/MyGroups.jsx
  { to: '/wallet', label: 'Wallet', icon: Wallet },
  { to: '/tickets', label: 'Tickets', icon: Ticket },
  { to: '/profile', label: 'Profile', icon: User },
]
