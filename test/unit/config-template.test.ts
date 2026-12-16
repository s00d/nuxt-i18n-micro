import { isInternalPath } from '@i18n-micro/utils/app-path'
import { createI18nConfigResolver } from '@i18n-micro/utils/runtime-config'
import type { ModuleOptionsExtend } from '@i18n-micro/types'
import { transformSync } from 'esbuild'
import { expect, test } from 'vitest'
import { buildFullConfigSource, buildPrivateConfigSource } from '../../src/config-template'

const evaluate = (source: string) => new Function(`return ${source}`)() as ModuleOptionsExtend

test('RegExp excludePatterns survive the generated config and keep matching, also when frozen in dev', () => {
  const config = evaluate(buildFullConfigSource({ excludePatterns: [/^\/admin\/.*/gi, '/legal/*', new RegExp('a/b')] }))

  expect(config.excludePatterns).toEqual([/^\/admin\/.*/gi, '/legal/*', /a\/b/])
  expect(isInternalPath('/ADMIN/users', config.excludePatterns)).toBe(true)
  expect(isInternalPath('/ADMIN/users', config.excludePatterns)).toBe(true)
  expect(isInternalPath('/legal/terms', config.excludePatterns)).toBe(true)
  expect(isInternalPath('/about', config.excludePatterns)).toBe(false)

  const frozen = createI18nConfigResolver()(config)
  expect(isInternalPath('/ADMIN/users', frozen.excludePatterns)).toBe(true)
})

test('a config without patterns stays valid', () => {
  expect(evaluate(buildFullConfigSource({})).excludePatterns).toEqual([])
})

test('excludePatterns appears once: a minifier inlines the spread, and wrangler reports a duplicate key', () => {
  const source = buildFullConfigSource({ excludePatterns: ['/a'] })
  expect(source.match(/excludePatterns/g)).toHaveLength(1)
})

const privateConfig = {
  rootDirs: ['/build/app'],
  payloadFsDir: '/build/app/.nuxt/i18n-merged',
  debug: false,
} as never

// one content for dev and build: `nuxi prepare` / `typecheck` rewrite it under a running dev server
const privateSource = buildPrivateConfigSource(privateConfig)

/** The template as Nitro bundles it, dev and build alike: `import.meta.*` are constants, dead branches go. */
const bundle = (dev: boolean, prerender: boolean) =>
  transformSync(privateSource, {
    format: 'cjs',
    minifySyntax: true,
    define: { 'import.meta.dev': String(dev), 'import.meta.prerender': String(prerender) },
  }).code

const evaluatePrivate = (code: string) => {
  const module = { exports: {} as { getI18nPrivateConfig: () => Record<string, unknown> } }
  new Function('module', 'exports', code)(module, module.exports)
  return module.exports.getI18nPrivateConfig()
}

test('a production bundle drops the build paths of the private config', () => {
  const code = bundle(false, false)
  expect(code).not.toContain('/build/app')
  expect(code).not.toContain('rootDirs')
  expect(code).not.toContain('payloadFsDir')
  expect(evaluatePrivate(code)).toEqual({ debug: false })
})

test.each([
  ['the dev server', true, false],
  ['the prerenderer', false, true],
])('%s has the build paths', (_, dev, prerender) => {
  expect(evaluatePrivate(bundle(dev, prerender))).toEqual({
    debug: false,
    rootDirs: ['/build/app'],
    payloadFsDir: '/build/app/.nuxt/i18n-merged',
  })
})
