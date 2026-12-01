import type { Ref } from 'vue'
import { useRuntimeConfig, useState } from '#imports'

export interface UseMaintenanceMode {
  enabled: boolean
  bypassed: Ref<boolean>
  /** `true` for a correct PIN, `false` for a wrong one (422). Throws on 429 and other errors. */
  verifyPin: (pin: string) => Promise<boolean>
  /** Full reload to the app's home (`app.baseURL`), so startup requests are retried with the new cookie. */
  unlock: () => void
}

export function useMaintenanceMode(): UseMaintenanceMode {
  const config = useRuntimeConfig()
  const bypassed = useState<boolean>('maintenance-bypassed', () => false)
  // Same state the route middleware fills from the live server on prerendered pages.
  const enabled = useState<boolean>('maintenance-enabled', () => !!config.public.maintenanceMode.enabled)

  async function verifyPin(pin: string): Promise<boolean> {
    try {
      await $fetch('/api/_maintenance/verify', { method: 'POST', body: { pin } })
      return true
    } catch (error) {
      if ((error as { statusCode?: number }).statusCode === 422) return false
      throw error
    }
  }

  function unlock() {
    window.location.replace(config.app.baseURL)
  }

  return {
    enabled: enabled.value,
    bypassed,
    verifyPin,
    unlock,
  }
}
