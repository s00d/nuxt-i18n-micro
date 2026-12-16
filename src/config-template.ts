/**
 * The full config as a JS expression for the strategy template: JSON, except `excludePatterns`,
 * whose RegExps have no JSON form (`{}`) and are emitted as regex literals. The key is left out of
 * the JSON: a minifier inlines the spread, and wrangler then reports a duplicate key.
 */
export function buildFullConfigSource(config: { excludePatterns?: (string | RegExp)[] }): string {
  const { excludePatterns = [], ...rest } = config
  const patterns = excludePatterns.map((pattern) => (pattern instanceof RegExp ? String(pattern) : JSON.stringify(pattern)))
  return `{ ...${JSON.stringify(rest)}, excludePatterns: [${patterns.join(', ')}] }`
}

/**
 * The private config template. The build machine's paths reach only the two servers that read
 * them: dev and the prerenderer, where `import.meta.dev` / `import.meta.prerender` are constants
 * (Nitro bundles this file in dev too, `nitro:config`), so a production bundle drops them. One
 * content for dev and build: `nuxi prepare` / `typecheck` rewrite this file under a running dev server.
 */
export function buildPrivateConfigSource(config: { rootDirs: string[]; payloadFsDir: string }): string {
  const { rootDirs, payloadFsDir, ...rest } = config
  return `const __privateConfig = ${JSON.stringify(rest)}
if (import.meta.dev || import.meta.prerender) Object.assign(__privateConfig, ${JSON.stringify({ rootDirs, payloadFsDir })})
export function getI18nPrivateConfig() { return __privateConfig }
`
}
