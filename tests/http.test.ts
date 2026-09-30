import { describe, expect, it } from "vitest";
import { jsonBody } from "../apps/web/lib/http";

function streamingRequest(body: ReadableStream<Uint8Array>): Request {
  return new Request("http://127.0.0.1/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    duplex: "half",
  } as RequestInit);
}

describe("JSON request boundary", () => {
  it("decodes Vietnamese when UTF-8 characters span network chunks", async () => {
    const bytes = new TextEncoder().encode(
      JSON.stringify({ text: "Giọng đọc tiếng Việt" }),
    );
    const request = streamingRequest(
      new ReadableStream({
        start(controller) {
          for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
          controller.close();
        },
      }),
    );
    expect(await jsonBody(request)).toEqual({ text: "Giọng đọc tiếng Việt" });
  });
  it("cancels oversized chunked requests before consuming the remaining body", async () => {
    let reads = 0;
    let canceled = false;
    const request = streamingRequest(
      new ReadableStream(
        {
          pull(controller) {
            reads++;
            controller.enqueue(new Uint8Array(100001));
          },
          cancel() {
            canceled = true;
          },
        },
        { highWaterMark: 0 },
      ),
    );
    await expect(jsonBody(request)).rejects.toMatchObject({
      code: "BODY_TOO_LARGE",
      status: 413,
    });
    expect(canceled).toBe(true);
    expect(reads).toBe(2);
  });
});
