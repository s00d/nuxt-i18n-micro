import { appendFileSync } from 'node:fs'
import MyModule from '../../../src/module'

// TEMP diagnostics (dev-hmr-watcher typecheck test): the dev server's Nitro build events, appended to a file the test prints
const devEventsLog = process.env.I18N_DEV_EVENTS_LOG
const devEvent = (line: string): void => {
  if (devEventsLog) appendFileSync(devEventsLog, `${new Date().toISOString()} ${line}\n`)
}

// TRANSLATION_PAYLOADS=source: the `translation-watcher-source-tmp` dev recipe (payloads merged by the API route)
const sourcePayloads = process.env.TRANSLATION_PAYLOADS === 'source'

export default defineNuxtConfig({
  // after the i18n module, by a path in the app (`~`): its folder reaches the build only through modules:done.
  // A string, not an import: a temp copy for the HMR journeys then loads its own copy of the module.
  modules: [MyModule, '~/vendor/module'],
  devtools: { enabled: false },
  hooks: {
    'nitro:init'(nitro) {
      if (!devEventsLog || !nitro.options.dev) return
      devEvent(`nitro:init pid ${process.pid}`)
      nitro.hooks.hook('dev:start', () => devEvent('dev:start'))
      nitro.hooks.hook('dev:reload', () => devEvent('dev:reload'))
      nitro.hooks.hook('dev:error', (error) => devEvent(`dev:error ${String((error as Error)?.stack ?? error)}`))
      nitro.hooks.hook('compiled', () => devEvent('compiled'))
      nitro.hooks.hook('rollup:reload', () => devEvent('rollup:reload'))
      nitro.hooks.hook('rollup:before', (_nitro, config) => {
        devEvent('rollup:before')
        const plugins = Array.isArray(config.plugins) ? config.plugins : [config.plugins].filter(Boolean)
        config.plugins = [
          ...plugins,
          {
            name: 'i18n-dev-events',
            buildStart: () => devEvent('rollup buildStart'),
            buildEnd: (error?: Error) => devEvent(`rollup buildEnd${error ? ` error ${error.stack ?? error}` : ''}`),
            watchChange: (id: string, change: { event: string }) => devEvent(`rollup watchChange ${change.event} ${id}`),
            closeWatcher: () => devEvent('rollup closeWatcher'),
          },
        ]
      })
    },
  },
  compatibilityDate: '2024-08-16',

  i18n: {
    debug: true,
    // iso and dir feed the manual useLocaleHead page (/manual-head, seo-use-locale-head.spec.ts)
    locales: [
      { code: 'en', iso: 'en-US', dir: 'ltr' },
      { code: 'de', iso: 'de-DE', dir: 'ltr', fallbackLocale: 'en' },
      { code: 'fr', iso: 'fr-FR', dir: 'ltr' },
    ],
    defaultLocale: 'en',
    fallbackLocale: 'en',
    strategy: 'prefix',
    translationDir: 'locales',
    additionalTranslationDirs: ['common'],
    autoDetectLanguage: false,
    // Avoid ensureTranslationFilesExist creating empty locales/{fr}.json for
    // locales that intentionally live only under additionalTranslationDirs.
    disableWatcher: true,
    hmr: true,
    // meta off app-wide: the head of /manual-head comes only from useLocaleHead + useHead
    meta: false,
    ...(sourcePayloads ? { translationPayloads: { mode: 'source' as const } } : {}),
    // LINKED_MESSAGES=1: the `translation-watcher-linked*` recipes (linked-messages.spec.ts)
    linkedMessages: process.env.LINKED_MESSAGES === '1',
    routesLocaleLinks: {
      'about-alias': 'about',
    },
  },
})
