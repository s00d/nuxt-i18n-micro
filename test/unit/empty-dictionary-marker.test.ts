/**
 * A real empty dictionary carries a marker (#326): the build writes it, the route answers it, and the client takes an
 * empty body without it as a failed load, as a 503. A marked body is an empty dictionary, the marker never part of it.
 */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, sep } from 'node:path'
import { PREMERGED_ROOT_MARK, PREMERGED_ROOT_PAGE } from '@i18n-micro/utils/merge-source'
import { afterAll, afterEach, describe, expect, test, vi } from 'vitest'
import { preMergeLocales } from '../../src/build/build'
import { NuxtI18n, NuxtTranslationLoader } from '../../src/runtime/utils/nuxt-i18n'
import { translationStorage, type LoadOptions } from '../../src/runtime/utils/storage'
import { EMPTY_MARK, isUnmarkedEmpty } from '../../src/runtime/utils/translation-entry'

type Tree = Record<string, unknown>
const ROOT = PREMERGED_ROOT_PAGE
const marked = { [EMPTY_MARK]: 1 }

describe('the build', () => {
  const dir = mkdtempSync(join(tmpdir(), 'i18n-empty-'))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const FILES: Record<string, Tree> = {
    'locales/en.json': { hello: 'Hello' },
    'locales/pages/about/en.json': { title: 'About' },
    // yy: no root file, one page with keys. xx: no file at all
    'locales/pages/about/yy.json': { title: 'Yy' },
  }
  for (const [file, content] of Object.entries(FILES)) {
    mkdirSync(dirname(join(dir, 'app', file)), { recursive: true })
    writeFileSync(join(dir, 'app', file), JSON.stringify(content))
  }
  // readdirSync names use the OS separator; the expectations are POSIX
  const files = (root: string): Record<string, Tree> =>
    Object.fromEntries(
      readdirSync(root, { recursive: true })
        .map(String)
        .filter((path) => !statSync(join(root, path)).isDirectory())
        .map((path) => [path.split(sep).join('/'), JSON.parse(readFileSync(join(root, path), 'utf8')) as Tree]),
    )

  test.for([
    [false, false],
    [false, true],
    [true, false],
    [true, true],
  ] as const)('marks only what has no key, rootDelta %s, disablePageLocales %s', async ([rootDelta, disablePageLocales]) => {
    const outputDir = join(dir, `out-${rootDelta}-${disablePageLocales}`)
    const locales = [{ code: 'en' }, { code: 'xx' }, { code: 'yy' }]
    await preMergeLocales({ rootDirs: [join(dir, 'app')], translationDirName: 'locales', outputDir, locales, rootDelta, disablePageLocales })
    const out = files(outputDir)
    // a split build's files all carry the root mark: a key, so nothing to add
    const split = rootDelta && !disablePageLocales
    for (const [path, data] of Object.entries(out)) {
      const keys = Object.keys(data).filter((key) => key !== PREMERGED_ROOT_MARK && key !== EMPTY_MARK)
      expect([path, data[EMPTY_MARK]]).toEqual([path, keys.length || split ? undefined : 1])
      if (data[EMPTY_MARK]) expect([path, data]).toEqual([path, marked])
    }
    expect(
      Object.keys(out)
        .filter((path) => out[path]![EMPTY_MARK])
        .sort(),
    ).toEqual(
      split
        ? []
        : disablePageLocales
          ? ['__root/xx/data.json', '__root/yy/data.json', 'index/xx/data.json', 'index/yy/data.json']
          : ['__root/xx/data.json', '__root/yy/data.json', 'about/xx/data.json', 'index/xx/data.json', 'index/yy/data.json'],
    )
  })
})

describe('a browser', () => {
  const options: LoadOptions = { apiBaseUrl: '_locales', baseURL: '/' }
  const status = (code: number) => Object.assign(new Error(String(code)), { status: code })
  /** `locale/page` to the host's body; a missing entry is a 404. */
  const serve = (host: Record<string, Tree>) => {
    const asked: string[] = []
    vi.stubGlobal(
      '$fetch',
      vi.fn(async (path: string) => {
        const [, , page, locale] = path.split('/')
        const key = `${locale}/${page}`
        asked.push(key)
        if (!(key in host)) throw status(404)
        return structuredClone(host[key])
      }),
    )
    return asked
  }
  afterEach(() => {
    translationStorage.clear()
    vi.unstubAllGlobals()
  })

  test.for([
    ['the page', { 'de/__root': { hello: 'Hallo' }, 'de/index': {} }],
    ['the root, under no page file', { 'de/__root': {} }],
  ] as const)('an unmarked empty body on %s is a failed load, kept nowhere', async ([, host]) => {
    const asked = serve(host)
    await expect(translationStorage.load('de', 'index', options)).rejects.toThrow('[i18n] Empty translation payload')
    expect(translationStorage.getFromCache('de', 'index')).toBeNull()
    expect(translationStorage.getFromCache('de', ROOT)).toBeNull()
    asked.length = 0
    await expect(translationStorage.load('de', 'index', options)).rejects.toThrow()
    expect(asked.length).toBeGreaterThan(0)
  })

  test('a delta over an unmarked empty root is a failed load: nothing cached, the delta neither', async () => {
    serve({ 'de/__root': {}, 'de/index': { title: 'Titel', [PREMERGED_ROOT_MARK]: 'r' } })
    await expect(translationStorage.load('de', 'index', { ...options, rootDelta: true })).rejects.toThrow('[i18n] Empty translation payload')
    expect(translationStorage.getFromCache('de', 'index')).toBeNull()
    expect(translationStorage.getFromCache('de', ROOT)).toBeNull()
  })

  // the page itself is cached; a page with no file shows the root, cached under the root's key, and asks for the page again
  test.for([
    ['a marked page', true],
    ['a marked root under no page file', false],
  ] as const)('%s is an empty dictionary: cached, and the marker is in no dictionary', async ([, page]) => {
    const asked = serve(page ? { 'de/__root': marked, 'de/index': marked } : { 'de/__root': marked })
    expect(await translationStorage.load('de', 'index', options)).toEqual({})
    asked.length = 0
    expect(await translationStorage.load('de', 'index', options)).toEqual({})
    expect(translationStorage.getFromCache('de', page ? 'index' : ROOT)).toEqual({})
    expect(asked).toEqual(page ? [] : ['de/index'])
  })

  test('the marker never reaches t, has or the dictionary dump', async () => {
    serve({ 'en/index': { hello: 'Hello' }, 'de/__root': marked, 'de/index': marked })
    const i18n = new NuxtI18n({ missingWarn: false })
    const loader = new NuxtTranslationLoader({ i18n, loadOptions: options, prerender: false })
    await loader.switchContext('en', 'index')
    expect(await loader.switchContext('de', 'index')).toBe(true)
    expect(i18n.getLocale()).toBe('de')
    expect(i18n.t(EMPTY_MARK)).toBe(EMPTY_MARK)
    expect(i18n.has(EMPTY_MARK)).toBe(false)
    expect(i18n.resolveTranslations()).toEqual({})
  })

  test('a non-empty dictionary loads as before, with no marker check on its keys', async () => {
    serve({ 'de/index': { hello: 'Hallo', [EMPTY_MARK]: 1 } })
    // a stray marker next to keys is stripped as well: it is never a translation
    expect(await translationStorage.load('de', 'index', options)).toEqual({ hello: 'Hallo' })
  })
})

describe('isUnmarkedEmpty', () => {
  test('own keys only: an enumerable key a third party put on Object.prototype makes no body a dictionary', () => {
    const proto = Object.prototype as Record<string, unknown>
    proto.polluted = 1
    try {
      expect(isUnmarkedEmpty({})).toBe(true)
      expect(isUnmarkedEmpty({ hello: 'Hi' })).toBe(false)
      expect(isUnmarkedEmpty(JSON.parse('{"__proto__":{"a":1}}'))).toBe(false)
    } finally {
      delete proto.polluted
    }
  })
})
