import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister'
import { QueryClient, type Query } from '@tanstack/react-query'

// Under 24.8 days on purpose: browser timers cannot count further, and a longer
// lifetime makes the cache throw its data away at once.
const TWO_WEEKS = 14 * 24 * 60 * 60 * 1000

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Recipes change rarely, so a screen is not refetched every time it opens.
      staleTime: 5 * 60 * 1000,
      // Kept for a long time, so what was loaded once can be shown with no signal.
      gcTime: TWO_WEEKS,
      retry: 1,
    },
  },
})

/** localStorage, or nothing where the browser refuses it (some private modes). */
export function safeLocalStorage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

const persister = createSyncStoragePersister({
  storage: safeLocalStorage() ?? undefined,
  key: 'retete.cache.v1',
})

/** What was loaded is kept on the phone, so the list and the recipes open with no signal. */
export const persistOptions = {
  persister,
  maxAge: TWO_WEEKS,
  buster: 'v1',
  dehydrateOptions: {
    // By default only queries whose last fetch worked are kept. With no signal
    // the last fetch fails, and the data that was on screen would be thrown
    // away exactly when it is needed. Anything that has data is kept.
    shouldDehydrateQuery: (query: Query) => query.state.data !== undefined,
  },
}

/** Nothing one account loaded may be shown to the next one. */
export function forgetCachedData(): void {
  queryClient.clear()
  void persister.removeClient()
}
