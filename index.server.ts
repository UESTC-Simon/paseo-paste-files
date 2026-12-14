import type { PluginServerContext } from "@getpaseo/plugin/server";
import {
  buildAttachmentItem,
  readClipboardFilesRpc,
  searchClipboardFilesRpc,
  stageUploadedFilesRpc,
} from "./shared/protocol";
import { readOsClipboardFiles, stageUploadedFiles } from "./server/clipboard";

export default function contribute(server: PluginServerContext) {
  server.handle(readClipboardFilesRpc, async () => {
    const files = await readOsClipboardFiles();
    return { files };
  });

  server.handle(stageUploadedFilesRpc, async (input) => {
    const files = await stageUploadedFiles(input.files);
    return { files };
  });

  server.handle(searchClipboardFilesRpc, async (input) => {
    const query = (input.query ?? "").trim().toLowerCase();
    const files = await readOsClipboardFiles();
    const filtered = query
      ? files.filter(
          (f) => f.name.toLowerCase().includes(query) || f.path.toLowerCase().includes(query),
        )
      : files;
    return {
      items: filtered.map(buildAttachmentItem),
    };
  });

  return () => {};
}
