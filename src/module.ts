import { randomBytes } from 'node:crypto'
import { defineNuxtModule, addServerHandler, addPlugin, addRouteMiddleware, addImports, extendPages, createResolver } from '@nuxt/kit'
import { defu } from 'defu'
import { defaultIpHeader } from './ip-header'

export interface ModuleOptions {
  enabled: boolean
  pin: string
  secret: string
  route: string
  title: string
  message: string
  buttonText: string
  errorMessage: string
  tooManyAttemptsMessage: string
  placeholder: string
  allowedIPs: string[]
  excludeRoutes: string[]
  /** Read the client IP from the rightmost `X-Forwarded-For` entry, the one your proxy appended. Only enable behind such a proxy. */
  trustProxy: boolean
  /** Header with the real client IP set by your proxy, e.g. `cf-connecting-ip` or `x-nf-client-connection-ip`. */
  ipHeader: string
}

declare module 'nuxt/schema' {
  interface RuntimeConfig {
    maintenanceMode: Pick<ModuleOptions, 'secret' | 'pin' | 'trustProxy' | 'ipHeader' | 'allowedIPs'>
  }
  interface PublicRuntimeConfig {
    maintenanceMode: Pick<ModuleOptions, 'enabled' | 'route' | 'title' | 'message' | 'buttonText' | 'errorMessage' | 'tooManyAttemptsMessage' | 'placeholder' | 'excludeRoutes'>
  }
}

export default defineNuxtModule<ModuleOptions>({
  meta: {
    name: 'nuxt-maintenance-mode',
    configKey: 'maintenanceMode',
    compatibility: { nuxt: '>=4.0.0' },
  },
  defaults: {
    enabled: true,
    pin: '',
    secret: '',
    route: '/maintenance',
    title: 'Under Maintenance',
    message: 'Enter the PIN code to gain access.',
    buttonText: 'Access',
    errorMessage: 'Incorrect PIN code.',
    tooManyAttemptsMessage: 'Too many attempts. Try again in a minute.',
    placeholder: 'PIN code',
    allowedIPs: [],
    excludeRoutes: [],
    trustProxy: false,
    ipHeader: '',
  },
  async setup(options, nuxt) {
    const resolver = createResolver(import.meta.url)
    // Random per build when unset: a secret derived from the PIN (often '' at build time) is guessable.
    const secret = options.secret || randomBytes(32).toString('hex')
    // 'onderhoud' (no leading slash) would be an invalid vue-router path and take every page down with a 500.
    const route = `/${options.route.replace(/^\/+|\/+$/g, '')}`
    // On '/' the server middleware lets the homepage through, and Nuxt keeps the app's own index page there.
    if (route === '/') throw new Error('[nuxt-maintenance-mode] `route` cannot be the homepage; use e.g. \'/maintenance\'.')

    nuxt.options.runtimeConfig.maintenanceMode = defu(
      nuxt.options.runtimeConfig.maintenanceMode,
      { secret, pin: options.pin, trustProxy: options.trustProxy, ipHeader: options.ipHeader, allowedIPs: options.allowedIPs }
    )

    nuxt.options.runtimeConfig.public.maintenanceMode = defu(
      nuxt.options.runtimeConfig.public.maintenanceMode,
      {
        enabled: options.enabled,
        route,
        title: options.title,
        message: options.message,
        buttonText: options.buttonText,
        errorMessage: options.errorMessage,
        tooManyAttemptsMessage: options.tooManyAttemptsMessage,
        placeholder: options.placeholder,
        excludeRoutes: options.excludeRoutes,
      }
    )

    addPlugin({ src: resolver.resolve('./runtime/plugins/maintenance.server'), mode: 'server' })

    // Without this, serverless hosts give every visitor the same IP and so one shared PIN counter.
    nuxt.hook('nitro:init', (nitro) => {
      const mm = nitro.options.runtimeConfig.maintenanceMode as { ipHeader?: string, trustProxy?: boolean }
      if (!mm.ipHeader && !mm.trustProxy) mm.ipHeader = defaultIpHeader(nitro.options.preset)
    })

    // Zero-config PIN counters; an app that mounts its own `maintenance-mode` storage (KV, Redis) keeps it.
    // Nitro also imports the driver at build time in plain Node, so it needs the path with its extension.
    const attemptsDriver = await resolver.resolvePath('./runtime/server/attempts-storage')
    nuxt.hook('nitro:config', (nitroConfig) => {
      nitroConfig.storage ||= {}
      nitroConfig.storage['maintenance-mode'] ||= { driver: attemptsDriver }
    })

    addRouteMiddleware({
      name: 'maintenance',
      path: resolver.resolve('./runtime/middleware/maintenance'),
      global: true,
    })

    addImports({
      name: 'useMaintenanceMode',
      as: 'useMaintenanceMode',
      from: resolver.resolve('./runtime/composables/useMaintenanceMode'),
    })

    addServerHandler({
      middleware: true,
      handler: resolver.resolve('./runtime/server/middleware/maintenance'),
    })

    addServerHandler({
      route: '/api/_maintenance/verify',
      method: 'post',
      handler: resolver.resolve('./runtime/server/api/maintenance/verify.post'),
    })

    addServerHandler({
      route: '/api/_maintenance/status',
      method: 'get',
      handler: resolver.resolve('./runtime/server/api/maintenance/status.get'),
    })

    // An app page on the same path (e.g. app/pages/maintenance.vue) is already registered by Nuxt.
    extendPages((pages) => {
      if (pages.some(page => page.path === route)) return
      pages.push({
        name: 'maintenance-mode',
        path: route,
        file: resolver.resolve('./runtime/pages/maintenance.vue'),
      })
    })
  },
})
