import { readFile, mkdir, writeFile } from "node:fs/promises";
import { Database } from "@ghien-audio/database";
const db = new Database(process.env.DATABASE_URL!);
try {
  const actor = await db.getUserByEmail(
    process.env.ADMIN_EMAIL || "admin@ghien-audio.local",
  );
  if (!actor) throw new Error("Admin missing");
  const voices = await db.listVoices();
  const voice =
    voices.find((v) => v.enabled && v.providerVoiceId === "MaiAnh") ||
    voices.find((v) => v.enabled);
  if (!voice) throw new Error("Voice missing");
  const stories = JSON.parse(
    await readFile("content/demo/stories.json", "utf8"),
  ) as {
    key: string;
    slug: string;
    title: string;
    genres: string[];
    chapterTitle: string;
    en: string;
    vi: string;
  }[];
  const results = [];
  for (const story of stories) {
    const existing = (await db.listNovels()).find((n) => n.slug === story.slug);
    const novel =
      existing ||
      (await db.createNovel(
        {
          title: story.title,
          slug: story.slug,
          author: "Ghiền Audio",
          sourceLanguage: "en",
          description:
            "Truyện ngắn mẫu sáng tác riêng cho Ghiền Audio. " +
            story.vi.split(". ").slice(0, 2).join(". ") +
            ". Giọng đọc và ảnh minh hoạ được tạo bằng AI.",
          genres: story.genres,
          tags: ["Truyện mẫu", "Truyện ngắn"],
          status: "COMPLETED",
          rightsStatus: "OWNED",
          attribution:
            "Nội dung mẫu được sáng tác bằng AI cho Ghiền Audio; không sao chép tác phẩm bên ngoài.",
          defaultVoiceId: voice.id,
        },
        actor.id,
      ));
    const chapters = await db.listChapters(novel.id);
    const chapter =
      chapters[0] ||
      (await db.importChapter(
        novel.id,
        { number: 1, title: story.chapterTitle, rawText: story.en },
        actor.id,
      ));
    if (chapter.status === "IMPORTED") {
      await db.saveEdit(chapter.id, story.vi, actor.id);
      await db.approveText(chapter.id, actor.id);
    }
    const current = await db.getChapter(chapter.id);
    if (current.status === "TEXT_APPROVED")
      await db.queueAudio(
        chapter.id,
        { voiceId: voice.id, speed: 1 },
        actor.id,
      );
    results.push({ key: story.key, novelId: novel.id, chapterId: chapter.id });
  }
  await mkdir(".local", { recursive: true });
  await writeFile(".local/demo-stories.json", JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results));
} finally {
  await db.close();
}
