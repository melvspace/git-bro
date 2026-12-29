import { create } from 'zustand'
import type { PreferencesMap, PreferenceValue } from '@git-bro/contracts'
import { api } from '../api/client'
import { getDesktopBridge } from '../api/bridge'

export const MIN_UI_SCALE = 70
export const MAX_UI_SCALE = 180

interface PreferencesState {
  loaded: boolean
  values: PreferencesMap
  load: () => Promise<PreferencesMap>
  save: (key: string, value: PreferenceValue) => void
  getInt: (key: string) => number | null
  getStrings: (key: string) => string[]
  getScale: () => number
  setScale: (percent: number) => void
  stepScale: (direction: number) => void
}

function applyScaleToViewport(percent: number) {
  const bridge = getDesktopBridge()
  if (bridge) {
    bridge.setZoomFactor(percent / 100)
  } else {
    document.documentElement.style.zoom = `${percent}%`
  }
}

export const usePreferencesStore = create<PreferencesState>((set, get) => ({
  loaded: false,
  values: {},

  load: async () => {
    try {
      const values = await api.getPreferences()
      set({ loaded: true, values })
      const scale = get().getScale()
      applyScaleToViewport(scale)
      return values
    } catch {
      set({ loaded: true })
      return {}
    }
  },

  save: (key, value) => {
    const stored = Array.isArray(value) ? [...value] : value
    set((state) => ({ values: { ...state.values, [key]: stored } }))
    void api.savePreference(key, stored).catch(() => {
      // Keep UI responsive even if disk write fails.
    })
  },

  getInt: (key) => {
    const v = get().values[key]
    return typeof v === 'number' ? v : null
  },

  getStrings: (key) => {
    const v = get().values[key]
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  },

  getScale: () => {
    const saved = get().getInt('uiScale') ?? 100
    return Math.min(MAX_UI_SCALE, Math.max(MIN_UI_SCALE, saved))
  },

  setScale: (percent) => {
    const clamped = Math.min(MAX_UI_SCALE, Math.max(MIN_UI_SCALE, percent))
    if (get().getScale() === clamped && get().getInt('uiScale') === clamped) return
    applyScaleToViewport(clamped)
    get().save('uiScale', clamped)
  },

  stepScale: (direction) => {
    get().setScale(get().getScale() + 10 * direction)
  },
}))
