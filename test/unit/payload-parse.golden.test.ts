/**
 * Characterization of how every dictionary read parses a body: the browser's `$fetch` of `/_locales/...` (through real
 * ofetch over a fake `fetch`), the server's read of a host, and the embedded assets (through real unstorage). One line per
 * body, `body → outcome`, into a golden file: after a change each changed line is meant or a bug.
 */
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { PREMERGED_ROOT_MARK, PREMERGED_ROOT_PAGE } from '@i18n-micro/utils/merge-source'
import { fetchTranslationPayloadFromHost, type TranslationPayloadFetcher } from '@i18n-micro/utils/payload-fetch'
import { createFetch } from 'ofetch'
import { createStorage, type Storage } from 'unstorage'
import fsDriver from 'unstorage/drivers/fs'
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { NuxtI18n, NuxtTranslationLoader } from '../../src/runtime/utils/nuxt-i18n'
import { translationStorage, type LoadOptions } from '../../src/runtime/utils/storage'

const nitro = vi.hoisted(() => ({ storage: undefined as unknown }))
vi.mock('nitropack/runtime', () => ({ useStorage: () => nitro.storage }))

const { readPayload } = await import('../../src/runtime/server/payload-source.assets')

const ROOT = PREMERGED_ROOT_PAGE
const JSON_TYPE = 'application/json'
const HTML_TYPE = 'text/html; charset=utf-8'
const PROTO = '{"hello":"Hallo","constructor":{"prototype":{"a":"b"}},"__proto__":{"polluted":"yes"}}'

/** A body as a host serves it: the text and its content type. */
interface Body {
  text: string
  type: string
}

const BODIES: [string, Body][] = [
  ['valid', { text: '{"hello":"Hallo"}', type: JSON_TYPE }],
  ['keys constructor and __proto__', { text: PROTO, type: JSON_TYPE }],
  ['empty body', { text: '', type: JSON_TYPE }],
  ['whitespace body', { text: ' \n', type: JSON_TYPE }],
  ['{}', { text: '{}', type: JSON_TYPE }],
  ['marked empty', { text: '{"__i18n_empty":1}', type: JSON_TYPE }],
  ['HTML shell (text/html)', { text: '<!doctype html><html></html>', type: HTML_TYPE }],
  ['HTML shell (json type)', { text: '<!doctype html><html></html>', type: JSON_TYPE }],
  ['invalid JSON', { text: '{"hello":', type: JSON_TYPE }],
  ['primitive 42', { text: '42', type: JSON_TYPE }],
  ['primitive "x"', { text: '"x"', type: JSON_TYPE }],
  ['null', { text: 'null', type: JSON_TYPE }],
  ['array', { text: '["x"]', type: JSON_TYPE }],
  ['BOM + {}', { text: '﻿{"hello":"Hallo"}', type: JSON_TYPE }],
  // parseResponse reads every body as text: the content type no longer picks JSON, a Blob or the text
  ['valid (text/plain)', { text: '{"hello":"Hallo"}', type: 'text/plain' }],
  ['valid (application/octet-stream)', { text: '{"hello":"Hallo"}', type: 'application/octet-stream' }],
  // destr read these as `undefined`; JSON.parse leaves them text
  ['undefined', { text: 'undefined', type: JSON_TYPE }],
  ['" Undefined "', { text: ' Undefined ', type: JSON_TYPE }],
  // one parse: a dictionary encoded as a JSON string is a string, not the dictionary inside it
  ['JSON-encoded string', { text: JSON.stringify('{"hello":"Hallo"}'), type: JSON_TYPE }],
]

/** What a status answers with: a JSON error body, or an HTML error page, which must stay that status. */
const STATUSES: [string, number, Body][] = [
  ['404 HTML page', 404, { text: '<!doctype html>Not found', type: HTML_TYPE }],
  ['404 JSON error', 404, { text: '{"statusCode":404}', type: JSON_TYPE }],
  ['503 HTML page', 503, { text: '<!doctype html>Busy', type: HTML_TYPE }],
]

const flags = globalThis as { __i18nSide?: string }

const shown = (value: unknown) => (value === undefined ? 'undefined' : JSON.stringify(value))
const failed = (error: unknown) => {
  const { name, message, status } = error as { name: string; message: string; status?: number }
  return `threw(${status ?? name}: ${message.replace(/\n[\s\S]*/, '').slice(0, 60)})`
}
const warned = () => (vi.mocked(console.warn).mock.calls.length ? ` warned=${vi.mocked(console.warn).mock.calls.length}` : '')

async function outcome(run: () => Promise<unknown>): Promise<string> {
  vi.mocked(console.warn).mockClear()
  const result = await run().then(shown, failed)
  return `${result}${warned()}`
}

/** `$fetch` as Nuxt makes it, ofetch over a `fetch` that answers `answer` for a page and a valid root otherwise. */
function ofetchServing(page: string, status: number, body: Body): TranslationPayloadFetcher {
  const fetch = async (request: string | URL | Request) => {
    const url = String(request instanceof Request ? request.url : request)
    if (!url.includes(`/${page}/`)) return new Response('{"hello":"Root"}', { headers: { 'content-type': JSON_TYPE } })
    return new Response(body.text, { status, headers: { 'content-type': body.type } })
  }
  return createFetch({ fetch: fetch as typeof globalThis.fetch }) as unknown as TranslationPayloadFetcher
}

const LOAD: LoadOptions = { apiBaseUrl: '_locales', baseURL: 'http://site.test/' }

async function client(page: string, status: number, body: Body): Promise<string> {
  translationStorage.clear()
  flags.__i18nSide = 'client'
  vi.stubGlobal('$fetch', ofetchServing(page, status, body))
  return outcome(() => translationStorage.load('de', page, LOAD))
}

async function host(status: number, body: Body): Promise<string> {
  const config = { apiBaseUrl: '_locales', apiBaseServerHost: 'http://cdn.test' }
  return outcome(() => fetchTranslationPayloadFromHost(config, 'de', 'index', ofetchServing('index', status, body)))
}

/** Nitro's production assets driver: `import('raw:…').then(r => r.default || r)`, so an empty file is its module. */
function assetsDriver(files: Map<string, string>) {
  const read = (id: string) => {
    const text = files.get(id)
    if (text === undefined) return null
    const module = { default: text }
    return module.default || module
  }
  return { name: 'nitro-assets', hasItem: (id: string) => files.has(id), getItem: read, getKeys: () => [...files.keys()] }
}

let dir = ''
let fsStorage: Storage
const files = new Map<string, string>()
const prodStorage = createStorage()
prodStorage.mount('assets:i18n', assetsDriver(files))

async function asset(storage: Storage, body: Body): Promise<string> {
  files.set('de.json', body.text)
  await writeFile(join(dir, 'de.json'), body.text)
  nitro.storage = storage
  return outcome(() => readPayload('de.json'))
}

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'i18n-payload-parse-'))
  fsStorage = createStorage()
  fsStorage.mount('assets:i18n', fsDriver({ base: dir }))
})

afterAll(() => rm(dir, { recursive: true, force: true }))

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  translationStorage.clear()
  delete flags.__i18nSide
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test('every body through every parse, one line each', async () => {
  const lines = ['# Dictionary bodies through each parse', '']
  const section = (title: string, rows: string[]) => lines.push(`## ${title}`, '', ...rows, '')
  const each = async (run: (body: Body, status: number) => Promise<string>, statuses = true) => {
    const rows: string[] = []
    for (const [name, body] of BODIES) rows.push(`- ${name} → ${await run(body, 200)}`)
    if (statuses) for (const [name, status, body] of STATUSES) rows.push(`- ${name} → ${await run(body, status)}`)
    return rows
  }

  section('Client $fetch: a page (root answers {"hello":"Root"})', await each((body, status) => client('index', status, body)))
  section('Client $fetch: the root', await each((body, status) => client(ROOT, status, body)))
  section('Server host fetch', await each((body, status) => host(status, body)))
  section('Assets: production driver', await each((body) => asset(prodStorage, body), false))
  section('Assets: dev fs driver', await each((body) => asset(fsStorage, body), false))

  await expect(lines.join('\n')).toMatchFileSnapshot('./__golden__/payload-parse.md')
})

test('a key named __proto__ or constructor is a key like any other: kept, with no warning', async () => {
  const body = { text: PROTO, type: JSON_TYPE }
  const kept = JSON.stringify(JSON.parse(PROTO))
  expect(kept).toContain('"__proto__"')
  expect(await client('index', 200, body)).toBe(kept)
  expect(await host(200, body)).toBe(kept)
  expect(await asset(prodStorage, body)).toBe(kept)
  expect(await asset(fsStorage, body)).toBe(kept)
})

test('a parsed __proto__ or constructor key never reaches a prototype', async () => {
  flags.__i18nSide = 'client'
  vi.stubGlobal('$fetch', ofetchServing('index', 200, { text: PROTO, type: JSON_TYPE }))
  const i18n = new NuxtI18n({ missingWarn: false })
  const loader = new NuxtTranslationLoader({ i18n, loadOptions: LOAD })
  await loader.switchContext('de', 'index')

  expect(i18n.t('hello')).toBe('Hallo')
  expect(i18n.t('__proto__.polluted')).toBe('__proto__.polluted')
  expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  expect(({} as Record<string, unknown>).a).toBeUndefined()
  expect(Object.prototype).not.toHaveProperty('polluted')
})

test('root + delta with __proto__, a nested __proto__ and constructor.prototype: loaded, no prototype touched', async () => {
  const root = '{"hello":"Root","a":{"x":"1"},"__proto__":{"polluted":"root"}}'
  const delta = `{"${PREMERGED_ROOT_MARK}":"m","a":{"y":"2","__proto__":{"polluted":"nested"}},"__proto__":{"polluted":"page"},"constructor":{"prototype":{"a":"b"}}}`
  const fetch = async (request: string | URL | Request) => {
    const url = String(request instanceof Request ? request.url : request)
    return new Response(url.includes(`/${ROOT}/`) ? root : delta, { headers: { 'content-type': JSON_TYPE } })
  }
  flags.__i18nSide = 'client'
  vi.stubGlobal('$fetch', createFetch({ fetch: fetch as typeof globalThis.fetch }))
  const i18n = new NuxtI18n({ missingWarn: false })
  const loader = new NuxtTranslationLoader({ i18n, loadOptions: { ...LOAD, rootDelta: true } })
  await loader.switchContext('de', 'index')

  expect([i18n.t('hello'), i18n.t('a.x'), i18n.t('a.y')]).toEqual(['Root', '1', '2'])
  // the key a user gains from JSON.parse: destr dropped `constructor` holding `prototype`
  expect(i18n.t('constructor.prototype.a')).toBe('b')
  expect(i18n.t('__proto__.polluted')).toBe('__proto__.polluted')
  expect(i18n.t('a.__proto__.polluted')).toBe('a.__proto__.polluted')
  for (const key of ['polluted', 'a', 'x', 'y']) expect(Object.prototype).not.toHaveProperty(key)
})
