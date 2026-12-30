export interface DesktopBootstrap {
  readonly serverUrl: string
  readonly token: string
  readonly initialPath: string | null
  readonly platform: string
}

export interface DesktopBridge {
  readonly getBootstrap: () => Promise<DesktopBootstrap>
  readonly pickDirectory: (options: {
    title: string
    buttonLabel: string
  }) => Promise<string | null>
  readonly setZoomFactor: (factor: number) => void
  readonly getPathForFile: (file: File) => string
}

declare global {
  interface Window {
    git3Desktop?: DesktopBridge
  }
}

export function getDesktopBridge(): DesktopBridge | null {
  return typeof window !== 'undefined' ? (window.git3Desktop ?? null) : null
}

let cachedBootstrap: DesktopBootstrap | null = null

export async function loadBootstrap(): Promise<DesktopBootstrap> {
  if (cachedBootstrap) return cachedBootstrap

  const bridge = getDesktopBridge()
  if (bridge) {
    cachedBootstrap = await bridge.getBootstrap()
    return cachedBootstrap
  }

  // Fallback for standalone Vite browser development
  const params = new URLSearchParams(window.location.search)
  cachedBootstrap = {
    serverUrl:
      (import.meta.env.VITE_SERVER_URL as string | undefined) ?? 'http://127.0.0.1:3847',
    token: (import.meta.env.VITE_SERVER_TOKEN as string | undefined) ?? '',
    initialPath: params.get('repo'),
    platform: navigator.platform.toLowerCase().includes('mac') ? 'darwin' : 'linux',
  }
  return cachedBootstrap
}

export function isMacPlatform(platform: string): boolean {
  return platform === 'darwin'
}

export function shortcutLabel(key: string) {
  return cachedBootstrap?.platform === 'darwin' ? `⌘ ${key}` : `Ctrl+${key}`
}
