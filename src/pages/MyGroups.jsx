// PARKED (founder, 16 Nov 2026): My Groups comes much later. Its import and
// route in App.jsx and its entry in components/navItems.js are commented out;
// the Wallet tab sits in its footer slot. To bring it back, uncomment those
// three lines — nothing here needs to change.
export function MyGroups() {
  return (
    <div className="px-6 py-8">
      <h1 className="font-display text-section-md text-white uppercase">My Groups</h1>
      <p className="mt-2 font-body text-[15px] text-cirkle-text-muted">
        Your group relationships — coming soon.
      </p>
    </div>
  )
}

export default MyGroups
