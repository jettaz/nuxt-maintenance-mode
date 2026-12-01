import { defineNuxtRouteMiddleware, useState, useRuntimeConfig, useNuxtApp, abortNavigation, navigateTo } from '#imports'
import { isExcluded } from '../excluded'

let checkedServer = false

export default defineNuxtRouteMiddleware(async (to, from) => {
  if (import.meta.server && import.meta.prerender) return

  const config = useRuntimeConfig()
  const mm = config.public.maintenanceMode as Record<string, unknown>
  const enabled = useState<boolean>('maintenance-enabled', () => !!mm.enabled)
  const bypassed = useState<boolean>('maintenance-bypassed', () => false)
  const route = mm.route as string
  // An env value that is not a JSON array arrives as text; spreading it would exclude '/' (its first character).
  const excludeRoutes = Array.isArray(mm.excludeRoutes) ? mm.excludeRoutes as string[] : []

  // Prerendered or cached HTML carries the build's `enabled` and no per-visitor state: ask the server once per page load.
  const prerendered = !import.meta.server && !!useNuxtApp().payload.prerenderedAt
  if (!import.meta.server && !checkedServer && (prerendered || (enabled.value && !bypassed.value))) {
    checkedServer = true
    const status = await $fetch<{ enabled: boolean, bypassed: boolean }>('/api/_maintenance/status').catch(() => null)
    if (status) {
      enabled.value = !!status.enabled
      bypassed.value = status.bypassed === true
    }
  }

  if (!enabled.value) return

  if (bypassed.value) {
    if (to.path === route) {
      if (from?.path && from.path !== route) {
        return abortNavigation()
      }
      return navigateTo('/', { replace: true })
    }
    return
  }

  if (to.path === route) return
  if (isExcluded(to.path, excludeRoutes)) return

  return navigateTo(route, { replace: true })
})
