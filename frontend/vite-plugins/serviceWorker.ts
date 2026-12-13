import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join, relative, resolve, sep } from 'node:path'
import { build, type Plugin, type ResolvedConfig } from 'vite'

/** Files of the build that the service worker does not save. */
const NOT_SAVED = [/^sw\.js$/, /\.map$/, /(^|\/)\./]

/**
 * Builds the service worker (`entry`, src/sw/sw.ts) into dist/sw.js once the app is built,
 * with the list of every file the build wrote, so the worker can save them all on install.
 * The worker's version is a hash of those files: any change to the app gives a new sw.js,
 * which is how the browser notices there is an update.
 *
 * Only for `vite build`: there is no worker in `vite dev` or in the tests.
 */
export function serviceWorker({ entry }: { entry: string }): Plugin {
  let config: ResolvedConfig

  return {
    name: 'vocab-notebook:service-worker',
    apply: 'build',
    configResolved(resolved) {
      config = resolved
    },
    async closeBundle() {
      if (config.build.ssr) return
      const outDir = resolve(config.root, config.build.outDir)
      const files = (await listFiles(outDir)).filter(
        (file) => !NOT_SAVED.some((pattern) => pattern.test(file)),
      )

      const hash = createHash('sha256')
      for (const file of files) hash.update(file).update(await readFile(join(outDir, file)))

      await build({
        configFile: false,
        root: config.root,
        publicDir: false,
        logLevel: 'warn',
        define: {
          __PRECACHE__: JSON.stringify(files.map((file) => config.base + file)),
          __CACHE_VERSION__: JSON.stringify(hash.digest('hex').slice(0, 12)),
        },
        build: {
          outDir,
          emptyOutDir: false,
          copyPublicDir: false,
          minify: config.build.minify,
          // A plain script, not a module: every browser can run it as a service worker.
          lib: {
            entry: resolve(config.root, entry),
            formats: ['iife'],
            name: 'sw',
            fileName: () => 'sw.js',
          },
        },
      })
    },
  }
}

/** Every file under `dir`, as paths relative to it with forward slashes, sorted. */
async function listFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true })
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .sort()
}
