export default defineNuxtConfig({
  compatibilityDate: '2025-01-01',
  modules: ['../../../src/module'],
  app: { baseURL: '/app/' },

  maintenanceMode: {
    pin: '123456',
    // No leading slash on purpose: the module must normalize it.
    route: 'onderhoud',
  },
})
