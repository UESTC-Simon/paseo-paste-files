Paste files attaches copied files to a Paseo draft. You can also search the clipboard attachment picker by file name or path.

## How it works

A paste in the web or desktop composer checks the daemon clipboard for file paths when the paste contains non-image files or has neither files nor plain text. If no paths attach, files exposed by the browser are uploaded to the daemon. Text alone and supported raster images pasted on their own keep the usual Paseo behavior.

## Requirements

The app and daemon require Paseo 0.17.3 or later. Clipboard lookup needs a desktop session and Windows PowerShell on Windows, osascript on macOS, or wl-paste or xclip on Linux. There are no plugin settings or accounts. The paste listener does not run on native mobile clients.

## Data access and limits

Pasting or searching the picker can return file and directory paths, names, types and sizes from the daemon to the client. A remote daemon may have different clipboard contents. Check the selected paths before sending.

Browser uploads transfer file contents at paste time, up to 50 MiB per file. Copies remain in the daemon's temporary directory until removed by the user or the system. Sending the draft includes attachment metadata and paths in the prompt to the agent provider. The agent may read the referenced files and return contents in tool results.
