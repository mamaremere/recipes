// Prepares the local Supabase stack for the dev server:
//   - creates (or resets) a throwaway account and puts it on the allow-list
//   - writes web/.env.local with the local URL, key and that account
//
//   npm run dev:setup        (after `npm run db:start`)
//
// It only ever talks to a stack on this machine and refuses anything else.

import { execSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const DEV_EMAIL = 'dev@example.test'

/** Runs the Supabase CLI from the repo root. Arguments are fixed strings from this file. */
function supabase(args) {
  return execSync(`npx supabase ${args}`, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
}

const status = Object.fromEntries(
  supabase('status -o env --output-format text')
    .split('\n')
    .map((line) => /^([A-Z0-9_]+)="?(.*?)"?\s*$/.exec(line))
    .filter(Boolean)
    .map((match) => [match[1], match[2]]),
)

const apiUrl = status.API_URL
const browserKey = status.PUBLISHABLE_KEY ?? status.ANON_KEY
const adminKey = status.SERVICE_ROLE_KEY

if (!apiUrl || !browserKey || !adminKey) {
  throw new Error('The local stack is not running. Start it with `npm run db:start`.')
}
if (!['127.0.0.1', 'localhost'].includes(new URL(apiUrl).hostname)) {
  throw new Error(`Refusing to set up a dev account on ${apiUrl}: this script is for the local stack only.`)
}

async function admin(method, path, body) {
  const response = await fetch(`${apiUrl}/auth/v1/admin${path}`, {
    method,
    headers: { apikey: adminKey, authorization: `Bearer ${adminKey}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!response.ok) throw new Error(`${method} ${path} failed: ${response.status} ${await response.text()}`)
  return response.json()
}

const password = randomBytes(18).toString('base64url')
const { users } = await admin('GET', '/users?per_page=200')
const existing = users.find((user) => user.email === DEV_EMAIL)

if (existing) await admin('PUT', `/users/${existing.id}`, { password, email_confirm: true })
else await admin('POST', '/users', { email: DEV_EMAIL, password, email_confirm: true })

supabase(
  `db query --output-format text "insert into public.members (email) values ('${DEV_EMAIL}') on conflict do nothing"`,
)

writeFileSync(
  resolve(root, 'web/.env.local'),
  [
    '# Written by scripts/dev/setup-local.mjs for the local Supabase stack. Not committed.',
    `VITE_SUPABASE_URL=${apiUrl}`,
    `VITE_SUPABASE_KEY=${browserKey}`,
    `VITE_DEV_EMAIL=${DEV_EMAIL}`,
    `VITE_DEV_PASSWORD=${password}`,
    '',
  ].join('\n'),
)

console.log(`Local account ${DEV_EMAIL} is ready and on the allow-list. Wrote web/.env.local.`)
