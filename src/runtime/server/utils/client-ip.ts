import { getRequestHeader, getRequestIP, type H3Event } from 'h3'
import { useRuntimeConfig } from '#imports'

// Client headers are only trusted when configured: anyone can send X-Forwarded-For.
export function getClientIP(event: H3Event): string {
  const { ipHeader, trustProxy } = useRuntimeConfig().maintenanceMode as { ipHeader?: string, trustProxy?: boolean }
  // On Cloudflare Workers the socket address is empty; Cloudflare sets cf-connecting-ip itself and visitors cannot override it.
  const header = ipHeader || (event.context.cloudflare ? 'cf-connecting-ip' : '')
  const fromHeader = header
    ? getRequestHeader(event, header)?.split(',')[0]?.trim()
    // Proxies such as nginx and ALB append the address they saw: the rightmost entry is the one a visitor cannot choose.
    : trustProxy ? getRequestHeader(event, 'x-forwarded-for')?.split(',').pop()?.trim() : ''
  // Dual-stack listeners report IPv4 visitors as ::ffff:1.2.3.4.
  return (fromHeader || getRequestIP(event) || 'unknown').replace(/^::ffff:/, '')
}

export function isAllowedIP(event: H3Event): boolean {
  const { allowedIPs } = useRuntimeConfig().public.maintenanceMode as { allowedIPs?: string[] }
  return !!allowedIPs?.length && allowedIPs.includes(getClientIP(event))
}
