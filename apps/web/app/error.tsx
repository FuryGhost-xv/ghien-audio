'use client';
export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="empty-state">
      <h1>Câu chuyện vừa bị ngắt một nhịp.</h1>
      <p>Trang chưa tải được. Bạn có thể thử lại.</p>
      <button className="button button-primary" onClick={reset}>
        Thử lại
      </button>
    </div>
  );
}
