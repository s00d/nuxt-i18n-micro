# Deployment

The module works with any Nitro preset without extra config: it picks where translation files live from the preset you build for. Defaults are right for most apps; read the section for your platform. This page explains:

- what ends up in `.output/` and which headers the payloads get;
- what to change for static hosting, large catalogs, a sub-path, a proxy or a CDN.

<note>

Deployed and checked on real hosts: Cloudflare Workers and Pages, Vercel and Vercel Edge, Netlify and Netlify Edge, Cloud Run and Deno Deploy, each with what [Platforms](#platforms) lists. The other presets were built and run locally.

</note>

## How translations are delivered

At build time the module turns `locales/` (all layers merged) into **payloads**: one JSON file per page and locale. Two consumers read them:

- **SSR** loads the payload of the rendered page in-process — no HTTP request, and the dictionary is not embedded in the HTML.
- **The browser** fetches `/_locales/<page>/<locale>/data.json?v=<dateBuild>` on hydration and on navigation.

`_locales` is [`apiBaseUrl`](/api/module-options#apibaseurl). The built-in server route answers that URL; the static copy in `public/` answers it without a server.

## Node server

```bash
npx nuxi build
node .output/server/index.mjs
```

With `node-server` (the default preset), `node-cluster`, `bun`, `deno-server` or any other preset that serves `public/` from disk, with `public/` next to the `server/` folder:

- payloads are copied to `.output/public/_locales/<page>/<locale>/data.json`;
- SSR reads them from that folder with `fs` (nothing is bundled into the server);
- the browser gets them as static files, or from the server route.

Deploy the whole `.output/` directory. The module needs Node 20 or newer, and Nuxt has its own minimum: Nuxt 4.5 declares `^22.19.0 || ^24.11.0 || >=26.0.0`.

A process under steady load can hold much more memory than its live heap. See [Memory on a Node server](/guide/performance#memory-on-a-node-server) before you set a container limit.

With another layout, the module embeds the payloads as described in the next section. That covers:

- a custom `nitro.output.publicDir`, which the build reads once;
- `serveStatic: true` on a preset that keeps static files elsewhere.

<warning>

If a build reads `public/` and the folder does not reach the server, as with `aws-lambda` and `serveStatic: true`, the server logs one error and pages show raw keys. Set `nitro.serveStatic: false` to embed the payloads.

</warning>

## Serverless and Edge

These presets cannot read `public/` at runtime:

- function presets that ship `public/` to a CDN or do not serve it: `vercel`, `netlify`, `aws-lambda`, `aws-amplify`, `azure-swa`, `firebase`, `stormkit`, `zeabur`, `node-listener`;
- Edge presets without a file system: `cloudflare-module`, `cloudflare-pages`, `vercel-edge`, `netlify-edge`, `deno_deploy`;
- `serveStatic: 'inline'`, such as `winterjs`.

There the module embeds the payloads into the server bundle as Nitro server assets (`assets:i18n`) and still writes the public copy for the browser. With `disablePageLocales` the server reads `index` as the root, so the bundle leaves out the premerged `__root` copy, which only the browser's fallback asks for.

Embedding the full page × locale matrix makes the bundle large. Past the limit of an Edge platform the build warns and names it, see [Bundle limits](#bundle-limits-on-edge). For big catalogs switch to `source` mode, which embeds the compact source files and merges root, page and fallback translations at runtime:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['nuxt-i18n-micro'],
  i18n: {
    translationPayloads: {
      mode: 'source',
    },
  },
})
```

In `source` mode the browser always fetches payloads from the server route, which merges them on request (any public copy holds the compact source tree that only the server reads). That needs a running server, so do not use `source` for a pure static site.

### Bundle limits on Edge

<table>
<thead>
  <tr>
    <th>
      Platform
    </th>
    
    <th>
      Limit
    </th>
  </tr>
</thead>

<tbody>
  <tr>
    <td>
      Cloudflare Workers
    </td>
    
    <td>
      64 MiB uncompressed, on Free and Paid. No compressed limit. 1 s startup, 128 MB memory
    </td>
  </tr>
  
  <tr>
    <td>
      Vercel Edge
    </td>
    
    <td>
      1 MB gzip on Hobby, 2 MB on Pro, 4 MB on Enterprise
    </td>
  </tr>
  
  <tr>
    <td>
      Netlify Edge
    </td>
    
    <td>
      20 MB compressed
    </td>
  </tr>
</tbody>
</table>

The build sums the dictionaries it embeds and warns only past the lowest limit of the platform. It counts dictionaries alone, so the app comes on top. For example, 120 pages × 4 locales with a 60 KB root file embed:

<table>
<thead>
  <tr>
    <th>
      Mode
    </th>
    
    <th>
      Embedded
    </th>
    
    <th>
      Fits
    </th>
  </tr>
</thead>

<tbody>
  <tr>
    <td>
      <code>
        premerged
      </code>
    </td>
    
    <td>
      34.9 MiB
    </td>
    
    <td>
      Cloudflare; not Vercel Edge or Netlify Edge
    </td>
  </tr>
  
  <tr>
    <td>
      <code>
        source
      </code>
    </td>
    
    <td>
      5.7 MiB
    </td>
    
    <td>
      Still 3 MB gzip on Vercel Edge
    </td>
  </tr>
</tbody>
</table>

A catalog that size on Vercel Edge needs a [payload host](#app-baseurl-and-payload-hosts).

`source` pays a merge per page and locale in each isolate, about 1 ms in that example and 7 ms of CPU in a cold one. It grows with the size of the fallback chain: about 43 ms for 4 MB of chain files. Netlify Edge allows 50 ms of CPU per request and Cloudflare's Free plan 10 ms.

### Dates on Edge runtimes

`$td` uses the runtime's `Intl`, and its ICU data can differ from the browser's. On Netlify Edge a formatted date can contain U+202F (narrow no-break space) where Chrome has a normal space, so Vue logs one hydration mismatch and the text corrects itself on hydration. Plain Nuxt with plain `Intl` does the same there; Deno Deploy does not.

<tip>

`<i18n-t>` with `date` or `relativeDate` already allows the mismatch. For `$td` in a template, put `data-allow-mismatch="text"` on the element.

</tip>

## Static site (nuxi generate)

```bash
npx nuxi generate
```

`nuxi build --preset <static preset>` does the same.

- The default `premerged` mode writes every payload into `.output/public/_locales/`, so any static host can serve them.
- Pages are prerendered for each locale: under `prefix` the module seeds every localized root (`/en`, `/de`), and `/` is kept as a redirect stub.
- Leave [`prerenderRoutes`](/api/module-options#translationpayloads) off: the public copy already contains the payload files.
- With `source` mode or `publicAssets: false` there is nothing for the browser to read, and the build warns.

<note>

There is no server to read a cookie or `Accept-Language`, so a saved locale does not redirect `/` on the first load. Under `no_prefix` the HTML holds the default locale, and a saved cookie is not applied on load: `$switchLocale` still works in the open page.

</note>

For Cloudflare Pages see [Cloudflare Pages](#cloudflare-pages).

For a build with [locale domains](/guide/layers#multiple-domains), run generate once per domain, with `NUXT_I18N_DOMAIN` as the host of the run. Each tree then holds that domain's pages and payloads. Nitro has no variable for the output folder, so read your own from the config:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  nitro: { output: { publicDir: process.env.PUBLIC_DIR } },
})
```

```bash
NUXT_I18N_DOMAIN=example.de PUBLIC_DIR=sites/example.de npx nuxi generate
NUXT_I18N_DOMAIN=example.com PUBLIC_DIR=sites/example.com npx nuxi generate
```

- Keep the folders outside `.output`: each run empties it.
- Absolute links to the other domains are not crawled.
- Without the variable, a build with a `baseUrl` locale warns and generates the build config, where those locales are links and get no pages.
- On a Node server the same variable pins the process to one domain, whatever `Host` says.

A static host applies its own headers to these files; set caching in the host's config. The module's `/_locales/*` rule does reach Cloudflare Pages through `_headers` and Vercel through `config.json`, as `public, max-age=60`. To ship `.gz` / `.br` siblings, turn on `nitro.compressPublicAssets`: the module compresses the payload copy with the same settings.

## Cache headers and dateBuild

<table>
<thead>
  <tr>
    <th>
      Request
    </th>
    
    <th>
      <code>
        Cache-Control
      </code>
    </th>
  </tr>
</thead>

<tbody>
  <tr>
    <td>
      Node server or route, <code>
        ?v=
      </code>
      
       equal to the current <code>
        dateBuild
      </code>
      
      , a non-empty dictionary
    </td>
    
    <td>
      <code>
        private, max-age=<httpCacheDuration>, immutable
      </code>
    </td>
  </tr>
  
  <tr>
    <td>
      Node server or route, without <code>
        ?v=
      </code>
      
      , with an old one, or an empty dictionary
    </td>
    
    <td>
      <code>
        public, max-age=0, must-revalidate
      </code>
    </td>
  </tr>
  
  <tr>
    <td>
      A host's copy of <code>
        public/
      </code>
      
      , any <code>
        ?v=
      </code>
    </td>
    
    <td>
      <code>
        public, max-age=60
      </code>
      
       (<a href="/api/module-options#httpcachecontrol">
        <code>
          httpCacheControl
        </code>
      </a>
      
      )
    </td>
  </tr>
  
  <tr>
    <td>
      <code>
        source
      </code>
      
       mode, <code>
        cacheTtl
      </code>
      
      , or <code>
        apiBaseServerHost
      </code>
      
      : a dictionary can change with no build
    </td>
    
    <td>
      the <code>
        httpCacheControl
      </code>
      
       header, always
    </td>
  </tr>
  
  <tr>
    <td>
      Server route, the dictionary could not be read
    </td>
    
    <td>
      <code>
        503
      </code>
      
      , <code>
        no-store
      </code>
    </td>
  </tr>
  
  <tr>
    <td>
      dev server
    </td>
    
    <td>
      none
    </td>
  </tr>
</tbody>
</table>

Why the table looks like this:

- The URL with the current `v` is pinned like a hashed asset, and only what sees the query can say so: the server route, and a Node server, which sets the header on its static files.
- It is `private`, so a CDN that ignores the query cannot answer the next `v` from this response.
- A host's static files take a path-wide header from a `/_locales/**` route rule, which cannot see the query, so it stays short; a repeat load still blocks on nothing.
- An old `v` stays servable, as cached HTML names it.

`httpCacheControl: false` keeps every static file on `max-age=0, must-revalidate`. [`httpCacheDuration`](/api/module-options#httpcacheduration) defaults to one year; `0` sends no header. `$clearCache()` revalidates whatever it loads next.

Safari requests a preloaded payload again when it may not reuse the response: with `no-cache` and an `ETag` the second request is a `304`, with neither a cache header nor a validator it is a second full download. A `max-age` above `0` gives one request. Only `httpCacheDuration: 0` on a host that adds no validator pays this.

[`dateBuild`](/api/module-options#datebuild) is the `?v=` value. By default it is a hash of your translation files, so it changes only when translations change, and browsers keep their cached payloads across deploys that did not touch them. It also moves with the fallback chain.

- Set it yourself to pin a value.
- Set `0` or `''` to drop `?v=` entirely; payloads are then never `immutable`.

<tip>

After replacing a dictionary in place on a Node server, restart with `NUXT_I18N_DATE_BUILD=<new value>`: nothing else moves `v` without a rebuild.

</tip>

### Root and delta files

`premerged` writes one root per locale, `__root/<locale>/data.json`, and in each page's file only what differs from it.

- The page file marks the root it was made against with a `__i18n_root` key.
- The browser fetches both, the page shows nothing until both are in, and SSR merges them once per chunk.
- A file with no mark is a whole dictionary and stands alone: dev, `source` mode, the server route, and a host still holding older files all answer one, with no setting.

So anyone reading `_locales/*/data.json` directly reads a delta. Set `translationPayloads.rootDelta: false` to keep whole files.

A tab open across a deploy that asks for a new delta sees that it was made against another root, and fetches that root before showing it.

### When a dictionary cannot be read

A failed fetch from a host (anything but a 404), an unreadable or corrupt file, or a 200 that is not a JSON object reaches no cache, and the next request reads again:

- a page render logs a warning, shows raw keys for that dictionary and answers `503` with `Cache-Control: no-store`, the same in every CDN header (`CDN-Cache-Control`, `Cloudflare-CDN-Cache-Control`, `Netlify-CDN-Cache-Control`, `Vercel-CDN-Cache-Control`, `Surrogate-Control`, over any from a route rule) and `Retry-After: 60`;
- `/_locales/...` answers `503` with `no-store`;
- `useTranslationServerMiddleware` gives a `t` that answers the key or the default value.

What happens during the outage:

- **Visitors:** the body of that 503 is the page itself. On hydration the browser reads the dictionary again, and the text appears once the host is back, with Vue's one console error about a hydration mismatch, as the server's HTML had the keys.
- **Crawlers** are told to come back later.
- **Caches:** an `swr` or `cache` route rule stores nothing with a status of 400 or more, and a CDN gets `no-store`, so no cache keeps the raw keys and the first request after recovery renders the real text.
- **Pages already cached** by a rule stay as they are: the revalidation fails and stores nothing. On Vercel a failed `isr` revalidation keeps the last page the same way.

This covers every chunk a render loads, a failed page chunk with its root at hand included, and a chunk merged later in the render. A page with a healthy dictionary, a redirect and an error page keep their status. A [component island](/guide/server-side-translations) is the exception: it stays a 200, as a 503 would take it out of the page, so a page whose own dictionary loads can be kept with an island's raw keys. Requests during an outage each reach the host, with no timeout of the module's own beyond the 60 seconds for response headers.

A 404 from the host means it has no such file, which is not a failure. A page render shows the root dictionary, as the browser does, and `/_locales/...` answers the same 404. No cache keeps either, so a file that appears is read on the next request, at the cost of one request to the host per render of such a page. With no root file either the dictionary is empty, and a [prerender](/guide/upgrade#server-build-and-deployment) fails.

An empty JSON object (`{}`) is a failed load too, as a proxy or CDN placeholder answers with one. A dictionary with no messages is written by the build, and answered by `/_locales/...`, as `{"__i18n_empty":1}`, which loads as an empty dictionary. A backend of your own behind `apiBaseClientHost` or `apiBaseServerHost` answers a 404 for a file it has not got, and that marker for a locale or page with no messages: a plain `{}` keeps the current language in the browser and fails the server render. A 200 with an empty body is a failed load too, in the browser and on the server, never a missing file. A server and its `apiBaseServerHost` must run the same module version: an older host answers an empty dictionary with a bare `{}`, which is read as a failure.

The server keeps loaded payloads in an in-process LRU cache of up to `cacheMaxSize` entries (1000 by default) that reloads an entry after `cacheTtl` when set; [Performance tuning](/guide/performance) covers both, and [`cacheStorage`](/guide/performance#shared-cache-for-several-instances) adds a cache shared by instances. Do not add a Nitro `cache` route rule on `/_locales/**` on top: it keys by full URL, query included, and stores a third copy.

## App baseURL and payload hosts

**app.baseURL** needs nothing else. With `app.baseURL: '/shop/'` the browser fetches `/shop/_locales/...`; the copy stays in `.output/public/_locales/`, which Nitro serves under the base (a static host must mount the output at `/shop/`). Locale prefixes and [excluded paths](/guide/excluding-static-files) are matched without the base.

**app.cdnURL** moves the payloads too, when they are files in `public/`: the browser fetches and preloads `<cdnURL>/_locales/...`.

- The CDN must hold `_locales/` beside `_nuxt/`, at that path.
- It must allow your site's origin (CORS), as the file arrives by `fetch`.
- A dictionary only the server route answers (`source` mode, no public copy) stays on the app's origin.

A runtime `NUXT_APP_BASE_URL` on `cloudflare-module` needs Node compatibility (`nodejs_compat`). With `nitro.cloudflare.nodeCompat` off, which Nitro also falls to on an old date with no flag, it does not see the variable and serves `/`, plain Nuxt included, while a locale redirect still goes to the base. Set `app.baseURL` at build there.

To serve payloads from another origin, point the client and server at it and turn the local outputs off:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['nuxt-i18n-micro'],
  i18n: {
    apiBaseClientHost: 'https://cdn.example.com',
    apiBaseServerHost: 'https://cdn.example.com',
    translationPayloads: {
      serverHandler: false,
      publicAssets: false,
      serverAssets: false,
    },
  },
})
```

- On Node, `serverAssets` writes the same copy for the server's own reads, and that file answers `/_locales`: it must be off too, also if you keep the server route for the browser, which it would never reach.
- The host must serve the same `<apiBaseUrl>/<page>/<locale>/data.json` layout.
- The build warns when every local output is off and a host is missing.

**With baseUrl on locales** one build has one payload host, shared by every domain:

- **CORS.** The host must allow the origin of each domain, not only one.
- **A CDN that pulls from the app.** On a known host, `/_locales/...` answers only the locales that host serves. So if the CDN forwards one site's `Host` (say `example.com`), it gets a 404 for every locale of `example.de`, and may cache it. To avoid that:

  - upload `.output/public/_locales/` to the CDN; with one `nuxt generate` per domain, upload every output to the same path, since a locale on two domains has the same file;
  - or forward a `Host` that is not one of the locales' `baseUrl`, such as the CDN's own: the route then answers every locale.
- **A host per domain.** One build can't set one. Build once per domain instead, with `NUXT_I18N_DOMAIN` and `NUXT_I18N_APP_BASE_CLIENT_HOST` for each.

The same values can come from `NUXT_I18N_APP_BASE_URL`, `NUXT_I18N_APP_BASE_CLIENT_HOST` and `NUXT_I18N_APP_BASE_SERVER_HOST` at build time. `NUXT_I18N_APP_BASE_SERVER_HOST` also works at runtime and wins over the build value. An empty variable (`NUXT_I18N_APP_BASE_CLIENT_HOST=` in a `.env`) counts as unset, as does an empty option. See [`apiBaseServerHost`](/api/module-options#apibaseserverhost) for the details.

## Platforms

Only what the module or its output needs. Accounts, regions and CLI logins are in the platform's docs.

### Cloudflare Workers

Preset `cloudflare_module`. `wrangler deploy` bundles Nitro's output a second time with esbuild, and after that a raw `defineAsyncComponent(() => import('./X.vue'))` renders empty on the server. Nuxt's default error page is one, so a 404 has an empty body and the browser logs a hydration mismatch. The client then renders the page and the status stays 404, but without JavaScript the page is blank. This is [nuxt#33270](https://github.com/nuxt/nuxt/issues/33270): plain Nuxt without the module does the same. Page routes are not affected.

Turn the second bundle off:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  nitro: {
    preset: 'cloudflare_module',
    cloudflare: {
      deployConfig: true, // `wrangler` below applies only with it
      wrangler: {
        no_bundle: true,
        find_additional_modules: true,
        rules: [{ type: 'ESModule', globs: ['**/*.mjs'] }],
      },
    },
  },
})
```

```bash
npx nuxi build
cd .output/server && npx wrangler deploy -c wrangler.json
```

Set `compatibilityDate` to `2024-09-19` or later: an older one picks the legacy preset, which writes no `wrangler.json` and gives no error. The 404 then renders, and the upload gets smaller: 190 KiB gzip against 246 KiB on the test app. Your own `error.vue` is the other way out, but it covers only the error page.

The module itself does not need `nodejs_compat`. For the limits see [Bundle limits](#bundle-limits-on-edge).

### Cloudflare Pages

Use the `cloudflare-pages-static` preset. `nuxi generate --preset cloudflare-pages` is a server build with no `index.html`.

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  nitro: {
    preset: 'cloudflare-pages-static',
    prerender: { autoSubfolderIndex: false },
  },
})
```

```bash
npx nuxi generate
npx wrangler pages project create my-site --production-branch main --force
npx wrangler pages deploy dist --project-name my-site --branch main
```

- **Output.** The preset writes to `dist/`, not `.output/public`.
- **--force.** Without it a new wrangler (4.156 here) hands `pages project create` over to Workers. With it you get a classic Pages project. It is needed once, for the create.
- **autoSubfolderIndex: false.** Pages answers `/de` with a 308 to `/de/` while canonical and `hreflang` name `/de`, so they point at a redirect. With this option the file is `de.html`, and the redirect is gone.
- **NUXT_E1005 in the console on a 404** is a normal 404. Nuxt reports it that way because `404.html` starts on the client, before the app is mounted. The page works, and plain Nuxt prints the same line.

### Vercel and Vercel Edge

Presets `vercel` and `vercel_edge`, with no change to the app. The tags work without `metaBaseUrl`, from the platform's forwarded headers. Vercel Edge has a small bundle limit: see [Bundle limits](#bundle-limits-on-edge). For a shared cache use the [`upstash` driver](/guide/performance#upstash-on-vercel-and-vercel-edge).

### Netlify

Presets `netlify` and `netlify_edge`.

```bash
npx nuxi build --preset netlify
npx netlify deploy --prod --no-build --dir dist --functions .netlify/functions-internal
```

- **Leave nitro.output unset.** The preset writes `.netlify/` and `dist/` itself.
- **Keep a package.json in the folder you deploy from.** Without one the CLI looks at the parent folder and deploys no function, with no error.
- **Netlify Edge** deploys with `--dir dist` alone. See [Dates on Edge runtimes](#dates-on-edge-runtimes).

### Cloud Run

Use the default `node-server` build. `gcloud run deploy --source` needs a `Dockerfile` in the output folder when docker is not running locally:

```dockerfile
# .output/Dockerfile
FROM node:22-slim
WORKDIR /app
COPY . .
ENV NODE_ENV=production
CMD ["node", "server/index.mjs"]
```

```bash
cd .output && gcloud run deploy my-app --source .
```

The tags work without `metaBaseUrl`, from the platform's forwarded headers.

### Deno Deploy

Preset `deno_deploy`. `deno deploy` replaces `deployctl`. Create a dynamic app with the entrypoint `server/index.ts`, and deploy from the output folder.

### Firebase

<table>
<thead>
  <tr>
    <th>
      Product
    </th>
    
    <th>
      Setup
    </th>
  </tr>
</thead>

<tbody>
  <tr>
    <td>
      App Hosting
    </td>
    
    <td>
      Runs the Node build: use the default preset or <code>
        firebase-app-hosting
      </code>
      
      , and Node 20+
    </td>
  </tr>
  
  <tr>
    <td>
      Cloud Functions
    </td>
    
    <td>
      The <code>
        firebase
      </code>
      
       preset embeds the payloads and needs <code>
        firebase-functions
      </code>
    </td>
  </tr>
  
  <tr>
    <td>
      Hosting (static)
    </td>
    
    <td>
      Serves <code>
        .output/public
      </code>
      
       as files, so <code>
        /_locales/**
      </code>
      
       gets Hosting's headers
    </td>
  </tr>
</tbody>
</table>

On static Hosting, if JSON comes back with the wrong `Content-Type` or caching, add a `headers` entry for `/_locales/**` in `firebase.json`. Nuxt `routeRules` headers do not apply to files Hosting serves itself; the payload route sets its own `Content-Type` and `Cache-Control` on responses that do reach the server.

### AWS Amplify

`aws-amplify` keeps static files beside its compute folder, not next to the server, so the payloads are embedded like on a function platform.

### Several instances of one build

One artifact can run with a different default or disabled locale per instance through environment variables: see [Runtime overrides](/guide/runtime-overrides). A locale disabled only at runtime still has its static files in `public/`; disable it at build time if those must not be reachable.

Instances that load dictionaries from a remote host can share them in Redis, Upstash, Cloudflare KV or D1, Deno KV or another Nitro storage, so the backend gets one request instead of one per instance. It is a cache, not a source of translations: see [Shared cache for several instances](/guide/performance#shared-cache-for-several-instances).

## Behind a proxy or CDN

The app has to learn the public host and the scheme from the request.

<table>
<thead>
  <tr>
    <th>
      The proxy sends
    </th>
    
    <th>
      Plain build
    </th>
    
    <th>
      Build with <code>
        baseUrl
      </code>
      
       on locales
    </th>
  </tr>
</thead>

<tbody>
  <tr>
    <td>
      The real <code>
        Host
      </code>
    </td>
    
    <td>
      Nothing to set
    </td>
    
    <td>
      Nothing to set
    </td>
  </tr>
  
  <tr>
    <td>
      The origin's <code>
        Host
      </code>
      
      , plus <code>
        X-Forwarded-Host
      </code>
    </td>
    
    <td>
      Nothing to set
    </td>
    
    <td>
      <a href="/api/module-options#trustforwardedhost">
        <code>
          trustForwardedHost: true
        </code>
      </a>
    </td>
  </tr>
  
  <tr>
    <td>
      Neither
    </td>
    
    <td>
      <a href="/api/module-options#metabaseurl">
        <code>
          metaBaseUrl
        </code>
      </a>
    </td>
    
    <td>
      No setting helps: every request looks like the origin's host, so change the proxy
    </td>
  </tr>
</tbody>
</table>

- **Routes under swr or cache.** The table does not hold there: see [Caching HTML](#caching-html). Set `metaBaseUrl` or `site.url`.
- **X-Forwarded-Proto.** Send it, or canonical URLs read `http://` behind an HTTPS proxy. `metaBaseUrl` also fixes this.
- **In a domain build** the domain picks the base URL of the tags. `metaTrustForwardedHost` does not choose the domain there, only `trustForwardedHost` does.
- **Redirects are relative and the locale cookie has no Domain,** so both stay on the public host.

<warning>

**Pin metaBaseUrl when the origin stays reachable** — On a plain build without `metaBaseUrl` or `site.url`, canonical, `hreflang` and `og:url` take their host from the request. [`metaTrustForwardedHost`](/api/module-options#metatrustforwardedhost) is on by default, so a direct request with `X-Forwarded-Host: evil.example` gets `https://evil.example` in those tags, and a cache in front spreads that page. A platform host such as `*.workers.dev` is exactly such an origin. `metaBaseUrl` closes this for `Host` too. A known host of a domain build keeps its own `baseUrl`. With `trustForwardedHost: true` a direct client can pick the page of another domain, so turn that on only behind a proxy that overwrites the header.

</warning>

## Caching HTML

Most URLs are safe to cache, because they name their locale. These depend on the visitor:

<table>
<thead>
  <tr>
    <th>
      Setup
    </th>
    
    <th>
      URLs
    </th>
  </tr>
</thead>

<tbody>
  <tr>
    <td>
      Default, <code>
        autoDetectPath: '/'
      </code>
    </td>
    
    <td>
      <code>
        /
      </code>
    </td>
  </tr>
  
  <tr>
    <td>
      <code>
        prefix
      </code>
    </td>
    
    <td>
      <code>
        /
      </code>
      
       and every unprefixed URL, which only redirect
    </td>
  </tr>
  
  <tr>
    <td>
      <code>
        autoDetectPath: '*'
      </code>
    </td>
    
    <td>
      Every URL
    </td>
  </tr>
  
  <tr>
    <td>
      <code>
        no_prefix
      </code>
    </td>
    
    <td>
      Every page
    </td>
  </tr>
</tbody>
</table>

- **Vary.** Those responses carry `Vary` with `Cookie` when [`localeCookie`](/api/module-options#localecookie) is set and `Accept-Language` when `autoDetectLanguage` is on. A cache that honours it keeps the answers apart.
- **A cache that ignores Vary,** such as "cache everything by URL", must skip those URLs. Otherwise one visitor's `302 /de` reaches the next visitor, and a stored default page drops the redirect for everyone. On `/` you can also set `redirects: false`. Nitro's route cache keys on the path and its `varies` list, so keep `/` out of `swr` and `cache` rules as well.
- **Set-Cookie.** With `localeCookie` set, every server-rendered page under a prefix carries `Set-Cookie`, and a correct CDN will not store it. For cached HTML leave `localeCookie` off, or strip the header at the edge.
- **swr and cache rules need metaBaseUrl or site.url.** Nitro renders such a route with only the headers in `cache.varies`, so `Host`, `X-Forwarded-Host` and `X-Forwarded-Proto` are gone and the request URL reads `http://localhost`. Without a fixed origin, canonical, `hreflang` and `og:url` on those routes point at `http://localhost`, on every platform. Plain Nuxt's `useRequestURL()` reads the same there. Taking the host from the visitor instead would put one visitor's `X-Forwarded-Host` into the page every visitor gets. A domain build is not affected: its tags use the `baseUrl` of the locales.<br />

If one build serves several hosts and no single origin fits, let the rule see the headers and keep one copy per value: `'/blog/**': { swr: 60, cache: { varies: ['host', 'x-forwarded-host', 'x-forwarded-proto'] } }`. Every distinct value is a new cache entry, so a client that sends made-up headers fills the cache: put the origin behind a proxy that sets them.
- **swr and cache rules on a domain build.** The module adds `host` to `cache.varies` of every such rule, and `x-forwarded-host` with `trustForwardedHost`, so one domain does not serve another its page. A rule with `cache: false` stays as written. `isr` is the platform's cache: check that it keys on the host. With the host in the key, a client that sends made-up hosts adds cache entries.

For the payload files see [Cache headers and dateBuild](#cache-headers-and-datebuild).

## Related

<card-group>
<card icon="i-lucide-book-open" title="Performance tuning" to="/guide/performance">



</card>

<card icon="i-lucide-book-open" title="Runtime overrides" to="/guide/runtime-overrides">



</card>

<card icon="i-lucide-braces" title="translationPayloads reference" to="/api/module-options#translationpayloads">



</card>

<card icon="i-lucide-book-open" title="Layers and domains" to="/guide/layers">



</card>

<card icon="i-lucide-book-open" title="SEO" to="/guide/seo">



</card>
</card-group>
