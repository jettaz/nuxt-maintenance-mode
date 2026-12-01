import { defineNuxtPlugin, useRequestEvent, useState } from '#imports'
import { hasValidBypass } from '../server/utils/bypass'

export default defineNuxtPlugin({
  name: 'maintenance-mode-server',
  setup() {
    const event = useRequestEvent()
    useState('maintenance-bypassed', () => !!event && hasValidBypass(event))
  },
})
