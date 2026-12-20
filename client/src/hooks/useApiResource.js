// hooks/useApiResource.js
// Small data-loading hook with loading, error, retry and background refresh.
// Ignores stale responses when dependencies change or the component unmounts.

import { useCallback, useEffect, useRef, useState } from 'react';

export function useApiResource(loader, deps = []) {
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  const [state, setState] = useState({ data: null, loading: true, error: null });
  const requestIdRef = useRef(0);

  const load = useCallback(async ({ silent = false } = {}) => {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;

    setState((previous) => ({
      data: previous.data,
      loading: !silent,
      error: null,
    }));

    try {
      const data = await loaderRef.current();
      if (requestId === requestIdRef.current) {
        setState({ data, loading: false, error: null });
        return true;
      }
    } catch (error) {
      if (requestId === requestIdRef.current) {
        setState((previous) => ({ data: previous.data, loading: false, error }));
      }
    }
    return false;
  }, []);

  useEffect(() => {
    load();
    return () => {
      // Invalidate any request that is still in flight.
      requestIdRef.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const reload = useCallback(() => load(), [load]);
  const refresh = useCallback(() => load({ silent: true }), [load]);

  return { ...state, reload, refresh };
}
