// Test-only: which driver the module mounted for PIN attempts.
export default defineEventHandler(() => useStorage().getMount('maintenance-mode').driver.name)
