import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '../../..')
const webUrl = process.env.GIT_BRO_WEB_URL ?? 'http://localhost:5173'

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

const buildDesktop = spawn('pnpm', ['--filter', '@git-bro/desktop', 'build'], {
  cwd: rootDir,
  stdio: 'inherit',
})
const buildCode = await new Promise<number>((r) => buildDesktop.on('close', (c) => r(c ?? 1)))
if (buildCode !== 0) process.exit(buildCode)

const vite = spawn('pnpm', ['--filter', '@git-bro/web', 'dev', '--port', '5173', '--strictPort'], {
  cwd: rootDir,
  stdio: 'inherit',
})

const cleanup = () => {
  vite.kill()
}
process.on('SIGINT', cleanup)
process.on('SIGTERM', cleanup)

await waitForUrl(webUrl)

const electron = spawn('pnpm', ['--filter', '@git-bro/desktop', 'exec', 'electron', '.'], {
  cwd: rootDir,
  stdio: 'inherit',
  env: { ...process.env, GIT_BRO_WEB_URL: webUrl },
})

electron.on('close', (code) => {
  cleanup()
  process.exit(code ?? 0)
})
