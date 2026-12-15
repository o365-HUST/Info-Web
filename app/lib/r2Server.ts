import "server-only";

import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { DOCUMENT_CATEGORIES } from "@/app/data/clubData";

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_ATTACHMENT_BYTES = 50 * 1024 * 1024;
const PRESIGN_EXPIRES_SECONDS = 600;

const VALID_RESOURCE_SLUGS = new Set<string>([
  ...DOCUMENT_CATEGORIES.map((category) => category.id),
  "huong-dan-su-dung-microsoft-teams",
]);

const ALLOWED_DELETE_PREFIXES = [
  "blog/",
  "milestones/",
  "uploads/",
  "documents/",
  "resources/",
] as const;

function isPlaceholder(value: string | undefined): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  return (
    !trimmed ||
    trimmed.startsWith("your_") ||
    trimmed.includes("your_r2_") ||
    trimmed.includes("your_account_id") ||
    trimmed.includes("your-bucket")
  );
}

export function getR2PublicBaseUrl(): string | null {
  const raw =
    process.env.NEXT_PUBLIC_R2_PUBLIC_URL || process.env.R2_PUBLIC_URL;
  if (isPlaceholder(raw)) return null;
  return raw!.trim().replace(/\/+$/, "");
}

export function isR2ServerConfigured(): boolean {
  return (
    !isPlaceholder(process.env.R2_ACCOUNT_ID) &&
    !isPlaceholder(process.env.R2_ACCESS_KEY_ID) &&
    !isPlaceholder(process.env.R2_SECRET_ACCESS_KEY) &&
    !isPlaceholder(process.env.R2_BUCKET_NAME) &&
    getR2PublicBaseUrl() !== null
  );
}

let cachedS3Client: S3Client | null = null;

function getR2Client(): S3Client {
  if (cachedS3Client) return cachedS3Client;

  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();

  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error("Thiếu thông tin cấu hình Cloudflare R2 trên máy chủ.");
  }

  cachedS3Client = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
    // Avoid flexible checksum query params that break browser XHR PUT to R2
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });

  return cachedS3Client;
}

function isFirebaseServerConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID &&
      !process.env.NEXT_PUBLIC_FIREBASE_API_KEY.startsWith("your_") &&
      process.env.NEXT_PUBLIC_FIREBASE_API_KEY.length > 5,
  );
}

export type AdminAuthResult =
  | { ok: true; uid: string }
  | { ok: false; status: number; error: string };

/**
 * Verify that the caller holds a valid Firebase Auth ID token and has
 * `role === "admin"` in Firestore `admins/{uid}` (matching firestore.rules).
 */
export async function verifyAdminRequest(
  request: Request,
): Promise<AdminAuthResult> {
  if (!isFirebaseServerConfigured()) {
    if (process.env.NODE_ENV === "development") {
      return { ok: true, uid: "local-dev-admin" };
    }
    return {
      ok: false,
      status: 503,
      error: "Hệ thống xác thực Firebase chưa được cấu hình.",
    };
  }

  const authHeader = request.headers.get("authorization") ?? "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const idToken = match?.[1]?.trim();

  if (!idToken) {
    return {
      ok: false,
      status: 401,
      error: "Chưa đăng nhập quản trị viên.",
    };
  }

  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY!;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID!;

  // 1. Verify Firebase ID token via Identity Toolkit
  const lookupRes = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
      cache: "no-store",
    },
  );

  if (!lookupRes.ok) {
    return {
      ok: false,
      status: 401,
      error: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.",
    };
  }

  const lookupData = (await lookupRes.json()) as {
    users?: Array<{ localId?: string }>;
  };
  const uid = lookupData.users?.[0]?.localId;

  if (!uid) {
    return {
      ok: false,
      status: 401,
      error: "Không xác định được tài khoản người dùng.",
    };
  }

  // 2. Check admin role in Firestore `admins/{uid}` using the user's own token
  const adminDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/admins/${encodeURIComponent(uid)}?key=${encodeURIComponent(apiKey)}`;
  const adminRes = await fetch(adminDocUrl, {
    headers: { Authorization: `Bearer ${idToken}` },
    cache: "no-store",
  });

  if (!adminRes.ok) {
    return {
      ok: false,
      status: 403,
      error: "Tài khoản không có quyền Quản trị viên.",
    };
  }

  const adminDoc = (await adminRes.json()) as {
    fields?: { role?: { stringValue?: string } };
  };

  if (adminDoc.fields?.role?.stringValue !== "admin") {
    return {
      ok: false,
      status: 403,
      error: "Tài khoản chưa được cấp quyền Quản trị viên (role != admin).",
    };
  }

  return { ok: true, uid };
}

function hasUnsafeKeySegments(key: string): boolean {
  if (!key || key.length > 512) return true;
  if (key.startsWith("/") || key.endsWith("/") || key.includes("\\")) {
    return true;
  }
  if (/[\u0000-\u001f\u007f]/.test(key)) return true;
  const parts = key.split("/");
  return parts.some((part) => !part || part === "." || part === "..");
}

export function validateUploadTarget(params: {
  key: string;
  contentType: string;
  size: number;
}): { ok: true } | { ok: false; error: string } {
  const { key, contentType, size } = params;

  if (hasUnsafeKeySegments(key)) {
    return { ok: false, error: "Đường dẫn lưu trữ không hợp lệ." };
  }

  if (!Number.isFinite(size) || size <= 0) {
    return { ok: false, error: "Kích thước tệp không hợp lệ." };
  }

  const segments = key.split("/");

  // blog/.../{fileName}, milestones/{fileName}, or uploads/{fileName} -> images up to 10MB
  if (
    ((segments[0] === "blog" && (segments.length === 2 || segments.length === 3)) ||
      ((segments[0] === "milestones" || segments[0] === "uploads") &&
        segments.length === 2))
  ) {
    if (!contentType.startsWith("image/")) {
      return {
        ok: false,
        error: "Chỉ hỗ trợ tải lên tệp hình ảnh (PNG, JPG, WEBP, GIF, v.v.).",
      };
    }
    if (size > MAX_IMAGE_BYTES) {
      return {
        ok: false,
        error: "Kích thước ảnh không được vượt quá 10MB.",
      };
    }
    return { ok: true };
  }

  // resources/{slug}/{kind}/{fileName}
  if (segments[0] === "resources" && segments.length === 4) {
    const [, slug, kind] = segments;
    if (!VALID_RESOURCE_SLUGS.has(slug)) {
      return { ok: false, error: "Chuyên mục tài liệu không hợp lệ." };
    }
    if (kind === "inline") {
      if (!contentType.startsWith("image/")) {
        return { ok: false, error: "Ảnh nội dòng chỉ hỗ trợ tệp hình ảnh." };
      }
      if (size > MAX_IMAGE_BYTES) {
        return {
          ok: false,
          error: "Kích thước ảnh không được vượt quá 10MB.",
        };
      }
      return { ok: true };
    }
    if (kind === "attachments") {
      if (size > MAX_ATTACHMENT_BYTES) {
        return {
          ok: false,
          error: "Kích thước tệp đính kèm không được vượt quá 50MB.",
        };
      }
      return { ok: true };
    }
    return { ok: false, error: "Loại tệp tài liệu không hợp lệ." };
  }

  // Legacy documents/{slug}/{fileName}
  if (segments[0] === "documents" && segments.length === 3) {
    const [, slug] = segments;
    if (!VALID_RESOURCE_SLUGS.has(slug)) {
      return { ok: false, error: "Chuyên mục tài liệu không hợp lệ." };
    }
    if (size > MAX_ATTACHMENT_BYTES) {
      return {
        ok: false,
        error: "Kích thước tệp đính kèm không được vượt quá 50MB.",
      };
    }
    return { ok: true };
  }

  return { ok: false, error: "Thư mục lưu trữ không được phép." };
}

export function isDeletableObjectKey(key: string): boolean {
  if (hasUnsafeKeySegments(key)) return false;
  return ALLOWED_DELETE_PREFIXES.some((prefix) => key.startsWith(prefix));
}

export function buildR2PublicUrl(key: string): string {
  const baseUrl = getR2PublicBaseUrl();
  if (!baseUrl) {
    throw new Error("Thiếu cấu hình NEXT_PUBLIC_R2_PUBLIC_URL.");
  }
  const encodedKey = key
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `${baseUrl}/${encodedKey}`;
}

export async function createR2PresignedPutUrl(params: {
  key: string;
  contentType: string;
}): Promise<{ uploadUrl: string; publicUrl: string; key: string }> {
  const bucket = process.env.R2_BUCKET_NAME!.trim();
  const client = getR2Client();

  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: params.key,
    ContentType: params.contentType || "application/octet-stream",
  });

  const uploadUrl = await getSignedUrl(client, command, {
    expiresIn: PRESIGN_EXPIRES_SECONDS,
  });

  return {
    uploadUrl,
    publicUrl: buildR2PublicUrl(params.key),
    key: params.key,
  };
}

export async function deleteR2Object(key: string): Promise<void> {
  const bucket = process.env.R2_BUCKET_NAME!.trim();
  const client = getR2Client();

  await client.send(
    new DeleteObjectCommand({
      Bucket: bucket,
      Key: key,
    }),
  );
}
