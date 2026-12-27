import { $ } from 'execa';
import { updateTray } from '../modules/tray';

let diskSpace = '' // not ready
let diskCompact = ''
let diskDetail = ''

setInterval(updateSpace, 1000*15)
updateSpace()

export function getDiskSpace() {
  return diskSpace
}

export function getDiskCompact() {
  return diskCompact
}

export function getDiskDetail() {
  return diskDetail
}

async function updateSpace() {
  try {
    const {stdout} = await $`df -kP`; // KB & simpler output
    const lines = stdout.trim().split(/\s*\n+\s*/)

    // find main line & fields
    let mainFields = null
    let maxUsed = -1
    for (const line of lines) {
      const fields = line.split(/\s+/)
      if (fields.length) {
        // Filesystem     1024-blocks      Used Available Capacity  Mounted on
        // /dev/disk1s5s1  489620264  30113008  21751568    59%    /
        const used = Number(fields[2])
        if (used > maxUsed) {
           maxUsed = used
           mainFields = fields
        }
      }
    }
    if (!mainFields) throw new Error('mainFields not found')

    // get remaining space
    const available = Number(mainFields[3])
    const total = maxUsed + available
    const percent = (available / total * 100).toFixed(1) + '%'
    const avail = available < 1024 ? `${available.toFixed(1)}K` :
        available < 1024*1024 ? `${(available/1024).toFixed(1)}M` :
        `${(available/1024/1024).toFixed(1)}G`
    diskSpace = ` ${avail}, ${percent}`
    diskCompact = `${avail} (${percent})`
    diskDetail = `${(available / 1024 / 1024).toFixed(1)} GB available (${percent} free)`
    console.log('diskSpace', diskSpace)
    updateTray()
  } catch (e) {
    console.error('df failed', e)
  }
}
