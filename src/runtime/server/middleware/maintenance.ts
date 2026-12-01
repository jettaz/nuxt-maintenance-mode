import { defineEventHandler, getRequestURL, getRequestHeader, sendRedirect, setResponseHeader, setResponseStatus } from 'h3'
import { useRuntimeConfig } from '#imports'
import { hasValidBypass } from '../utils/bypass'

const DEFAULT_PUBLIC_EXCLUDED_PREFIXES = [
  '/_i18n',
  '/_ipx',
  '/__sitemap__',
  '/robots.txt',
  '/manifest.json',
  '/favicon.ico',
]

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

  if (
    url.pathname.startsWith('/api/_maintenance') ||
    url.pathname.startsWith('/_nuxt') ||
    url.pathname.startsWith('/__nuxt') ||
    DEFAULT_PUBLIC_EXCLUDED_PREFIXES.some((r) => url.pathname === r || url.pathname.startsWith(r)) ||
    excludeRoutes.some((r) => url.pathname === r || url.pathname.startsWith(r))
  ) {
    return
  }

  if (url.pathname === route || hasValidBypass(event)) return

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
