import { deleteCookie, getCookie } from 'h3'
import { defineNuxtPlugin, useRequestEvent, useState } from '#imports'
import { hasValidBypass } from '../server/utils/bypass'

export default defineNuxtPlugin({
  name: 'maintenance-mode-server',
  setup() {
    const event = useRequestEvent()
    useState('maintenance-bypassed', () => !!event && hasValidBypass(event))

    // Versions before 1.3.1 set a readable hint cookie; nothing trusts it anymore.
    if (event && getCookie(event, 'maintenance_bypass_hint')) {
      deleteCookie(event, 'maintenance_bypass_hint', { path: '/' })
    }
  },
})
