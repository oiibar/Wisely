import { combineReducers, configureStore } from '@reduxjs/toolkit'
import { useDispatch, useSelector } from 'react-redux'
import { api } from '@/api/baseApi'
import { loadPreferences, preferencesReducer, savePreferences } from './preferences'

const rootReducer = combineReducers({
  [api.reducerPath]: api.reducer,
  preferences: preferencesReducer,
})

export type RootState = ReturnType<typeof rootReducer>

export function makeStore(preloaded?: Partial<RootState>) {
  return configureStore({
    reducer: rootReducer,
    preloadedState: preloaded,
    middleware: (getDefault) => getDefault().concat(api.middleware),
  })
}

export type AppStore = ReturnType<typeof makeStore>
export type AppDispatch = AppStore['dispatch']

export const useAppDispatch = useDispatch.withTypes<AppDispatch>()
export const useAppSelector = useSelector.withTypes<RootState>()

/** The browser store: preferences restored from and saved to localStorage. */
export function createBrowserStore() {
  const store = makeStore({ preferences: loadPreferences() })
  let last = store.getState().preferences
  store.subscribe(() => {
    const next = store.getState().preferences
    if (next !== last) {
      last = next
      savePreferences(next)
    }
  })
  return store
}
