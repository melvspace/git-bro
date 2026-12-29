import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { Cause, Exit, Layer, ManagedRuntime } from 'effect'
import { ValidationError } from '@git-bro/contracts'
import { ConflictServiceLive } from '../services/conflict.js'
import { FilesystemServiceLive } from '../services/filesystem.js'
import { GitProcessServiceLive } from '../services/git-process.js'
import { makePreferencesServiceLive, resolveDefaultDataDir } from '../services/preferences.js'
import { RepositoryServiceLive } from '../services/repository.js'
import { dispatchRpc } from './rpc-router.js'

const MAX_BODY_BYTES = 16 * 1024 * 1024

function makeAppLayer(dataDir: string) {
  const gitLayer = GitProcessServiceLive
  const repoLayer = RepositoryServiceLive.pipe(Layer.provide(gitLayer))
  const conflictLayer = ConflictServiceLive.pipe(Layer.provide(gitLayer))
  const prefsLayer = makePreferencesServiceLive(dataDir)
  return Layer.mergeAll(repoLayer, conflictLayer, prefsLayer, FilesystemServiceLive)
}

function readJsonBody(req: http.IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let total = 0

    req.on('data', (chunk: Buffer) => {
      total += chunk.length
      if (total > MAX_BODY_BYTES) {
        reject(new ValidationError({ message: 'Request payload too large.' }))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })

    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8').trim()
      if (!text) {
        resolve({})
        return
      }
      try {
        resolve(JSON.parse(text))
      } catch {
        reject(new ValidationError({ message: 'Invalid JSON request body.' }))
      }
    })

    req.on('error', reject)
  })
}

function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin || origin === 'null') return true
  return (
    origin.startsWith('http://localhost:') ||
    origin.startsWith('http://127.0.0.1:') ||
    origin.startsWith('file://')
  )
}

export interface ServerOptions {
  readonly host?: string
  readonly port?: number
  readonly dataDir?: string
  readonly token?: string
}

export interface RunningServer {
  readonly url: string
  readonly port: number
  readonly token: string | undefined
  readonly close: () => Promise<void>
}

export async function startServer(options?: ServerOptions): Promise<RunningServer> {
  const host = options?.host ?? '127.0.0.1'
  const port = options?.port ?? 0
  const dataDir = options?.dataDir ?? resolveDefaultDataDir()
  const token = options?.token
  const runtime = ManagedRuntime.make(makeAppLayer(dataDir))

  const sendJson = (res: http.ServerResponse, status: number, payload: unknown) => {
    const body = JSON.stringify(payload)
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': Buffer.byteLength(body),
    })
    res.end(body)
  }

  const server = http.createServer(async (req, res) => {
    const origin = req.headers.origin
    if (origin && isAllowedOrigin(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin)
      res.setHeader('Vary', 'Origin')
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-git-bro-token')

    if (req.method === 'OPTIONS') {
      res.writeHead(204)
      res.end()
      return
    }

    if (token && req.headers['x-git-bro-token'] !== token) {
      sendJson(res, 401, { tag: 'Unauthorized', message: 'Invalid session token.' })
      return
    }

    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? '127.0.0.1'}`)

    if (req.method === 'GET' && url.pathname === '/api/health') {
      sendJson(res, 200, { ok: true, version: '0.2.0' })
      return
    }

    if (req.method === 'POST' && url.pathname.startsWith('/api/')) {
      const method = url.pathname.slice('/api/'.length)
      let body: unknown
      try {
        body = await readJsonBody(req)
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        sendJson(res, 400, { tag: 'ValidationError', message })
        return
      }

      const exit = await runtime.runPromiseExit(dispatchRpc(method, body))
      if (Exit.isSuccess(exit)) {
        sendJson(res, 200, { ok: true, data: exit.value })
        return
      }

      const failure = Cause.failureOption(exit.cause)
      if (failure._tag === 'Some') {
        const err = failure.value
        const status = err._tag === 'ValidationError' ? 400 : 422
        sendJson(res, status, { tag: err._tag, message: err.message })
        return
      }

      sendJson(res, 500, { tag: 'InternalError', message: Cause.pretty(exit.cause) })
      return
    }

    sendJson(res, 404, { tag: 'NotFound', message: 'Endpoint not found.' })
  })

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, host, () => resolve())
  })

  const addr = server.address() as AddressInfo

  return {
    url: `http://${host}:${addr.port}`,
    port: addr.port,
    token,
    close: async () => {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()))
      })
      await runtime.dispose()
    },
  }
}
