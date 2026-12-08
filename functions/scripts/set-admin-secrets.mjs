import { spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdtempSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const projectRoot = fileURLToPath(new URL('../../', import.meta.url))
const envPath = join(projectRoot, '.env')
if (!existsSync(envPath)) {
  throw new Error(`Missing admin credentials file: ${envPath}`)
}

process.loadEnvFile(envPath)

const secrets = [
  ['ADMIN_LOGIN', process.env.ADMIN_LOGIN?.trim()],
  ['ADMIN_PASSWORD', process.env.ADMIN_PASSWORD],
]

for (const [name, value] of secrets) {
  if (!value) {
    throw new Error(`${name} is missing or empty in the root .env file.`)
  }
}

const tempDir = mkdtempSync(join(tmpdir(), 'nexus-admin-secrets-'))
const tempFiles = []

try {
  for (const [name, value] of secrets) {
    const dataFile = join(tempDir, `${name}.txt`)
    tempFiles.push(dataFile)
    writeFileSync(dataFile, value, { encoding: 'utf8', mode: 0o600 })

    const result = spawnSync('firebase', [
      'functions:secrets:set',
      name,
      '--project',
      'final-d5125',
      '--data-file',
      dataFile,
      '--format',
      'string',
      '--non-interactive',
    ], {
      cwd: projectRoot,
      shell: process.platform === 'win32',
      stdio: 'inherit',
    })

    if (result.error) {
      throw new Error(`Could not run Firebase CLI: ${result.error.message}`)
    }
    if (result.status !== 0) {
      throw new Error(`Firebase CLI failed to save ${name} (exit code ${result.status}).`)
    }
  }
} finally {
  for (const file of tempFiles) {
    if (existsSync(file)) unlinkSync(file)
  }
  rmdirSync(tempDir)
}

console.log('Admin credentials saved to Firebase Secret Manager.')
