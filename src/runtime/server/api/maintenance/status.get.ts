import { defineEventHandler, setResponseHeader } from 'h3'
import { useRuntimeConfig } from '#imports'
import { hasValidBypass } from '../../utils/bypass'

// Prerendered or cached HTML carries the build's config and no per-visitor state; this answers both from the live server.
export default defineEventHandler((event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  return {
    // Truthy like the server middleware: NUXT_PUBLIC_MAINTENANCE_MODE_ENABLED=1 arrives as the number 1.
    enabled: !!useRuntimeConfig(event).public.maintenanceMode.enabled,
    bypassed: hasValidBypass(event),
  }
})
