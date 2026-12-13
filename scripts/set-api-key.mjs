// Saves the AI key into backend/.env without it ever appearing on screen or in shell history.
//
//   npm run set-key
//
// It asks for the key (what you paste stays hidden), then writes it to the line
// ANTHROPIC_API_KEY=... in backend/.env, adding that line if it is missing.
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const KEY_NAME = 'ANTHROPIC_API_KEY'
const repoRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
// A different file can be named as the first argument; the default is the backend's .env.
const envFile = path.resolve(process.argv[2] ?? path.join(repoRoot, 'backend', '.env'))

/** Reads one line from the terminal without showing what is typed or pasted. */
function askHidden(question) {
  return new Promise((resolve) => {
    const { stdin, stdout } = process
    stdout.write(question)
    stdin.setRawMode(true)
    stdin.resume()
    stdin.setEncoding('utf8')

    let typed = ''
    const onData = (chunk) => {
      for (const character of chunk) {
        if (character === '\r' || character === '\n') {
          stdin.setRawMode(false)
          stdin.pause()
          stdin.off('data', onData)
          stdout.write('\n')
          resolve(typed)
          return
        }
        if (character === '\u0003') {
          // Ctrl+C: leave without saving anything.
          stdin.setRawMode(false)
          stdout.write('\nCancelled. Nothing was changed.\n')
          process.exit(1)
        }
        if (character === '\u007f' || character === '\b') typed = typed.slice(0, -1)
        else typed += character
      }
    }
    stdin.on('data', onData)
  })
}

/** Reads everything piped in, for use without a terminal (for example from a password manager). */
async function readPiped() {
  let text = ''
  for await (const chunk of process.stdin) text += chunk
  return text
}

const typed = process.stdin.isTTY
  ? await askHidden('Paste your API key, then press Enter (it stays hidden): ')
  : await readPiped()
// Tidy what was pasted. Terminals can slip invisible control characters into a paste, and
// spaces, line ends and wrapping quotes are never part of a key.
const visible = [...typed].filter((character) => character >= ' ' && character !== '\u007f')
const key = visible
  .join('')
  .trim()
  .replace(/^["']|["']$/g, '')

if (key === '') {
  console.error('No key was entered. Nothing was changed.')
  if (!process.stdin.isTTY) {
    // Started from somewhere with no keyboard attached (an editor's "run" button, a chat
    // window): there was nowhere to paste the key.
    console.error('This command needs a real terminal. Open Terminal, go to the project folder,')
    console.error('and run it there:  npm run set-key')
  }
  process.exit(1)
}
if (/\s/.test(key)) {
  console.error('That does not look like a key: it has spaces in it. Nothing was changed.')
  process.exit(1)
}

let contents
try {
  contents = await readFile(envFile, 'utf8')
} catch {
  console.error(`Cannot read ${envFile}. Create it first: cp backend/.env.example backend/.env`)
  process.exit(1)
}

const line = `${KEY_NAME}=${key}`
const existing = new RegExp(`^${KEY_NAME}=.*$`, 'm')
const updated = existing.test(contents)
  ? // A function, so that no character in the key is read as a replacement pattern.
    contents.replace(existing, () => line)
  : `${contents}${contents.endsWith('\n') || contents === '' ? '' : '\n'}${line}\n`
await writeFile(envFile, updated)

// Only the last four characters are shown, enough to tell which key was saved.
console.log(`Saved to ${path.relative(process.cwd(), envFile)} (key ending in …${key.slice(-4)}).`)
if (!key.startsWith('sk-ant-')) {
  console.log(
    'Note: Anthropic keys usually start with "sk-ant-". Check that you pasted the right one.',
  )
}
console.log('Restart the backend (npm run dev) so it picks up the new key.')
