import { spawn } from 'node:child_process'
import { Context, Effect, Layer } from 'effect'
import {
  DEFAULT_LOG_PAGE_SIZE,
  GitError,
  MAX_DIFF_PREVIEW_BYTES,
  type Commit,
  type LogPage,
} from '@git3/contracts'

export interface GitRunOptions {
  readonly input?: string
  readonly allowed?: ReadonlySet<number>
  readonly preview?: boolean
}

export interface GitLogOptions {
  readonly root: string
  readonly offset: number
  readonly limit?: number
  readonly query?: string
  readonly revision?: string | null
  readonly tips?: readonly string[] | null
  readonly matchingRefs?: readonly string[]
}

export interface GitProcessServiceApi {
  readonly run: (
    root: string,
    args: readonly string[],
    options?: GitRunOptions,
  ) => Effect.Effect<string, GitError>
  readonly readLogPage: (options: GitLogOptions) => Effect.Effect<LogPage, GitError>
}

export class GitProcessService extends Context.Tag('GitProcessService')<
  GitProcessService,
  GitProcessServiceApi
>() {}

const GIT_ENV_OVERRIDES = {
  GIT_TERMINAL_PROMPT: '0',
  GIT_EDITOR: 'true',
  GIT_OPTIONAL_LOCKS: '0',
}

function spawnGit(root: string, args: readonly string[]) {
  // Literal pathspecs also affect the internal clean step of a whole-tree stash.
  const wholeTreeStash =
    args[0] === 'stash' &&
    args[1] === 'push' &&
    args[2] === '-u' &&
    (args.length === 3 || (args.length === 5 && args[3] === '-m'))
  const pathOptions = wholeTreeStash ? [] : ['--literal-pathspecs']

  return spawn(
    'git',
    ['--no-pager', ...pathOptions, '-c', 'color.ui=false', ...args],
    {
      cwd: root,
      env: { ...process.env, ...GIT_ENV_OVERRIDES },
      stdio: ['pipe', 'pipe', 'pipe'],
    },
  )
}

function runGitAsync(
  root: string,
  args: readonly string[],
  options?: GitRunOptions,
): Promise<string> {
  const allowed = options?.allowed ?? new Set([0])
  const preview = options?.preview ?? false

  return new Promise((resolve, reject) => {
    const child = spawnGit(root, args)
    const stdoutChunks: Buffer[] = []
    const stderrChunks: Buffer[] = []
    let stdoutBytes = 0
    let exceeded = false

    child.on('error', (err) => {
      reject(new GitError({ message: err.message || 'Failed to start git process.' }))
    })

    child.stdout.on('data', (chunk: Buffer) => {
      stdoutBytes += chunk.length
      if (preview && stdoutBytes > MAX_DIFF_PREVIEW_BYTES) {
        exceeded = true
        return
      }
      stdoutChunks.push(chunk)
    })

    child.stderr.on('data', (chunk: Buffer) => {
      stderrChunks.push(chunk)
    })

    child.stdin.on('error', () => {
      // Ignore EPIPE when git closes stdin early.
    })

    if (options?.input !== undefined) {
      child.stdin.end(options.input, 'utf8')
    } else {
      child.stdin.end()
    }

    child.on('close', (code) => {
      const exitCode = code ?? 1
      const stderr = Buffer.concat(stderrChunks).toString('utf8').trim()

      if (!allowed.has(exitCode)) {
        const stdoutText = exceeded ? '' : Buffer.concat(stdoutChunks).toString('utf8').trim()
        reject(new GitError({ message: stderr || stdoutText || 'Git failed' }))
        return
      }

      if (exceeded) {
        reject(
          new GitError({
            message: 'This diff exceeds the 4 MiB preview limit. Review it in your editor.',
          }),
        )
        return
      }

      resolve(Buffer.concat(stdoutChunks).toString('utf8'))
    })
  })
}

function readLogPageAsync(options: GitLogOptions): Promise<LogPage> {
  const limit = options.limit ?? DEFAULT_LOG_PAGE_SIZE
  const filter = (options.query ?? '').trim().toLowerCase()
  const starts = options.revision ? null : (options.tips ?? null)

  if (starts !== null && starts.length === 0) {
    return Promise.resolve({ commits: [], next: null })
  }

  const matchingSet = new Set(options.matchingRefs ?? [])
  const args: string[] = [
    'log',
    '--no-show-signature',
    '--no-notes',
    '--no-decorate',
    // Interleave branches by commit time while keeping children above their parents.
    '--date-order',
    '--date=short-local',
    `--skip=${options.offset}`,
    ...(filter.length === 0 ? [`--max-count=${limit + 1}`] : []),
    '--format=%H%x00%P%x00%an%x00%cd%x00%ad%x00%s',
    ...(options.revision
      ? [options.revision]
      : starts !== null
        ? ['--stdin']
        : ['--branches', '--tags', '--remotes', '--ignore-missing', 'HEAD']),
    '--',
  ]

  return new Promise((resolve, reject) => {
    const child = spawnGit(options.root, args)
    const stderrChunks: Buffer[] = []
    const commits: Commit[] = []
    let cursor = options.offset
    let next: number | null = null
    let buffer = ''
    let stopped = false

    const processLine = (line: string) => {
      if (stopped || !line) return

      const fields = line.split('\0')

      if (fields.length < 6) return

      const id = fields[0]!
      const parentsRaw = fields[1]!
      const author = fields[2]!
      const date = fields[3]!
      const authoredDate = fields[4]!
      const subject = fields[5]!

      const matches =
        filter.length === 0 ||
        id.startsWith(filter) ||
        matchingSet.has(id) ||
        author.toLowerCase().includes(filter) ||
        subject.toLowerCase().includes(filter)

      if (matches && commits.length === limit) {
        next = cursor
        stopped = true
        child.kill()
        return
      }

      if (matches) {
        commits.push({
          id,
          parents: parentsRaw.split(' ').filter(Boolean),
          author,
          date,
          ...(authoredDate !== date ? { authoredDate } : {}),
          subject,
        })
      }

      cursor++
    }

    child.on('error', (err) => {
      reject(new GitError({ message: err.message || 'Failed to start git log.' }))
    })

    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => {
      if (stopped) return
      buffer += chunk
      let nl = buffer.indexOf('\n')
      while (nl >= 0 && !stopped) {
        const line = buffer.slice(0, nl).replace(/\r$/, '')
        buffer = buffer.slice(nl + 1)
        processLine(line)
        nl = buffer.indexOf('\n')
      }
    })

    child.stderr.on('data', (chunk: Buffer) => {
      stderrChunks.push(chunk)
    })

    child.stdin.on('error', () => {
      // Ignore EPIPE when git exits early.
    })

    if (starts !== null) {
      child.stdin.end(`${starts.join('\n')}\n`, 'utf8')
    } else {
      child.stdin.end()
    }

    child.on('close', (code) => {
      if (!stopped && buffer.length > 0) {
        processLine(buffer.replace(/\r$/, ''))
      }

      if (next === null && code !== 0) {
        const stderr = Buffer.concat(stderrChunks).toString('utf8').trim()
        reject(new GitError({ message: stderr || 'Git log failed.' }))
        return
      }

      resolve({ commits, next })
    })
  })
}

export const GitProcessServiceLive = Layer.succeed(GitProcessService, {
  run: (root, args, options) =>
    Effect.tryPromise({
      try: () => runGitAsync(root, args, options),
      catch: (e) => (e instanceof GitError ? e : new GitError({ message: String(e) })),
    }),
  readLogPage: (options) =>
    Effect.tryPromise({
      try: () => readLogPageAsync(options),
      catch: (e) => (e instanceof GitError ? e : new GitError({ message: String(e) })),
    }),
})
