import { notify } from '../state/toast-store'

export function basename(filePath: string): string {
  const parts = filePath.split(/[\\/]/).filter(Boolean)
  return parts[parts.length - 1] ?? filePath
}

export function posixBasename(filePath: string): string {
  const idx = filePath.lastIndexOf('/')
  return idx >= 0 ? filePath.slice(idx + 1) : filePath
}

export function posixDirname(filePath: string): string {
  const idx = filePath.lastIndexOf('/')
  return idx >= 0 ? filePath.slice(0, idx) : '.'
}

export async function copyText(text: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)

    return
  }

  const previous = document.activeElement
  const el = document.createElement('textarea')
  el.value = text
  el.style.position = 'fixed'
  el.style.opacity = '0'
  document.body.appendChild(el)

  try {
    el.select()

    if (!document.execCommand('copy')) throw new Error('Clipboard unavailable')
  } finally {
    el.remove()

    if (previous instanceof HTMLElement) previous.focus({ preventScroll: true })
  }
}

export async function copyWithNotice(text: string, success = 'Copied to clipboard') {
  try {
    await copyText(text)
    notify(success)
  } catch {
    notify(
      new Error(
        'Couldn’t copy to the clipboard. Check clipboard permissions and try again.',
      ),
    )
  }
}
