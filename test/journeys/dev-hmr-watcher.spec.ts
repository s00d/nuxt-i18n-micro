import { spawn } from 'node:child_process'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, test } from '../helpers/guarded-test.ts'
import { gotoSettled, resetHmr, type PayloadValue } from '../helpers/journeys-d'
import { pollUntil } from '../helpers/sequential'
import { productionEnv } from '../helpers/subprocess'
import { createTranslationWatcherFiles, waitForTranslationHtmlValue, waitForTranslationPayloadValue } from '../helpers/translation-watcher-hmr'
import { translationWatcherTmpRoots } from '../recipes.ts'

// Patches only the temp copy behind `translation-watcher-tmp`; the repo fixture is never written.
const files = createTranslationWatcherFiles(translationWatcherTmpRoots.watcher)
// a server route the last test edits, so Nitro rebuilds and re-imports the templates `nuxi typecheck` rewrote
const probeFile = join(translationWatcherTmpRoots.watcher, 'server/api/prepare-probe.get.ts')
const probeSource = readFileSync(probeFile, 'utf-8')

// TEMP diagnostics for the CI hang of the typecheck test: every step, timestamped, on stderr
const log = (...args: unknown[]) => console.error(`[J10-diag ${new Date().toISOString()}]`, ...args)

/** `npx nuxi typecheck` as runCommand ran it (shell, production env, 300 s), with its output streamed to the log. */
function runLogged(command: string, cwd: string): Promise<void> {
  return new Promise((resolve) => {
    log(`spawn: ${command} (cwd ${cwd})`)
    const child = spawn(command, { cwd, env: productionEnv(), shell: true })
    log(`spawned pid ${child.pid}`)
    const timer = setTimeout(() => {
      log(`300 s passed, killing pid ${child.pid}`)
      child.kill('SIGTERM')
    }, 300_000)
    const stream = (name: string) => (chunk: Buffer) => {
      for (const line of chunk.toString().split('\n')) if (line.trim()) log(`[${name}] ${line}`)
    }
    child.stdout.on('data', stream('typecheck stdout'))
    child.stderr.on('data', stream('typecheck stderr'))
    child.on('error', (error) => log(`spawn error: ${error.message}`))
    child.on('exit', (code, signal) => log(`exit: code ${code} signal ${signal}`))
    child.on('close', (code, signal) => {
      clearTimeout(timer)
      log(`close: code ${code} signal ${signal}`)
      resolve()
    })
  })
}

// the dev server's Nitro build events (fixture nuxt.config, I18N_DEV_EVENTS_LOG in test/recipes.ts)
const devEventsFile = `${translationWatcherTmpRoots.watcher}-dev-events.log`
const devEvents = () => (existsSync(devEventsFile) ? readFileSync(devEventsFile, 'utf-8') : '(no dev events file)')
let devEventsShown = 0
/** Log the dev events written since the last call. */
const logDevEvents = () => {
  const text = devEvents()
  const fresh = text.slice(devEventsShown)
  devEventsShown = text.length
  for (const line of fresh.split('\n')) if (line.trim()) log(`[dev] ${line}`)
}

const PRISTINE: PayloadValue[] = [
  ['index', 'en', 'hello', 'Hello EN'],
  ['index', 'en', 'sharedRoot', 'Shared EN'],
  ['index', 'en', 'fromCommon', 'From Common EN'],
  ['index', 'en', 'fromVendor', 'From Vendor EN'],
  ['about', 'en', 'aboutTitle', 'About EN'],
  ['about', 'de', 'aboutTitle', 'About DE'],
]

// above the 60 s of one HMR poll: a stuck step fails with its own message, not the test's timeout
describe('J10 dev HMR: translation watcher (premerged)', { timeout: 240_000 }, () => {
  // a dictionary fetch an HMR reload cuts off is a cut-off fetch for the guard: let through with evidence, not by pattern
  test.override({ harness: 'translation-watcher-tmp' })

  afterAll(() => {
    files.restoreAll()
    writeFileSync(probeFile, probeSource)
  })

  test('edit locale files while browsing', async ({ page, goto, baseURL }) => {
    // step 0: restore the pristine files (order-independent) → payload serves them
    await resetHmr(files, baseURL!, PRISTINE)

    // step 1: open /en/about → About EN; mark the window to detect a reload
    await gotoSettled(page, goto, baseURL!, '/en/about', '#about-title', 'About EN')
    await page.evaluate(() => {
      ;(window as { __noReload?: boolean }).__noReload = true
    })

    // step 2: patch pages/about/en.json → text updates in place, no reload, payload serves it
    // was: translation-watcher › applies a page locale edit in place; › updates page translations after a page locale file change
    // macOS FSEvents can deliver a file event seconds late or drop it, so Vite never calls hotUpdate: write again until
    // the page has it. A broken HMR path still fails: no write updates the page, and a reload clears __noReload.
    await expect(async () => {
      files.patchFile('pages/about/en.json', (current) => ({ ...current, aboutTitle: 'About EN live' }))
      await expect(page.locator('#about-title')).toHaveText('About EN live', { timeout: 2_000 })
    }).toPass({ timeout: 30_000 })
    expect(await page.evaluate(() => (window as { __noReload?: boolean }).__noReload)).toBe(true)
    await waitForTranslationPayloadValue(baseURL!, 'about', 'en', 'aboutTitle', 'About EN live')
    await gotoSettled(page, goto, baseURL!, '/en/about', '#about-title', 'About EN live')

    // step 3: patch root en.json sharedRoot → payload index + about → /en and /en/about show it
    // was: translation-watcher › updates root translations on index and about after a root locale file change
    files.patchFile('en.json', (current) => ({ ...current, sharedRoot: 'Shared EN HMR' }))
    await waitForTranslationPayloadValue(baseURL!, 'index', 'en', 'sharedRoot', 'Shared EN HMR')
    await waitForTranslationPayloadValue(baseURL!, 'about', 'en', 'sharedRoot', 'Shared EN HMR')
    await gotoSettled(page, goto, baseURL!, '/en', '#shared-root', 'Shared EN HMR')
    await gotoSettled(page, goto, baseURL!, '/en/about', '#shared-root', 'Shared EN HMR')

    // step 4: patch root hello → SSR HTML of /en has it
    // was: translation-watcher › applies root translation changes to SSR HTML
    files.patchFile('en.json', (current) => ({ ...current, hello: 'Hello EN SSR HMR' }))
    await waitForTranslationPayloadValue(baseURL!, 'index', 'en', 'hello', 'Hello EN SSR HMR')
    await waitForTranslationHtmlValue(`${baseURL}en`, '#hello', 'Hello EN SSR HMR')

    // step 5: patch about en again → a client navigation /en → #go-about picks it up
    // was: translation-watcher › applies page translation changes during client navigation
    files.patchFile('pages/about/en.json', (current) => ({ ...current, aboutTitle: 'About EN Client HMR' }))
    await waitForTranslationPayloadValue(baseURL!, 'about', 'en', 'aboutTitle', 'About EN Client HMR')
    // the HMR push can land before the click (lost click) or after it (remount): retry the whole hop
    await expect(async () => {
      await goto('/en', { waitUntil: 'hydration' })
      await expect(page.locator('#index-title')).toHaveText('Home EN', { timeout: 5_000 })
      await page.click('#go-about')
      await page.waitForURL('**/en/about', { timeout: 5_000 })
      await expect(page.locator('#about-title')).toHaveText('About EN Client HMR', { timeout: 5_000 })
    }).toPass({ timeout: 90_000 })

    // step 6: /de/about → About DE; patch de → payload → reload shows it
    // was: translation-watcher › updates German page translations after a locale file change
    await gotoSettled(page, goto, baseURL!, '/de/about', '#about-title', 'About DE')
    files.patchFile('pages/about/de.json', (current) => ({ ...current, aboutTitle: 'About DE HMR' }))
    await waitForTranslationPayloadValue(baseURL!, 'about', 'de', 'aboutTitle', 'About DE HMR')
    await gotoSettled(page, goto, baseURL!, '/de/about', '#about-title', 'About DE HMR')
  })

  test('additionalTranslationDirs merge and hot-reload', async ({ page, goto, baseURL }) => {
    // step 0: restore the pristine files (order-independent) → payload serves them
    await resetHmr(files, baseURL!, PRISTINE)

    // step 1: open /en → from common, deep merge x/y/z = 1/99/3
    // was: translation-watcher › merges additionalTranslationDirs roots and hot-reloads them
    await gotoSettled(page, goto, baseURL!, '/en', '#from-common', 'From Common EN')
    await expect(page.locator('#deep-x')).toHaveText('1')
    await expect(page.locator('#deep-y')).toHaveText('99')
    await expect(page.locator('#deep-z')).toHaveText('3')

    // step 2: patch common/en.json → payload index + about → /en shows it, primary key kept
    files.patchFixtureFile('common/en.json', (current) => ({ ...current, fromCommon: 'From Common EN HMR' }))
    await waitForTranslationPayloadValue(baseURL!, 'index', 'en', 'fromCommon', 'From Common EN HMR')
    await waitForTranslationPayloadValue(baseURL!, 'about', 'en', 'fromCommon', 'From Common EN HMR')
    await gotoSettled(page, goto, baseURL!, '/en', '#from-common', 'From Common EN HMR')
    await expect(page.locator('#shared-root')).toHaveText('Shared EN')

    // step 3: patch root deep.a + sharedRoot → payload deep-merged, additional key kept → /en shows it
    // was: translation-watcher › primary root HMR keeps additional keys and deep-merges nested objects
    files.patchFile('en.json', (current) => {
      const deep = current.deep as { a: Record<string, unknown> }
      return { ...current, sharedRoot: 'Shared EN Nested HMR', deep: { a: { ...deep.a, y: 77, z: 8 } } }
    })
    await waitForTranslationPayloadValue(baseURL!, 'index', 'en', 'sharedRoot', 'Shared EN Nested HMR')
    const response = await fetch(new URL('_locales/index/en/data.json', baseURL!.endsWith('/') ? baseURL! : `${baseURL}/`))
    expect(response.ok).toBe(true)
    const payload = (await response.json()) as { fromCommon: string; deep: { a: unknown } }
    expect(payload.fromCommon).toBe('From Common EN HMR')
    expect(payload.deep.a).toEqual({ x: 1, y: 77, z: 8 })
    await gotoSettled(page, goto, baseURL!, '/en', '#shared-root', 'Shared EN Nested HMR')
    await expect(page.locator('#from-common')).toHaveText('From Common EN HMR')
    await expect(page.locator('#deep-x')).toHaveText('1')
    await expect(page.locator('#deep-y')).toHaveText('77')
    await expect(page.locator('#deep-z')).toHaveText('8')

    // step 4: the absolute folder a module listed after i18n added: merged, and hot-reloaded like `common`
    await expect(page.locator('#from-vendor')).toHaveText('From Vendor EN')
    files.patchFixtureFile('vendor/locales/en.json', (current) => ({ ...current, fromVendor: 'From Vendor EN HMR' }))
    await waitForTranslationPayloadValue(baseURL!, 'index', 'en', 'fromVendor', 'From Vendor EN HMR')
    await gotoSettled(page, goto, baseURL!, '/en', '#from-vendor', 'From Vendor EN HMR')
  })

  test('nuxi typecheck / prepare in the same folder keeps the dev server working', async ({ page, goto, baseURL }) => {
    log('test start: resetHmr')
    logDevEvents()
    await resetHmr(files, baseURL!, PRISTINE)
    log('resetHmr done')
    const probe = new URL('api/prepare-probe', baseURL!.endsWith('/') ? baseURL! : `${baseURL}/`)
    let answer = ''
    // a rebuild is done when the route answers `body`, or when the server fails (503 is Nitro still reloading)
    const waitForRebuild = (body: string) =>
      pollUntil(
        async () => {
          log(`poll ${probe.href} (want "${body}")`)
          // bounded: a request the dev server holds must not outlive the poll deadline
          const response = await fetch(probe, { redirect: 'manual', signal: AbortSignal.timeout(10_000) }).catch((error: Error) => {
            log(`poll fetch error: ${error.message}`)
            return null
          })
          answer = `${response?.status ?? 0} ${await response?.text().catch(() => '')}`.slice(0, 300)
          log(`poll answer: ${answer.slice(0, 120)}`)
          logDevEvents()
          return answer === `200 ${body}` || (!!response && response.status >= 500 && response.status !== 503)
        },
        {
          timeoutMs: 60_000,
          message: () => `no Nitro rebuild: /api/prepare-probe answers ${answer}\n--- dev server Nitro events ---\n${devEvents().slice(-4000)}`,
        },
      )
    log('waitForRebuild("probe")')
    await waitForRebuild('probe')
    log('waitForRebuild("probe") done')

    // step 1: `nuxi typecheck` writes the templates in place under the running server; so does `nuxi prepare`
    // when a dev server holds the build lock (this harness runs dev with NUXT_IGNORE_LOCK, so prepare would
    // clear .nuxt and the dev server would reload from scratch). Its type check result is not the point here.
    const configFile = join(translationWatcherTmpRoots.watcher, '.nuxt/i18n.config.mjs')
    const written = statSync(configFile).mtimeMs
    log(`mtime before typecheck: ${written}`)
    await runLogged('npx nuxi typecheck', translationWatcherTmpRoots.watcher)
    log(`mtime after typecheck: ${statSync(configFile).mtimeMs} (before ${written})`)
    logDevEvents()
    expect(statSync(configFile).mtimeMs).toBeGreaterThan(written)

    // step 2: an edit of a server route makes Nitro rebuild and re-import .nuxt/i18n.config.mjs. Every
    // route answered 500 when that file had lost the build paths: the watcher plugin threw on `rootDirs`.
    log('edit probe route')
    writeFileSync(probeFile, probeSource.replace("'probe'", "'probe after typecheck'"))
    await waitForRebuild('probe after typecheck')
    log('waitForRebuild("probe after typecheck") done')
    expect(answer).toBe('200 probe after typecheck')
    await waitForTranslationPayloadValue(baseURL!, 'index', 'en', 'hello', 'Hello EN')
    log('payload hello = Hello EN')

    // step 3: the watcher still runs: an edit reaches the payload and the page
    log('HMR edit en.json')
    files.patchFile('en.json', (current) => ({ ...current, hello: 'Hello EN after typecheck' }))
    await waitForTranslationPayloadValue(baseURL!, 'index', 'en', 'hello', 'Hello EN after typecheck')
    log('HMR edit reached the payload; gotoSettled /en')
    await gotoSettled(page, goto, baseURL!, '/en', '#hello', 'Hello EN after typecheck')
    log('test done')
  })
})
