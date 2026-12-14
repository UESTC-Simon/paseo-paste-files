import { PluginAttachmentItemSchema } from "@getpaseo/plugin";
import { describe, expect, it } from "vitest";
import { buildAttachmentItem, formatFileSize, toFileUrl } from "./protocol";

describe("paste-files protocol helpers", () => {
  it("formats file sizes cleanly", () => {
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(2048)).toBe("2.0 KB");
    expect(formatFileSize(17 * 1024 * 1024)).toBe("17.0 MB");
  });

  it("converts Windows paths with Unicode characters to valid file:// URLs", () => {
    const url = toFileUrl("D:\\example\\示例报告 01.docx");
    expect(url.startsWith("file:///D:/example/")).toBe(true);
    expect(() => new URL(url)).not.toThrow();
  });

  it("builds valid PluginAttachmentItem payloads for files and directories", () => {
    const fileItem = buildAttachmentItem({
      path: "D:\\example\\实验报告.docx",
      name: "实验报告.docx",
      size: 1024 * 500,
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      isDirectory: false,
    });
    expect(() => PluginAttachmentItemSchema.parse(fileItem)).not.toThrow();
    expect(fileItem.title).toBe("实验报告.docx");
    expect(fileItem.text).toContain("D:\\example\\实验报告.docx");

    const dirItem = buildAttachmentItem({
      path: "D:\\example\\data",
      name: "data",
      size: 0,
      mimeType: "inode/directory",
      isDirectory: true,
    });
    expect(() => PluginAttachmentItemSchema.parse(dirItem)).not.toThrow();
    expect(dirItem.resourceType).toBe("directory");
  });
});
