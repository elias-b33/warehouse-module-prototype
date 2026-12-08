import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { getErrorMessage } from './format'

interface AsyncState<T> {
  data: T | null
  error: string | null
  settledKey: string | null
}

export interface AsyncData<T> {
  data: T | null
  error: string | null
  /** True while the request for the current key is in flight (also on reloads). */
  loading: boolean
  /** Re-runs the loader (e.g. after a mutation). */
  reload: () => void
  /** Optimistically patch the cached data (e.g. with a mutation response). */
  setData: (updater: (prev: T | null) => T | null) => void
}

/**
 * Loads data for a given key and keeps the previous data while reloading.
 * Responses for an outdated key (filters changed while a request was in flight)
 * are ignored, so fast filter changes can never show stale results.
 *
 * `key` must change whenever the loader's inputs change.
 */
export function useAsyncData<T>(
  loader: () => Promise<T>,
  key: string,
  refreshSignal = 0,
): AsyncData<T> {
  const [state, setState] = useState<AsyncState<T>>({
    data: null,
    error: null,
    settledKey: null,
  })
  const [nonce, setNonce] = useState(0)
  const requestKey = `${key}|${refreshSignal}|${nonce}`

  // Keep the latest loader without re-running the effect on every render.
  const loaderRef = useRef(loader)
  useLayoutEffect(() => {
    loaderRef.current = loader
  })

  useEffect(() => {
    let active = true
    loaderRef.current().then(
      (data) => {
        if (active) setState({ data, error: null, settledKey: requestKey })
      },
      (err: unknown) => {
        if (active) {
          setState((prev) => ({
            ...prev,
            error: getErrorMessage(err),
            settledKey: requestKey,
          }))
        }
      },
    )
    return () => {
      active = false
    }
  }, [requestKey])

  const reload = useCallback(() => setNonce((n) => n + 1), [])
  const setData = useCallback(
    (updater: (prev: T | null) => T | null) =>
      setState((prev) => ({ ...prev, data: updater(prev.data) })),
    [],
  )

  return {
    data: state.data,
    error: state.error,
    loading: state.settledKey !== requestKey,
    reload,
    setData,
  }
}
