import { getRequestHeader, getRequestIP, type H3Event } from 'h3'
import { useRuntimeConfig } from '#imports'

// Client headers are only trusted when configured: anyone can send X-Forwarded-For.
export function getClientIP(event: H3Event): string {
  const { ipHeader, trustProxy } = useRuntimeConfig(event).maintenanceMode as { ipHeader?: string, trustProxy?: boolean }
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
  // Private config: the public one is sent to every visitor.
  const { allowedIPs } = useRuntimeConfig(event).maintenanceMode as { allowedIPs?: unknown }
  // An env value that is not a JSON array arrives as text, and includes() would then match parts of an address.
  return Array.isArray(allowedIPs) && allowedIPs.includes(getClientIP(event))
}

// A /48 is handed out for free (tunnel brokers) and holds 65,536 /64s, so count per /48: one site, one counter.
export function rateLimitSubject(ip: string): string {
  if (!ip.includes(':')) return ip
  const [head = '', tail = ''] = ip.split('::')
  const left = head ? head.split(':') : []
  const right = tail ? tail.split(':') : []
  const groups = ip.includes('::') ? [...left, ...Array(8 - left.length - right.length).fill('0'), ...right] : left
  return `${groups.slice(0, 3).join(':')}::/48`
}
