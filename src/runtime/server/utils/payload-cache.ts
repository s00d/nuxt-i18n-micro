import type { ResolvedI18nConfig } from '@i18n-micro/types'
import { trimSlashes } from '@i18n-micro/utils/app-path'
import { resolveTranslationPayloadCachePolicy } from '@i18n-micro/utils/payload-url'
import { getQuery, type H3Event } from 'h3'
import { resolveServerHost } from './server-loader'

/**
 * Set by the global middleware on a payload request the static handler did not answer: the `/_locales` route answers it, or
 * a `cache`/`swr` route rule answers for the route from its cache without running it. The route decides its own header
 * (`{}`, dev), and the plugin must leave it as the route, or the cached response, set it.
 */
export const ROUTE_ANSWERED = 'i18nPayloadRoute'

/** A path, without the app base URL, under the payload prefix. */
export const payloadRequest = (path: string, apiBaseUrl: string) => path.startsWith(`/${trimSlashes(apiBaseUrl)}/`)

/** The header of a payload response, by the `?v=` of its request. */
export function payloadCacheControl(event: H3Event, config: ResolvedI18nConfig, empty = false): string | null {
  const policy = resolveTranslationPayloadCachePolicy({
    httpCacheDuration: config.httpCacheDuration,
    httpCacheControl: config.httpCacheControl,
    dateBuild: config.dateBuild,
    live: config.translationPayloadMode === 'source' || Boolean(config.cacheTtl) || Boolean(resolveServerHost()),
  })
  const current = Boolean(config.dateBuild) && String(getQuery(event).v ?? '') === String(config.dateBuild) && !empty
  return current ? policy.current : policy.stale
}
