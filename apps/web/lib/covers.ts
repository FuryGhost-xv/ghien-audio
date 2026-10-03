import sharp from "sharp";
import { createHash } from "node:crypto";
import { mkdtemp, writeFile, rm, rmdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  createStorage,
  LocalStorage,
  safeStoragePath,
  mediaUrl,
} from "@ghien-audio/storage";
import { DomainError } from "@ghien-audio/core";
import { db } from "./db";
const LIMIT = 8 * 1024 * 1024;
export async function normalizeCover(bytes: Buffer) {
  if (!bytes.length || bytes.length > LIMIT)
    throw new DomainError("IMAGE_SIZE", "Ảnh phải nhỏ hơn 8 MB.", 413);
  try {
    const image = sharp(bytes, { limitInputPixels: 25000000, failOn: "error" });
    const metadata = await image.metadata();
    if (
      !["jpeg", "png", "webp"].includes(metadata.format || "") ||
      (metadata.pages || 1) > 1
    )
      throw new Error("format");
    if (
      !metadata.width ||
      !metadata.height ||
      metadata.width < 320 ||
      metadata.height < 180
    )
      throw new Error("dimensions");
    return await image
      .rotate()
      .resize(1200, 675, { fit: "cover", position: "attention" })
      .webp({ quality: 85 })
      .toBuffer();
  } catch {
    throw new DomainError(
      "IMAGE_INVALID",
      "Chọn ảnh JPG, PNG hoặc WebP hợp lệ, tối thiểu 320 × 180 px; không dùng ảnh động.",
    );
  }
}
export async function readCoverUpload(request: Request) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(
      request.headers.get("content-type") || "",
    )
  )
    throw new DomainError("IMAGE_TYPE", "Chỉ hỗ trợ JPG, PNG, WebP.", 415);
  const reader = request.body?.getReader();
  if (!reader) throw new DomainError("IMAGE_REQUIRED", "Chưa chọn ảnh.");
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      length += part.value.length;
      if (length > LIMIT) {
        await reader.cancel();
        throw new DomainError("IMAGE_SIZE", "Ảnh phải nhỏ hơn 8 MB.", 413);
      }
      chunks.push(part.value);
    }
  } finally {
    reader.releaseLock();
  }
  return normalizeCover(Buffer.concat(chunks));
}
export async function syncCover(novelId: string, key: string) {
  const origin = process.env.SITES_URL,
    token = process.env.SITES_PUBLISH_TOKEN;
  if (!origin || !token)
    return {
      synced: false,
      message: "Đã lưu ảnh trên máy. Chưa cấu hình đồng bộ website công khai.",
    };
  const site = new URL(origin);
  if (
    site.protocol !== "https:" &&
    !["localhost", "127.0.0.1"].includes(site.hostname)
  )
    throw new Error("Site must use HTTPS");
  const storage = createStorage();
  if (!(storage instanceof LocalStorage))
    throw new Error("Cloud cover sync requires local storage");
  const bytes = await readFile(safeStoragePath(storage.root, key));
  const send = async (
    path: string,
    body: Buffer | string,
    method: string,
    type: string,
  ) => {
    const response = await fetch(new URL(path, site), {
      method,
      body: body as BodyInit,
      headers: { Authorization: "Bearer " + token, "Content-Type": type },
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error("Cover sync returned " + response.status);
  };
  await send("/api/sync/covers/" + key, bytes, "PUT", "image/webp");
  await send(
    "/api/sync/cover",
    JSON.stringify({ novelId, key }),
    "POST",
    "application/json",
  );
  return { synced: true, message: "Đã lưu ảnh và cập nhật website công khai." };
}
export async function saveCover(
  novelId: string,
  bytes: Buffer,
  actorId: string,
) {
  await db().getNovel(novelId);
  const key =
    "covers/" +
    novelId +
    "/" +
    createHash("sha256").update(bytes).digest("hex") +
    ".webp";
  const folder = await mkdtemp(join(tmpdir(), "ghien-cover-"));
  try {
    const path = join(folder, "cover.webp");
    await writeFile(path, bytes);
    await createStorage().upload(path, key, "image/webp");
  } finally {
    await rm(join(folder, "cover.webp"), { force: true });
    await rmdir(folder);
  }
  const coverUrl = mediaUrl(key);
  await db().transaction(async (client) => {
    await client.query("UPDATE novels SET cover_url=$2 WHERE id=$1", [
      novelId,
      coverUrl,
    ]);
    await client.query(
      "INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,data) VALUES($1,$2,$3,$4,$5)",
      [actorId, "novel.cover", "novel", novelId, JSON.stringify({ coverUrl })],
    );
  });
  try {
    return { coverUrl, ...(await syncCover(novelId, key)) };
  } catch {
    return {
      coverUrl,
      synced: false,
      message:
        "Đã lưu ảnh trên máy, nhưng chưa đồng bộ được website công khai. Nhấn Đồng bộ lại.",
    };
  }
}
