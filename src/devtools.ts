import * as fs from 'node:fs'
import sirv from 'sirv'
import path, { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { ModuleOptions } from '@i18n-micro/types'
import { addCustomTab, extendServerRpc, onDevToolsInitialized, startSubprocess } from '@nuxt/devtools-kit'
import { addDevServerHandler, useNuxt } from '@nuxt/kit'
import { forwardSlashes } from '@i18n-micro/utils/app-path'
import { additionalTranslationRoots, isInsideDir, parseJsonFile, resolveTranslationFile } from '@i18n-micro/utils/load-dir'
import { defineEventHandler, fromNodeMiddleware, proxyRequest } from 'h3'
import { joinURL } from 'ufo'

/** Port the client's own dev server listens on while this module is being developed. */
export const DEVTOOLS_UI_PORT = 3030
export const DEVTOOLS_UI_ROUTE = '/__nuxt-i18n-micro'
export const DEVTOOLS_RPC_NAMESPACE = 'nuxt-i18n-micro'

const thisDir = dirname(fileURLToPath(import.meta.url))
/** Repo / package root whether this file lives in `src/` or `dist/`. */
const packageRoot = resolve(thisDir, '..')

/**
 * Directory that contains this file after resolve:
 * - published / `nuxt-module-build`: `dist/`
 * - playground (`modules: ['../src/module']`): `src/`
 */
export const distDir = thisDir

/**
 * Prebuilt DevTools UI (`index.html` + `_nuxt/`).
 *
 * Must work for both layouts above — `src/client` does not exist when the playground
 * loads the module from source, so we also check `../dist/client`.
 */
export const clientDir = resolveClientDir()

function resolveClientDir(): string {
  const candidates = [
    resolve(thisDir, 'client'), // dist/client next to dist/module.mjs
    resolve(thisDir, '../dist/client'), // src/devtools.ts → repo dist/client
    resolve(thisDir, '../client/dist'), // client/dist symlink used in-repo
  ]
  return candidates.find((dir) => fs.existsSync(path.join(dir, 'index.html'))) ?? candidates[0]!
}

function resolveClientPackageDir(): string {
  return resolve(packageRoot, 'client')
}

/** Force the client `nuxi dev` proxy even when a prebuilt UI exists (HMR for client work). */
function useLiveClientDevServer(): boolean {
  return process.env.I18N_DEVTOOLS_CLIENT_DEV === '1' || process.env.I18N_DEVTOOLS_CLIENT_DEV === 'true'
}

/**
 * An own `__proto__` key anywhere in the tree. The RPC's structured clone makes it the editor object's prototype, so
 * the content a save sends back no longer holds it (the CLI refuses such a file for the same reason).
 */
function hasProtoKey(root: unknown): boolean {
  // an explicit stack: a deep (valid) tree would overflow a recursive walk and refuse the save
  const stack = [root]
  while (stack.length > 0) {
    const value = stack.pop()
    if (typeof value !== 'object' || value === null) continue
    if (Object.hasOwn(value, '__proto__')) return true
    // no spread: an object with ~100k keys would exceed the argument limit
    for (const child of Object.values(value)) stack.push(child)
  }
  return false
}

/** A file being edited may not parse: then it holds no key to lose. */
function readJson(file: string): unknown {
  try {
    return parseJsonFile(fs.readFileSync(file, 'utf-8'))
  } catch {
    return null
  }
}

export interface ServerFunctions {
  getConfigs: () => Promise<ModuleOptions>
  getLocalesAndTranslations: () => Promise<Record<string, string>>
  saveTranslationContent: (file: string, content: Record<string, unknown>) => Promise<void>
}

export interface ClientFunctions {
  showNotification: (message: string) => void
  localesUpdated: (locales: Record<string, string>) => void
}

/**
 * Wire the DevTools tab to the client UI.
 *
 * Two situations, and they are distinguished by whether the prebuilt client shipped
 * with the package:
 *
 * - **Installed / playground with prebuild** — `dist/client` exists, serve it as static
 *   files via sirv. Playground loads `src/module`, so resolution must find `../dist/client`
 *   (not the non-existent `src/client`).
 * - **Live client UI work** — set `I18N_DEVTOOLS_CLIENT_DEV=1` to spawn `client/` `nuxi
 *   dev` and proxy to it for HMR.
 *
 * Only called when DevTools are enabled — nothing here should run for an app that
 * has them switched off, least of all the client's dev server.
 *
 * Both go through `addDevServerHandler`, i.e. Nitro. A Vite middleware or Vite proxy
 * never sees these requests: in dev Nitro owns page URLs and only hands `/_nuxt/*` to
 * Vite, so the app's own catch-all route answered instead. The previous version proxied
 * in both branches *and* did it through Vite, so the tab was broken for everyone —
 * installed users pointed at a dev server that was never running.
 */
export function setupDevToolsUI(options: ModuleOptions, rootDirs: string[]) {
  const nuxt = useNuxt()
  const hasPrebuiltClient = fs.existsSync(path.join(clientDir, 'index.html'))
  const liveClient = useLiveClientDevServer()

  if (hasPrebuiltClient && !liveClient) {
    addDevServerHandler({
      route: DEVTOOLS_UI_ROUTE,
      handler: fromNodeMiddleware(sirv(clientDir, { dev: true, single: true })),
    })
  } else {
    // Live client UI: run its dev server and forward, which keeps HMR while the UI is edited.
    startSubprocess(
      {
        command: 'npx',
        args: ['nuxi', 'dev', '--port', String(DEVTOOLS_UI_PORT)],
        cwd: resolveClientPackageDir(),
      },
      { id: 'nuxt-i18n-micro:client', name: 'i18n Micro DevTools UI' },
    )

    addDevServerHandler({
      route: DEVTOOLS_UI_ROUTE,
      // `addDevServerHandler` strips the mount prefix, so `event.path` arrives as `/`
      // or `/_nuxt/...` and the route has to be put back on for the client dev server,
      // which serves itself under that same base.
      handler: defineEventHandler((event) =>
        proxyRequest(event, `http://localhost:${DEVTOOLS_UI_PORT}${joinURL(DEVTOOLS_UI_ROUTE, event.path || '/')}`),
      ),
    })
  }

  addCustomTab({
    name: 'nuxt-i18n-micro',
    title: 'i18n Micro',
    icon: 'carbon:language',
    view: {
      type: 'iframe',
      src: joinURL(nuxt.options.app?.baseURL || '/', DEVTOOLS_UI_ROUTE),
    },
  })

  onDevToolsInitialized(() => {
    const functions: ServerFunctions = {
      // Writes only an existing `.json` inside a translation directory: `file` comes from the
      // client, so `../` and absolute paths must not reach the filesystem. The project layer (listed
      // last, shown in the tab) wins over extended layers.
      async saveTranslationContent(file, content) {
        // `additional:<configured dir, maybe nested>/<file>`, or a path inside translationDir
        const extraDir = file.startsWith('additional:')
          ? (options.additionalTranslationDirs ?? []).find((dir) => file.startsWith(`additional:${dir}/`))
          : undefined
        if (file.startsWith('additional:') && !extraDir) throw new Error(`Not a configured additional translation directory: ${file}`)
        const relativeFile = extraDir ? file.slice(`additional:${extraDir}/`.length) : file
        // an additional dir in every layer, or a module's absolute one; the translationDir in every layer
        const dirs = extraDir
          ? additionalTranslationRoots(rootDirs, [extraDir])
          : rootDirs.map((rootDir) => path.join(rootDir, options.translationDir || 'locales'))
        const target = dirs
          .reverse()
          .map((dir) => resolveTranslationFile(dir, relativeFile))
          .find((candidate) => candidate !== null)
        if (!target) throw new Error(`File not found in the translation directories: ${file}`)
        if (hasProtoKey(readJson(target))) throw new Error(`A key called __proto__ in ${file} would be lost on a save: edit this file by hand.`)
        fs.writeFileSync(target, JSON.stringify(content, null, 2), 'utf-8')
      },
      async getConfigs() {
        return Promise.resolve(options)
      },
      async getLocalesAndTranslations() {
        const filesList: Record<string, string> = {}

        const readFile = (key: string, filePath: string) => {
          try {
            filesList[key] = JSON.parse(fs.readFileSync(filePath, 'utf-8'))
          } catch (e) {
            console.error(`Error parsing locale file ${filePath}:`, e)
          }
        }

        const processDirectory = (dir: string, baseDir: string) => {
          if (!fs.existsSync(dir)) return

          fs.readdirSync(dir).forEach((file) => {
            const filePath = path.join(dir, file)
            const stat = fs.lstatSync(filePath)

            if (stat.isDirectory()) {
              processDirectory(filePath, baseDir)
            } else if (file.endsWith('.json')) {
              readFile(forwardSlashes(path.relative(baseDir, filePath)), filePath)
            }
          })
        }

        for (const rootDir of rootDirs) {
          const localesDir = path.join(rootDir, options.translationDir || 'locales')
          const pagesDir = path.join(localesDir, 'pages')

          // Both relative to localesDir. The second is not a repeat: `lstat` does not enter a symlink, so a linked `pages` is read only here.
          processDirectory(localesDir, localesDir)
          processDirectory(pagesDir, localesDir)
        }

        // Surface additional root `{locale}.json` under `additional:<dir>/…` (pages/ ignored); an absolute dir once.
        for (const extra of options.additionalTranslationDirs ?? []) {
          for (const extraDir of additionalTranslationRoots(rootDirs, [extra]).filter((dir) => fs.existsSync(dir))) {
            for (const name of fs.readdirSync(extraDir)) {
              const filePath = path.join(extraDir, name)
              if (name.endsWith('.json') && fs.statSync(filePath).isFile()) readFile(`additional:${extra}/${name}`, filePath)
            }
          }
        }

        return filesList
      },
    }
    // `extendServerRpc` hands back `{ broadcast }` only, whatever its types say
    const rpc = extendServerRpc<ClientFunctions, ServerFunctions>(DEVTOOLS_RPC_NAMESPACE, functions)

    // The open tab follows edits made on disk, and its own saves
    const roots = [
      ...rootDirs.map((root) => resolve(root, options.translationDir || 'locales')),
      ...additionalTranslationRoots(rootDirs, options.additionalTranslationDirs),
    ]
    let timer: ReturnType<typeof setTimeout> | undefined
    nuxt.hook('builder:watch', (_event, watched) => {
      // Nuxt reports a path relative to `srcDir`, the folders are relative to the root
      const file = resolve(nuxt.options.srcDir, watched)
      if (!file.endsWith('.json') || !roots.some((root) => isInsideDir(file, root))) return
      clearTimeout(timer)
      timer = setTimeout(() => {
        functions
          .getLocalesAndTranslations()
          .then((locales) => rpc.broadcast.localesUpdated.asEvent(locales))
          .catch((error) => console.error('[i18n-devtools] Failed to push locales:', error))
      }, 100)
    })
  })
}
