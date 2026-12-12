// Draws the app icons (frontend/public/icons/*.png and apple-touch-icon.png) from the logo in
// frontend/public/favicon.svg, so the installed app wears the same mark as the browser tab.
// Run it again after changing the logo: `npm run make-icons` (needs Google Chrome installed;
// set CHROME to its path if it is not in the usual place).
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const publicDir = fileURLToPath(new URL('../frontend/public/', import.meta.url))
const chrome =
  process.env.CHROME ??
  [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].find((path) => existsSync(path))
if (!chrome) throw new Error('Google Chrome not found. Set CHROME to its path.')

// The logo is a grape rounded square with the drawing on top. Split the two, so the drawing
// can be placed on a full square for the icons that the phone itself rounds or crops.
const logo = readFileSync(join(publicDir, 'favicon.svg'), 'utf8')
const background = /<rect width="40" height="40"[^>]*\/>/
const grape = logo.match(/fill="(#[0-9a-f]{6})"/i)[1]
const drawing = logo
  .replace(/^[\s\S]*?<svg[^>]*>/, '')
  .replace(/<\/svg>\s*$/, '')
  .replace(background, '')

/** The drawing on a full grape square, shrunk around its middle by `scale`. */
const onSquare = (scale) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">
  <rect width="40" height="40" fill="${grape}"/>
  <g transform="translate(20 20) scale(${scale}) translate(-18.5 -21)">${drawing}</g>
</svg>`

const icons = [
  // The plain logo, rounded corners and all, for the home screen and the app switcher.
  { file: 'icons/icon-192.png', size: 192, svg: logo },
  { file: 'icons/icon-512.png', size: 512, svg: logo },
  // Android crops "maskable" icons to a circle or squircle: everything that matters must sit
  // inside the middle 80%, so the drawing is shrunk and the grape runs to the edges.
  { file: 'icons/icon-maskable-512.png', size: 512, svg: onSquare(0.68) },
  // iOS rounds the corners itself and fills see-through pixels with black.
  { file: 'apple-touch-icon.png', size: 180, svg: onSquare(0.86) },
]

const work = mkdtempSync(join(tmpdir(), 'vocab-icons-'))
try {
  mkdirSync(join(publicDir, 'icons'), { recursive: true })
  for (const { file, size, svg } of icons) {
    const page = join(work, 'icon.html')
    writeFileSync(
      page,
      `<!doctype html><style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`,
    )
    execFileSync(
      chrome,
      [
        '--headless',
        '--disable-gpu',
        '--hide-scrollbars',
        '--force-device-scale-factor=1',
        '--default-background-color=00000000',
        `--user-data-dir=${join(work, 'profile')}`,
        `--window-size=${size},${size}`,
        `--screenshot=${join(publicDir, file)}`,
        `file://${page}`,
      ],
      { stdio: 'ignore' },
    )
    console.log(`wrote frontend/public/${file}`)
  }
} finally {
  rmSync(work, { recursive: true, force: true })
}
