import { describe, it, expect } from "vitest";
import sharp from "sharp";
import { normalizeCover, readCoverUpload } from "../apps/web/lib/covers";
describe("Cover upload validation", () => {
  it("decodes and normalizes a valid raster image to a bounded WebP", async () => {
    const input = await sharp({
      create: { width: 640, height: 480, channels: 3, background: "#226644" },
    })
      .png()
      .toBuffer();
    const output = await normalizeCover(input);
    const meta = await sharp(output).metadata();
    expect(meta.format).toBe("webp");
    expect([meta.width, meta.height]).toEqual([1200, 675]);
    expect(meta.exif).toBeUndefined();
  });
  it("rejects SVG, corrupt data and oversized payloads", async () => {
    await expect(
      normalizeCover(
        Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"/>',
        ),
      ),
    ).rejects.toThrow();
    await expect(normalizeCover(Buffer.from("not an image"))).rejects.toThrow();
    await expect(
      normalizeCover(Buffer.alloc(8 * 1024 * 1024 + 1)),
    ).rejects.toThrow();
  });
  it("enforces stream limit even when content-length is missing", async () => {
    const request = new Request("http://localhost/upload", {
      method: "POST",
      headers: { "Content-Type": "image/png" },
      body: Buffer.alloc(8 * 1024 * 1024 + 1),
    });
    await expect(readCoverUpload(request)).rejects.toThrow("8 MB");
  });
});
