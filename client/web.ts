// Web/Desktop-only paste listener for Paseo's chat composer, gated on Platform.OS === "web".
import { Platform } from "react-native";

interface FileLike {
  readonly name: string;
  readonly type: string;
  readonly size: number;
  arrayBuffer(): Promise<ArrayBuffer>;
}

interface DataTransferItemLike {
  readonly kind: string;
  readonly type: string;
  getAsFile(): FileLike | null;
}

interface ClipboardDataLike {
  readonly files?: ArrayLike<FileLike>;
  readonly items?: ArrayLike<DataTransferItemLike>;
  getData(format: string): string;
}

interface DomElementLike {
  closest?(selector: string): DomElementLike | null;
  parentElement?: DomElementLike | null;
}

interface PasteEventLike {
  readonly target: unknown;
  readonly clipboardData?: ClipboardDataLike | null;
  preventDefault(): void;
  stopPropagation(): void;
  stopImmediatePropagation(): void;
}

interface WebDocumentLike {
  addEventListener(type: "paste", listener: (event: PasteEventLike) => void, capture: boolean): void;
  removeEventListener(type: "paste", listener: (event: PasteEventLike) => void, capture: boolean): void;
}

export interface BrowserUploadFile {
  name: string;
  mimeType?: string;
  base64: string;
}

export interface PasteFilesBridgeOptions {
  onPasteFromOsClipboard(): Promise<boolean>;
  onPasteBrowserFiles(files: BrowserUploadFile[]): Promise<void>;
}

const COMPOSER_SELECTOR = '[data-testid="message-input-root"]';

function isInsideComposer(target: unknown): boolean {
  if (!target || typeof target !== "object") return false;
  const el = target as DomElementLike;
  if (typeof el.closest === "function") {
    return Boolean(el.closest(COMPOSER_SELECTOR));
  }
  if (el.parentElement && typeof el.parentElement.closest === "function") {
    return Boolean(el.parentElement.closest(COMPOSER_SELECTOR));
  }
  return false;
}

function collectClipboardFiles(clipboardData: ClipboardDataLike | null | undefined): FileLike[] {
  if (!clipboardData) return [];
  const collected: FileLike[] = [];
  if (clipboardData.files && clipboardData.files.length > 0) {
    for (let i = 0; i < clipboardData.files.length; i += 1) {
      const f = clipboardData.files[i];
      if (f) collected.push(f);
    }
    return collected;
  }
  if (clipboardData.items) {
    for (let i = 0; i < clipboardData.items.length; i += 1) {
      const item = clipboardData.items[i];
      if (item && item.kind === "file") {
        const f = item.getAsFile();
        if (f) collected.push(f);
      }
    }
  }
  return collected;
}

function isRasterImageFile(file: FileLike): boolean {
  if (file.type && /^image\/(png|jpeg|jpg|gif|webp|bmp|avif)$/i.test(file.type)) {
    return true;
  }
  return /\.(png|jpe?g|gif|webp|bmp|avif)$/i.test(file.name);
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  const btoaFn = (globalThis as { btoa?: (s: string) => string }).btoa;
  if (!btoaFn) throw new Error("btoa is unavailable in this environment");
  return btoaFn(binary);
}

export function startPasteFilesBridge(options: PasteFilesBridgeOptions): () => void {
  if (Platform.OS !== "web") return () => {};
  const doc = (globalThis as { document?: WebDocumentLike }).document;
  if (!doc) return () => {};

  const onPaste = (event: PasteEventLike) => {
    if (!isInsideComposer(event.target)) return;

    const clipboardData = event.clipboardData;
    const files = collectClipboardFiles(clipboardData);
    const plainText = clipboardData?.getData("text/plain") ?? "";

    // 1. Pure raster image paste (e.g. screenshot) -> let Paseo's native image paste handle it!
    if (files.length > 0 && files.every(isRasterImageFile)) {
      return;
    }

    // 2. Non-image files present in clipboardData.files -> intercept and attach!
    if (files.length > 0) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();

      void (async () => {
        // Prefer OS clipboard paths on local desktop so large files aren't duplicated unnecessarily.
        const attachedFromOs = await options.onPasteFromOsClipboard().catch(() => false);
        if (attachedFromOs) return;

        // Fallback for browser / remote host: upload bytes to daemon staging dir.
        const uploads: BrowserUploadFile[] = [];
        for (const file of files) {
          const buf = await file.arrayBuffer();
          uploads.push({
            name: file.name || "pasted-file",
            mimeType: file.type || undefined,
            base64: arrayBufferToBase64(buf),
          });
        }
        if (uploads.length > 0) {
          await options.onPasteBrowserFiles(uploads);
        }
      })().catch((error: unknown) => {
        console.error("[paste-files] Failed to attach pasted files:", error);
      });
      return;
    }

    // 3. No files in clipboardData AND no plain text -> typical Windows Explorer Ctrl+C (CF_HDROP)!
    // Check OS clipboard asynchronously and attach if files are present.
    if (!plainText) {
      void options.onPasteFromOsClipboard().catch((error: unknown) => {
        console.error("[paste-files] Failed to read OS clipboard files:", error);
      });
    }
  };

  doc.addEventListener("paste", onPaste, true);
  return () => {
    doc.removeEventListener("paste", onPaste, true);
  };
}
