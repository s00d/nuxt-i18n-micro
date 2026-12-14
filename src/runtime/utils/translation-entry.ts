import type { Translations } from '@i18n-micro/types'
import { PREMERGED_ROOT_MARK } from '@i18n-micro/utils/merge-source'
import type { ServerTranslationCacheEntry } from '../server/internal/server-translation-cache'

/** `json` on demand: where the public dir answers `/_locales` the string would only hold memory (a chunk's size, per cached entry). */
export function toEntry(data: Translations): ServerTranslationCacheEntry {
  let json: string | undefined
  return {
    // every request reads this tree: its root is frozen, once, in place
    data: Object.freeze(data),
    get json() {
      return (json ??= JSON.stringify(data).replaceAll('<', '\\u003c'))
    },
  }
}

/**
 * A real empty dictionary on the wire (#326): the build writes it for a file with no key, the route answers it for an
 * empty one. A body with no key at all is then nobody's dictionary: a proxy's or a CDN's placeholder, a failed load.
 */
export const EMPTY_MARK = '__i18n_empty'
export const EMPTY_BODY = `{"${EMPTY_MARK}":1}`

/** No own key, not even the marker: a body neither the build nor the route wrote. Stops at the first key. */
export function isUnmarkedEmpty(file: Record<string, unknown>): boolean {
  for (const _ in file) return false
  return true
}

/** The root mark of a file just read, and the empty marker, taken off it: nothing above the loader sees one. `undefined`: a whole chunk. */
export function takeRootMark(file: Record<string, unknown>): string | undefined {
  const mark = file[PREMERGED_ROOT_MARK]
  delete file[PREMERGED_ROOT_MARK]
  delete file[EMPTY_MARK]
  return typeof mark === 'string' ? mark : undefined
}
