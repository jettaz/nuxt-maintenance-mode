// The header each host sets to the visitor's IP and overwrites itself, so visitors cannot forge it.
// Chosen by Nitro preset at build time, never from request headers: on a plain Node server anyone can send these.
export function defaultIpHeader(preset: string | undefined): string {
  if (!preset) return ''
  if (preset.startsWith('netlify')) return 'x-nf-client-connection-ip'
  if (preset.startsWith('vercel')) return 'x-real-ip'
  if (preset.startsWith('cloudflare')) return 'cf-connecting-ip'
  return ''
}
