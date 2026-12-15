import {
  createR2PresignedPutUrl,
  isR2ServerConfigured,
  validateUploadTarget,
  verifyAdminRequest,
} from "@/app/lib/r2Server";

export async function POST(request: Request) {
  if (!isR2ServerConfigured()) {
    return Response.json(
      {
        configured: false,
        error:
          "Cloudflare R2 chưa được cấu hình. Vui lòng thiết lập các biến môi trường R2 trong .env.local.",
      },
      { status: 503 },
    );
  }

  const authResult = await verifyAdminRequest(request);
  if (!authResult.ok) {
    return Response.json(
      { error: authResult.error },
      { status: authResult.status },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Dữ liệu yêu cầu không hợp lệ." },
      { status: 400 },
    );
  }

  const { key, contentType, size } = (body ?? {}) as {
    key?: unknown;
    contentType?: unknown;
    size?: unknown;
  };

  if (typeof key !== "string" || typeof size !== "number") {
    return Response.json(
      { error: "Thiếu thông tin tệp cần tải lên (key, size)." },
      { status: 400 },
    );
  }

  const normalizedType =
    typeof contentType === "string" && contentType.trim()
      ? contentType.trim()
      : "application/octet-stream";

  const validation = validateUploadTarget({
    key: key.trim(),
    contentType: normalizedType,
    size,
  });

  if (!validation.ok) {
    return Response.json({ error: validation.error }, { status: 400 });
  }

  try {
    const signed = await createR2PresignedPutUrl({
      key: key.trim(),
      contentType: normalizedType,
    });
    return Response.json(signed);
  } catch (err) {
    console.error("[api/media/presign] Failed to sign R2 URL:", err);
    return Response.json(
      { error: "Không thể khởi tạo phiên tải lên Cloudflare R2." },
      { status: 500 },
    );
  }
}
