import { type PayloadAction, createSlice } from '@reduxjs/toolkit'

/**
 * Per-device preferences. These are conveniences, not data: they live in
 * localStorage and the app works the same when storage is unavailable.
 */
export interface Preferences {
  /** Rows per page on the transactions list. */
  pageSize: PageSize
}

export const PAGE_SIZES = [10, 20, 50, 100] as const
export type PageSize = (typeof PAGE_SIZES)[number]

const STORAGE_KEY = 'wisely:preferences'
export const defaultPreferences: Preferences = { pageSize: 20 }

const isPageSize = (v: unknown): v is PageSize => PAGE_SIZES.includes(v as PageSize)

export function loadPreferences(): Preferences {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Preferences>
    return { pageSize: isPageSize(raw.pageSize) ? raw.pageSize : defaultPreferences.pageSize }
  } catch {
    return defaultPreferences
  }
}

export function savePreferences(prefs: Preferences) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs))
  } catch {
    // Private mode or blocked storage: preferences just won't persist.
  }
}

const preferencesSlice = createSlice({
  name: 'preferences',
  initialState: defaultPreferences,
  reducers: {
    setPageSize: (state, action: PayloadAction<PageSize>) => {
      state.pageSize = action.payload
    },
  },
})

export const { setPageSize } = preferencesSlice.actions
export const preferencesReducer = preferencesSlice.reducer
