import type { Locale, PluralFunc, Translations } from '@i18n-micro/types'

import { createI18n as createVueI18n, type I18nPlugin, type VueI18nOptions } from '@i18n-micro/vue'
import type { App, Ref } from 'vue'
import { createVitePressRouterAdapter, type PathMethods, type VitePressRouterAdapter, type VitePressRouterLike } from '../router/adapter'

export type { PathMethods }

export interface CreateI18nOptions {
  locale: string
  fallbackLocale?: string
  locales?: Locale[]
  defaultLocale?: string
  messages?: Record<string, Translations>
  /**
   * Page-scoped dictionaries keyed by route name (`guide-demo`), then locale.
   * Loaded from `locales/pages/**` when using `withI18n`.
   */
  routeMessages?: Record<string, Record<string, Translations>>
  plural?: PluralFunc
  missingWarn?: boolean
  numberFormats?: VueI18nOptions['numberFormats']
  datetimeFormats?: VueI18nOptions['datetimeFormats']
  timeZone?: string
  missingHandler?: (locale: string, key: string, routeName: string) => void
  /**
   * Sync i18n locale from the VitePress URL path on every navigation.
   * @default true
   */
  syncWithVitePress?: boolean
  /**
   * Map VitePress locale keys to i18n codes (`root` → default locale code).
   */
  localeKeyToCode?: Record<string, string>
  /**
   * VitePress `site.base`. Needed so SSG paths (`withBase`) and lang switcher
   * do not treat the base segment as content / double-prefix links.
   */
  base?: string
}

export interface VitePressSiteDataLike {
  locales?: Record<string, { lang?: string; link?: string; label?: string }>
}

export type CreateI18nResult = I18nPlugin &
  PathMethods & {
    /** Same as `.global` (VueI18n + path methods). */
    i18n: I18nPlugin['global'] & PathMethods
    enhanceApp: (ctx: { app: App; router: VitePressRouterLike; siteData?: Ref<VitePressSiteDataLike> | VitePressSiteDataLike }) => void
  }

// VitePress before 1.6 calls only `onAfterRouteChanged`; 1.6 prefers `onAfterRouteChange`, and 2 knows only that one.
// No version calls both, so sync runs once per navigation.
const ROUTE_HOOKS = ['onAfterRouteChange', 'onAfterRouteChanged'] as const
type RouteHook = (typeof ROUTE_HOOKS)[number]
type RouteHandler = (to: string) => unknown

function applyRouteMessages(plugin: I18nPlugin, routeMessages: Record<string, Record<string, Translations>> | undefined): void {
  if (!routeMessages) return
  for (const [routeName, byLocale] of Object.entries(routeMessages)) {
    // the home page (`index`) joins the root chunk instead of replacing it; every other page is stored raw: a merge
    // would copy each dictionary once per app, and SSG builds one app per page. The generated module parses them
    // with JSON.parse, so a `"__proto__"` key is an own key there, never a prototype
    const merge = routeName === 'index'
    for (const [locale, translations] of Object.entries(byLocale)) {
      plugin.global.addRouteTranslations(locale, routeName, translations, merge)
    }
  }
}

/**
 * Universal VitePress i18n: Vue plugin + path helpers + `enhanceApp` sync.
 * Path methods are the router adapter’s own functions (no wrapper layer).
 */
export function createI18n(options: CreateI18nOptions): CreateI18nResult {
  const defaultLocale = options.defaultLocale || options.locale
  const locales = options.locales ?? []
  const syncWithVitePress = options.syncWithVitePress !== false

  const plugin = createVueI18n({
    locale: options.locale,
    fallbackLocale: options.fallbackLocale ?? defaultLocale,
    messages: options.messages,
    plural: options.plural,
    missingWarn: options.missingWarn,
    missingHandler: options.missingHandler,
    numberFormats: options.numberFormats,
    datetimeFormats: options.datetimeFormats,
    timeZone: options.timeZone,
    locales,
    defaultLocale,
  })

  applyRouteMessages(plugin, options.routeMessages)

  const paths = createVitePressRouterAdapter({
    locales,
    defaultLocale,
    localeKeyToCode: options.localeKeyToCode,
    base: options.base,
  })
  const pathMethods: PathMethods = {
    localizePath: paths.localizePath,
    switchLocalePath: paths.switchLocalePath,
    getLocaleFromPath: paths.getLocaleFromPath,
    removeLocaleFromPath: paths.removeLocaleFromPath,
    routeNameFromPath: paths.routeNameFromPath,
  }
  plugin.global.extend(pathMethods)

  const pageRouteNames = new Set(Object.keys(options.routeMessages ?? {}))

  const byApp = new WeakMap<
    object,
    {
      adapter: VitePressRouterAdapter
      boundSyncHandlers: Partial<Record<RouteHook, RouteHandler>>
      chainedPrevious: Partial<Record<RouteHook, RouteHandler>>
    }
  >()

  const enhanceApp = (ctx: { app: App; router: VitePressRouterLike; siteData?: Ref<VitePressSiteDataLike> | VitePressSiteDataLike }) => {
    const { app, router } = ctx

    let state = byApp.get(app)
    if (!state) {
      const adapter = createVitePressRouterAdapter({
        locales,
        defaultLocale,
        localeKeyToCode: options.localeKeyToCode,
        base: options.base,
        getPath: () => {
          const route = router.route
          return `${route.path}${route.query || ''}${route.hash || ''}`
        },
        go: (href, navOptions) => router.go(href, navOptions),
      })

      app.use(plugin)
      plugin.setRoutingStrategy(adapter)
      state = { adapter, boundSyncHandlers: {}, chainedPrevious: {} }
      byApp.set(app, state)
    }

    if (!syncWithVitePress) return

    const { adapter } = state
    const sync = (path = router.route.path) => {
      const nextLocale = adapter.getLocaleFromPath(path)
      if (plugin.global.getLocale() !== nextLocale) {
        plugin.global.locale = nextLocale
      }
      // the route is a page's name only when it has a dictionary (root keys resolve either way)
      const derived = adapter.routeNameFromPath(path)
      plugin.global.setRoute(pageRouteNames.has(derived) ? derived : 'index')
    }

    sync()

    for (const hook of ROUTE_HOOKS) {
      const current = router[hook]
      if (current !== state.boundSyncHandlers[hook]) {
        state.chainedPrevious[hook] = typeof current === 'function' ? current : undefined
      }
      const handler = async (to: string) => {
        await state.chainedPrevious[hook]?.(to)
        const path = to.startsWith('http')
          ? (() => {
              const url = new URL(to)
              return url.pathname + url.search + url.hash
            })()
          : to
        sync(path)
      }
      state.boundSyncHandlers[hook] = handler
      router[hook] = handler
    }
  }

  return Object.assign(plugin, pathMethods, {
    get i18n() {
      return plugin.global as I18nPlugin['global'] & PathMethods
    },
    enhanceApp,
  }) as CreateI18nResult
}
