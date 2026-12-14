import type { PluginClientContext, PluginComposer } from "@getpaseo/plugin/client";
import { useComposer } from "@getpaseo/plugin/client";
import { useEffect } from "react";
import {
  buildAttachmentItem,
  pastedFileAttachmentSource,
  readClipboardFilesRpc,
  stageUploadedFilesRpc,
  type ClipboardFile,
} from "./shared/protocol";
import { startPasteFilesBridge, type BrowserUploadFile } from "./client/web";

const mountedComposers = new Set<PluginComposer>();

function ComposerTracker() {
  const composer = useComposer();
  useEffect(() => {
    mountedComposers.add(composer);
    return () => {
      mountedComposers.delete(composer);
    };
  }, [composer]);
  return null;
}

export default function contribute(client: PluginClientContext) {
  const removeSource = client.addAttachmentSource(pastedFileAttachmentSource);
  const removeTracker = client.addComposerItem({
    id: "paste-files-tracker",
    Component: ComposerTracker,
  });

  function resolveTargetComposer(): PluginComposer | null {
    const focused = client.composers({ focused: true })[0];
    if (focused) return focused;
    const list = Array.from(mountedComposers);
    return list.length > 0 ? list[list.length - 1]! : null;
  }

  function attachFiles(files: readonly ClipboardFile[]): boolean {
    if (files.length === 0) return false;
    const composer = resolveTargetComposer();
    if (!composer) return false;
    for (const file of files) {
      composer.addAttachment({
        sourceId: pastedFileAttachmentSource.id,
        item: buildAttachmentItem(file),
      });
    }
    return true;
  }

  const stopPasteBridge = startPasteFilesBridge({
    async onPasteFromOsClipboard() {
      const { files } = await client.rpc(readClipboardFilesRpc, {});
      return attachFiles(files);
    },
    async onPasteBrowserFiles(uploads: BrowserUploadFile[]) {
      const { files } = await client.rpc(stageUploadedFilesRpc, { files: uploads });
      attachFiles(files);
    },
  });

  return () => {
    stopPasteBridge();
    removeTracker();
    removeSource();
  };
}
