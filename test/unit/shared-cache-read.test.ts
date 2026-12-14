/**
 * The shared copy of a chunk answers what the source answered: one `JSON.parse` of the stored text, as every other
 * reader. getItem's destr would drop a `__proto__` key and a `constructor` holding `prototype`, so the instances that
 * read the copy would answer otherwise than the one that read the source. Drivers answer a string, bytes, or a value
 * their client already parsed (that case: shared-cache.test.ts): each must still read.
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createStorage, prefixStorage, type Driver, type Storage } from 'unstorage'
import { createDatabase } from 'db0'
import sqlite from 'db0/connectors/node-sqlite'
import cloudflareKvDriver from 'unstorage/drivers/cloudflare-kv-binding'
import db0Driver from 'unstorage/drivers/db0'
import fsDriver from 'unstorage/drivers/fs'
import fsLiteDriver from 'unstorage/drivers/fs-lite'
import memoryDriver from 'unstorage/drivers/memory'
import { afterAll, beforeEach, describe, expect, test, vi } from 'vitest'

const state = vi.hoisted(() => ({ storage: null as Storage | null }))

vi.mock('#i18n-internal/config', () => ({ getI18nPrivateConfig: () => ({ cacheStorage: 'shared' }) }))
vi.mock('nitropack/runtime', () => ({ useStorage: (base?: string) => (base ? prefixStorage(state.storage!, base) : state.storage!) }))

const config = { dateBuild: 'hash', cacheTtl: 0 } as never
const JSON_BODY = '{"__proto__":{"polluted":"x"},"constructor":{"prototype":{"b":1}},"hello":"Hi"}'
const dir = mkdtempSync(join(tmpdir(), 'i18n-shared-read-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

async function layer(driver: Driver) {
  state.storage = createStorage()
  state.storage.mount('shared', driver)
  vi.resetModules()
  const cache = await import('../../src/runtime/server/internal/shared-cache')
  return { ...cache, key: cache.sharedChunkKey('de', 'index', config)! }
}

/** A Cloudflare KV binding: text in, text out, and the put options kept. No raw methods: the driver has none. */
function kvBinding() {
  const values = new Map<string, string>()
  const puts: { key: string; options: unknown }[] = []
  return {
    puts,
    get: async (key: string) => values.get(key) ?? null,
    put: async (key: string, value: string, options?: unknown) => {
      values.set(key, value)
      puts.push({ key, options })
    },
    delete: async (key: string) => void values.delete(key),
    list: async () => ({ keys: [...values.keys()].map((name) => ({ name })), list_complete: true }),
  }
}

const drivers = [
  ['memory', () => memoryDriver()],
  ['fs', () => fsDriver({ base: mkdtempSync(join(dir, 'fs-')) })],
  ['fs-lite', () => fsLiteDriver({ base: mkdtempSync(join(dir, 'fs-lite-')) })],
  // `setItem` fills the `value` column and `getItemRaw` reads `blob`: a write must go through `setItemRaw`
  ['db0 (node-sqlite)', () => db0Driver({ database: createDatabase(sqlite({ name: ':memory:' })) })],
  ['cloudflare-kv-binding (no raw methods)', () => cloudflareKvDriver({ binding: kvBinding() })],
] as const
/** Entries an older build wrote with `setItem`. db0 keeps those in another column: one miss each, then rewritten. */
const keepsOldEntries = drivers.filter(([name]) => !name.startsWith('db0'))

beforeEach(() => vi.spyOn(console, 'warn').mockImplementation(() => {}))

describe.for(drivers)('the %s driver', ([, driver]) => {
  test('a written chunk reads back with the keys JSON.parse keeps', async () => {
    const { key, readSharedChunk, writeSharedChunk } = await layer(driver())
    await writeSharedChunk(key, JSON_BODY, config)
    const entry = await readSharedChunk(key)
    expect(entry?.data).toEqual(JSON.parse(JSON_BODY))
    expect(Object.getPrototypeOf(entry!.data)).toBe(Object.prototype)
    expect(Object.hasOwn(entry!.data, '__proto__')).toBe(true)
    expect(Object.hasOwn(entry!.data, 'constructor')).toBe(true)
  })

  test('a corrupt value or a non-object is a miss, and no failure of the store', async () => {
    const { key, readSharedChunk, writeSharedChunk } = await layer(driver())
    for (const body of ['{"hello":', '"a string"', '[1]', '{}', 'null']) {
      await state.storage!.setItemRaw(`shared:${key}`, body)
      expect(await readSharedChunk(key)).toBeNull()
    }
    // still trusted: a write needs that
    await writeSharedChunk(key, '{"hello":"Hi"}', config)
    expect((await readSharedChunk(key))?.data).toEqual({ hello: 'Hi' })
  })
})

describe.for(keepsOldEntries)('an entry written with setItem on the %s driver', ([, driver]) => {
  test('still reads', async () => {
    const { key, readSharedChunk } = await layer(driver())
    await state.storage!.setItem(`shared:${key}`, JSON_BODY)
    expect((await readSharedChunk(key))?.data).toEqual(JSON.parse(JSON_BODY))
  })
})

test('a store without raw methods gets the text as is, with its ttl', async () => {
  const binding = kvBinding()
  const { key, readSharedChunk, writeSharedChunk } = await layer(cloudflareKvDriver({ binding }))
  await writeSharedChunk(key, JSON_BODY, { dateBuild: 'hash', cacheTtl: 120 } as never)
  expect(binding.puts).toEqual([{ key, options: expect.objectContaining({ ttl: 120, expirationTtl: 120 }) }])
  expect(await binding.get(key)).toBe(JSON_BODY)
  expect((await readSharedChunk(key))?.data).toEqual(JSON.parse(JSON_BODY))
})

describe('what a driver answers on a raw read', () => {
  test.for([
    ['bytes (Buffer)', Buffer.from(JSON_BODY)],
    ['bytes (Uint8Array)', new TextEncoder().encode(JSON_BODY)],
    ['an ArrayBuffer (s3, netlify, http)', new TextEncoder().encode(JSON_BODY).buffer],
  ] as const)('%s parses as text', async ([, raw]) => {
    const { key, readSharedChunk } = await layer(memoryDriver())
    await state.storage!.setItemRaw(`shared:${key}`, raw)
    expect((await readSharedChunk(key))?.data).toEqual(JSON.parse(JSON_BODY))
  })

  test('bytes that are not valid UTF-8 are a miss, never a dictionary', async () => {
    const { key, readSharedChunk } = await layer(memoryDriver())
    // `{"hello":"<0xFF>"}`: a lenient decoder makes it U+FFFD and it parses
    const raw = Uint8Array.from([...new TextEncoder().encode('{"hello":"'), 0xff, ...new TextEncoder().encode('"}')])
    await state.storage!.setItemRaw(`shared:${key}`, raw)
    expect(await readSharedChunk(key)).toBeNull()
  })
})
