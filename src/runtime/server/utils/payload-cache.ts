import type { ResolvedI18nConfig } from '@i18n-micro/types'
import { resolveTranslationPayloadCachePolicy } from '@i18n-micro/utils/payload-url'
import { getQuery, type H3Event } from 'h3'
import { resolveServerHost } from './server-loader'

/**
 * Set on the event by the `/_locales` route, which decides its own header (`{}`, dev). Its response reaches `beforeResponse`
 * too, and the plugin must leave it as the route set it.
 */
export const ROUTE_ANSWERED = 'i18nPayloadRoute'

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
