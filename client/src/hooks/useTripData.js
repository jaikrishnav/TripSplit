// hooks/useTripData.js
// Loads everything a trip page needs in one parallel batch. After any change,
// call refresh() to fetch fresh balances from the server (never cached).

import { useApiResource } from './useApiResource.js';
import { api } from '../lib/api.js';

export function useTripData(tripId) {
  return useApiResource(async () => {
    const [tripResult, expenseResult, balances, plan, settlementResult, activityResult] =
      await Promise.all([
        api.getTrip(tripId),
        api.listExpenses(tripId),
        api.getBalances(tripId),
        api.getSettlementPlan(tripId),
        api.listSettlements(tripId),
        api.getActivity(tripId),
      ]);

    return {
      trip: tripResult.trip,
      participants: tripResult.participants,
      expenses: expenseResult.expenses,
      balances,
      plan,
      settlements: settlementResult.settlements,
      activities: activityResult.activities,
    };
  }, [tripId]);
}
