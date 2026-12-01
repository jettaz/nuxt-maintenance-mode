import { defineEventHandler, getRequestHeader, sendRedirect, setResponseHeader, setResponseStatus } from 'h3'
import { useRuntimeConfig } from '#imports'
import { hasValidBypass } from '../utils/bypass'
import { isExcluded } from '../../excluded'

export default defineEventHandler((event) => {
  // With the event: Nitro then applies env per request; without it Cloudflare secrets set after startup are missed.
  const config = useRuntimeConfig(event)

  const mm = config.public.maintenanceMode as Record<string, unknown>
  // Nitro mounts middleware at app.baseURL, so event.path is already relative to it; redirects need it back.
  const pathname = event.path.split('?')[0] || '/'
  const withBase = (path: string) => config.app.baseURL.replace(/\/$/, '') + path
  const route = mm.route as string
  // An env value that is not a JSON array arrives as text; spreading it would exclude '/' (its first character).
  const excludeRoutes = Array.isArray(mm.excludeRoutes) ? mm.excludeRoutes as string[] : []

  if (!mm.enabled) {
    if (pathname === route) {
      return sendRedirect(event, withBase('/'), 302)
    }
    return
  }

  // Not the x-nitro-prerender header: any client can send that.
  if (import.meta.prerender) {
    return
  }

  // Not all of '/__nuxt': '/__nuxt_island' renders server components.
  if (isExcluded(pathname, ['/api/_maintenance', '/_nuxt', '/__nuxt_error', ...excludeRoutes])) {
    return
  }

  if (pathname === route) return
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
    return sendRedirect(event, withBase(route), 302)
  }

  setResponseHeader(event, 'Retry-After', 60)
  setResponseStatus(event, 503)
  return {
    statusCode: 503,
    statusMessage: 'Maintenance mode active',
  }
})
