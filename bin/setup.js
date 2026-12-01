#!/usr/bin/env node

import { createInterface } from 'node:readline'
import { randomBytes, randomInt } from 'node:crypto'
import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

// ── 1. Environment checks ───────────────────────────────
if (process.env.CI) {
  console.error('Error: This setup script asks questions; it does not run in CI.')
  process.exit(1)
}

const cwd = process.cwd()
const nuxtConfigPath = join(cwd, 'nuxt.config.ts')

if (!existsSync(nuxtConfigPath)) {
  console.error('Error: nuxt.config.ts not found in current directory.')
  process.exit(1)
}

// ── 2. Prerequisites ────────────────────────────────────
const projectPkgPath = join(cwd, 'package.json')

if (!existsSync(projectPkgPath)) {
  console.error('Error: package.json not found in current directory.')
  process.exit(1)
}

const projectPkg = JSON.parse(readFileSync(projectPkgPath, 'utf8'))
const packageDir = dirname(dirname(fileURLToPath(import.meta.url)))
const installed =
  projectPkg.dependencies?.['@jettaz/nuxt-maintenance-mode'] !== undefined ||
  projectPkg.devDependencies?.['@jettaz/nuxt-maintenance-mode'] !== undefined

if (!installed) {
  console.error('Error: install the module first: npm install @jettaz/nuxt-maintenance-mode')
  process.exit(1)
}

let nuxtConfig = readFileSync(nuxtConfigPath, 'utf8')

// Re-running would only write a new PIN and secret (logging every admin out) and ignore the answers.
if (nuxtConfig.includes("'@jettaz/nuxt-maintenance-mode'") || nuxtConfig.includes('"@jettaz/nuxt-maintenance-mode"')) {
  console.log('@jettaz/nuxt-maintenance-mode is already configured in nuxt.config.ts. Nothing changed.')
  console.log('Change the options in nuxt.config.ts, or NUXT_MAINTENANCE_MODE_PIN and NUXT_MAINTENANCE_MODE_SECRET in .env.')
  process.exit(0)
}

const modulesMatch = nuxtConfig.match(/modules\s*:\s*\[/)
if (!modulesMatch) {
  console.error('Error: Could not find modules array in nuxt.config.ts.')
  process.exit(1)
}

// ── 3. Interactive prompts ──────────────────────────────
const rl = createInterface({ input: process.stdin, output: process.stdout })

const question = (prompt) => new Promise((resolve) => rl.question(prompt, resolve))

console.log('\n@jettaz/nuxt-maintenance-mode setup\n')

const randomPin = String(randomInt(100000, 1000000))

// The rate limit is best effort (see README), so the PIN itself must be hard to guess.
let pin
while (true) {
  pin = (await question(`Pincode, min. 6 characters [${randomPin}]: `)).trim() || randomPin
  if (pin.length >= 6) break
  console.log('PIN must be at least 6 characters.')
}
const route = (await question(`Route [/maintenance]: `)).trim() || '/maintenance'
const title = (await question(`Page title [Under Maintenance]: `)).trim() || 'Under Maintenance'
const message = (await question(`Message [Enter the PIN code to gain access.]: `)).trim() || 'Enter the PIN code to gain access.'
const buttonText = (await question(`Button text [Access]: `)).trim() || 'Access'
const errorMessage = (await question(`Error message [Incorrect PIN code.]: `)).trim() || 'Incorrect PIN code.'

rl.close()

const secret = randomBytes(32).toString('hex')

// ── 4. Update nuxt.config.ts ────────────────────────────
// JSON strings are valid TypeScript strings, with every quote and backslash escaped.
const moduleConfig = `['@jettaz/nuxt-maintenance-mode', {
    route: ${JSON.stringify(route)},
    title: ${JSON.stringify(title)},
    message: ${JSON.stringify(message)},
    buttonText: ${JSON.stringify(buttonText)},
    errorMessage: ${JSON.stringify(errorMessage)},
  }]`

const insertPos = nuxtConfig.indexOf(modulesMatch[0]) + modulesMatch[0].length
nuxtConfig = nuxtConfig.slice(0, insertPos) + '\n    ' + moduleConfig + ',' + nuxtConfig.slice(insertPos)

writeFileSync(nuxtConfigPath, nuxtConfig)

// ── 5. Update .env ──────────────────────────────────────
const envPath = join(cwd, '.env')
let envContent = existsSync(envPath) ? readFileSync(envPath, 'utf8') : ''

const setEnvVar = (content, key, value) => {
  // Quoted, so a '#' is not read as a comment; a replacer function, so '$&' in a PIN stays literal.
  const line = `${key}=${JSON.stringify(value)}`
  const regex = new RegExp(`^${key}=.*$`, 'm')
  if (regex.test(content)) {
    return content.replace(regex, () => line)
  }
  const separator = content.length > 0 && !content.endsWith('\n') ? '\n' : ''
  return content + separator + `${line}\n`
}

envContent = setEnvVar(envContent, 'NUXT_MAINTENANCE_MODE_PIN', pin)
envContent = setEnvVar(envContent, 'NUXT_MAINTENANCE_MODE_SECRET', secret)
envContent = setEnvVar(envContent, 'NUXT_PUBLIC_MAINTENANCE_MODE_ENABLED', 'true')

writeFileSync(envPath, envContent)

// ── 6. Copy template page ───────────────────────────────
const allDeps = { ...projectPkg.dependencies, ...projectPkg.devDependencies }
const hasTailwind =
  nuxtConfig.includes('@tailwindcss/nuxt') ||
  nuxtConfig.includes('@nuxtjs/tailwindcss') ||
  nuxtConfig.includes('@tailwindcss/vite') ||
  '@tailwindcss/vite' in allDeps ||
  'tailwindcss' in allDeps
const templateFile = hasTailwind ? 'maintenance.tailwind.vue' : 'maintenance.vue'
const srcPage = join(packageDir, 'dist/runtime/pages', templateFile)
const destDir = join(cwd, 'app/pages')
const destPage = join(destDir, 'maintenance.vue')

if (!existsSync(destPage) && existsSync(srcPage)) {
  mkdirSync(destDir, { recursive: true })
  copyFileSync(srcPage, destPage)
  console.log('✓ app/pages/maintenance.vue created (customizable)')
}

// ── 7. Summary ──────────────────────────────────────────
console.log('\n✓ nuxt.config.ts updated')
console.log('✓ .env updated')
console.log('\nSet these variables on your server:\n')
console.log(`  NUXT_MAINTENANCE_MODE_PIN=${pin}`)
console.log(`  NUXT_MAINTENANCE_MODE_SECRET=${secret}`)
console.log(`  NUXT_PUBLIC_MAINTENANCE_MODE_ENABLED=true`)
console.log()
