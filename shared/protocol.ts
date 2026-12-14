import { defineAttachmentSource, defineRpc, PluginAttachmentItemSchema, PluginAttachmentSearchPayloadSchema } from "@getpaseo/plugin";
import { z } from "zod";

export const clipboardFileSchema = z.object({
  path: z.string().min(1),
  name: z.string().min(1),
  size: z.number().nonnegative(),
  mimeType: z.string(),
  isDirectory: z.boolean(),
});

export type ClipboardFile = z.infer<typeof clipboardFileSchema>;

export const readClipboardFilesRpc = defineRpc({
  name: "paste-files.read-clipboard",
  input: z.object({}),
  output: z.object({
    files: z.array(clipboardFileSchema),
  }),
});

export const stageUploadedFilesRpc = defineRpc({
  name: "paste-files.stage-files",
  input: z.object({
    files: z.array(
      z.object({
        name: z.string().min(1),
        mimeType: z.string().optional(),
        base64: z.string(),
      }),
    ).min(1),
  }),
  output: z.object({
    files: z.array(clipboardFileSchema),
  }),
});

export const searchClipboardFilesRpc = defineRpc({
  name: "paste-files.search-clipboard",
  input: z.object({
    query: z.string().optional(),
  }),
  output: PluginAttachmentSearchPayloadSchema,
});

export const pastedFileAttachmentSource = defineAttachmentSource({
  id: "pasted-file",
  title: "剪贴板文件",
  icon: "Paperclip",
  pickerTitle: "粘贴剪贴板文件",
  searchPlaceholder: "筛选剪贴板中的文件...",
  search: searchClipboardFilesRpc,
});

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function toFileUrl(filePath: string): string {
  const normalized = filePath.replace(/\\/g, "/");
  const prefixed = /^[A-Za-z]:\//.test(normalized)
    ? `/${normalized}`
    : normalized.startsWith("/")
      ? normalized
      : `/${normalized}`;
  const encoded = prefixed
    .split("/")
    .map((segment, index) => (index === 1 && /^[A-Za-z]:$/.test(segment) ? segment : encodeURIComponent(segment)))
    .join("/");
  return `file://${encoded}`;
}

export function buildAttachmentItem(file: ClipboardFile): z.output<typeof PluginAttachmentItemSchema> {
  const sizeLabel = file.isDirectory ? "文件夹" : formatFileSize(file.size);
  const id = `paste:${file.path}:${file.size}`;
  const escapedPath = file.path.replace(/"/g, "&quot;");
  const escapedName = file.name.replace(/"/g, "&quot;");
  const text = file.isDirectory
    ? `<attached-directory path="${escapedPath}" name="${escapedName}" />`
    : `<attached-file path="${escapedPath}" name="${escapedName}" mime="${file.mimeType}" size="${file.size}" />`;

  return {
    id,
    identifier: file.name,
    title: file.name,
    subtitle: `${sizeLabel} · ${file.path}`,
    url: toFileUrl(file.path),
    text,
    resourceType: file.isDirectory ? "directory" : "file",
  };
}
