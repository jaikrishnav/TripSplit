// lib/upi.js
// Builds a standard UPI deep link:
//   upi://pay?pa=<upi id>&pn=<name>&am=<rupees.2dp>&cu=INR&tn=TripSplit
// The client only creates the link/QR. No payment is processed by TripSplit.

import { paiseToUpiAmount } from './money.js';

export function buildUpiLink({ upiId, name, amountPaise }) {
  const query = [
    // Keep "@" literal in the UPI ID (readable and accepted by UPI apps), while
    // still escaping any other special characters.
    `pa=${encodeURIComponent(upiId).replace(/%40/g, '@')}`,
    `pn=${encodeURIComponent(name)}`,
    `am=${paiseToUpiAmount(amountPaise)}`,
    'cu=INR',
    'tn=TripSplit',
  ].join('&');
  return `upi://pay?${query}`;
}
