import { startServer } from './http/server.js'

const port = process.env.PORT ? Number.parseInt(process.env.PORT, 10) : 3847
const host = process.env.HOST ?? '127.0.0.1'
const token = process.env.GIT_BRO_TOKEN

const running = await startServer({ host, port, token })
console.log(`Git Bro server listening on ${running.url}`)

const shutdown = async () => {
  await running.close()
  process.exit(0)
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
