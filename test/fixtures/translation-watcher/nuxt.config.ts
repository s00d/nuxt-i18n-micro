import { appendFileSync } from 'node:fs'
import MyModule from '../../../src/module'

// I18N_NITRO_EVENTS: the `translation-watcher-tmp` dev recipe. A request that reaches the Nitro dev server
// during a rebuild can stay unanswered, so dev-hmr-watcher.spec.ts waits for the end of a rebuild here.
const nitroEvents = process.env.I18N_NITRO_EVENTS

// TRANSLATION_PAYLOADS=source: the `translation-watcher-source-tmp` dev recipe (payloads merged by the API route)
const sourcePayloads = process.env.TRANSLATION_PAYLOADS === 'source'

export default defineNuxtConfig({
  // after the i18n module, by a path in the app (`~`): its folder reaches the build only through modules:done.
  // A string, not an import: a temp copy for the HMR journeys then loads its own copy of the module.
  modules: [MyModule, '~/vendor/module'],
  devtools: { enabled: false },
  hooks: {
    'nitro:init'(nitro) {
      if (!nitroEvents || !nitro.options.dev) return
      for (const event of ['dev:start', 'dev:reload', 'dev:error'] as const) {
        nitro.hooks.hook(event, (error?: unknown) =>
          appendFileSync(nitroEvents, `${event}${error ? ` ${String(error).replaceAll('\n', ' ')}` : ''}\n`),
        )
      }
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
