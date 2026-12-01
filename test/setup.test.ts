import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it, expect } from 'vitest'

const script = fileURLToPath(new URL('../bin/setup.js', import.meta.url))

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

  it('writes special characters literally into nuxt.config.ts and .env', async () => {
    const dir = project()
    writeFileSync(join(dir, '.env'), 'NUXT_MAINTENANCE_MODE_PIN=old\n')
    const title = "It's back \\"
    const pin = '12$&#456'
    expect((await runWizard(dir, [pin, '', title])).code).toBe(0)

    expect(readFileSync(join(dir, 'nuxt.config.ts'), 'utf8')).toContain(`title: ${JSON.stringify(title)},`)
    expect(readFileSync(join(dir, '.env'), 'utf8')).toContain(`NUXT_MAINTENANCE_MODE_PIN=${JSON.stringify(pin)}\n`)
  })
})
