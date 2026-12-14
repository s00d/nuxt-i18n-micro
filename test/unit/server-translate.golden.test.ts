/**
 * Characterization of the `t` that `useTranslationServerMiddleware` returns: every call is one
 * `call → result` line in `__golden__/server-translate.md`, so a change shows up as a one-line diff.
 */
import { createEvent, type H3Event } from 'h3'
import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'
import { expect, test, vi } from 'vitest'

const state = vi.hoisted(() => ({
  config: {
    locales: [{ code: 'en', iso: 'en-US' }, { code: 'ru' }],
    defaultLocale: 'en',
    apiBaseUrl: '_locales',
    dateBuild: 'hash',
    numberFormats: { en: { currency: { style: 'currency', currency: 'USD' } } },
    datetimeFormats: { en: { short: { year: 'numeric', month: 'short', day: 'numeric' } } },
    timeZone: 'UTC',
  } as Record<string, unknown>,
}))

const DICTIONARIES: Record<string, Record<string, unknown>> = {
  en: {
    hello: 'Hello',
    greet: 'Hi {name}',
    nested: { a: 'A', deep: { b: 'B {x}' } },
    apples: 'no apples | one apple | {count} apples',
    cars: 'car | cars',
    number: 5,
    flag: true,
    empty: '',
    list: ['x', 'y'],
    'dotted.key': 'flat dotted',
    unicode: 'Привет, {name} 👋',
  },
  ru: { apples: 'нет яблок | {count} яблоко | {count} яблока | {count} яблок' },
  // an own `toString` that is no method: `String()` throws on the subtree
  trap: { menu: { toString: 'x' }, list: [{ toString: 'x' }, 'b'] },
}

vi.mock('../../src/runtime/server/utils/server-loader', () => ({
  loadTranslationsFromServer: async (locale: string) => ({ data: DICTIONARIES[locale] ?? {}, json: '' }),
  NO_FILE: { data: {}, json: '{}' },
  resolveServerHost: () => undefined,
}))
vi.mock('../../src/runtime/server/utils/locale-detector', () => ({
  getI18nServerConfig: () => state.config,
  getRequestLocale: () => 'en',
  detectRequestLocale: () => 'en',
}))
vi.mock('nitropack/runtime', () => ({ useRuntimeConfig: () => ({ app: { baseURL: '/' }, public: {} }) }))

function event(): H3Event {
  const req = new IncomingMessage(new Socket())
  req.url = '/api/x'
  req.method = 'GET'
  req.headers.host = 'localhost'
  return createEvent(req, new ServerResponse(req))
}

const show = (value: unknown) => (value === undefined ? 'undefined' : JSON.stringify(value))

test('server t characterization', async () => {
  const { useTranslationServerMiddleware } = await import('../../src/runtime/server/utils/translation-server-middleware')
  const t = await useTranslationServerMiddleware(event())
  const calls: [string, unknown[]][] = [
    ['hello', []],
    ['greet', [{ name: 'Ann' }]],
    ['greet', []],
    ['nested.a', []],
    ['nested.deep.b', [{ x: 1 }]],
    ['nested', []],
    ['nested.deep', [{ x: 1 }]],
    ['apples', [{ count: 2 }]],
    ['number', []],
    ['flag', []],
    ['empty', []],
    ['empty', [undefined, 'D']],
    ['list', []],
    ['list.0', []],
    ['dotted.key', []],
    ['unicode', [{ name: 'Аня' }]],
    ['miss', []],
    ['miss', [undefined, 'Default']],
    ['miss', [{ n: 1 }, 'D {n}']],
    ['miss', [{ n: 1 }]],
    ['miss', [undefined, '']],
    ['', []],
    ['', [undefined, 'D']],
    ['__proto__', []],
    ['constructor', []],
    ['hello.toString', []],
    ['nested.__proto__', []],
  ]
  const lines = calls.map(([key, args]) => {
    let out: string
    try {
      out = show((t as (...a: unknown[]) => unknown)(key, ...args))
    } catch (error) {
      out = `throws ${(error as Error).name}: ${(error as Error).message}`
    }
    return `- \`t(${[show(key), ...args.map(show)].join(', ')})\` → ${out}`
  })
  await expect(`${lines.join('\n')}\n`).toMatchFileSnapshot('./__golden__/server-translate.md')
})

test('the helpers on t answer as the page does: tc, tn, td, tdr, has', async () => {
  const { useTranslationServerMiddleware } = await import('../../src/runtime/server/utils/translation-server-middleware')
  const t = await useTranslationServerMiddleware(event())
  expect([0, 1, 5].map((count) => t.tc('apples', count))).toEqual(['no apples', 'one apple', '5 apples'])
  expect(t.tc('apples', { count: 3 })).toBe('3 apples')
  expect(t.tc('miss', 2)).toBe('miss')
  expect(t.tc('miss', 2, 'D {count}')).toBe('D 2')
  expect(t.tn(1234.5)).toBe('1,234.5')
  expect(t.tn(12, 'currency')).toBe('$12.00')
  expect(t.td(Date.UTC(2026, 0, 2), 'short')).toBe('Jan 2, 2026')
  expect(t.tdr(Date.now() - 2 * 86_400_000)).toBe('2 days ago')
  expect([t.has('hello'), t.has('nested.a'), t.has('miss'), t.has('__proto__'), t.has('')]).toEqual([true, true, false, false, false])

  // another locale: its own plural rules (ru has four forms)
  const ru = await useTranslationServerMiddleware(event(), undefined, 'ru')
  expect([0, 1, 2, 5].map((count) => ru.tc('apples', count))).toEqual(['нет яблок', '1 яблоко', '2 яблока', '5 яблок'])
  expect(ru.tn(1234.5)).toBe(new Intl.NumberFormat('ru').format(1234.5))
})

test('requests share the formatters of one config', async () => {
  const { formatterFor } = await import('../../src/runtime/utils/formatter')
  expect(formatterFor(state.config as never)).toBe(formatterFor(state.config as never))
})

test('a subtree with an own non-function toString converts as core does, not a 500', async () => {
  const { useTranslationServerMiddleware } = await import('../../src/runtime/server/utils/translation-server-middleware')
  const { textOf } = await import('@i18n-micro/core')
  const t = await useTranslationServerMiddleware(event(), undefined, 'trap')
  expect(t('menu')).toBe(textOf(DICTIONARIES.trap!.menu))
  expect(t('menu')).toBe('[object Object]')
  expect(t('list')).toBe('[object Object],b')
  expect(t('menu.toString', { a: 1 })).toBe('x')
})
