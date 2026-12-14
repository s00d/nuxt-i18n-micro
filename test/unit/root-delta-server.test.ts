/** SSR reads the files in process: a delta is merged once, and from then on an entry is an entry. */
import { createEvent, type H3Event } from 'h3'
import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'
import { beforeEach, describe, expect, test, vi } from 'vitest'

const MARK = '__i18n_root'
const state = vi.hoisted(() => ({
  files: {} as Record<string, unknown>,
  config: { locales: [{ code: 'en' }], translationPayloadMode: 'premerged', apiBaseUrl: '_locales' } as Record<string, unknown>,
  reads: [] as string[],
}))
vi.mock('nitropack/runtime', () => ({ useStorage: () => ({ getMount: () => ({ base: '' }) }) }))
vi.mock('#i18n-internal/config', () => ({
  getI18nPrivateConfig: () => ({}),
  getI18nConfig: () => state.config,
  readPayload: async (key: string) => {
    state.reads.push(key)
    // the real readers: no file is `null`, an empty file is `{}`
    const file = state.files[key]
    return file === undefined ? null : structuredClone(file)
  },
  embeddedPayloads: false,
}))
vi.mock('../../src/runtime/server/utils/locale-detector', () => ({ getI18nServerConfig: () => state.config }))

async function instance() {
  vi.resetModules()
  return (await import('../../src/runtime/server/utils/server-loader')).loadTranslationsFromServer
}

const noFile = async () => (await import('../../src/runtime/server/utils/server-loader')).NO_FILE

const ROOT = '__root/en/data.json'
beforeEach(() => {
  state.config = { locales: [{ code: 'en' }], translationPayloadMode: 'premerged', apiBaseUrl: '_locales' }
  state.reads = []
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  state.files = {
    [ROOT]: { nav: 'root', nested: { a: 1, b: 2 }, [MARK]: 'r' },
    'about/en/data.json': { title: 'About', nested: { b: 3 }, [MARK]: 'r' },
    'empty/en/data.json': { [MARK]: 'r' },
    'whole/en/data.json': { only: 'whole' },
  }
})

test('a delta merges over its root, with no mark left, and the JSON the route sends is whole', async () => {
  const load = await instance()
  const entry = await load('en', 'about')
  expect(entry.data).toEqual({ nav: 'root', nested: { a: 1, b: 3 }, title: 'About' })
  expect(JSON.parse(entry.json)).toEqual({ nav: 'root', nested: { a: 1, b: 3 }, title: 'About' })
})

test('once per chunk: later requests read no file', async () => {
  const load = await instance()
  await load('en', 'about')
  await load('en', 'empty')
  const reads = state.reads.length
  await load('en', 'about')
  await load('en', 'empty')
  expect(state.reads).toHaveLength(reads)
})

test('a page with no key of its own is the root entry: one tree, one leaf cache', async () => {
  const load = await instance()
  expect((await load('en', 'empty')).data).toBe((await load('en', '__root')).data)
})

test('pages share what they did not change', async () => {
  state.files[ROOT] = { nav: 'root', shared: { deep: 1 }, [MARK]: 'r' }
  const load = await instance()
  expect((await load('en', 'about')).data.shared).toBe((await load('en', '__root')).data.shared)
})

test('a file without a mark stands alone', async () => {
  const load = await instance()
  expect((await load('en', 'whole')).data).toEqual({ only: 'whole' })
})

test('a made-up page shares the root, and stores nothing', async () => {
  const load = await instance()
  expect((await load('en', 'no-such-page')).data).toBe((await load('en', '__root')).data)
})

test('a payload host: its delta merges too, and a root older than the delta goes', async () => {
  const hosted: Record<string, unknown> = {
    __root: { nav: 'old', [MARK]: 'r1' },
    a: { x: 1, [MARK]: 'r1' },
  }
  vi.stubGlobal('$fetch', async (path: string) => {
    const file = hosted[path.split('/')[2]!]
    if (!file) throw Object.assign(new Error('404'), { status: 404 })
    return structuredClone(file)
  })
  vi.stubEnv('NUXT_I18N_APP_BASE_SERVER_HOST', 'https://host.test')
  const load = await instance()
  expect((await load('en', 'a')).data).toEqual({ nav: 'old', x: 1 })
  hosted.__root = { nav: 'new', [MARK]: 'r2' }
  hosted.b = { y: 2, [MARK]: 'r2' }
  expect((await load('en', 'b')).data).toEqual({ nav: 'new', y: 2 })
})

test('a delta on a root the host has not got is kept nowhere: the next request reads again', async () => {
  const hosted: Record<string, unknown> = { a: { x: 1, [MARK]: 'r' } }
  vi.stubGlobal('$fetch', async (path: string) => {
    const file = hosted[path.split('/')[2]!]
    if (!file) throw Object.assign(new Error('404'), { status: 404 })
    return structuredClone(file)
  })
  vi.stubEnv('NUXT_I18N_APP_BASE_SERVER_HOST', 'https://host.test')
  const load = await instance()
  expect((await load('en', 'a')).data).toEqual({ x: 1 })
  hosted.__root = { nav: 'root', [MARK]: 'r' }
  expect((await load('en', 'a')).data).toEqual({ nav: 'root', x: 1 })
})

test('a host with whole files keeps working, no root asked', async () => {
  const asked: string[] = []
  vi.stubGlobal('$fetch', async (path: string) => {
    asked.push(path)
    return { whole: 1 }
  })
  vi.stubEnv('NUXT_I18N_APP_BASE_SERVER_HOST', 'https://host.test')
  const load = await instance()
  expect((await load('en', 'a')).data).toEqual({ whole: 1 })
  expect(asked).toHaveLength(1)
})

test.for([
  ['__root', false],
  ['index', true],
] as const)('a missing root (%s) is no file, kept nowhere: the next request reads it when it appears', async ([root, disablePageLocales]) => {
  state.config.disablePageLocales = disablePageLocales
  state.files = {}
  const load = await instance()
  const NO_FILE = await noFile()
  expect(await load('en', root)).toBe(NO_FILE)
  expect(await load('en', 'no-such-page')).toBe(NO_FILE)
  state.files[`${root}/en/data.json`] = { nav: 'root' }
  expect((await load('en', root)).data).toEqual({ nav: 'root' })
  expect((await load('en', 'no-such-page')).data).toEqual({ nav: 'root' })
})

test('an existing empty root is a dictionary: no 404, and it stays cached', async () => {
  state.files = { [ROOT]: {} }
  const load = await instance()
  const entry = await load('en', '__root')
  expect(entry).not.toBe(await noFile())
  expect(entry.data).toEqual({})
  const reads = state.reads.length
  expect(await load('en', '__root')).toBe(entry)
  expect(state.reads).toHaveLength(reads)
})

test('an existing root of only its mark is a dictionary too', async () => {
  state.files = { [ROOT]: { [MARK]: 'r' }, 'about/en/data.json': { title: 'About', [MARK]: 'r' } }
  const load = await instance()
  expect(await load('en', '__root')).not.toBe(await noFile())
  const about = await load('en', 'about')
  expect(about.data).toEqual({ title: 'About' })
  expect(about.partial).toBeUndefined()
})

test.for([false, 0, ''])('a root that parses to %j is a file: an empty dictionary, not no file', async (payload) => {
  state.files = { [ROOT]: payload }
  const load = await instance()
  const entry = await load('en', '__root')
  expect(entry).not.toBe(await noFile())
  expect(entry.data).toEqual({})
})

test('a delta on a missing root is partial: kept nowhere, the next request merges it over the root', async () => {
  delete state.files[ROOT]
  const load = await instance()
  const partial = await load('en', 'about')
  expect(partial.data).toEqual({ title: 'About', nested: { b: 3 } })
  expect(partial.partial).toBe(true)
  state.files[ROOT] = { nav: 'root', nested: { a: 1, b: 2 }, [MARK]: 'r' }
  const whole = await load('en', 'about')
  expect(whole.data).toEqual({ nav: 'root', nested: { a: 1, b: 3 }, title: 'About' })
  expect(whole.partial).toBeUndefined()
})

test('source mode is unchanged: missing source files merge to an empty dictionary, which is kept', async () => {
  state.config.translationPayloadMode = 'source'
  state.files = {}
  const load = await instance()
  const entry = await load('en', 'about')
  expect(entry).not.toBe(await noFile())
  expect(entry.data).toEqual({})
  const reads = state.reads.length
  expect(await load('en', 'about')).toBe(entry)
  expect(state.reads).toHaveLength(reads)
})

test('the route over this loader: no root is a 404, a delta without it is never immutable, and once the root is there it is', async () => {
  state.config = { ...state.config, dateBuild: 'hash', httpCacheDuration: 31536000 }
  delete state.files[ROOT]
  vi.resetModules()
  const route = (await import('../../src/runtime/server/routes/i18n')).default as (e: H3Event) => Promise<string>
  const get = async (page: string) => {
    const req = new IncomingMessage(new Socket())
    req.url = `/_locales/${page}/en/data.json?v=hash`
    req.method = 'GET'
    req.headers.host = 'localhost'
    const e = createEvent(req, new ServerResponse(req))
    e.context.params = { page, locale: 'en' }
    e.context.matchedRoute = { path: '' } as never
    const body = await route(e)
    return { data: JSON.parse(body), cacheControl: e.node.res.getHeader('cache-control') }
  }
  await expect(get('__root')).rejects.toMatchObject({ statusCode: 404 })
  await expect(get('no-such-page')).rejects.toMatchObject({ statusCode: 404 })
  expect(await get('about')).toEqual({ data: { title: 'About', nested: { b: 3 } }, cacheControl: 'public, max-age=0, must-revalidate' })

  state.files[ROOT] = { nav: 'root', nested: { a: 1, b: 2 }, [MARK]: 'r' }
  const whole = await get('about')
  expect(whole.data).toEqual({ nav: 'root', nested: { a: 1, b: 3 }, title: 'About' })
  expect(whole.cacheControl).toContain('immutable')
})

describe('a real empty dictionary (#326)', () => {
  const EMPTY = '__i18n_empty'
  const host = (hosted: Record<string, unknown>) => {
    vi.stubGlobal('$fetch', async (path: string) => {
      const page = path.split('/')[2]!
      if (!(page in hosted)) throw Object.assign(new Error('404'), { status: 404 })
      return structuredClone(hosted[page])
    })
    vi.stubEnv('NUXT_I18N_APP_BASE_SERVER_HOST', 'https://host.test')
  }

  test.for([false, true])('a marked build file is an empty dictionary, the marker in no entry, disablePageLocales %s', async (disablePageLocales) => {
    state.config.disablePageLocales = disablePageLocales
    state.files = { [ROOT]: { [EMPTY]: 1 }, 'index/en/data.json': { [EMPTY]: 1 }, 'about/en/data.json': { [EMPTY]: 1 } }
    const load = await instance()
    for (const page of ['__root', 'index', 'about', 'no-such-page']) {
      const entry = await load('en', page)
      expect([page, entry.data, entry.json]).toEqual([page, {}, '{}'])
    }
  })

  test('a host: a marked empty answer is an empty dictionary, an unmarked one a failed read, kept nowhere', async () => {
    host({ __root: {}, index: { [EMPTY]: 1 } })
    const load = await instance()
    expect((await load('en', 'index')).data).toEqual({})
    await expect(load('en', '__root')).rejects.toThrow('[i18n] Empty translation payload')
    await expect(load('en', '__root')).rejects.toThrow('[i18n] Empty translation payload')
  })

  test('the route answers a real empty dictionary with the marker, and a dictionary as it is', async () => {
    state.config = { ...state.config, dateBuild: 'hash', httpCacheDuration: 31536000 }
    // an empty root of an older build, unmarked: still this build's own empty dictionary on the server
    state.files = { [ROOT]: {}, 'about/en/data.json': { title: 'About' } }
    vi.resetModules()
    const route = (await import('../../src/runtime/server/routes/i18n')).default as (e: H3Event) => Promise<string>
    const get = (page: string) => {
      const req = new IncomingMessage(new Socket())
      req.url = `/_locales/${page}/en/data.json?v=hash`
      req.method = 'GET'
      req.headers.host = 'localhost'
      const e = createEvent(req, new ServerResponse(req))
      e.context.params = { page, locale: 'en' }
      e.context.matchedRoute = { path: '' } as never
      return route(e)
    }
    expect(await get('__root')).toBe(`{"${EMPTY}":1}`)
    // a page with no file shows that root
    expect(await get('index')).toBe(`{"${EMPTY}":1}`)
    expect(await get('about')).toBe('{"title":"About"}')
  })
})
