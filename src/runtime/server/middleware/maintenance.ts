import { defineEventHandler, getRequestURL, getRequestHeader, sendRedirect, setResponseHeader, setResponseStatus } from 'h3'
import { useRuntimeConfig } from '#imports'
import { hasValidBypass } from '../utils/bypass'
import { isExcluded } from '../../excluded'

export default defineEventHandler((event) => {
  const config = useRuntimeConfig()

  const mm = config.public.maintenanceMode as Record<string, unknown>
  const url = getRequestURL(event)
  const route = mm.route as string
  const excludeRoutes = (mm.excludeRoutes as string[]) || []

  if (!mm.enabled) {
    if (url.pathname === route) {
      return sendRedirect(event, '/', 302)
    }
    return
  }

  // Not the x-nitro-prerender header: any client can send that.
  if (import.meta.prerender) {
    return
  }

  // Not all of '/__nuxt': '/__nuxt_island' renders server components.
  if (isExcluded(url.pathname, ['/api/_maintenance', '/_nuxt', '/__nuxt_error', ...excludeRoutes])) {
    return
  }

  if (url.pathname === route) return
  if (hasValidBypass(event)) {
    // An admin's page must not land in a shared (CDN) cache and reach the public during maintenance.
    setResponseHeader(event, 'Cache-Control', 'private, no-store')
    return
  }

  const secFetchMode = getRequestHeader(event, 'sec-fetch-mode')
  const accept = getRequestHeader(event, 'accept') || ''
  const isNavigationRequest = secFetchMode === 'navigate' || accept.includes('text/html')

  setResponseHeader(event, 'Cache-Control', 'no-store, no-cache, must-revalidate')
  if (isNavigationRequest) {
    return sendRedirect(event, route, 302)
  }

  setResponseHeader(event, 'Retry-After', 60)
  setResponseStatus(event, 503)
  return {
    statusCode: 503,
    statusMessage: 'Maintenance mode active',
  }
})
