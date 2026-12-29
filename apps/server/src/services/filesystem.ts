import fs from 'node:fs/promises'
import path from 'node:path'
import { Context, Effect, Layer } from 'effect'

export interface FilesystemServiceApi {
  readonly resolveDroppedPaths: (paths: readonly string[]) => Effect.Effect<string[]>
  readonly pathExists: (targetPath: string) => Effect.Effect<boolean>
}

export class FilesystemService extends Context.Tag('FilesystemService')<
  FilesystemService,
  FilesystemServiceApi
>() {}

export const FilesystemServiceLive = Layer.succeed(FilesystemService, {
  resolveDroppedPaths: (paths) =>
    Effect.promise(async () => {
      const directories = new Set<string>()

      for (const candidate of paths) {
        if (!path.isAbsolute(candidate)) continue
        try {
          const stat = await fs.stat(candidate)
          if (stat.isDirectory() && path.basename(candidate) !== '.git') {
            directories.add(candidate)
          } else if (stat.isFile() || stat.isDirectory()) {
            directories.add(path.dirname(candidate))
          }
        } catch {
          // Ignore non-existent paths.
        }
      }

      return Array.from(directories)
    }),
  pathExists: (targetPath) =>
    Effect.promise(async () => {
      try {
        await fs.access(targetPath)
        return true
      } catch {
        return false
      }
    }),
})
