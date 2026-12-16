// Makes the VAPID key pair that signs review reminders (Web Push) and saves it in backend/.env.
//
//   npm run vapid-keys -- mailto:you@example.com
//
// It writes VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY, and VAPID_SUBJECT when an address is given
// (a mailto: or https: address where push services can reach whoever runs the app). Lines that
// are missing are added. The private key is never shown.
//
// Keys that are already there are kept: browsers subscribe with the public key, so new keys
// stop every reminder until each person turns them on again. Add --force to replace them anyway.
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { generateVAPIDKeys } from 'web-push'

const repoRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const envFile = path.join(repoRoot, 'backend', '.env')
const args = process.argv.slice(2)
const force = args.includes('--force')
const subject = args.find((arg) => !arg.startsWith('--'))

if (subject !== undefined && !/^(mailto:\S+@\S+|https:\/\/\S+)$/.test(subject)) {
  console.error('The subject must be a mailto: or https: address, e.g. mailto:you@example.com.')
  console.error('Nothing was changed.')
  process.exit(1)
}

let contents
try {
  contents = await readFile(envFile, 'utf8')
} catch {
  console.error(`Cannot read ${envFile}. Create it first: cp backend/.env.example backend/.env`)
  process.exit(1)
}

/** The value of `name` in the .env file, or '' when it is missing or empty. */
const valueOf = (name) => contents.match(new RegExp(`^${name}=(.*)$`, 'm'))?.[1].trim() ?? ''

/** Sets `name=value`, replacing its line or adding one at the end. */
function setValue(name, value) {
  const line = `${name}=${value}`
  const existing = new RegExp(`^${name}=.*$`, 'm')
  contents = existing.test(contents)
    ? // A function, so that no character in the value is read as a replacement pattern.
      contents.replace(existing, () => line)
    : `${contents}${contents.endsWith('\n') || contents === '' ? '' : '\n'}${line}\n`
}

const haveKeys = valueOf('VAPID_PUBLIC_KEY') !== '' && valueOf('VAPID_PRIVATE_KEY') !== ''
if (haveKeys && !force) {
  console.log('backend/.env already has VAPID keys; they were kept.')
  console.log('New keys would stop everyone’s reminders until they turn them on again.')
  console.log('To replace them anyway: npm run vapid-keys -- --force')
} else {
  const keys = generateVAPIDKeys()
  setValue('VAPID_PUBLIC_KEY', keys.publicKey)
  setValue('VAPID_PRIVATE_KEY', keys.privateKey)
  console.log(
    `Saved a new VAPID key pair to backend/.env (public key ${keys.publicKey.slice(0, 12)}…).`,
  )
}

if (subject !== undefined) {
  setValue('VAPID_SUBJECT', subject)
  console.log(`VAPID_SUBJECT is now ${subject}.`)
}
await writeFile(envFile, contents)

if (valueOf('VAPID_SUBJECT') === '') {
  console.log('Still needed: VAPID_SUBJECT, an address push services can reach you at.')
  console.log('Run again with it: npm run vapid-keys -- mailto:you@example.com')
} else {
  console.log('Restart the backend (npm run dev) so it picks up the keys.')
}
