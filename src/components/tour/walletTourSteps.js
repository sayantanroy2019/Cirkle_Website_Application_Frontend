/**
 * The wallet walkthrough (F&B Part 5, founder 16 Nov 2026): a spotlight tour
 * that runs on the real screens, not a slideshow. Each step glows one element,
 * found by its data-tour attribute, and either waits for a Next tap or for the
 * attendee to actually do the thing (`advance: 'action'`), which the wallet
 * pages report to the tour store.
 */

export const WALLET_TOUR_STEPS = {
  // An event is live: the whole journey — balance → Add money → pay → QR.
  full: ['balance', 'add-money', 'event', 'amount', 'pay', 'finish-balance', 'qr'],
  // Nothing live: what the buttons are for, with no payment to make.
  short: ['balance', 'add-money-info', 'qr'],
}

export const STEPS = {
  balance: {
    target: 'balance',
    advance: 'next',
    title: 'Your wallet balance',
    text: 'This is the money you can spend at the stalls.',
  },
  'add-money': {
    target: 'add-money',
    advance: 'action',
    title: 'Add money',
    text: 'Tap Add money to put money in for the event you are at.',
  },
  'add-money-info': {
    target: 'add-money',
    advance: 'next',
    title: 'Add money',
    text: 'When an event is live, tap here to put money in for it. You pay online and it lands here within seconds. No event is live right now.',
  },
  event: {
    target: 'event',
    advance: 'action',
    title: 'Pick your event',
    text: 'Choose the event you are at. The money you add can only be spent there.',
  },
  amount: {
    target: 'amount',
    advance: 'action',
    title: 'Type the amount',
    text: 'Enter the amount you want to add.',
  },
  pay: {
    target: 'pay',
    advance: 'action',
    title: 'Pay when ready',
    text: 'Tap Pay to open the payment screen and complete your payment. After completing, the amount will get directly transferred to the wallet.',
  },
  'finish-balance': {
    target: 'balance',
    advance: 'next',
    title: 'Your money is here',
    text: 'The balance now shows what you added, with the event it belongs to.',
  },
  qr: {
    target: 'qr',
    advance: 'next',
    title: 'Pay with this QR',
    text: 'Show this QR at any stall to pay. This QR is also sent to you on WhatsApp, so you can open it from that message too.',
  },
}
