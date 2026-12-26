import crypto from "crypto";

export const EVIDENCE_ROOT_FOLDER_NAME = "UET Quiz Portal Evidence";
export const MAX_EVIDENCE_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB strict server limit

type DriveAuthMode = "oauth2" | "service_account" | "none";

interface CachedToken {
  accessToken: string;
  expiresAt: number;
}

let cachedDriveToken: CachedToken | null = null;
const folderIdCache = new Map<string, string>();

function normalizePrivateKey(raw: string): string {
  return raw.replace(/\\n/g, "\n").trim();
}

export function getDriveConfigStatus(): {
  configured: boolean;
  mode: DriveAuthMode;
  rootFolderName: string;
  hasCustomRootFolderId: boolean;
} {
  const clientId = process.env.GOOGLE_DRIVE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_DRIVE_CLIENT_SECRET?.trim();
  const refreshToken = process.env.GOOGLE_DRIVE_REFRESH_TOKEN?.trim();
  const serviceEmail = process.env.GOOGLE_DRIVE_CLIENT_EMAIL?.trim();
  const serviceKey = process.env.GOOGLE_DRIVE_PRIVATE_KEY?.trim();
  const hasCustomRootFolderId = Boolean(process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID?.trim());

  if (clientId && clientSecret && refreshToken) {
    return {
      configured: true,
      mode: "oauth2",
      rootFolderName: EVIDENCE_ROOT_FOLDER_NAME,
      hasCustomRootFolderId
    };
  }
  if (serviceEmail && serviceKey) {
    return {
      configured: true,
      mode: "service_account",
      rootFolderName: EVIDENCE_ROOT_FOLDER_NAME,
      hasCustomRootFolderId
    };
  }
  return {
    configured: false,
    mode: "none",
    rootFolderName: EVIDENCE_ROOT_FOLDER_NAME,
    hasCustomRootFolderId
  };
}

function base64UrlEncode(data: Buffer | string): string {
  return Buffer.from(data)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

async function getServerDriveAccessToken(): Promise<string> {
  const now = Date.now();
  if (cachedDriveToken && cachedDriveToken.expiresAt > now + 60_000) {
    return cachedDriveToken.accessToken;
  }

  const clientId = process.env.GOOGLE_DRIVE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_DRIVE_CLIENT_SECRET?.trim();
  const refreshToken = process.env.GOOGLE_DRIVE_REFRESH_TOKEN?.trim();

  if (clientId && clientSecret && refreshToken) {
    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token"
    });
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString()
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Google Drive OAuth token refresh failed (${res.status}): ${errText.slice(0, 180)}`);
    }
    const data = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!data.access_token) {
      throw new Error("Google Drive OAuth response did not include an access token.");
    }
    cachedDriveToken = {
      accessToken: data.access_token,
      expiresAt: now + Math.max(60, Number(data.expires_in || 3600)) * 1000
    };
    return cachedDriveToken.accessToken;
  }

  const serviceEmail = process.env.GOOGLE_DRIVE_CLIENT_EMAIL?.trim();
  const rawPrivateKey = process.env.GOOGLE_DRIVE_PRIVATE_KEY?.trim();

  if (serviceEmail && rawPrivateKey) {
    const iat = Math.floor(now / 1000);
    const exp = iat + 3600;
    const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    const claims = base64UrlEncode(
      JSON.stringify({
        iss: serviceEmail,
        scope: "https://www.googleapis.com/auth/drive",
        aud: "https://oauth2.googleapis.com/token",
        iat,
        exp
      })
    );
    const unsigned = `${header}.${claims}`;
    const signer = crypto.createSign("RSA-SHA256");
    signer.update(unsigned);
    signer.end();
    const signature = base64UrlEncode(signer.sign(normalizePrivateKey(rawPrivateKey)));
    const assertion = `${unsigned}.${signature}`;

    const body = new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion
    });
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString()
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Google Drive service account auth failed (${res.status}): ${errText.slice(0, 180)}`);
    }
    const data = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!data.access_token) {
      throw new Error("Google Drive service account response did not include an access token.");
    }
    cachedDriveToken = {
      accessToken: data.access_token,
      expiresAt: now + Math.max(60, Number(data.expires_in || 3600)) * 1000
    };
    return cachedDriveToken.accessToken;
  }

  throw new Error(
    "Google Drive backend credentials are not configured. Set GOOGLE_DRIVE_CLIENT_ID / GOOGLE_DRIVE_CLIENT_SECRET / GOOGLE_DRIVE_REFRESH_TOKEN or GOOGLE_DRIVE_CLIENT_EMAIL / GOOGLE_DRIVE_PRIVATE_KEY on the server."
  );
}

export class DriveNotConfiguredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DriveNotConfiguredError";
  }
}

export function sanitizeFolderSegment(value: string): string {
  const cleaned = String(value || "unknown")
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 80);
  return cleaned || "unknown";
}

function escapeDriveQueryValue(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

async function readDriveErrorDetail(res: Response, fallback: string): Promise<string> {
  try {
    const text = await res.text();
    if (!text) return fallback;
    try {
      const json = JSON.parse(text);
      if (json?.error?.message) return `${fallback}: ${json.error.message}`;
    } catch {
      return `${fallback}: ${text.slice(0, 180)}`;
    }
  } catch {
    // ignore
  }
  return fallback;
}

async function findOrCreateFolder(
  folderName: string,
  accessToken: string,
  parentId?: string
): Promise<string> {
  const cacheKey = `${parentId || "ROOT"}::${folderName}`;
  const cachedId = folderIdCache.get(cacheKey);
  if (cachedId) {
    return cachedId;
  }

  const safeName = escapeDriveQueryValue(folderName);
  const parentClause = parentId
    ? ` and '${escapeDriveQueryValue(parentId)}' in parents`
    : " and 'root' in parents";
  const query =
    `mimeType = 'application/vnd.google-apps.folder' and name = '${safeName}' ` +
    `and trashed = false${parentClause}`;

  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}` +
      `&fields=files(id,name)&pageSize=5&supportsAllDrives=true&includeItemsFromAllDrives=true`,
    {
      headers: { Authorization: `Bearer ${accessToken}` }
    }
  );

  if (searchRes.status === 401) {
    cachedDriveToken = null;
  }
  if (!searchRes.ok) {
    throw new Error(await readDriveErrorDetail(searchRes, `Drive folder lookup failed (${searchRes.status})`));
  }

  const searchData = (await searchRes.json()) as { files?: { id?: string }[] };
  if (Array.isArray(searchData.files) && searchData.files[0]?.id) {
    const foundId = String(searchData.files[0].id);
    folderIdCache.set(cacheKey, foundId);
    return foundId;
  }

  const metadata: Record<string, any> = {
    name: folderName,
    mimeType: "application/vnd.google-apps.folder"
  };
  if (parentId) {
    metadata.parents = [parentId];
  }

  const createRes = await fetch(
    "https://www.googleapis.com/drive/v3/files?fields=id,name&supportsAllDrives=true",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(metadata)
    }
  );

  if (createRes.status === 401) {
    cachedDriveToken = null;
  }
  if (!createRes.ok) {
    throw new Error(await readDriveErrorDetail(createRes, `Drive folder creation failed (${createRes.status})`));
  }

  const created = (await createRes.json()) as { id?: string };
  if (!created?.id) {
    throw new Error("Google Drive did not return a created folder ID.");
  }

  const createdId = String(created.id);
  folderIdCache.set(cacheKey, createdId);
  return createdId;
}

export function detectImageMimeType(bytes: Buffer): "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes.length < 12) return null;
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

function buildMultipartRelatedBody(
  metadata: Record<string, any>,
  fileBytes: Buffer,
  mimeType: string
): { body: Buffer; contentType: string } {
  const boundary = `uet_evidence_${Date.now()}_${crypto.randomBytes(6).toString("hex")}`;
  const head = Buffer.from(
    `--${boundary}\r\n` +
      `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\n` +
      `Content-Type: ${mimeType}\r\n\r\n`,
    "utf8"
  );
  const tail = Buffer.from(`\r\n--${boundary}--`, "utf8");
  return {
    body: Buffer.concat([head, fileBytes, tail]),
    contentType: `multipart/related; boundary=${boundary}`
  };
}

/**
 * Uploads an evidence photograph directly into private Google Drive structure:
 *   UET Quiz Portal Evidence / <Student ID> / <Quiz ID> / <START|END>_<TIMESTAMP>.jpg
 * Never creates public sharing links or permissions.
 */
export async function uploadEvidenceToGoogleDrive(params: {
  studentId: string;
  quizId: string;
  stage: "START" | "END";
  capturedAt: number;
  imageBytes: Buffer;
  mimeType: string;
}): Promise<{ fileId: string; fileName: string; uploadedAt: number }> {
  const status = getDriveConfigStatus();
  if (!status.configured) {
    throw new DriveNotConfiguredError(
      "Google Drive server storage is not configured yet. Please configure Google Drive credentials in the server environment."
    );
  }

  const accessToken = await getServerDriveAccessToken();
  const configuredRootId = process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID?.trim();
  const rootFolderId = configuredRootId || (await findOrCreateFolder(EVIDENCE_ROOT_FOLDER_NAME, accessToken));

  const studentFolderName = sanitizeFolderSegment(params.studentId);
  const quizFolderName = sanitizeFolderSegment(params.quizId);

  let studentFolderId: string;
  let quizFolderId: string;

  try {
    studentFolderId = await findOrCreateFolder(studentFolderName, accessToken, rootFolderId);
    quizFolderId = await findOrCreateFolder(quizFolderName, accessToken, studentFolderId);
  } catch (err) {
    // Invalidate folder cache in case a folder was deleted/trashed externally
    folderIdCache.clear();
    studentFolderId = await findOrCreateFolder(studentFolderName, accessToken, rootFolderId);
    quizFolderId = await findOrCreateFolder(quizFolderName, accessToken, studentFolderId);
  }

  const tsSlug = new Date(params.capturedAt || Date.now()).toISOString().replace(/[:.]/g, "-");
  const fileName = `${params.stage}_${tsSlug}.jpg`;

  const metadata = {
    name: fileName,
    parents: [quizFolderId],
    description: `UET Quiz Portal evidence (${params.stage}) - student:${studentFolderName} quiz:${quizFolderName}`
  };

  const { body, contentType } = buildMultipartRelatedBody(metadata, params.imageBytes, params.mimeType);

  const uploadRes = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name&supportsAllDrives=true",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": contentType
      },
      body: new Uint8Array(body)
    }
  );

  if (uploadRes.status === 401) {
    cachedDriveToken = null;
  }
  if (!uploadRes.ok) {
    throw new Error(await readDriveErrorDetail(uploadRes, `Drive upload failed (${uploadRes.status})`));
  }

  const uploaded = (await uploadRes.json()) as { id?: string; name?: string };
  if (!uploaded?.id) {
    throw new Error("Google Drive did not return a file ID after upload.");
  }

  return {
    fileId: String(uploaded.id),
    fileName: String(uploaded.name || fileName),
    uploadedAt: Date.now()
  };
}

/**
 * Fetches private evidence image bytes directly from Google Drive using the server token.
 * Caller MUST verify user authorization before invoking this function.
 */
export async function downloadEvidenceFromGoogleDrive(fileId: string): Promise<{
  bytes: Buffer;
  contentType: string;
}> {
  if (!fileId || !/^[a-zA-Z0-9_-]{10,128}$/.test(fileId)) {
    throw new Error("Invalid Google Drive file reference.");
  }

  const status = getDriveConfigStatus();
  if (!status.configured) {
    throw new DriveNotConfiguredError("Google Drive server storage is not configured.");
  }

  const accessToken = await getServerDriveAccessToken();
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
    {
      headers: { Authorization: `Bearer ${accessToken}` }
    }
  );

  if (res.status === 401) {
    cachedDriveToken = null;
  }
  if (!res.ok) {
    const err = new Error(await readDriveErrorDetail(res, `Drive download failed (${res.status})`));
    (err as any).statusCode = res.status;
    throw err;
  }

  const arrayBuffer = await res.arrayBuffer();
  const contentType = res.headers.get("content-type") || "image/jpeg";
  return {
    bytes: Buffer.from(arrayBuffer),
    contentType: contentType.startsWith("image/") ? contentType : "image/jpeg"
  };
}
