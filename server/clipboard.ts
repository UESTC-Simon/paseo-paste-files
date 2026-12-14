import { execFile } from "node:child_process";
import { mkdtemp, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, extname, join } from "node:path";
import { promisify } from "node:util";
import type { ClipboardFile } from "../shared/protocol";

const execFileAsync = promisify(execFile);

const MAX_STAGE_BYTES = 50 * 1024 * 1024;

export function guessMimeType(filePath: string): string {
  const ext = extname(filePath).slice(1).toLowerCase();
  switch (ext) {
    case "docx":
      return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    case "xlsx":
      return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    case "pptx":
      return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
    case "pdf":
      return "application/pdf";
    case "html":
    case "htm":
      return "text/html";
    case "md":
    case "markdown":
      return "text/markdown";
    case "txt":
    case "log":
      return "text/plain";
    case "json":
      return "application/json";
    case "csv":
      return "text/csv";
    case "zip":
      return "application/zip";
    case "png":
      return "image/png";
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "gif":
      return "image/gif";
    case "webp":
      return "image/webp";
    case "svg":
      return "image/svg+xml";
    case "py":
      return "text/x-python";
    case "ts":
    case "tsx":
      return "text/typescript";
    case "js":
    case "jsx":
      return "text/javascript";
    default:
      return "application/octet-stream";
  }
}

async function readWindowsClipboardPaths(): Promise<string[]> {
  const script = [
    "[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)",
    "Add-Type -AssemblyName System.Windows.Forms",
    "$list = [System.Windows.Forms.Clipboard]::GetFileDropList()",
    "if ($list -and $list.Count -gt 0) { ConvertTo-Json -InputObject @($list) -Compress } else { '[]' }",
  ].join("; ");

  const { stdout } = await execFileAsync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-STA", "-Command", script],
    {
      encoding: "utf8",
      timeout: 5000,
      maxBuffer: 1024 * 1024,
      windowsHide: true,
    },
  );
  const trimmed = stdout.trim();
  if (!trimmed) return [];
  const parsed: unknown = JSON.parse(trimmed);
  if (typeof parsed === "string") return [parsed];
  if (Array.isArray(parsed)) return parsed.filter((v): v is string => typeof v === "string" && v.length > 0);
  return [];
}

async function readMacClipboardPaths(): Promise<string[]> {
  const { stdout } = await execFileAsync(
    "osascript",
    ["-e", "try\nPOSIX path of (the clipboard as «class furl»)\nend try"],
    { encoding: "utf8", timeout: 4000 },
  );
  return stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

async function readLinuxClipboardPaths(): Promise<string[]> {
  for (const [cmd, args] of [
    ["wl-paste", ["-t", "text/uri-list"]],
    ["xclip", ["-o", "-selection", "clipboard", "-t", "text/uri-list"]],
  ] as const) {
    try {
      const { stdout } = await execFileAsync(cmd, [...args], { encoding: "utf8", timeout: 3000 });
      const paths = stdout
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.startsWith("file://"))
        .map((uri) => decodeURIComponent(uri.replace(/^file:\/\/(?:localhost)?/i, "")));
      if (paths.length > 0) return paths;
    } catch {
      // Try next clipboard utility.
    }
  }
  return [];
}

export async function readOsClipboardFiles(): Promise<ClipboardFile[]> {
  let rawPaths: string[] = [];
  try {
    if (process.platform === "win32") {
      rawPaths = await readWindowsClipboardPaths();
    } else if (process.platform === "darwin") {
      rawPaths = await readMacClipboardPaths();
    } else {
      rawPaths = await readLinuxClipboardPaths();
    }
  } catch {
    return [];
  }

  const results: ClipboardFile[] = [];
  for (const filePath of rawPaths) {
    const info = await stat(filePath).catch(() => null);
    if (!info) continue;
    results.push({
      path: filePath,
      name: basename(filePath) || filePath,
      size: info.isDirectory() ? 0 : info.size,
      mimeType: info.isDirectory() ? "inode/directory" : guessMimeType(filePath),
      isDirectory: info.isDirectory(),
    });
  }
  return results;
}

function sanitizeFilename(name: string): string {
  const base = basename(name).replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").trim();
  return base || "pasted-file";
}

export async function stageUploadedFiles(
  uploads: readonly { name: string; mimeType?: string; base64: string }[],
): Promise<ClipboardFile[]> {
  const results: ClipboardFile[] = [];
  for (const upload of uploads) {
    const buffer = Buffer.from(upload.base64, "base64");
    if (buffer.byteLength > MAX_STAGE_BYTES) {
      throw new Error(`File "${upload.name}" exceeds 50 MB limit.`);
    }
    const safeName = sanitizeFilename(upload.name);
    // Keep each upload private and preserve distinct files with the same name.
    const stageDir = await mkdtemp(join(tmpdir(), "paseo-pasted-"));
    const targetPath = join(stageDir, safeName);
    await writeFile(targetPath, buffer, { flag: "wx", mode: 0o600 });
    results.push({
      path: targetPath,
      name: safeName,
      size: buffer.byteLength,
      mimeType: upload.mimeType || guessMimeType(safeName),
      isDirectory: false,
    });
  }
  return results;
}
