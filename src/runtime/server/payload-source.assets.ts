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
  const value = await useStorage().getItem(`assets:i18n:${key}`)
  if (value === null || value === undefined) return null
  // a payload that does not parse is a failed read, not an empty dictionary
  if (typeof value === 'string') return JSON.parse(value) as Record<string, unknown>
  if (typeof value === 'object') return value as Record<string, unknown>
  return {}
}
