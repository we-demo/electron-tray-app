import * as os from 'os'
import { $ } from 'execa'
import { updateTray } from '../modules/tray'

const totalBytes = os.totalmem()
let compact = '' // not ready
let detail = ''

setInterval(updateMemory, 1000 * 5)
updateMemory()

export function getMemoryCompact() {
  return compact
}

export function getMemoryDetail() {
  return detail
}

async function updateMemory() {
  try {
    const { stdout } = await $`memory_pressure -Q`
    const match = stdout.match(/free percentage:\s*(\d+(?:\.\d+)?)%/)
    if (!match) return

    const percent = Number(match[1])
    const availBytes = (totalBytes * percent) / 100
    const availG = availBytes / 1024 ** 3
    const availText = `${availG.toFixed(1)}G`
    const percentText = `${percent}%`

    compact = `${availText} (${percentText})`
    detail = `${(availBytes / 1024 ** 3).toFixed(1)} GB available (${percentText} free)`
    updateTray()
  } catch (e) {
    console.error('memory_pressure failed', e)
  }
}
