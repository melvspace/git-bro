import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { Context, Effect, Layer } from 'effect'
import {
  ConflictError,
  GitError,
  MAX_CONFLICT_FILE_BYTES,
  applyConflictResolutions,
  parseConflictDocument,
  type Change,
  type ConflictSession,
  type Resolution,
} from '@git-bro/contracts'
import { GitProcessService } from './git-process.js'

export interface ConflictServiceApi {
  readonly read: (
    root: string,
    change: Change,
  ) => Effect.Effect<ConflictSession | null, GitError | ConflictError>
  readonly save: (
    root: string,
    change: Change,
    choices: readonly Resolution[],
    entries: string,
    originalHash: string,
  ) => Effect.Effect<void, GitError | ConflictError>
}

export class ConflictService extends Context.Tag('ConflictService')<
  ConflictService,
  ConflictServiceApi
>() {}

function isWithinRoot(root: string, target: string): boolean {
  const rel = path.relative(path.resolve(root), path.resolve(target))
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel)
}

async function isRegularNonSymlinkFile(filePath: string): Promise<boolean> {
  try {
    const lstat = await fs.lstat(filePath)
    if (!lstat.isFile()) return false
    const real = await fs.realpath(filePath)
    const expected = path.resolve(filePath)
    return real === expected
  } catch {
    return false
  }
}

function sha256(bytes: Buffer): string {
  return crypto.createHash('sha256').update(bytes).digest('hex')
}

function decodeStrictUtf8(bytes: Buffer): string | null {
  try {
    const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false })
    return decoder.decode(bytes)
  } catch {
    return null
  }
}

export const ConflictServiceLive = Layer.effect(
  ConflictService,
  Effect.gen(function* () {
    const git = yield* GitProcessService

    const readEntries = (root: string, change: Change) =>
      git.run(root, ['ls-files', '--unmerged', '-z', '--', change.path])

    const read = (
      root: string,
      change: Change,
    ): Effect.Effect<ConflictSession | null, GitError | ConflictError> =>
      Effect.gen(function* () {
        const filePath = path.join(root, change.path)
        if (change.status !== 'U' || !isWithinRoot(root, filePath)) {
          return null
        }

        const regular = yield* Effect.promise(() => isRegularNonSymlinkFile(filePath))
        if (!regular) return null

        const stat = yield* Effect.tryPromise({
          try: () => fs.stat(filePath),
          catch: () => new ConflictError({ message: 'Unable to read conflict file.' }),
        })
        if (stat.size > MAX_CONFLICT_FILE_BYTES) return null

        const entries = yield* readEntries(root, change)
        if (
          entries.length === 0 ||
          entries.split('\0').some((s) => s.length > 0 && !s.startsWith('100'))
        ) {
          return null
        }

        const bytes = yield* Effect.tryPromise({
          try: () => fs.readFile(filePath),
          catch: () => new ConflictError({ message: 'Unable to read conflict file.' }),
        })

        if (bytes.includes(0)) return null

        const text = decodeStrictUtf8(bytes)
        if (text === null) return null

        const doc = yield* Effect.try({
          try: () => parseConflictDocument(text),
          catch: (e) =>
            new ConflictError({ message: e instanceof Error ? e.message : String(e) }),
        })

        if (doc.blocks.length === 0) return null

        return {
          path: change.path,
          text: doc.text,
          blocks: [...doc.blocks],
          entries,
          originalHash: sha256(bytes),
        }
      })

    const save = (
      root: string,
      change: Change,
      choices: readonly Resolution[],
      entries: string,
      originalHash: string,
    ): Effect.Effect<void, GitError | ConflictError> =>
      Effect.gen(function* () {
        const filePath = path.join(root, change.path)
        if (!isWithinRoot(root, filePath)) {
          return yield* Effect.fail(new ConflictError({ message: 'The conflict file moved.' }))
        }

        const regularBefore = yield* Effect.promise(() => isRegularNonSymlinkFile(filePath))
        if (!regularBefore) {
          return yield* Effect.fail(new ConflictError({ message: 'The conflict file moved.' }))
        }

        const originalBytes = yield* Effect.tryPromise({
          try: () => fs.readFile(filePath),
          catch: () => new ConflictError({ message: 'The conflict file moved.' }),
        })

        if (sha256(originalBytes) !== originalHash) {
          return yield* Effect.fail(
            new ConflictError({
              message: 'Conflict changed externally. Reopen the file to review it.',
            }),
          )
        }

        const decoded = decodeStrictUtf8(originalBytes)
        if (decoded === null) {
          return yield* Effect.fail(new ConflictError({ message: 'Invalid UTF-8 conflict file.' }))
        }

        const resolvedText = yield* Effect.try({
          try: () => applyConflictResolutions(parseConflictDocument(decoded), choices),
          catch: (e) =>
            new ConflictError({ message: e instanceof Error ? e.message : String(e) }),
        })

        const hasBom =
          originalBytes.length >= 3 &&
          originalBytes[0] === 0xef &&
          originalBytes[1] === 0xbb &&
          originalBytes[2] === 0xbf
        const outBytes = Buffer.from(hasBom ? `\uFEFF${resolvedText}` : resolvedText, 'utf8')

        const tempDir = yield* Effect.tryPromise({
          try: () => fs.mkdtemp(path.join(path.dirname(filePath), '.git-bro-')),
          catch: (e) => new ConflictError({ message: String(e) }),
        })

        try {
          const tempFile = path.join(tempDir, 'result')
          yield* Effect.tryPromise({
            try: async () => {
              await fs.copyFile(filePath, tempFile)
              const handle = await fs.open(tempFile, 'w')
              try {
                await handle.writeFile(outBytes)
                await handle.sync()
              } finally {
                await handle.close()
              }
            },
            catch: (e) => new ConflictError({ message: String(e) }),
          })

          const currentEntries = yield* readEntries(root, change)
          const stillRegular = yield* Effect.promise(() => isRegularNonSymlinkFile(filePath))
          const currentBytes = yield* Effect.tryPromise({
            try: () => fs.readFile(filePath),
            catch: () => new ConflictError({ message: 'The conflict file moved.' }),
          })

          if (currentEntries !== entries || !stillRegular || sha256(currentBytes) !== originalHash) {
            return yield* Effect.fail(
              new ConflictError({
                message: 'Conflict changed externally. Reopen the file to review it.',
              }),
            )
          }

          yield* Effect.tryPromise({
            try: () => fs.rename(tempFile, filePath),
            catch: (e) => new ConflictError({ message: String(e) }),
          })
        } finally {
          yield* Effect.promise(() => fs.rm(tempDir, { recursive: true, force: true }))
        }

        yield* git.run(root, ['add', '--pathspec-from-file=-', '--pathspec-file-nul'], {
          input: `${change.path}\0`,
        })
      })

    return { read, save }
  }),
)
