import { defineNuxtRouteMiddleware, useState, useRuntimeConfig, abortNavigation, navigateTo } from '#imports'

const DEFAULT_PUBLIC_EXCLUDED_PREFIXES = [
  '/_i18n',
  '/_ipx',
  '/__sitemap__',
  '/robots.txt',
  '/manifest.json',
  '/favicon.ico',
]

let checkedServer = false

export default defineNuxtRouteMiddleware(async (to, from) => {
  if (import.meta.server && import.meta.prerender) return

  const config = useRuntimeConfig()
  const mm = config.public.maintenanceMode as Record<string, unknown>
  if (!mm.enabled) return

  const bypassed = useState<boolean>('maintenance-bypassed', () => false)
  const route = mm.route as string
  const excludeRoutes = (mm.excludeRoutes as string[]) || []

  // Prerendered or cached HTML carries no per-visitor state: ask the server (httpOnly cookie) once per page load.
  if (!import.meta.server && !bypassed.value && !checkedServer) {
    checkedServer = true
    bypassed.value = await $fetch<{ bypassed: boolean }>('/api/_maintenance/status').then(r => r.bypassed === true, () => false)
  }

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
  if (DEFAULT_PUBLIC_EXCLUDED_PREFIXES.some((r) => to.path === r || to.path.startsWith(r))) return
  if (excludeRoutes.some((r) => to.path === r || to.path.startsWith(r))) return

  return navigateTo(route, { replace: true })
})
