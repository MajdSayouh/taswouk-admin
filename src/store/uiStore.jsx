// Store (state management layer): global UI state using Zustand.
// ViewModels can use this to control sidebar, theme, dialogs, etc.
import { create } from 'zustand'
import { createContext, useContext } from 'react'
import { readNavGroupState, writeNavGroupState } from '../navigation/navGroupState.js'

const useUiStoreBase = create((set, get) => ({
  sidebarOpen: true,
  setSidebarOpen: (open) => set({ sidebarOpen: open }),

  /** Menu groups the user opened or folded (shared by Sidebar and MobileNav, saved locally). */
  navGroupState: readNavGroupState(),
  /** @param {string} groupKey @param {boolean} open */
  setNavGroupOpen: (groupKey, open) => {
    if (get().navGroupState[groupKey] === open) return
    const next = { ...get().navGroupState, [groupKey]: open }
    writeNavGroupState(next)
    set({ navGroupState: next })
  },

  /** «الانتقال إلى صفحة» search window (Ctrl+K / ⌘K). */
  navPaletteOpen: false,
  setNavPaletteOpen: (open) => set({ navPaletteOpen: open }),
}))

const UiStoreContext = createContext(useUiStoreBase)

export function UiStoreProvider({ children }) {
  return (
    <UiStoreContext.Provider value={useUiStoreBase}>
      {children}
    </UiStoreContext.Provider>
  )
}

export function useUiStore(selector) {
  const store = useContext(UiStoreContext)
  return store(selector)
}

