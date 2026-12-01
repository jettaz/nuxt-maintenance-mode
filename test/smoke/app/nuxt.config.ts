// A plain Nuxt app that installs the packed module the way npm users get it, for deploying to real hosts.
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  modules: ['@jettaz/nuxt-maintenance-mode'],
  // No PIN here: set NUXT_MAINTENANCE_MODE_PIN on the host, so a passing check proves env is read at runtime.
  maintenanceMode: {
    // check.mjs sends this IP in every client-IP header a visitor could forge; it must not get in.
    allowedIPs: ['203.0.113.42'],
    excludeRoutes: ['/api/health'],
  },
  // Cloudflare: write wrangler.json with nodejs_compat, so `wrangler deploy` needs no extra config.
  nitro: { cloudflare: { deployConfig: true, wrangler: { name: 'nuxt-maintenance-smoke' } } },
})
