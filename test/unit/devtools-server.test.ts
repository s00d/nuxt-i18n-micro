import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

// the real `extendServerRpc` of @nuxt/devtools hands back `{ broadcast }` and nothing else
const kit = vi.hoisted(() => ({
  ready: undefined as undefined | (() => void),
  localesUpdated: undefined as unknown as ReturnType<typeof vi.fn>,
  hooks: new Map<string, (event: string, file: string) => void>(),
  rootDir: '',
  srcDir: '',
  functions: undefined as unknown as import('../../src/devtools').ServerFunctions,
}))
vi.mock('@nuxt/devtools-kit', () => ({
  addCustomTab: () => {},
  startSubprocess: () => {},
  onDevToolsInitialized: (fn: () => void) => (kit.ready = fn),
  extendServerRpc: (_: string, functions: typeof kit.functions) => {
    kit.functions = functions
    return { broadcast: { localesUpdated: { asEvent: kit.localesUpdated } } }
  },
}))
vi.mock('@nuxt/kit', () => ({
  addDevServerHandler: () => {},
  useNuxt: () => ({
    options: { rootDir: kit.rootDir, srcDir: kit.srcDir || kit.rootDir, app: {} },
    hook: (name: string, fn: (event: string, file: string) => void) => kit.hooks.set(name, fn),
  }),
}))

beforeEach(() => {
  kit.rootDir = mkdtempSync(join(tmpdir(), 'i18n-devtools-rpc-'))
  mkdirSync(join(kit.rootDir, 'locales'))
  writeFileSync(join(kit.rootDir, 'locales/en.json'), '{"hello":"Hello"}')
  kit.localesUpdated = vi.fn()
  kit.srcDir = ''
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
  rmSync(kit.rootDir, { recursive: true, force: true })
})

test('a locale file edit reaches the tab, read through the functions it registered', async () => {
  const { setupDevToolsUI } = await import('../../src/devtools')
  setupDevToolsUI({ translationDir: 'locales' } as never, [kit.rootDir])
  kit.ready!()
  kit.hooks.get('builder:watch')!('change', join(kit.rootDir, 'pages/a.vue'))
  kit.hooks.get('builder:watch')!('change', join(kit.rootDir, 'locales/en.json'))
  await vi.advanceTimersByTimeAsync(200)
  expect(kit.localesUpdated).toHaveBeenCalledTimes(1)
  expect(kit.localesUpdated).toHaveBeenCalledWith({ 'en.json': { hello: 'Hello' } })
})

test('a tab that is gone does not take the dev server down', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  kit.localesUpdated.mockRejectedValue(new Error('no client'))
  const { setupDevToolsUI } = await import('../../src/devtools')
  setupDevToolsUI({ translationDir: 'locales' } as never, [kit.rootDir])
  kit.ready!()
  kit.hooks.get('builder:watch')!('change', join(kit.rootDir, 'locales/en.json'))
  await vi.advanceTimersByTimeAsync(200)
  expect(error).toHaveBeenCalled()
  error.mockRestore()
})

test('a watcher path is relative to srcDir, a locale folder to the root', async () => {
  const { setupDevToolsUI } = await import('../../src/devtools')
  kit.srcDir = join(kit.rootDir, 'src')
  mkdirSync(join(kit.srcDir, 'locales'), { recursive: true })
  writeFileSync(join(kit.srcDir, 'locales/en.json'), '{"hello":"Hello"}')
  setupDevToolsUI({ translationDir: 'src/locales' } as never, [kit.rootDir])
  kit.ready!()
  kit.hooks.get('builder:watch')!('change', 'locales/en.json')
  await vi.advanceTimersByTimeAsync(200)
  expect(kit.localesUpdated).toHaveBeenCalledTimes(1)
})

test('a sibling of the locale folder sends nothing', async () => {
  const { setupDevToolsUI } = await import('../../src/devtools')
  kit.srcDir = kit.rootDir
  setupDevToolsUI({ translationDir: 'locales' } as never, [kit.rootDir])
  kit.ready!()
  kit.hooks.get('builder:watch')!('change', join(kit.rootDir, 'locales-old/en.json'))
  await vi.advanceTimersByTimeAsync(200)
  expect(kit.localesUpdated).not.toHaveBeenCalled()
})

// the RPC's structured clone makes an own `__proto__` key the editor object's prototype: a save would write the file without it
test('a save refuses to overwrite a file with a __proto__ key, which the editor never received', async () => {
  const file = join(kit.rootDir, 'locales/en.json')
  const onDisk = '{"hello":"Hello","nested":{"__proto__":{"kept":"yes"}}}'
  writeFileSync(file, onDisk)
  const { setupDevToolsUI } = await import('../../src/devtools')
  setupDevToolsUI({ translationDir: 'locales' } as never, [kit.rootDir])
  kit.ready!()
  await expect(kit.functions.saveTranslationContent('en.json', { hello: 'Hi', nested: {} })).rejects.toThrow('__proto__')
  expect(readFileSync(file, 'utf-8')).toBe(onDisk)

  writeFileSync(file, '{"hello":"Hello"}')
  await kit.functions.saveTranslationContent('en.json', { hello: 'Hi' })
  expect(JSON.parse(readFileSync(file, 'utf-8'))).toEqual({ hello: 'Hi' })
})

test('a deep tree with no __proto__ key saves: the guard does not overflow the stack', async () => {
  const file = join(kit.rootDir, 'locales/en.json')
  writeFileSync(file, `${'{"a":'.repeat(20_000)}1${'}'.repeat(20_000)}`)
  const { setupDevToolsUI } = await import('../../src/devtools')
  setupDevToolsUI({ translationDir: 'locales' } as never, [kit.rootDir])
  kit.ready!()
  await kit.functions.saveTranslationContent('en.json', { hello: 'Hi' })
  expect(JSON.parse(readFileSync(file, 'utf-8'))).toEqual({ hello: 'Hi' })
})

test('a file with a BOM still has its __proto__ key guarded', async () => {
  const file = join(kit.rootDir, 'locales/en.json')
  const onDisk = '﻿{"hello":"Hello","nested":{"__proto__":{"kept":"yes"}}}'
  writeFileSync(file, onDisk)
  const { setupDevToolsUI } = await import('../../src/devtools')
  setupDevToolsUI({ translationDir: 'locales' } as never, [kit.rootDir])
  kit.ready!()
  await expect(kit.functions.saveTranslationContent('en.json', { hello: 'Hi', nested: {} })).rejects.toThrow('__proto__')
  expect(readFileSync(file, 'utf-8')).toBe(onDisk)
})
