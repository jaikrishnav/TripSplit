// lib/money.js (client)
// Display and input parsing only. The client never decides how to split a bill:
// the server computes every saved share and the live preview shares.

export const MAX_AMOUNT_PAISE = 100_000_000_000; // Rs 100 crore
export const GST_PRESETS = [0, 5, 12, 18, 28];
const RUPEE_PATTERN = /^\d+(\.\d{1,2})?$/;
const PERCENT_PATTERN = /^\d+(\.\d{1,2})?$/;

const rupeeFormatter = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

/**
 * Parse a rupee string such as "400", "129.5" or "129.50" into integer paise.
 * Rejects empty input, negatives, more than 2 decimals, zero, and anything else
 * that is not a plain non-negative rupee amount. No parseFloat is used.
 */
export function parseRupeesToPaise(input) {
  if (typeof input !== 'string') {
    throw new Error('Enter an amount in rupees.');
  }
  const text = input.trim();
  if (text === '') {
    throw new Error('Enter an amount.');
  }
  if (!RUPEE_PATTERN.test(text)) {
    throw new Error('Use rupees with up to 2 decimals, for example 400 or 129.50.');
  }

  const [rupeesPart, paisePart = ''] = text.split('.');
  const rupees = Number(rupeesPart); // whole rupees, integer
  const paise = Number(paisePart.padEnd(2, '0')); // ".5" -> 50, ".05" -> 5
  const totalPaise = rupees * 100 + paise;

  if (!Number.isSafeInteger(totalPaise)) {
    throw new Error('This amount is too large.');
  }
  if (totalPaise === 0) {
    throw new Error('Amount must be greater than zero.');
  }
  if (totalPaise > MAX_AMOUNT_PAISE) {
    throw new Error('Amount must be at most Rs 1,00,00,000,000.');
  }
  return totalPaise;
}

/**
 * Format integer paise for display: 111000 -> "₹1,110", 111050 -> "₹1,110.50".
 * Whole rupees have no ".00". Negative values keep a leading minus sign.
 * Uses integer division and Intl en-IN grouping; no floating point money.
 */
export function formatPaise(value) {
  const amount = Number.isFinite(value) ? Math.trunc(value) : 0;
  const sign = amount < 0 ? '-' : '';
  const absolute = Math.abs(amount);
  const rupees = Math.floor(absolute / 100);
  const paise = absolute % 100;
  const groupedRupees = rupeeFormatter.format(rupees);
  const paiseText = paise === 0 ? '' : `.${String(paise).padStart(2, '0')}`;
  return `${sign}₹${groupedRupees}${paiseText}`;
}

/** Format with an explicit plus sign for positive values: +₹88, -₹88, ₹0. */
export function formatSignedPaise(value) {
  if (value > 0) return `+${formatPaise(value)}`;
  return formatPaise(value);
}

/** Turn paise into an editable rupee string without separators: 111050 -> "1110.50". */
export function paiseToRupeeInput(paise) {
  const amount = Math.max(0, Math.trunc(paise));
  const rupees = Math.floor(amount / 100);
  const remainder = amount % 100;
  return remainder === 0 ? String(rupees) : `${rupees}.${String(remainder).padStart(2, '0')}`;
}

/** UPI "am" requires exactly two decimals: 8800 -> "88.00". Integer math only. */
export function paiseToUpiAmount(paise) {
  const amount = Math.max(0, Math.trunc(paise));
  const rupees = Math.floor(amount / 100);
  const remainder = amount % 100;
  return `${rupees}.${String(remainder).padStart(2, '0')}`;
}

/**
 * Parse a custom GST percentage ("2.5", "18", "0") into basis points.
 * 1% = 100 bps, so 2.5% -> 250 bps. Maximum 100% = 10000 bps.
 */
export function parsePercentToBps(input) {
  if (typeof input !== 'string') {
    throw new Error('Enter a GST rate.');
  }
  const text = input.trim();
  if (text === '') {
    throw new Error('Enter a GST rate.');
  }
  if (!PERCENT_PATTERN.test(text)) {
    throw new Error('Use a GST rate from 0 to 100 with up to 2 decimals.');
  }
  const [wholePart, fractionPart = ''] = text.split('.');
  const bps = Number(wholePart) * 100 + Number(fractionPart.padEnd(2, '0'));
  if (!Number.isSafeInteger(bps) || bps > 10000) {
    throw new Error('GST rate must be between 0% and 100%.');
  }
  return bps;
}

/** Basis points -> editable percent string: 500 -> "5", 250 -> "2.5", 1 -> "0.01". */
export function bpsToPercentInput(bps) {
  const whole = Math.floor(bps / 100);
  const fraction = bps % 100;
  if (fraction === 0) return String(whole);
  const fractionText = String(fraction).padStart(2, '0').replace(/0$/, '');
  return `${whole}.${fractionText}`;
}

/** Format basis points for display: 500 -> "5%", 250 -> "2.5%". */
export function formatGstPercent(bps) {
  return `${bpsToPercentInput(bps)}%`;
}

/**
 * Display-only GST preview for one item row. This is the SAME integer formula
 * as the server: floor((base * gst_bps + 5000) / 10000). Saved totals and
 * per-person shares always come from the server preview / server response.
 */
export function computeGstPaiseForDisplay(basePaise, gstBps) {
  return Math.floor((basePaise * gstBps + 5000) / 10000);
}
