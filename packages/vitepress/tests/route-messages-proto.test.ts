/**
 * Route dictionaries reach the app through the generated `virtual:i18n-micro/messages` module. Written as a JS object
 * literal, a `"__proto__"` key would set the object's prototype; the module parses them with `JSON.parse`, so it stays
 * an own key, which storage then holds raw (no per-app copy) and lookups never read through.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { withI18n, type VitePressUserConfigLike } from '../src/plugin/with-i18n'
import { createI18n, type CreateI18nOptions } from '../src/runtime/create'

type VitePlugin = { name: string; configResolved?: (c: { root: string }) => void; load?: (id: string) => string | undefined }
type Emitted = Pick<CreateI18nOptions, 'messages' | 'routeMessages'>

const HOME = '\uFEFF{"title":"Home","__proto__":{"polluted":"from-page-proto","toString":"shadow"},"a":{"__proto__":{"x":"from-nested-proto"}}}'
const dir = mkdtempSync(join(tmpdir(), 'i18n-vp-proto-'))
mkdirSync(join(dir, 'pages/home'), { recursive: true })
writeFileSync(join(dir, 'en.json'), '{"hello":"Hi"}')
writeFileSync(join(dir, 'pages/home/en.json'), HOME)
afterAll(() => rmSync(dir, { recursive: true, force: true }))

/** Evaluates the generated module as a bundler would: a `?raw` import is the file's text. */
function emitted(): Emitted {
  const result = withI18n({} as VitePressUserConfigLike, {
    locale: 'en',
    locales: [{ code: 'en' }],
    translationDir: dir,
    warnOnLocaleMismatch: false,
  })
  const plugin = ((result.vite?.plugins ?? []) as VitePlugin[]).find((p) => p.name === 'vite-plugin-i18n-vitepress')!
  plugin.configResolved?.({ root: dir })
  const source = plugin.load!('\0virtual:i18n-micro/messages')!
  const body = source
    .replace(/^import (\w+) from ("[^"]+")$/gm, (_, name: string, path: string) => {
      expect(path.endsWith('?raw"')).toBe(true)
      return `const ${name} = ${JSON.stringify(readFileSync(JSON.parse(path).slice(0, -'?raw'.length), 'utf-8'))}`
    })
    .replace(/^export const (\w+) =/gm, 'exports.$1 =')
  const exports = {} as Emitted
  new Function('exports', body)(exports)
  return exports
}

describe.for([false, true])('the generated messages module (inline: %s)', (inline) => {
  it('keeps a __proto__ key own, and t, ts and has answer nothing for it', () => {
    const module = inline ? emittedInline() : emitted()
    const home = module.routeMessages!.home!.en!
    expect(Object.getPrototypeOf(home)).toBe(Object.prototype)
    expect(Object.hasOwn(home, '__proto__')).toBe(true)
    const { i18n } = createI18n({ locale: 'en', defaultLocale: 'en', ...module })
    expect(i18n.t('hello')).toBe('Hi')
    expect(i18n.t('title', undefined, undefined, 'home')).toBe('Home')
    expect(i18n.t('polluted', undefined, undefined, 'home')).toBe('polluted')
    expect(i18n.has('polluted', 'home')).toBe(false)
    expect(i18n.ts('toString', undefined, undefined, 'home')).toBe('toString')
    expect(i18n.t('a.x', undefined, undefined, 'home')).toBe('a.x')
  })
})

/** Inline mode: `routeMessages` read from disk by the plugin (only `messages` passed), emitted as one module. */
function emittedInline(): Emitted {
  const result = withI18n({} as VitePressUserConfigLike, {
    locale: 'en',
    locales: [{ code: 'en' }],
    translationDir: dir,
    messages: { en: { hello: 'Hi' } },
    warnOnLocaleMismatch: false,
  })
  const plugin = ((result.vite?.plugins ?? []) as VitePlugin[]).find((p) => p.name === 'vite-plugin-i18n-vitepress')!
  plugin.configResolved?.({ root: dir })
  const source = plugin.load!('\0virtual:i18n-micro/messages')!
  expect(source).not.toMatch(/^import /m)
  const exports = {} as Emitted
  new Function('exports', source.replace(/^export const (\w+) =/gm, 'exports.$1 ='))(exports)
  return exports
}

describe('routeMessages', () => {
  it('the home page dictionary (route index) joins the root one instead of replacing it', () => {
    const { i18n } = createI18n({
      locale: 'en',
      defaultLocale: 'en',
      messages: { en: { hello: 'Hi', title: 'Root' } },
      routeMessages: { index: { en: { title: 'Home' } } },
    })
    expect([i18n.t('hello'), i18n.t('title')]).toEqual(['Hi', 'Home'])
  })
})
