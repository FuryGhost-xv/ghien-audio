import { NextResponse } from "next/server";
import { DomainError, parseEnv } from "@ghien-audio/core";
import { ZodError } from "zod";
export function sameOrigin(request: Request) {
  const env = parseEnv();
  const origin = request.headers.get("origin");
  const allowed = new Set([
    new URL(env.APP_URL).origin,
    new URL(env.PUBLIC_APP_URL).origin,
  ]);
  if (!origin || !allowed.has(origin))
    throw new DomainError(
      "CSRF",
      "Nguồn yêu cầu không hợp lệ. Kiểm tra APP_URL.",
      403,
    );
}
export async function jsonBody(request: Request): Promise<unknown> {
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    throw new DomainError("CONTENT_TYPE", "Cần gửi dữ liệu JSON.", 415);
  const reader = request.body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (reader) {
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 200000) {
          await reader.cancel();
          throw new DomainError(
            "BODY_TOO_LARGE",
            "Nội dung vượt quá giới hạn 200.000 byte.",
            413,
          );
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
  }
  const text = Buffer.concat(chunks).toString("utf8");
  try {
    return JSON.parse(text);
  } catch {
    throw new DomainError("INVALID_JSON", "Dữ liệu JSON không hợp lệ.");
  }
}
export async function handle(fn: () => Promise<unknown>): Promise<Response> {
  try {
    const result = await fn();
    return result instanceof Response
      ? result
      : NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof DomainError)
      return NextResponse.json(
        { error: { code: error.code, message: error.message } },
        { status: error.status },
      );
    if (error instanceof ZodError)
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION",
            message: error.issues.map((i) => i.message).join("; "),
          },
        },
        { status: 400 },
      );
    const code = (error as { code?: string })?.code;
    if (code === "23505")
      return NextResponse.json(
        {
          error: {
            code: "CONFLICT",
            message: "Dữ liệu hoặc tác vụ này đã tồn tại.",
          },
        },
        { status: 409 },
      );
    console.error(
      JSON.stringify({
        level: "error",
        event: "api.error",
        message: error instanceof Error ? error.message : "Unknown error",
      }),
    );
    return NextResponse.json(
      {
        error: {
          code: "SERVER_ERROR",
          message:
            "Không thể xử lý yêu cầu. Kiểm tra kết nối và nhật ký máy chủ.",
        },
      },
      { status: 500 },
    );
  }
}
