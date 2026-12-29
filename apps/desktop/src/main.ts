import crypto from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { app, BrowserWindow, dialog, ipcMain, Menu } from 'electron'
import { startServer, type RunningServer } from '@git-bro/server'
import { IPC_CHANNELS, type DesktopBootstrap, type PickDirectoryOptions } from './ipc-channels.js'
import { readInitialWindowSize } from './window-scale.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

let server: RunningServer | null = null
let mainWindow: BrowserWindow | null = null

function resolveInitialCliPath(): string | null {
  const args = process.argv.slice(app.isPackaged ? 1 : 2)
  const candidate = args.find((arg) => !arg.startsWith('-'))
  return candidate ? path.resolve(candidate) : null
}

function setupAppMenu() {
  if (process.platform === 'darwin') {
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        { role: 'appMenu' },
        { role: 'editMenu' },
        { role: 'windowMenu' },
      ]),
    )
  } else {
    Menu.setApplicationMenu(null)
  }
}

async function createWindow() {
  const { width, height } = await readInitialWindowSize()
  const iconPath = path.resolve(__dirname, '../assets/icon.png')

  mainWindow = new BrowserWindow({
    width,
    height,
    minWidth: 520,
    minHeight: 420,
    title: 'Git Bro',
    icon: iconPath,
    backgroundColor: '#17181b',
    show: false,
    webPreferences: {
      preload: path.resolve(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  })

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show()
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  const devUrl = process.env.GIT_BRO_WEB_URL
  if (devUrl) {
    await mainWindow.loadURL(devUrl)
  } else {
    const indexHtml = path.resolve(__dirname, '../../web/dist/index.html')
    await mainWindow.loadFile(indexHtml)
  }
}

async function bootstrap() {
  await app.whenReady()
  setupAppMenu()

  const token = crypto.randomBytes(24).toString('hex')
  server = await startServer({ host: '127.0.0.1', port: 0, token })
  const initialPath = resolveInitialCliPath()

  ipcMain.handle(
    IPC_CHANNELS.getBootstrap,
    (): DesktopBootstrap => ({
      serverUrl: server!.url,
      token,
      initialPath,
      platform: process.platform,
    }),
  )

  ipcMain.handle(IPC_CHANNELS.pickDirectory, async (event, options: PickDirectoryOptions) => {
    const owner = BrowserWindow.fromWebContents(event.sender) ?? mainWindow
    const dialogOptions: Electron.OpenDialogOptions = {
      title: options.title,
      buttonLabel: options.buttonLabel,
      properties: ['openDirectory', 'createDirectory'],
    }
    const result = owner
      ? await dialog.showOpenDialog(owner, dialogOptions)
      : await dialog.showOpenDialog(dialogOptions)
    if (result.canceled || result.filePaths.length === 0) return null
    return result.filePaths[0] ?? null
  })

  await createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createWindow()
    }
  })
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', () => {
  void server?.close()
})

void bootstrap()
