import { defineStore } from 'pinia'
import { get } from '@/utils/request'

export type BrowserAccountStatus = {
  enabled: boolean
  connected: boolean
  device?: { id: string; label: string; last_seen_at: string }
  extension_available: boolean
}

type BrowserConnectionState = BrowserAccountStatus & {
  loaded: boolean
  subscribers: number
  pollingActive: boolean
}

let pollTimer: ReturnType<typeof setTimeout> | undefined
let pollController: AbortController | undefined
let visibilityHandler: (() => void) | undefined
let pollingController: AbortController | undefined

export const useBrowserConnectionStore = defineStore('browserConnection', {
  state: (): BrowserConnectionState => ({
    enabled: false,
    connected: false,
    extension_available: false,
    loaded: false,
    subscribers: 0,
    pollingActive: true,
  }),
  getters: {
    online: (state) => state.enabled && state.connected,
    knownOffline: (state) => state.loaded && !(state.enabled && state.connected),
  },
  actions: {
    apply(data: BrowserAccountStatus) {
      this.enabled = data.enabled === true
      this.connected = data.connected === true
      this.device = data.device
      this.extension_available = data.extension_available === true
      this.loaded = true
    },
    async refresh() {
      const signal = pollController?.signal
      const result = await get<{ data: BrowserAccountStatus }>('/api/v1/me/browser', {
        signal,
      })
      if (!signal?.aborted) this.apply(result.data)
    },
    setPollingActive(active: boolean) {
      if (this.pollingActive === active) return
      this.pollingActive = active
      pollController?.abort()
      pollController = undefined
      clearTimeout(pollTimer)
      pollTimer = undefined
      if (active && this.subscribers > 0) {
        pollController = new AbortController()
        void this.poll()
      }
    },
    watchStatus() {
      this.subscribers += 1
      if (this.subscribers !== 1) return
      pollController = new AbortController()
      visibilityHandler = () => {
        if (!document.hidden) void this.poll()
      }
      document.addEventListener('visibilitychange', visibilityHandler)
      void this.poll()
    },
    unwatchStatus() {
      this.subscribers = Math.max(0, this.subscribers - 1)
      if (this.subscribers !== 0) return
      if (visibilityHandler) {
        document.removeEventListener('visibilitychange', visibilityHandler)
        visibilityHandler = undefined
      }
      pollController?.abort()
      pollController = undefined
      clearTimeout(pollTimer)
      pollTimer = undefined
    },
    async poll() {
      const controller = pollController
      if (!this.pollingActive || this.subscribers === 0 || !controller || controller.signal.aborted || pollingController === controller) return
      clearTimeout(pollTimer)
      pollTimer = undefined
      pollingController = controller
      try {
        if (!document.hidden) await this.refresh()
      } catch {
        // Keep the last known status; the composer stays conservative once loaded.
      } finally {
        if (pollingController === controller) pollingController = undefined
      }
      if (this.pollingActive && this.subscribers > 0 && pollController === controller && !controller.signal.aborted) {
        pollTimer = setTimeout(() => { void this.poll() }, this.online ? 5000 : 3000)
      }
    },
  },
})
