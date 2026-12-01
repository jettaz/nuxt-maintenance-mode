export default defineNuxtConfig({
  compatibilityDate: '2025-01-01',
  modules: ['../../../src/module'],
  app: { baseURL: '/app/' },

  maintenanceMode: {
    pin: '123456',
  },
})
