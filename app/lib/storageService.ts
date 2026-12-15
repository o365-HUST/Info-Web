import { auth } from "./firebase";
import { canUseLocalCmsDemo } from "./cmsDemoMode";

const MAX_IMAGE_MB = 10;
const MAX_ATTACHMENT_MB = 50;

const ALLOWED_STORAGE_PREFIXES = [
  "blog/",
  "milestones/",
  "uploads/",
  "documents/",
  "resources/",
] as const;

function cleanFileName(name: string): string {
  const cleaned = name
    .toLowerCase()
    // Strip Vietnamese diacritics (NFD splits "ư" into "u" + combining mark)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9.-]/g, "");
  return cleaned || "file";
}

function getConfiguredR2PublicBaseUrl(): string | null {
  const raw = process.env.NEXT_PUBLIC_R2_PUBLIC_URL;
  if (!raw) return null;
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (
    !trimmed ||
    trimmed.includes("your_") ||
    trimmed.includes("your-r2") ||
    trimmed.includes("your-domain")
  ) {
    return null;
  }
  return trimmed;
}

export function isR2PublicConfigured(): boolean {
  return getConfiguredR2PublicBaseUrl() !== null;
}

/**
 * Returns true if the URL points to an object stored in our Cloudflare R2 bucket
 * (and NOT a local `/assets/...` file or third-party URL).
 */
export function isManagedMediaUrl(fileUrl: string | undefined | null): boolean {
  if (!fileUrl) return false;
  const trimmed = fileUrl.trim();
  if (!trimmed || trimmed.startsWith("/") || trimmed.startsWith("data:") || trimmed.startsWith("blob:")) {
    return false;
  }

  const r2Base = getConfiguredR2PublicBaseUrl();
  if (r2Base && trimmed.startsWith(`${r2Base}/`)) {
    return true;
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.hostname.endsWith(".r2.dev");
  } catch {
    return false;
  }
}

/** Parse a Cloudflare R2 public URL (or bare object key) back to an R2 object key. */
export function getStoragePathFromUrl(fileUrlOrPath: string): string | null {
  if (!fileUrlOrPath) return null;
  const trimmed = fileUrlOrPath.trim();
  if (!trimmed) return null;

  // Never treat local public assets, data URLs, blob URLs, or legacy Firebase URLs as R2 keys
  if (
    trimmed.startsWith("/") ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:") ||
    trimmed.includes("firebasestorage.googleapis.com")
  ) {
    return null;
  }

  const r2Base = getConfiguredR2PublicBaseUrl();
  if (r2Base && trimmed.startsWith(`${r2Base}/`)) {
    const rawKey = trimmed.slice(r2Base.length + 1).split(/[?#]/)[0];
    if (!rawKey) return null;
    try {
      return rawKey
        .split("/")
        .map((segment) => decodeURIComponent(segment))
        .join("/");
    } catch {
      return rawKey;
    }
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (!parsed.hostname.endsWith(".r2.dev")) {
        return null;
      }
      const rawKey = parsed.pathname.replace(/^\/+/, "");
      if (!rawKey) return null;
      return rawKey
        .split("/")
        .map((segment) => decodeURIComponent(segment))
        .join("/");
    } catch {
      return null;
    }
  }

  return ALLOWED_STORAGE_PREFIXES.some((prefix) => trimmed.startsWith(prefix))
    ? trimmed
    : null;
}

export function resourceAttachmentStoragePath(
  slug: string,
  fileName: string,
): string {
  return `resources/${slug}/attachments/${Date.now()}_${cleanFileName(fileName)}`;
}

export function resourceInlineStoragePath(
  slug: string,
  fileName: string,
): string {
  return `resources/${slug}/inline/${Date.now()}_${cleanFileName(fileName)}`;
}

function readAsLocalDataUrl(
  file: File,
  storagePath: string,
  onProgress?: (progressPercent: number) => void,
): Promise<{ url: string; storagePath: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (onProgress) onProgress(100);
      resolve({
        url: reader.result as string,
        storagePath,
      });
    };
    reader.onerror = () => reject(new Error("Không thể đọc tệp."));
    reader.readAsDataURL(file);
  });
}

async function getAdminAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (auth?.currentUser) {
    const token = await auth.currentUser.getIdToken();
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function uploadWithPresignedPut(
  uploadUrl: string,
  file: File,
  contentType: string,
  onProgress?: (progressPercent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl, true);
    xhr.setRequestHeader("Content-Type", contentType);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const percent = Math.round((event.loaded / event.total) * 100);
        onProgress(percent);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        if (onProgress) onProgress(100);
        resolve();
      } else {
        reject(
          new Error(
            `Tải tệp lên Cloudflare R2 thất bại (HTTP ${xhr.status}).`,
          ),
        );
      }
    };

    xhr.onerror = () => {
      reject(
        new Error(
          "Lỗi kết nối khi tải tệp lên Cloudflare R2 (kiểm tra cấu hình CORS của bucket R2).",
        ),
      );
    };

    xhr.onabort = () => {
      reject(new Error("Quá trình tải tệp đã bị hủy."));
    };

    xhr.send(file);
  });
}

async function uploadFileToPath(
  file: File,
  storagePath: string,
  onProgress?: (progressPercent: number) => void,
): Promise<{ url: string; storagePath: string }> {
  if (!isR2PublicConfigured() && canUseLocalCmsDemo()) {
    return readAsLocalDataUrl(file, storagePath, onProgress);
  }

  const contentType = file.type || "application/octet-stream";
  const headers = await getAdminAuthHeaders();

  const presignRes = await fetch("/api/media/presign", {
    method: "POST",
    headers,
    body: JSON.stringify({
      key: storagePath,
      contentType,
      size: file.size,
    }),
  });

  if (presignRes.status === 503 && canUseLocalCmsDemo()) {
    return readAsLocalDataUrl(file, storagePath, onProgress);
  }

  const presignData = (await presignRes.json().catch(() => ({}))) as {
    uploadUrl?: string;
    publicUrl?: string;
    key?: string;
    error?: string;
  };

  if (!presignRes.ok || !presignData.uploadUrl || !presignData.publicUrl) {
    throw new Error(
      presignData.error || "Không thể khởi tạo phiên tải lên Cloudflare R2.",
    );
  }

  await uploadWithPresignedPut(
    presignData.uploadUrl,
    file,
    contentType,
    onProgress,
  );

  return {
    url: presignData.publicUrl,
    storagePath: presignData.key || storagePath,
  };
}

/**
 * Uploads an image file to Cloudflare R2.
 * In local demo mode (when R2 & Firebase are unconfigured), falls back to a base64 Data URL.
 */
export async function uploadMediaAsset(
  file: File,
  folder: string = "blog",
  onProgress?: (progressPercent: number) => void,
): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error(
      "Chỉ hỗ trợ tải lên tệp hình ảnh (PNG, JPG, WEBP, GIF, v.v.).",
    );
  }

  if (file.size > MAX_IMAGE_MB * 1024 * 1024) {
    throw new Error(`Kích thước ảnh không được vượt quá ${MAX_IMAGE_MB}MB.`);
  }

  const storagePath = `${folder}/${Date.now()}_${cleanFileName(file.name)}`;
  const result = await uploadFileToPath(file, storagePath, onProgress);
  return result.url;
}

/** Upload a resource page attachment (PDF, Office, video, image, etc.) to Cloudflare R2. */
export async function uploadResourceAttachment(
  file: File,
  slug: string,
  onProgress?: (progressPercent: number) => void,
): Promise<{ url: string; storagePath: string }> {
  if (file.size > MAX_ATTACHMENT_MB * 1024 * 1024) {
    throw new Error(
      `Kích thước tệp không được vượt quá ${MAX_ATTACHMENT_MB}MB.`,
    );
  }

  const storagePath = resourceAttachmentStoragePath(slug, file.name);
  return uploadFileToPath(file, storagePath, onProgress);
}

/** Upload an inline image for a resource page body (TipTap) to Cloudflare R2. */
export async function uploadResourceInlineImage(
  file: File,
  slug: string,
  onProgress?: (progressPercent: number) => void,
): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Chỉ hỗ trợ tệp hình ảnh.");
  }

  if (file.size > MAX_IMAGE_MB * 1024 * 1024) {
    throw new Error(`Kích thước ảnh không được vượt quá ${MAX_IMAGE_MB}MB.`);
  }

  const storagePath = resourceInlineStoragePath(slug, file.name);
  const result = await uploadFileToPath(file, storagePath, onProgress);
  return result.url;
}

/**
 * Safely deletes an asset from Cloudflare R2 given its public URL or object key.
 */
export async function deleteMediaAsset(
  fileUrlOrPath: string,
  storagePath?: string,
): Promise<void> {
  if (!fileUrlOrPath && !storagePath) return;

  const resolvedKey =
    (storagePath ? getStoragePathFromUrl(storagePath) : null) ??
    getStoragePathFromUrl(fileUrlOrPath);

  if (!resolvedKey) return;

  if (!ALLOWED_STORAGE_PREFIXES.some((prefix) => resolvedKey.startsWith(prefix))) {
    return;
  }

  try {
    const headers = await getAdminAuthHeaders();
    const res = await fetch("/api/media", {
      method: "DELETE",
      headers,
      body: JSON.stringify({ key: resolvedKey }),
    });

    if (res.ok) {
      console.info("Cleaned up R2 asset:", resolvedKey);
    } else if (res.status !== 503) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      console.warn(
        "R2 deletion warning:",
        errData.error || `HTTP ${res.status}`,
      );
    }
  } catch (err) {
    console.warn("R2 deletion warning (file may already be deleted):", err);
  }
}
