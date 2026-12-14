import { readFile, rm, rmdir, stat } from "node:fs/promises";
import { dirname } from "node:path";
import { expect, it } from "vitest";
import { stageUploadedFiles } from "./clipboard";

it("keeps same-name uploads separate and restricts POSIX file permissions", async () => {
  const files = await stageUploadedFiles(["one", "two"].map((text) => ({
    name: "report.txt",
    base64: Buffer.from(text).toString("base64"),
  })));
  try {
    expect(files.map((f) => f.name)).toEqual(["report.txt", "report.txt"]);
    expect(await Promise.all(files.map((f) => readFile(f.path, "utf8")))).toEqual(["one", "two"]);
    if (process.platform !== "win32") {
      for (const file of files) expect((await stat(file.path)).mode & 0o077).toBe(0);
    }
  } finally {
    for (const file of files) {
      await rm(file.path);
      await rmdir(dirname(file.path));
    }
  }
});
