import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it, expect } from 'vitest'
import { loadDotenv } from 'c12'

const script = fileURLToPath(new URL('../bin/setup.js', import.meta.url))

// All answers at once, as from `printf ... | npx maintenance-setup`.
function pipeWizard(cwd: string, answers: string[]): Promise<{ code: number | null, output: string }> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [script], { cwd, env: { ...process.env, CI: '' } })
    let output = ''
    child.stdout.on('data', (chunk: Buffer) => { output += chunk })
    child.stderr.on('data', (chunk: Buffer) => { output += chunk })
    child.on('close', code => resolve({ code, output }))
    child.stdin.end(answers.map(a => `${a}\n`).join(''))
  })
}

// Answers each prompt (a line ending in ': ') with the next answer, as a person would.
function runWizard(cwd: string, answers: string[]): Promise<{ code: number | null, output: string }> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [script], { cwd, env: { ...process.env, CI: '' } })
    let output = ''
    child.stdout.on('data', (chunk: Buffer) => {
      output += chunk
      if (output.endsWith(': ')) child.stdin.write(`${answers.shift() ?? ''}\n`)
    })
    child.stderr.on('data', (chunk: Buffer) => { output += chunk })
    child.on('close', code => resolve({ code, output }))
  })
}

function project(): string {
  const dir = mkdtempSync(join(tmpdir(), 'maintenance-setup-'))
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ dependencies: { '@jettaz/nuxt-maintenance-mode': '^1.4.0' } }))
  writeFileSync(join(dir, 'nuxt.config.ts'), 'export default defineNuxtConfig({\n  modules: [],\n})\n')
  return dir
}

describe('maintenance-setup', () => {
  it('configures a project once and leaves it alone on a second run', async () => {
    const dir = project()
    const first = await runWizard(dir, ['246810'])
    expect(first.code).toBe(0)
    expect(readFileSync(join(dir, 'nuxt.config.ts'), 'utf8')).toContain('@jettaz/nuxt-maintenance-mode')
    const env = readFileSync(join(dir, '.env'), 'utf8')
    expect(env).toContain('246810')

    const second = await runWizard(dir, ['999999'])
    expect(second.code).toBe(0)
    expect(second.output).toContain('Nothing changed')
    expect(readFileSync(join(dir, '.env'), 'utf8')).toBe(env)
  })

  it('writes special characters literally into nuxt.config.ts and .env as Nuxt reads it', async () => {
    const dir = project()
    writeFileSync(join(dir, '.env'), 'NUXT_MAINTENANCE_MODE_PIN=old\nOTHER=expanded\n')
    const title = "It's back \\"
    const pin = '1$OTHER#&!'
    expect((await runWizard(dir, [pin, '', title])).code).toBe(0)

    expect(readFileSync(join(dir, 'nuxt.config.ts'), 'utf8')).toContain(`title: ${JSON.stringify(title)},`)
    const env = await loadDotenv({ cwd: dir, fileName: '.env', interpolate: true, env: {} })
    expect(env.NUXT_MAINTENANCE_MODE_PIN).toBe(pin)
  })

  it('leaves PIN length to the user but refuses PINs Nuxt would read differently', async () => {
    const dir = project()
    const run = await runWizard(dir, ['"quoted"', '1e5', 'null', '9999999999999999', '12345678901234567890'])
    expect(run.code).toBe(0)
    expect(run.output).toContain('Use letters, digits')
    expect(run.output).toContain('Nuxt would read this PIN as "100000"')
    expect(run.output).toContain('Nuxt would read this PIN as ""')
    expect(run.output).toContain('Nuxt would read this PIN as "10000000000000000"')
    expect(readFileSync(join(dir, '.env'), 'utf8')).toContain('NUXT_MAINTENANCE_MODE_PIN="12345678901234567890"')
  })

  it('writes the route but no page, so it never adds a pages or app folder', async () => {
    const dir = project()
    const run = await runWizard(dir, ['', '/', 'onderhoud'])
    expect(run.code).toBe(0)
    expect(run.output).toContain('other than the homepage')
    expect(readFileSync(join(dir, 'nuxt.config.ts'), 'utf8')).toContain('route: "/onderhoud",')
    expect(existsSync(join(dir, 'pages'))).toBe(false)
    expect(existsSync(join(dir, 'app'))).toBe(false)
  })

  it('reads answers piped in all at once', async () => {
    const dir = project()
    const run = await pipeWizard(dir, ['135790', '/onderhoud', 'Even weg'])
    expect(run.code).toBe(0)
    expect(readFileSync(join(dir, 'nuxt.config.ts'), 'utf8')).toContain('title: "Even weg",')
    expect(readFileSync(join(dir, '.env'), 'utf8')).toContain('NUXT_MAINTENANCE_MODE_PIN="135790"')
  })
})
