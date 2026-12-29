import { contextBridge, ipcRenderer, webFrame, webUtils } from 'electron'
import {
  IPC_CHANNELS,
  type DesktopBootstrap,
  type PickDirectoryOptions,
} from './ipc-channels.js'

const api = {
  getBootstrap: (): Promise<DesktopBootstrap> => ipcRenderer.invoke(IPC_CHANNELS.getBootstrap),
  pickDirectory: (options: PickDirectoryOptions): Promise<string | null> =>
    ipcRenderer.invoke(IPC_CHANNELS.pickDirectory, options),
  setZoomFactor: (factor: number): void => {
    webFrame.setZoomFactor(factor)
  },
  getPathForFile: (file: File): string => webUtils.getPathForFile(file),
}

contextBridge.exposeInMainWorld('gitBroDesktop', api)
