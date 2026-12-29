import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Context, Effect, Layer } from 'effect'
import type { PreferencesMap, PreferenceValue } from '@git-bro/contracts'

export interface PreferencesServiceApi {
  readonly getAll: () => Effect.Effect<PreferencesMap>
  readonly save: (key: string, value: PreferenceValue) => Effect.Effect<PreferencesMap>
}

export class PreferencesService extends Context.Tag('PreferencesService')<
  PreferencesService,
  PreferencesServiceApi
>() {}

export function resolveDefaultDataDir(): string {
  if (process.env.GIT3_DATA_DIR) return process.env.GIT3_DATA_DIR
  if (process.env.GIT_BRO_DATA_DIR) return process.env.GIT_BRO_DATA_DIR
  const xdg = process.env.XDG_CONFIG_HOME
  if (xdg) return path.join(xdg, 'git3')
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', 'git3')
  }
  if (process.platform === 'win32' && process.env.APPDATA) {
    return path.join(process.env.APPDATA, 'git3')
  }
  return path.join(os.homedir(), '.config', 'git3')
}

export function makePreferencesServiceLive(dataDir = resolveDefaultDataDir()) {
  const filePath = path.join(dataDir, 'preferences.json')

  return Layer.effect(
    PreferencesService,
    Effect.promise(async () => {
      let values: Record<string, PreferenceValue> = {}
      try {
        const raw = await fs.readFile(filePath, 'utf8')
        const parsed = JSON.parse(raw) as unknown
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          for (const [k, v] of Object.entries(parsed)) {
            if (typeof v === 'number' || (Array.isArray(v) && v.every((x) => typeof x === 'string'))) {
              values[k] = v
            }
          }
        }
      } catch {
        // Fresh preferences file.
      }

      let writeChain: Promise<void> = Promise.resolve()

      const persist = (snapshot: Record<string, PreferenceValue>) => {
        writeChain = writeChain
          .then(async () => {
            await fs.mkdir(dataDir, { recursive: true })
            const temp = `${filePath}.${process.pid}.${Date.now()}.tmp`
            await fs.writeFile(temp, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8')
            await fs.rename(temp, filePath)
          })
          .catch(() => {
            // Keep running even if disk write fails.
          })
        return writeChain
      }

      return {
        getAll: () => Effect.sync(() => ({ ...values })),
        save: (key, value) =>
          Effect.promise(async () => {
            const stored = Array.isArray(value) ? [...value] : value
            values = { ...values, [key]: stored }
            await persist({ ...values })
            return { ...values }
          }),
      }
    }),
  )
}
