/**
 * Characterization of what an empty dictionary body does (#326), next to every other answer a host can give: a client
 * switch, a client first render, the SSR render (`serverLoad`) and prerender, refresh/reload, and the tab after a host
 * recovers. One line per case, `case → result`, into a golden file: after a fix each changed line is meant or a bug.
 */
import { PREMERGED_ROOT_MARK, PREMERGED_ROOT_PAGE } from '@i18n-micro/utils/merge-source'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { NuxtI18n, NuxtTranslationLoader } from '../../src/runtime/utils/nuxt-i18n'
import { translationStorage, type LoadOptions } from '../../src/runtime/utils/storage'

/**
 * A body, a `200 null`, a 200 with no body (`''`, what `$fetch` returns for one), or a status. On the server 404 and `null`
 * are both the loader's `null`; 503 and no body a throw, as the server loader reads no body as an unmarked `{}`.
 */
type Answer = Record<string, unknown> | null | '' | 404 | 503
/** `locale/page` to the host's answer. A missing entry is a 404. */
type Host = Record<string, Answer>
type Side = 'client' | 'server'

const ROOT = PREMERGED_ROOT_PAGE
const mark = { [PREMERGED_ROOT_MARK]: 'r' }
/** What the build and the route answer for a real empty dictionary (#326). A literal: the goldens predate the constant. */
const empty = { __i18n_empty: 1 }
const EN: Host = { [`en/${ROOT}`]: { hello: 'Hello' }, 'en/index': { hello: 'Hello' } }
const DE_OK: Host = { [`de/${ROOT}`]: { hello: 'Hallo' }, 'de/index': { hello: 'Hallo' } }
const flags = globalThis as { __i18nSide?: Side; __i18nPrerender?: boolean }

const status = (code: number) => Object.assign(new Error(String(code)), { status: code })

/** The host behind both transports; `host` can be swapped mid-case (a deploy, an outage ending). */
function serve(host: Host) {
  const state = { host: { ...EN, ...host }, asked: [] as string[] }
  const answer = (locale: string, page: string): Answer => {
    const key = `${locale}/${page}`
    state.asked.push(key)
    return key in state.host ? state.host[key]! : 404
  }
  vi.stubGlobal(
    '$fetch',
    vi.fn(async (path: string) => {
      // /_locales/<page>/<locale>/data.json
      const [, , page, locale] = path.split('/')
      const body = answer(locale!, page!)
      if (typeof body === 'number') throw status(body)
      return structuredClone(body)
    }),
  )
  const serverLoad: LoadOptions['serverLoad'] = async (locale, page) => {
    const body = answer(locale, page)
    if (body === 503) throw status(503)
    if (body === '') throw new TypeError(`[i18n] Empty translation payload: ${locale}:${page}`)
    return body === 404 ? null : structuredClone(body)
  }
  return { state, serverLoad }
}

type Served = ReturnType<typeof serve>

/** A tab (one i18n instance and loader) over the process-wide storage. */
function tab(served: Served, side: Side, rootDelta: boolean, prerender = false) {
  const i18n = new NuxtI18n({ missingWarn: false })
  const loadOptions: LoadOptions = { apiBaseUrl: '_locales', baseURL: '/', rootDelta, serverLoad: side === 'server' ? served.serverLoad : undefined }
  const loader = new NuxtTranslationLoader({ i18n, loadOptions, prerender })
  return { i18n, loader }
}

/** Each case starts clean: no chunk, no stubbed `$fetch`, no side flags. */
function fresh(side: Side, prerender = false) {
  translationStorage.clear()
  vi.unstubAllGlobals()
  vi.mocked(console.warn).mockClear()
  flags.__i18nSide = side
  flags.__i18nPrerender = prerender || undefined
}

const json = (value: unknown) => (value ? JSON.stringify(value) : '-')
const shown = (i18n: NuxtI18n) => `${i18n.getLocale() || '-'}:${String(i18n.t('hello'))}`
/** What was asked since the last call, and forgotten: each step reports its own requests. */
const asked = (served: Served) => `[${served.state.asked.splice(0).join(',')}]`
/** The process-wide cache: whether an answer is kept for the next load and the next tab. */
const cache = () => `cache{page=${json(translationStorage.getFromCache('de', 'index'))} root=${json(translationStorage.getFromCache('de', ROOT))}}`
/** The root went in as the first render's stand-in: storage's own fallback installs it under the page's key. */
const standIn = (i18n: NuxtI18n) => `standIn=${i18n.hasChunk('de', ROOT)}`
/** A failed load is reported (production warns); a load taken as a success is not. */
const warned = () => `warned=${vi.mocked(console.warn).mock.calls.length}`

/** A tab on `en/index` switching to `de`, twice (instance cache), then a new tab's first render (storage cache). */
async function switchCase(host: Host, rootDelta: boolean) {
  fresh('client')
  const served = serve(host)
  const { i18n, loader } = tab(served, 'client', rootDelta)
  await loader.switchContext('en', 'index')
  asked(served)
  const applied = await loader.switchContext('de', 'index')
  const first = `applied=${applied} shown=${shown(i18n)} asked=${asked(served)} ${cache()} ${warned()}`
  const again = await loader.switchContext('de', 'index')
  return `${first} | again applied=${again} asked=${asked(served)} | ${await nextTab(served, rootDelta)}`
}

/** A first render on `de/index`: no locale on screen yet, so a failed page may stand in with the root. */
async function firstRender(host: Host, rootDelta: boolean) {
  fresh('client')
  const served = serve(host)
  const { i18n, loader } = tab(served, 'client', rootDelta)
  const applied = await loader.switchContext('de', 'index')
  const first = `applied=${applied} shown=${shown(i18n)} asked=${asked(served)} ${standIn(i18n)} ${cache()} ${warned()}`
  return `${first} | ${await nextTab(served, rootDelta)}`
}

async function nextTab(served: Served, rootDelta: boolean) {
  const { i18n, loader } = tab(served, 'client', rootDelta)
  await loader.switchContext('de', 'index')
  return `next tab shown=${shown(i18n)} asked=${asked(served)}`
}

/** The render of `de/index` on the server, through `serverLoad` (no HTTP, no copy cached here). */
async function ssrRender(host: Host, prerender: boolean) {
  fresh('server', prerender)
  const served = serve(host)
  const { i18n, loader } = tab(served, 'server', false, prerender)
  const applied = await loader.switchContext('de', 'index').catch((error: Error) => `threw(${error.message})`)
  return `applied=${applied} shown=${shown(i18n)} asked=${asked(served)} ${standIn(i18n)} ${cache()} ${warned()}`
}

/** A tab on `de/index`; the host then answers `after`: `refresh()` (cache kept), then `reload()` (`$clearCache`, HMR). */
async function reload(after: Host) {
  fresh('client')
  const served = serve(DE_OK)
  const { i18n, loader } = tab(served, 'client', false)
  await loader.switchContext('de', 'index')
  asked(served)
  served.state.host = { ...EN, ...after }
  await loader.refresh()
  const refreshed = `refresh shown=${shown(i18n)} asked=${asked(served)}`
  await loader.reload()
  return `${refreshed} | reload shown=${shown(i18n)} asked=${asked(served)} ${cache()} ${warned()}`
}

/** A tab that switched to `de` while the host answered `bad`; the host then serves the files. Is the bad answer kept? */
async function recovery(bad: Host, rootDelta: boolean) {
  fresh('client')
  const served = serve(bad)
  const { i18n, loader } = tab(served, 'client', rootDelta)
  await loader.switchContext('en', 'index')
  await loader.switchContext('de', 'index')
  const during = `during shown=${shown(i18n)}`
  served.state.host = { ...EN, ...DE_OK }
  asked(served)
  await loader.switchContext('en', 'index')
  await loader.switchContext('de', 'index')
  const back = `en→de again shown=${shown(i18n)} asked=${asked(served)}`
  const next = await nextTab(served, rootDelta)
  await loader.reload()
  return `${during} | ${back} | ${next} | reload shown=${shown(i18n)} asked=${asked(served)}`
}

const HOSTS: [string, Host][] = [
  ['de answers its files', DE_OK],
  ['de answers 503 for both files', { [`de/${ROOT}`]: 503, 'de/index': 503 }],
  ['de has no files (404)', {}],
  ['de answers 200 {} for both files (#326)', { [`de/${ROOT}`]: {}, 'de/index': {} }],
  ['a locale with no messages, from a build before the marker: root {}, page {} (read as #326)', { [`de/${ROOT}`]: {}, 'de/index': {} }],
  ['root {}, page mark only (no build writes it: a split root holds its mark)', { [`de/${ROOT}`]: {}, 'de/index': mark }],
  ['a locale with no messages, marked: root and page the empty marker', { [`de/${ROOT}`]: empty, 'de/index': empty }],
  ['a locale with no messages, rootDelta: root and page the root mark only', { [`de/${ROOT}`]: mark, 'de/index': mark }],
  ['root the empty marker, page 404', { [`de/${ROOT}`]: empty }],
  ['root fine, page the empty marker', { [`de/${ROOT}`]: { hello: 'Hallo' }, 'de/index': empty }],
  ['root fine, page 200 {}', { [`de/${ROOT}`]: { hello: 'Hallo' }, 'de/index': {} }],
  ['root fine, page 200 null', { [`de/${ROOT}`]: { hello: 'Hallo' }, 'de/index': null }],
  ['root fine, page 503', { [`de/${ROOT}`]: { hello: 'Hallo' }, 'de/index': 503 }],
  ['root fine, page 200 with no body', { [`de/${ROOT}`]: { hello: 'Hallo' }, 'de/index': '' }],
  ['200 with no body for both files', { [`de/${ROOT}`]: '', 'de/index': '' }],
  ['root fine, page 404', { [`de/${ROOT}`]: { hello: 'Hallo' } }],
  ['root 200 {}, page 404', { [`de/${ROOT}`]: {} }],
  ['root 200 {}, page fine', { [`de/${ROOT}`]: {}, 'de/index': { hello: 'Hallo' } }],
  ['root 200 {}, page 503', { [`de/${ROOT}`]: {}, 'de/index': 503 }],
  ['root 404, page 200 {}', { 'de/index': {} }],
  ['root 503, page 200 {}', { [`de/${ROOT}`]: 503, 'de/index': {} }],
  ['root fine, page an empty delta (mark only)', { [`de/${ROOT}`]: { hello: 'Hallo', ...mark }, 'de/index': mark }],
  ['root 404, page an empty delta', { 'de/index': mark }],
]

const RELOAD: [string, Host][] = [
  ['host answers the files again', DE_OK],
  ['host answers 503', { [`de/${ROOT}`]: 503, 'de/index': 503 }],
  ['host has no files (404)', {}],
  ['host answers 200 {} for both files', { [`de/${ROOT}`]: {}, 'de/index': {} }],
  ['host: root fine, page 200 {}', { [`de/${ROOT}`]: { hello: 'Hallo' }, 'de/index': {} }],
  ['host answers the empty marker for both files', { [`de/${ROOT}`]: empty, 'de/index': empty }],
]

const RECOVERY: [string, Host][] = [
  ['503 for both files', { [`de/${ROOT}`]: 503, 'de/index': 503 }],
  ['no files (404)', {}],
  ['200 {} for both files (#326)', { [`de/${ROOT}`]: {}, 'de/index': {} }],
  ['root fine, page 200 {}', { [`de/${ROOT}`]: { hello: 'Hallo' }, 'de/index': {} }],
  ['root fine, page 200 with no body', { [`de/${ROOT}`]: { hello: 'Hallo' }, 'de/index': '' }],
  ['root 200 {}, page 404', { [`de/${ROOT}`]: {} }],
]

const DELTAS = [false, true]
const deltaOf = (rootDelta: boolean) => (rootDelta ? 'rootDelta' : 'pre-merged')

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'production')
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  translationStorage.clear()
  delete flags.__i18nSide
  delete flags.__i18nPrerender
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

test('every answer next to an empty body, one line each', async () => {
  const lines = ['# Empty dictionary bodies (#326)', '']
  const section = (title: string) => lines.push(`## ${title}`, '')
  const end = () => lines.push('')

  for (const rootDelta of DELTAS) {
    section(`Client: en → de switch (${deltaOf(rootDelta)})`)
    for (const [name, host] of HOSTS) lines.push(`- ${name} → ${await switchCase(host, rootDelta)}`)
    end()
  }
  for (const rootDelta of DELTAS) {
    section(`Client: first render on de/index (${deltaOf(rootDelta)})`)
    for (const [name, host] of HOSTS) lines.push(`- ${name} → ${await firstRender(host, rootDelta)}`)
    end()
  }
  for (const prerender of [false, true]) {
    section(`Server: ${prerender ? 'prerender' : 'SSR render'} of de/index through serverLoad (404 and null are null, 503 throws)`)
    for (const [name, host] of HOSTS) lines.push(`- ${name} → ${await ssrRender(host, prerender)}`)
    end()
  }
  section('Client: refresh, then reload, on de/index')
  for (const [name, after] of RELOAD) lines.push(`- ${name} → ${await reload(after)}`)
  end()
  for (const rootDelta of DELTAS) {
    section(`Client: the host recovers after a bad answer to the switch (${deltaOf(rootDelta)})`)
    for (const [name, bad] of RECOVERY) lines.push(`- ${name} → ${await recovery(bad, rootDelta)}`)
    end()
  }
  await expect(lines.join('\n')).toMatchFileSnapshot('__golden__/empty-dictionary.md')
})
