import { fileURLToPath } from 'node:url'

export default defineNuxtConfig({
  compatibilityDate: '2025-01-01',
  modules: ['../../../src/module'],

  maintenanceMode: {
    pin: '123456',
    allowedIPs: ['203.0.113.7'],
    ipHeader: 'x-test-client-ip',
  },

  // Stands in for Cloudflare KV / Redis: PIN attempts must land in the mounted storage.
  nitro: {
    storage: {
      'maintenance-mode': { driver: 'fs', base: fileURLToPath(new URL('./.data/maintenance', import.meta.url)) },
    },
  },
})
