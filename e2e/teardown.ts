import { execFileSync } from 'node:child_process'
import { rmSync } from 'node:fs'
import { ACCOUNTS } from '../playwright.config.ts'

// Drops academic_e2e (with force, so the API still connected to it doesn't hold it) and the test accounts' file
export default function teardown() {
  execFileSync('node', ['--env-file=.env', 'test/e2e-server.ts', 'down'], { cwd: '../academic-api', stdio: 'inherit' })
  rmSync(ACCOUNTS, { force: true })
}
