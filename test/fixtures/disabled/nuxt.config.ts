export default defineNuxtConfig({
  compatibilityDate: '2025-01-01',
  modules: ['../../../src/module'],

  maintenanceMode: {
    enabled: false,
    pin: '123456',
  },
})
