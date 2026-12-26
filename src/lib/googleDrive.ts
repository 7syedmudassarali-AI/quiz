import { auth, getSecondaryAuth, googleProvider, GoogleAuthProvider, signInWithPopup } from "./firebase";

export const GOOGLE_DRIVE_SCOPES = [
  "https://www.googleapis.com/auth/drive.file"
];

export const ROOT_PHOTOS_FOLDER_NAME = "Quiz Verification Photos";

// Strictly in-memory token cache (never stored in localStorage or sessionStorage)
let cachedDriveAccessToken: string | null = null;
let cachedDriveConnectedEmail: string | null = null;
let cachedRootFolderUrl: string | null = null;

export function setDriveAccessToken(token: string | null, email?: string | null): void {
  cachedDriveAccessToken = token || null;
  if (token) {
    cachedDriveConnectedEmail = email ? email.trim().toLowerCase() : cachedDriveConnectedEmail;
  } else {
    cachedDriveConnectedEmail = null;
    cachedRootFolderUrl = null;
  }
}

export function getDriveAccessToken(): string | null {
  return cachedDriveAccessToken;
}

export function getDriveConnectedEmail(): string | null {
  return cachedDriveConnectedEmail;
}

export function getDriveRootFolderUrl(): string | null {
  return cachedRootFolderUrl;
}

export function clearDriveAccessToken(): void {
  cachedDriveAccessToken = null;
  cachedDriveConnectedEmail = null;
  cachedRootFolderUrl = null;
}

/**
 * Prompts the user via Google Sign-In popup (must be called from a user click)
 * using a secondary Firebase auth instance so it NEVER replaces or unmounts
 * the currently logged-in dashboard session.
 */
export async function connectGoogleDrive(): Promise<{ accessToken: string; email: string }> {
  const secondaryAuth = getSecondaryAuth();
  try {
    const result = await signInWithPopup(secondaryAuth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const accessToken = credential?.accessToken;
    if (!accessToken) {
      throw new Error("Could not obtain Google Drive access. Please try again and allow Google Drive permission.");
    }
    const email = (result.user?.email || auth.currentUser?.email || "").trim().toLowerCase();
    setDriveAccessToken(accessToken, email);
    return { accessToken, email };
  } finally {
    // Sign out secondary auth instance so it doesn't linger; token stays in memory only
    secondaryAuth.signOut().catch(() => {});
  }
}

function escapeDriveQueryValue(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

function sanitizeFileSegment(value: string): string {
  return (value || "unknown")
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 60) || "unknown";
}

function dataUrlToBytes(dataUrl: string): { bytes: Uint8Array; mimeType: string } {
  if (!dataUrl || !dataUrl.startsWith("data:image/")) {
    throw new Error("Invalid photo data URL.");
  }
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) {
    throw new Error("Malformed photo data URL.");
  }
  const header = dataUrl.slice(0, commaIdx);
  const mimeMatch = header.match(/data:(image\/[a-zA-Z0-9+.-]+);base64/);
  const mimeType = mimeMatch?.[1] || "image/jpeg";
  const base64 = dataUrl.slice(commaIdx + 1);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { bytes, mimeType };
}

async function readDriveErrorDetail(res: Response, fallback: string): Promise<string> {
  try {
    const text = await res.text();
    if (!text) return fallback;
    try {
      const json = JSON.parse(text);
      const message = json?.error?.message;
      if (message) return `${fallback}: ${message}`;
    } catch {
      return `${fallback}: ${text.slice(0, 180)}`;
    }
  } catch {
    // ignore read error
  }
  return fallback;
}

export class DriveAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DriveAuthError";
  }
}

async function findOrCreateFolder(
  folderName: string,
  accessToken: string,
  parentId?: string
): Promise<{ id: string; webViewLink: string }> {
  const cleanName = folderName.trim() || ROOT_PHOTOS_FOLDER_NAME;
  const safeName = escapeDriveQueryValue(cleanName);
  const parentClause = parentId ? ` and '${escapeDriveQueryValue(parentId)}' in parents` : " and 'root' in parents";
  const query = `mimeType = 'application/vnd.google-apps.folder' and name = '${safeName}' and trashed = false${parentClause}`;

  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id,name,webViewLink)&pageSize=5`,
    {
      headers: { Authorization: `Bearer ${accessToken}` }
    }
  );

  if (searchRes.status === 401) {
    clearDriveAccessToken();
    throw new DriveAuthError("Google Drive session expired. Please reconnect Google Drive.");
  }
  if (!searchRes.ok) {
    throw new Error(await readDriveErrorDetail(searchRes, `Google Drive folder lookup failed (${searchRes.status})`));
  }

  const searchData = await searchRes.json();
  if (Array.isArray(searchData.files) && searchData.files.length > 0 && searchData.files[0].id) {
    const existingId = String(searchData.files[0].id);
    return {
      id: existingId,
      webViewLink: String(searchData.files[0].webViewLink || `https://drive.google.com/drive/folders/${existingId}`)
    };
  }

  const metadata: Record<string, any> = {
    name: cleanName,
    mimeType: "application/vnd.google-apps.folder"
  };
  if (parentId) {
    metadata.parents = [parentId];
  }

  const createRes = await fetch("https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(metadata)
  });

  if (createRes.status === 401) {
    clearDriveAccessToken();
    throw new DriveAuthError("Google Drive session expired. Please reconnect Google Drive.");
  }
  if (!createRes.ok) {
    throw new Error(await readDriveErrorDetail(createRes, `Google Drive folder creation failed (${createRes.status})`));
  }

  const created = await createRes.json();
  if (!created?.id) {
    throw new Error("Google Drive did not return a folder ID.");
  }
  const createdId = String(created.id);
  return {
    id: createdId,
    webViewLink: String(created.webViewLink || `https://drive.google.com/drive/folders/${createdId}`)
  };
}

export interface UploadQuizPhotoParams {
  dataUrl: string;
  quizTitle: string;
  quizId: string;
  studentEmail: string;
  stage: "START" | "SUBMIT";
  capturedAt?: number;
  accessToken?: string;
}

export interface UploadedDrivePhotoResult {
  fileId: string;
  name: string;
  webViewLink: string;
  folderUrl: string;
  uploadedBy?: string;
}

/**
 * Builds a RFC-2387 multipart/related body strictly required by Google Drive API v3
 * `uploadType=multipart` endpoint so metadata (name, parents, description) is always honored.
 */
function buildMultipartRelatedBody(
  metadata: Record<string, any>,
  fileBytes: Uint8Array,
  mimeType: string
): { body: Blob; contentType: string } {
  const boundary = `drive_boundary_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const metadataPart =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${mimeType}\r\n\r\n`;
  const closingPart = `\r\n--${boundary}--`;

  const body = new Blob(
    [metadataPart, fileBytes as BlobPart, closingPart],
    { type: `multipart/related; boundary=${boundary}` }
  );

  return {
    body,
    contentType: `multipart/related; boundary=${boundary}`
  };
}

/**
 * Uploads a quiz verification photo to:
 *   My Drive / Quiz Verification Photos / <Quiz Title> (<quizId>) / <email>_<quizId>_<START|SUBMIT>_<timestamp>.jpg
 */
export async function uploadQuizPhotoToDrive(
  params: UploadQuizPhotoParams
): Promise<UploadedDrivePhotoResult> {
  const token = params.accessToken || getDriveAccessToken();
  if (!token) {
    throw new DriveAuthError("Google Drive is not connected.");
  }

  const rootFolder = await findOrCreateFolder(ROOT_PHOTOS_FOLDER_NAME, token);
  cachedRootFolderUrl = rootFolder.webViewLink;

  const quizFolderName = `${(params.quizTitle || "Quiz").trim()} (${params.quizId})`.slice(0, 100);
  const quizFolder = await findOrCreateFolder(quizFolderName, token, rootFolder.id);

  const { bytes, mimeType } = dataUrlToBytes(params.dataUrl);
  const ts = new Date(params.capturedAt || Date.now()).toISOString().replace(/[:.]/g, "-");
  const fileName = `${sanitizeFileSegment(params.studentEmail)}_${sanitizeFileSegment(params.quizId)}_${params.stage}_${ts}.jpg`;

  const metadata = {
    name: fileName,
    parents: [quizFolder.id],
    description: `Quiz verification photo (${params.stage}) for ${params.studentEmail} in ${params.quizTitle}`
  };

  const { body, contentType } = buildMultipartRelatedBody(metadata, bytes, mimeType);

  const uploadRes = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink,parents",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": contentType
      },
      body
    }
  );

  if (uploadRes.status === 401) {
    clearDriveAccessToken();
    throw new DriveAuthError("Google Drive session expired. Please reconnect Google Drive.");
  }
  if (!uploadRes.ok) {
    throw new Error(await readDriveErrorDetail(uploadRes, `Google Drive upload failed (${uploadRes.status})`));
  }

  const data = await uploadRes.json();
  const fileId = String(data.id || "");
  return {
    fileId,
    name: String(data.name || fileName),
    webViewLink: String(data.webViewLink || `https://drive.google.com/file/d/${fileId}/view`),
    folderUrl: quizFolder.webViewLink,
    uploadedBy: getDriveConnectedEmail() || undefined
  };
}
