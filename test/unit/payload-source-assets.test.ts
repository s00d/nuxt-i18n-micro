import { beforeEach, expect, test, vi } from 'vitest'

const assets = vi.hoisted(() => ({ values: new Map<string, unknown>(), getItem: vi.fn() }))
vi.mock('nitropack/runtime', () => ({ useStorage: () => ({ getItemRaw: assets.getItem }) }))

const { readPayload } = await import('../../src/runtime/server/payload-source.assets')

beforeEach(() => {
  assets.values.clear()
  assets.getItem.mockReset().mockImplementation(async (key: string) => assets.values.get(key) ?? null)
})

test('a missing asset is no file, told apart from an existing empty one', async () => {
  expect(await readPayload('__root/en/data.json')).toBeNull()
  assets.values.set('assets:i18n:__root:en:data.json', '{}')
  expect(await readPayload('__root/en/data.json')).toEqual({})
  // the dev fs driver reads a Buffer
  assets.values.set('assets:i18n:__root:en:data.json', Buffer.from('{}'))
  expect(await readPayload('__root/en/data.json')).toEqual({})
})

test('a path out of the payload dir is no file, never a throw, and reads nothing', async () => {
  expect(await readPayload('../secret')).toBeNull()
  expect(assets.getItem).not.toHaveBeenCalled()
})

test('an asset that does not parse is a failed read', async () => {
  assets.values.set('assets:i18n:de.json', '{"title":')
  await expect(readPayload('de.json')).rejects.toThrow(SyntaxError)
})
