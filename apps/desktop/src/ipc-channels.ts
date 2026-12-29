export const IPC_CHANNELS = {
  getBootstrap: 'git-bro:get-bootstrap',
  pickDirectory: 'git-bro:pick-directory',
} as const

export interface DesktopBootstrap {
  readonly serverUrl: string
  readonly token: string
  readonly initialPath: string | null
  readonly platform: string
}

export interface PickDirectoryOptions {
  readonly title: string
  readonly buttonLabel: string
}
