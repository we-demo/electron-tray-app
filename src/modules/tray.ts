import { app, autoUpdater, Tray, Menu, MenuItemConstructorOptions, nativeTheme } from 'electron'
import * as path from 'path'
import { getUpdateAvailable } from '../auto-updater'
import { getDiskCompact, getDiskDetail } from '../plugins/disk'
import { getMemoryCompact, getMemoryDetail } from '../plugins/memory'

const assetPath = app.isPackaged ? process.resourcesPath : path.join(__dirname, '..', '..', 'assets')

let tray: Tray | null = null

function trayIconPath() {
  const updateAvailable = getUpdateAvailable()
  return nativeTheme.shouldUseDarkColors
    ? updateAvailable
      ? path.join(assetPath, 'iconDarkUpdateTemplate.png')
      : path.join(assetPath, 'iconDarkTemplate.png')
    : updateAvailable
    ? path.join(assetPath, 'iconUpdateTemplate.png')
    : path.join(assetPath, 'iconTemplate.png')
}

function buildMenu() {
  const updateAvailable = getUpdateAvailable()
  const updateItems: MenuItemConstructorOptions[] = [
    { label: 'An update is available', enabled: false },
    {
      label: 'Restart to update',
      click: () => autoUpdater.quitAndInstall(),
    },
    { type: 'separator' },
  ]

  const detailItems: MenuItemConstructorOptions[] = [
    { label: `Disk: ${getDiskDetail() || '...'}`, enabled: false },
    { label: `Memory: ${getMemoryDetail() || '...'}`, enabled: false },
    { type: 'separator' },
  ]

  return Menu.buildFromTemplate([
    ...(updateAvailable ? updateItems : []),
    ...detailItems,
    { role: 'quit', label: 'Quit', accelerator: 'Command+Q' },
  ])
}

export function updateTray() {
  if (!tray) {
    tray = new Tray(trayIconPath())
    tray.on('click', () => tray?.popUpContextMenu(buildMenu()))
    tray.on('right-click', () => tray?.popUpContextMenu(buildMenu()))
    nativeTheme.on('updated', updateTray)
  }

  const updateAvailable = getUpdateAvailable()
  const parts: string[] = []
  const diskCompact = getDiskCompact()
  const memoryCompact = getMemoryCompact()
  if (diskCompact) parts.push(`D ${diskCompact}`)
  if (memoryCompact) parts.push(`M ${memoryCompact}`)

  tray.setToolTip(
    updateAvailable
      ? 'An update is available'
      : [getDiskDetail() && `Disk: ${getDiskDetail()}`, getMemoryDetail() && `Memory: ${getMemoryDetail()}`]
          .filter(Boolean)
          .join('\n')
  )
  tray.setTitle(parts.length ? parts.join(' ') : '...', { fontType: 'monospacedDigit' })
  tray.setImage(trayIconPath())
}
