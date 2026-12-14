/**
 * The shared copy of a chunk answers what the source answered: one `JSON.parse` of the stored text, as every other
 * reader. getItem's destr would drop a `__proto__` key and a `constructor` holding `prototype`, so the instances that
 * read the copy would answer otherwise than the one that read the source. Drivers answer a string, bytes, or a value
 * their client already parsed: each must still read.
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createStorage, prefixStorage, type Driver, type Storage } from 'unstorage'
import fsDriver from 'unstorage/drivers/fs'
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

const drivers = [
  ['memory', () => memoryDriver()],
  ['fs', () => fsDriver({ base: mkdtempSync(join(dir, 'fs-')) })],
] as const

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

  test('an object the client already parsed is taken as it is', async () => {
    const { key, readSharedChunk } = await layer(memoryDriver())
    await state.storage!.setItemRaw(`shared:${key}`, { hello: 'Hi' })
    expect((await readSharedChunk(key))?.data).toEqual({ hello: 'Hi' })
  })

  test('a read error the fs driver returns, not throws, is a miss', async () => {
    const { key, readSharedChunk } = await layer({ name: 'broken', getItem: () => null, getItemRaw: () => new Error('EACCES /abs/path') } as never)
    expect(await readSharedChunk(key)).toBeNull()
  })
})
