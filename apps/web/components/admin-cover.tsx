"use client";
import { useEffect, useState, type FormEvent } from "react";
import { api, errorMessage, type Novel } from "./api";
import { Notice } from "./ui";
export function AdminCover({
  novel,
  onSaved,
}: {
  novel: Novel;
  onSaved: () => void;
}) {
  const [file, setFile] = useState<File | null>(null),
    [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [retry, setRetry] = useState(false);
  const [cover, setCover] = useState(novel.coverUrl || "");
  useEffect(() => {
    if (!file) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  async function save(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const form = event?.currentTarget;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      let result: { coverUrl: string; synced: boolean; message: string };
      if (event && file) {
        const response = await fetch(
          "/api/admin/novels/" + novel.id + "/cover",
          {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": file.type },
            body: file,
          },
        );
        const data = await response.json();
        if (!response.ok)
          throw new Error(data.error?.message || "Không lưu được ảnh.");
        result = data;
        setFile(null);
        form?.reset();
      } else {
        result = await api("/api/admin/novels/" + novel.id + "/cover", {});
      }
      setCover(result.coverUrl);
      setMessage(result.message);
      setRetry(!result.synced);
      onSaved();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="admin-cover form-stack"
      onSubmit={(event) => void save(event)}
    >
      <h3>Ảnh minh hoạ truyện</h3>
      {preview || cover ? (
        <img
          src={preview || cover}
          alt={"Ảnh minh hoạ " + novel.title}
          className="admin-cover-preview"
        />
      ) : (
        <p className="muted">Chưa có ảnh minh hoạ.</p>
      )}
      <label>
        Chọn ảnh mới
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={busy}
          onChange={(event) => {
            setError("");
            const picked = event.target.files?.[0] || null;
            if (picked && picked.size > 8 * 1024 * 1024) {
              setError("Ảnh phải nhỏ hơn 8 MB.");
              event.target.value = "";
              setFile(null);
              return;
            }
            setFile(picked);
          }}
        />
      </label>
      <p className="field-help">
        JPG, PNG, WebP · tối đa 8 MB · tối thiểu 320 × 180 px. Ảnh được cắt theo
        khung ngang 16:9. Lưu ảnh sẽ cập nhật bản local và đồng bộ sang website
        công khai nếu truyện đã được phát hành ở đó.
      </p>
      <div className="button-row">
        <button
          className="button button-primary"
          disabled={busy || !file}
          type="submit"
        >
          {busy ? "Đang lưu…" : "Lưu ảnh minh hoạ"}
        </button>
        {retry && (
          <button
            className="button button-secondary"
            type="button"
            disabled={busy}
            onClick={() => void save()}
          >
            Đồng bộ lại
          </button>
        )}
      </div>
      {message && <Notice kind={retry ? "info" : "success"}>{message}</Notice>}
      {error && <Notice>{error}</Notice>}
    </form>
  );
}
