import fs from 'node:fs/promises'
import path from 'node:path'
import { resolveDefaultDataDir } from '@git-bro/server'

const MIN_SCALE = 70
const MAX_SCALE = 180

export async function readInitialWindowSize(): Promise<{ width: number; height: number }> {
  let percent = 100
  try {
    const file = path.join(resolveDefaultDataDir(), 'preferences.json')
    const raw = await fs.readFile(file, 'utf8')
    const parsed = JSON.parse(raw) as Record<string, unknown>
    if (typeof parsed.uiScale === 'number') {
      percent = Math.min(MAX_SCALE, Math.max(MIN_SCALE, parsed.uiScale))
    }
  } catch {
    // Use default scale when preferences are not yet saved.
  }

  return {
    width: Math.round((1280 * percent) / 100),
    height: Math.round((720 * percent) / 100),
  }
}
