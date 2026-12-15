import {
  deleteR2Object,
  isDeletableObjectKey,
  isR2ServerConfigured,
  verifyAdminRequest,
} from "@/app/lib/r2Server";

export async function DELETE(request: Request) {
  if (!isR2ServerConfigured()) {
    return Response.json(
      {
        configured: false,
        error: "Cloudflare R2 chưa được cấu hình.",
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

  const { key } = (body ?? {}) as { key?: unknown };
  if (typeof key !== "string" || !isDeletableObjectKey(key.trim())) {
    return Response.json(
      { error: "Đường dẫn tệp cần xóa không hợp lệ." },
      { status: 400 },
    );
  }

  try {
    await deleteR2Object(key.trim());
    return Response.json({ ok: true });
  } catch (err) {
    console.error("[api/media] Failed to delete R2 object:", err);
    return Response.json(
      { error: "Không thể xóa tệp khỏi Cloudflare R2." },
      { status: 500 },
    );
  }
}
