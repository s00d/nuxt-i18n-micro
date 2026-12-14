/**
 * Edge payload reader: Nitro `serverAssets` via `assets:i18n` (Rollup `raw:` embed).
 */
import { resolveContainedRelPath } from '@i18n-micro/utils/app-path'
import { useStorage } from 'nitropack/runtime'

export const embeddedPayloads = true

/** `null`: no such file. An existing empty file is `{}`, a dictionary. */
export async function readPayload(relPath: string): Promise<Record<string, unknown> | null> {
  const safeRel = resolveContainedRelPath(relPath)
  if (!safeRel) return null
  const key = safeRel.split('/').join(':')
  // the text (a string, or the dev fs driver's Buffer), not getItem's destr: one `JSON.parse`, as the fs reader does, and
  // a key named `__proto__` stays (core reads own keys only). A payload that does not parse is a failed read
  const raw = await useStorage().getItemRaw(`assets:i18n:${key}`)
  if (raw === null || raw === undefined) return null
  const value: unknown = JSON.parse(String(raw))
  if (typeof value === 'string') throw new SyntaxError(`[i18n] Not a dictionary: ${relPath}`)
  return value === null || typeof value === 'object' ? (value as Record<string, unknown> | null) : {}
}
