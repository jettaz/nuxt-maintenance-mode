import { fileURLToPath } from 'node:url'
import { describe, it, expect } from 'vitest'
import { loadNuxt } from '@nuxt/kit'

// Loads Nuxt with a preset (no build) and reads the runtime config the module leaves for Nitro.
async function ipHeaderFor(preset: string): Promise<string> {
  const nuxt = await loadNuxt({ cwd: fileURLToPath(new URL('./fixtures/disabled', import.meta.url)), overrides: { nitro: { preset } } })
  const nitro = (nuxt as unknown as { _nitro: { options: { runtimeConfig: { maintenanceMode: { ipHeader: string } } } } })._nitro
  const { ipHeader } = nitro.options.runtimeConfig.maintenanceMode
  await nuxt.close()
  return ipHeader
}

describe('client-IP header per host', () => {
  it('reads the host header on Netlify, so visitors do not share one PIN counter', async () => {
    expect(await ipHeaderFor('netlify')).toBe('x-nf-client-connection-ip')
  }, 60_000)

  it('trusts no header on a plain Node server', async () => {
    expect(await ipHeaderFor('node-server')).toBe('')
  }, 60_000)
})
