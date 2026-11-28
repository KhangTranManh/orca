import { BrowserWindow } from 'electron'

/** Takes the star prompt down in every window. */
export function broadcastStarNagHide(): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) {
      win.webContents.send('star-nag:hide')
    }
  }
}
