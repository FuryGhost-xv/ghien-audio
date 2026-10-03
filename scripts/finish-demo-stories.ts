import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { Database } from "@ghien-audio/database";
import { LocalStorage } from "@ghien-audio/storage";
const db = new Database(process.env.DATABASE_URL!);
const storage = new LocalStorage();
try {
  const actor = await db.getUserByEmail(
    process.env.ADMIN_EMAIL || "admin@ghien-audio.local",
  );
  if (!actor) throw Error("Admin missing");
  const stories = JSON.parse(
    await readFile(".local/demo-stories.json", "utf8"),
  ) as { key: string; novelId: string; chapterId: string }[];
  for (const story of stories) {
    const ch = await db.getChapter(story.chapterId);
    if (ch.status === "AUDIO_READY" || ch.status === "AUDIO_REVIEW") {
      await db.approveAudio(ch.id, actor.id);
      await db.publish(ch.id, actor.id);
    } else if (ch.status !== "PUBLISHED")
      throw Error(story.key + ": " + ch.status);
  }
  for (const story of [
    { key: "river", novelId: "a5f7433a-40df-49cf-b72b-ebcb9cccdc91" },
    ...stories,
  ]) {
    const bytes = await sharp("content/demo/covers/" + story.key + ".png")
      .resize(1200, 675)
      .webp({ quality: 85 })
      .toBuffer();
    const asset = "content/demo/covers/" + story.key + ".webp";
    await writeFile(asset, bytes);
    const key =
      "covers/" +
      story.novelId +
      "/" +
      createHash("sha256").update(bytes).digest("hex") +
      ".webp";
    await storage.upload(asset, key, "image/webp");
    await db.query("UPDATE novels SET cover_url=$2 WHERE id=$1", [
      story.novelId,
      "/api/media/" + key,
    ]);
  }
  console.log(
    JSON.stringify(
      (await db.getPublicCatalog()).map((n) => ({
        id: n.id,
        title: n.title,
        chapters: n.chapterCount,
        duration: n.totalDurationSeconds,
        cover: n.coverUrl,
      })),
    ),
  );
} finally {
  await db.close();
}
