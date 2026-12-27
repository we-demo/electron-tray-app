# 菜单栏增加可用内存展示方案

## 背景与现状

原实现只在 macOS 菜单栏（状态栏）展示磁盘可用空间：

- `src/plugins/disk.ts`：每 15 秒通过 `execa` 执行 `df -kP`，找出已用块数最多的文件系统，计算可用容量（如 `21.3G`）与百分比（如 `4.4%`），并调用 `updateTray()`。
- `src/modules/tray.ts`：通过 `tray.setTitle(' ' + diskSpace)` 把文本显示在菜单栏图标右侧，下拉菜单只有更新提示和 `Quit`。

目标：在菜单栏同时展示可用内存的大小及百分比，保持轻量、原生观感，不新增原生依赖。

## 1. 内存数据获取口径

macOS 上不能直接用 Node 的 `os.freemem()`：它只统计完全空闲页（`Pages free`），不含可回收缓存（inactive / purgeable），会严重低估可用内存（例如 8GB 机器内存压力良好时，`freemem` 可能只显示约 1GB）。

候选口径：

- **方案 A（本次采用）：`memory_pressure -Q`**
  - 输出单行：`System-wide memory free percentage: 57%`。
  - 该百分比是 macOS 系统级内存压力可用率，语义贴近系统可用余量。
  - 可用容量换算：`availableBytes = os.totalmem() * percent / 100`。`os.totalmem()`（即 `hw.memsize`）在进程生命周期内不变，只在启动时读取一次。
  - 只需正则解析一个百分比数字，健壮且无额外依赖。
- 备选：`vm_stat`
  - 可用页 ≈ `free + inactive + speculative`，乘页大小得到可用字节数再算百分比。
  - 字节数口径更直接，但要解析多行字段和页大小，实现稍复杂。

刷新策略：磁盘与内存分开轮询。磁盘 15 秒一次；内存变化快，5 秒一次，单次命令开销仅几毫秒。

## 2. 代码结构与细节优化

- 新增 `src/plugins/memory.ts`，与 `src/plugins/disk.ts` 对称：定时轮询、缓存格式化字符串、更新后调用 `updateTray()`，同时导出紧凑文本与详情文本供菜单使用。
- 异步轮询统一加 `try/catch`，避免命令失败产生未处理的 Promise rejection（`disk.ts` 原实现一并补上）。
- `tray.setTitle(title, { fontType: 'monospacedDigit' })`：使用等宽数字，避免数值变化导致菜单栏图标左右抖动。
- 下拉菜单不在每次轮询时重建：改为监听托盘 `click` / `right-click`，在弹出瞬间调用 `tray.popUpContextMenu(buildMenu())`。这样既能保证详情数字是最新的，又不会在菜单打开时被 5 秒定时器刷掉或闪烁。`updateTray()` 只负责更新标题、tooltip 和图标。

## 3. UI 方案

macOS 菜单栏为单色模板图标风格，不建议在标题中混用彩色 emoji（如 💾🧠），以免视觉突兀。

| 方案 | 状态栏效果示例 | 优点 | 代价 |
|---|---|---|---|
| **A. 纯文本紧凑拼接（本次先执行）** | `D 21.3G (4.4%) M 4.5G (57%)` | 改动最小、零资源文件，容量和百分比同屏可见，等宽数字不抖动 | 约占 26 个字符宽（约 160pt），宽于纯图标 |
| B. 自定义单色模板图标 + 文字 | 磁盘/内存小图标 + 数字，随深浅色自动反色 | 最原生、好看 | 需用 `nativeImage` 由 SVG dataURL 生成图标并开启 `setTemplateImage(true)`，工作量中等 |
| C. 状态栏只显示一项或纯图标 | 仅内存或仅图标 | 最省菜单栏空间 | 另一项需展开菜单或悬停查看 |

方案 A 配套体验细节：

1. 状态栏标题：`D <磁盘可用> (<磁盘百分比>) M <内存可用> (<内存百分比>)`，即 `D 21.3G (4.4%) M 4.5G (57%)`；某一项数据尚未就绪时先显示已就绪部分，都未就绪显示 `...`。
2. 下拉菜单顶部展示完整详情（只读）：
   - `Disk: 21.3 GB available (4.4% free)`
   - `Memory: 4.5 GB available (57% free)`
3. `tray.setToolTip(...)` 同步显示上述完整信息，鼠标悬停即可查看。

## 4. 本次构建与部署记录（2026-12-27）

- **Node 版本要求**：本机默认 Node 24 下，`electron-packager` 使用的 `extract-zip@2.0.1` 解压 Electron zip 会卡死（表现为卡在 `Copying files` 后以退出码 0 静默退出）。需使用 Node 20 打包：
  ```sh
  export PATH="$HOME/.nvm/versions/node/v20.12.1/bin:$PATH"
  ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/" ./node_modules/.bin/electron-forge package --arch universal
  codesign --deep --force --verbose --sign - out/Tray-darwin-universal/Tray.app
  ```
- **依赖安装注意**：本机 PATH 上的 `yarn` 是 Yarn 4/Corepack 包装器，且 `$HOME/package.json` 含 `packageManager: pnpm@...` 会让 Yarn 1 报错。本次使用 Yarn 1.22.22（`--frozen-lockfile`）安装，未改动 `package.json` 和 `yarn.lock`。
- **部署位置与备份**：
  - 原 App 已备份为 `/Applications/Tray.app.bak-20261227`（去掉 `.app` 后缀，避免 LaunchServices 误索引）。
  - 新 App 已 ad-hoc 签名（`codesign --verify --deep --strict` 通过）并替换到 `/Applications/Tray.app`。
- **开机启动项**：无需手动操作。Electron 25 使用 `LSSharedFileListInsertItemURL` 登记登录项；`src/index.ts` 每次启动都会调用 `app.setLoginItemSettings({ openAtLogin: true })` 重新登记，且 App 路径 `/Applications/Tray.app`、Bundle ID `com.electron.tray` 均未变。替换后已通过 `osascript`（登录项列表含 `Tray`，路径 `/Applications/Tray.app`）和 `sfltool dumpbtm`（`Disposition: [enabled, allowed]`）确认生效。
