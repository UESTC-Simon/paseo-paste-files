# Paste files for Paseo

Copy a report, spreadsheet or set of files in a file manager and attach them to a draft without dragging between windows.

## Installation

Enable trusted plugins on the target Paseo daemon and review the source before installing. Plugins run without a sandbox.

```sh
paseo plugin add github:UESTC-Simon/paseo-paste-files
```

## Usage

1. Copy a file in Explorer, Finder or a Linux file manager.
2. Focus the intended Paseo composer and press **Ctrl+V** (**Cmd+V** on macOS).
3. Check the attachment names and paths before sending. You can also search the daemon clipboard by name or path in the **剪贴板文件** attachment picker.

Text-only pastes and raster-image-only pastes follow Paseo's usual behavior.

## Compatibility and privacy

Use Paseo 0.17.3 or later on both app and daemon. The paste listener needs a web or desktop composer. The daemon reads file references using Windows PowerShell, macOS `osascript` or Linux `wl-paste` / `xclip` in a graphical session.

**On a remote connection, the daemon clipboard can differ from yours.** Its files take priority. If no daemon paths attach, browser files are uploaded to the daemon's temporary directory at paste time, up to 50 MiB each. Removing a draft does not delete those copies. Paths are included in the message sent to the agent. See [data access and limits](OVERVIEW.md).

## 中文说明

在文件管理器复制文件后，聚焦 Paseo 输入框并按 Ctrl+V，macOS 使用 Cmd+V。插件优先读取守护进程所在机器的剪贴板，远程使用时请核对附件路径。浏览器回退上传的临时副本不会随草稿删除。

## Development

From a checkout with Node.js 22.13+ and npm, run `npm ci --ignore-scripts`, `npm run typecheck` and `npm test`.

## License

[MIT](LICENSE) © 2026 Shiteng Lu.
