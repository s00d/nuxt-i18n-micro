import { isEnabledLocale } from '@i18n-micro/utils/active-locales'
import { createError, defineEventHandler, getRouterParam, setResponseHeader } from 'h3'
import { getI18nServerConfig } from '../utils/locale-detector'
import { payloadCacheControl } from '../utils/payload-cache'
import { EMPTY_BODY } from '../../utils/translation-entry'
import { loadTranslationsFromServer, NO_FILE } from '../utils/server-loader'

/**
 * API Route: /_locales/:page/:locale/data.json
 * Returns translations with fallback locales.
 * Uses pre-serialized JSON to avoid repeated serialization.
 */
export default defineEventHandler(async (event) => {
  const page = getRouterParam(event, 'page')
  const locale = getRouterParam(event, 'locale')

  if (!locale || !page) {
    throw createError({ statusCode: 400, statusMessage: 'Missing locale or page' })
  }

  const config = getI18nServerConfig(event)
  if (!isEnabledLocale(config.locales, locale)) {
    throw createError({ statusCode: 404, statusMessage: 'Locale not found' })
  }

  const entry = await loadTranslationsFromServer(locale, page).catch((cause) => {
    // a failed read leaves no copy anywhere, a browser's included: the next request reads again
    console.warn('[i18n] Translation load failed:', locale, page)
    setResponseHeader(event, 'Cache-Control', 'no-store')
    throw createError({ statusCode: 503, statusMessage: 'Translations unavailable', cause })
  })
  // the client's own model: it shows the root for a page with no file, as the render does, and a 404 stays uncached
  if (entry === NO_FILE) throw createError({ statusCode: 404, statusMessage: 'No such file' })
  const { json } = entry

  // Send pre-serialized JSON directly (no repeated serialization)
  setResponseHeader(event, 'Content-Type', 'application/json; charset=utf-8')

  // Skipped in dev so HMR and live edits are not stuck in the browser cache.
  //
  // `immutable` is decided per request, not per config: `?v=` is a query, so a request that
  // omits it hits the very same URL. Promising a year on that URL pins whatever the browser
  // fetched first, and no deploy can dislodge it. The route rule sends the conservative
  // policy for exactly this reason — it cannot see the query — and this upgrades the answer
  // when the request is actually versioned.
  if (!import.meta.dev) {
    // nothing to pin in `{}`: the page may exist on the host tomorrow, and a browser would keep this for a year
    // nor in a delta with no root under it: the root may be there on the next request
    const cacheControl = payloadCacheControl(event, config, json === '{}' || entry.partial)
    if (cacheControl) {
      setResponseHeader(event, 'Cache-Control', cacheControl)
    }
  }

  // returned, not `send()`: a sent response still reaches `beforeResponse`, whose header writes then throw
  // ERR_HTTP_HEADERS_SENT (#325). `json` is a string, so typed `$fetch` infers `string`.
  // An empty dictionary goes marked: the client takes a bare `{}` for a proxy's placeholder (#326)
  return json === '{}' ? EMPTY_BODY : json
})
