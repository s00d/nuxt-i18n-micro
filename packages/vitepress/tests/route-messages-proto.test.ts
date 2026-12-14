/**
 * Route dictionaries reach the app as JS (a Vite JSON import or the inline module), where a `"__proto__"` key sets
 * the object's prototype instead of making an own key. Storage keeps own keys only, as for the root `messages`.
 */
import { describe, expect, it } from 'vitest'
import { createI18n } from '../src/runtime/create'

// what the generated module evaluates to: a JS object literal, not JSON.parse
const fromModule = (source: string) => new Function(`return ${source}`)() as Record<string, unknown>

describe('routeMessages emitted as JS', () => {
  it('a __proto__ key in a page dictionary answers nothing through t, ts or has', () => {
    const home = fromModule(
      '{"title":"Home","__proto__":{"polluted":"from-page-proto","toString":"shadow"},"a":{"__proto__":{"x":"from-nested-proto"}}}',
    )
    expect(Object.getPrototypeOf(home)).not.toBe(Object.prototype)
    const { i18n } = createI18n({ locale: 'en', defaultLocale: 'en', messages: { en: { hello: 'Hi' } }, routeMessages: { home: { en: home } } })
    expect(i18n.t('title', undefined, undefined, 'home')).toBe('Home')
    expect(i18n.t('polluted', undefined, undefined, 'home')).toBe('polluted')
    expect(i18n.has('polluted', 'home')).toBe(false)
    expect(i18n.ts('toString', undefined, undefined, 'home')).toBe('toString')
    expect(i18n.t('a.x', undefined, undefined, 'home')).toBe('a.x')
  })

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
