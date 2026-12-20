// lib/api.js
// The only place the browser talks to the backend. VITE_API_URL is the only
// server address the client knows. Database credentials never reach the client.

const RAW_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
export const API_BASE_URL = RAW_BASE_URL.replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'NETWORK_ERROR', details = undefined } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// ---- "Waking up the server..." notice --------------------------------------
// Render's free tier can take up to a minute to wake. Only the FIRST API call
// of this page load starts the 4-second timer. Subscribers show/hide a notice.

let firstRequestStarted = false;
let slowStartVisible = false;
const slowStartListeners = new Set();

function setSlowStartVisible(visible) {
  if (slowStartVisible === visible) return;
  slowStartVisible = visible;
  for (const listener of slowStartListeners) listener(visible);
}

export function subscribeToSlowStart(listener) {
  slowStartListeners.add(listener);
  listener(slowStartVisible);
  return () => slowStartListeners.delete(listener);
}

/**
 * One fetch wrapper with consistent errors.
 * Returns parsed JSON, or null for 204. Throws ApiError with the server's
 * { error: { code, message, details } } values.
 */
export async function apiRequest(path, { method = 'GET', body, signal } = {}) {
  const isFirstCall = !firstRequestStarted;
  let slowTimer;

  if (isFirstCall) {
    firstRequestStarted = true;
    slowTimer = window.setTimeout(() => setSlowStartVisible(true), 4000);
  }

  const options = { method, signal };
  if (body !== undefined) {
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(body);
  }

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, options);

    if (response.status === 204) return null;

    const text = await response.text();
    let payload = null;
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = null;
      }
    }

    if (!response.ok) {
      const serverError = payload?.error;
      throw new ApiError(serverError?.message || `Request failed (HTTP ${response.status}).`, {
        status: response.status,
        code: serverError?.code || 'REQUEST_FAILED',
        details: serverError?.details,
      });
    }

    if (payload === null) {
      throw new ApiError('The server returned an unexpected response.', {
        status: response.status,
        code: 'BAD_RESPONSE',
      });
    }
    return payload;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error?.name === 'AbortError') throw error;
    throw new ApiError('Cannot reach the TripSplit server. Check your connection and try again.', {
      code: 'NETWORK_ERROR',
    });
  } finally {
    if (slowTimer) window.clearTimeout(slowTimer);
    if (isFirstCall) setSlowStartVisible(false);
  }
}

// ---- Endpoint helpers ------------------------------------------------------

export const api = {
  health: () => apiRequest('/health'),

  // Trips and people
  listTrips: () => apiRequest('/trips'),
  createTrip: (payload) => apiRequest('/trips', { method: 'POST', body: payload }),
  getTrip: (tripId) => apiRequest(`/trips/${tripId}`),
  updateTrip: (tripId, payload) => apiRequest(`/trips/${tripId}`, { method: 'PATCH', body: payload }),
  deleteTrip: (tripId) => apiRequest(`/trips/${tripId}`, { method: 'DELETE' }),
  addParticipant: (tripId, payload) =>
    apiRequest(`/trips/${tripId}/participants`, { method: 'POST', body: payload }),
  updateParticipant: (tripId, participantId, payload) =>
    apiRequest(`/trips/${tripId}/participants/${participantId}`, { method: 'PATCH', body: payload }),
  deleteParticipant: (tripId, participantId) =>
    apiRequest(`/trips/${tripId}/participants/${participantId}`, { method: 'DELETE' }),

  // Expenses
  listExpenses: (tripId) => apiRequest(`/trips/${tripId}/expenses`),
  getExpense: (tripId, expenseId) => apiRequest(`/trips/${tripId}/expenses/${expenseId}`),
  previewExpense: (tripId, payload, { signal } = {}) =>
    apiRequest(`/trips/${tripId}/expenses/preview`, { method: 'POST', body: payload, signal }),
  createExpense: (tripId, payload) =>
    apiRequest(`/trips/${tripId}/expenses`, { method: 'POST', body: payload }),
  updateExpense: (tripId, expenseId, payload) =>
    apiRequest(`/trips/${tripId}/expenses/${expenseId}`, { method: 'PUT', body: payload }),
  deleteExpense: (tripId, expenseId) =>
    apiRequest(`/trips/${tripId}/expenses/${expenseId}`, { method: 'DELETE' }),

  // Balances, plan, repayments, activity
  getBalances: (tripId) => apiRequest(`/trips/${tripId}/balances`),
  getSettlementPlan: (tripId) => apiRequest(`/trips/${tripId}/settlement-plan`),
  listSettlements: (tripId) => apiRequest(`/trips/${tripId}/settlements`),
  createSettlement: (tripId, payload) =>
    apiRequest(`/trips/${tripId}/settlements`, { method: 'POST', body: payload }),
  deleteSettlement: (tripId, settlementId) =>
    apiRequest(`/trips/${tripId}/settlements/${settlementId}`, { method: 'DELETE' }),
  getActivity: (tripId) => apiRequest(`/trips/${tripId}/activity`),

  // Official worked example
  loadDemo: () => apiRequest('/demo/arunachal', { method: 'POST', body: {} }),
};
