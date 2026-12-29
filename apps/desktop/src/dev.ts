import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '../../..')
const webUrl = process.env.GIT3_WEB_URL ?? 'http://localhost:5173'

async function waitForUrl(url: string, timeoutMs = 30000): Promise<void> {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url)
      if (res.ok) return
    } catch {
      // Wait for Vite dev server to start.
    }
    await new Promise((r) => setTimeout(r, 250))
  }
  throw new Error(`Timed out waiting for ${url}`)
}

async function runBuild(filter: string): Promise<void> {
  const proc = spawn('pnpm', ['--filter', filter, 'build'], {
    cwd: rootDir,
    stdio: 'inherit',
  })
  const code = await new Promise<number>((r) => proc.on('close', (c) => r(c ?? 1)))
  if (code !== 0) process.exit(code)
}

await runBuild('@git3/contracts')
await runBuild('@git3/server')
await runBuild('@git3/desktop')

const vite = spawn('pnpm', ['--filter', '@git3/web', 'dev', '--port', '5173', '--strictPort'], {
  cwd: rootDir,
  stdio: 'inherit',
})

const cleanup = () => {
  vite.kill()
}
process.on('SIGINT', cleanup)
process.on('SIGTERM', cleanup)

await waitForUrl(webUrl)

const electronEnv: NodeJS.ProcessEnv = { ...process.env, GIT3_WEB_URL: webUrl }
delete electronEnv.ELECTRON_RUN_AS_NODE

const electron = spawn('pnpm', ['--filter', '@git3/desktop', 'exec', 'electron', '.'], {
  cwd: rootDir,
  stdio: 'inherit',
  env: electronEnv,
})

electron.on('close', (code) => {
  cleanup()
  process.exit(code ?? 0)
})
