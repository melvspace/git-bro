export const IPC_CHANNELS = {
  getBootstrap: 'git3:get-bootstrap',
  pickDirectory: 'git3:pick-directory',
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
