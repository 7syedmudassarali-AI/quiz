import { auth } from "./firebase";
import type { EvidenceRecord, EvidenceStage } from "../types";

const PENDING_DB_NAME = "uet_quiz_evidence_retry_queue";
const PENDING_STORE_NAME = "pending_photos";

export interface PendingEvidencePhoto {
  id: string; // `${quizId}_${studentId}_${stage}`
  quizId: string;
  submissionId: string;
  stage: EvidenceStage;
  imageBase64: string;
  capturedAt: number;
  attempts: number;
  lastError?: string;
}

export interface EvidenceUploadResult {
  ok: boolean;
  alreadyUploaded?: boolean;
  notConfigured?: boolean;
  retryable?: boolean;
  error?: string;
  evidence?: EvidenceRecord;
}

// --- Lightweight IndexedDB pending queue (browser-local ONLY; NEVER written to D1) ---
function openPendingDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(PENDING_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(PENDING_STORE_NAME)) {
          db.createObjectStore(PENDING_STORE_NAME, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function savePendingPhotoLocal(entry: PendingEvidencePhoto): Promise<void> {
  const db = await openPendingDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(PENDING_STORE_NAME, "readwrite");
      tx.objectStore(PENDING_STORE_NAME).put(entry);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

async function removePendingPhotoLocal(id: string): Promise<void> {
  const db = await openPendingDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(PENDING_STORE_NAME, "readwrite");
      tx.objectStore(PENDING_STORE_NAME).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function getPendingPhotosForQuiz(quizId: string): Promise<PendingEvidencePhoto[]> {
  const db = await openPendingDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(PENDING_STORE_NAME, "readonly");
      const req = tx.objectStore(PENDING_STORE_NAME).getAll();
      req.onsuccess = () => {
        const rows = (Array.isArray(req.result) ? req.result : []) as PendingEvidencePhoto[];
        db.close();
        resolve(rows.filter((r) => r.quizId === quizId));
      };
      req.onerror = () => {
        db.close();
        resolve([]);
      };
    } catch {
      db.close();
      resolve([]);
    }
  });
}

export async function getAllPendingEvidencePhotos(): Promise<PendingEvidencePhoto[]> {
  const db = await openPendingDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(PENDING_STORE_NAME, "readonly");
      const req = tx.objectStore(PENDING_STORE_NAME).getAll();
      req.onsuccess = () => {
        db.close();
        resolve((Array.isArray(req.result) ? req.result : []) as PendingEvidencePhoto[]);
      };
      req.onerror = () => {
        db.close();
        resolve([]);
      };
    } catch {
      db.close();
      resolve([]);
    }
  });
}

async function getFirebaseIdToken(forceRefresh = false): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error("You must be signed in to access quiz evidence.");
  }
  return currentUser.getIdToken(forceRefresh);
}

async function markEvidenceStatusOnServer(quizId: string, status: "pending" | "failed"): Promise<void> {
  try {
    const token = await getFirebaseIdToken();
    await fetch("/api/evidence/mark-status", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ quizId, status })
    });
  } catch {
    // Non-blocking metadata update
  }
}

/**
 * Uploads a captured START or END photograph directly to the backend,
 * which uploads it to private Google Drive and saves ONLY the file ID + metadata in D1.
 * On failure, retains the photo ONLY in browser-local IndexedDB for retry (never D1).
 */
export async function uploadEvidencePhoto(params: {
  quizId: string;
  submissionId: string;
  studentId: string;
  stage: EvidenceStage;
  imageBase64: string;
  capturedAt: number;
  existingAttempts?: number;
}): Promise<EvidenceUploadResult> {
  const pendingKey = `${params.quizId}_${params.studentId}_${params.stage}`;
  const attempts = (params.existingAttempts || 0) + 1;

  if (typeof navigator !== "undefined" && !navigator.onLine) {
    await savePendingPhotoLocal({
      id: pendingKey,
      quizId: params.quizId,
      submissionId: params.submissionId,
      stage: params.stage,
      imageBase64: params.imageBase64,
      capturedAt: params.capturedAt,
      attempts,
      lastError: "Offline — queued for upload when internet reconnects."
    });
    return {
      ok: false,
      retryable: true,
      error: "Offline — queued for upload when internet reconnects."
    };
  }

  try {
    let token = await getFirebaseIdToken(false);
    let res = await fetch("/api/evidence/upload", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        quizId: params.quizId,
        submissionId: params.submissionId,
        stage: params.stage,
        capturedAt: params.capturedAt,
        imageBase64: params.imageBase64
      })
    });

    // Retry once on expired token
    if (res.status === 401) {
      token = await getFirebaseIdToken(true);
      res = await fetch("/api/evidence/upload", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          quizId: params.quizId,
          submissionId: params.submissionId,
          stage: params.stage,
          capturedAt: params.capturedAt,
          imageBase64: params.imageBase64
        })
      });
    }

    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.success) {
      await removePendingPhotoLocal(pendingKey);
      return {
        ok: true,
        alreadyUploaded: Boolean(data.alreadyUploaded),
        evidence: data.evidence as EvidenceRecord
      };
    }

    const errorMessage = data?.error || `Evidence upload failed (${res.status}).`;
    await savePendingPhotoLocal({
      id: pendingKey,
      quizId: params.quizId,
      submissionId: params.submissionId,
      stage: params.stage,
      imageBase64: params.imageBase64,
      capturedAt: params.capturedAt,
      attempts,
      lastError: errorMessage
    });

    return {
      ok: false,
      retryable: data?.retryable !== false,
      notConfigured: Boolean(data?.notConfigured),
      error: errorMessage
    };
  } catch (err: any) {
    const errorMessage = err?.message || "Network error during evidence upload.";
    await savePendingPhotoLocal({
      id: pendingKey,
      quizId: params.quizId,
      submissionId: params.submissionId,
      stage: params.stage,
      imageBase64: params.imageBase64,
      capturedAt: params.capturedAt,
      attempts,
      lastError: errorMessage
    });
    markEvidenceStatusOnServer(params.quizId, "failed").catch(() => {});
    return {
      ok: false,
      retryable: true,
      error: errorMessage
    };
  }
}

/**
 * Retries all failed/pending local evidence uploads (for the currently signed-in student).
 */
export async function retryPendingEvidenceForQuiz(
  quizId: string,
  studentId: string
): Promise<{ uploaded: number; failed: number; lastError?: string; notConfigured?: boolean }> {
  const pending = await getPendingPhotosForQuiz(quizId);
  let uploaded = 0;
  let failed = 0;
  let lastError: string | undefined;
  let notConfigured = false;

  for (const item of pending) {
    const result = await uploadEvidencePhoto({
      quizId: item.quizId,
      submissionId: item.submissionId,
      studentId,
      stage: item.stage,
      imageBase64: item.imageBase64,
      capturedAt: item.capturedAt,
      existingAttempts: item.attempts
    });
    if (result.ok) {
      uploaded++;
    } else {
      failed++;
      lastError = result.error;
      if (result.notConfigured) notConfigured = true;
    }
  }

  return { uploaded, failed, lastError, notConfigured };
}

/**
 * Fetches lightweight evidence metadata (NO Base64, NO public Drive URLs)
 * for authorized administrators and professors.
 */
export async function fetchEvidenceList(quizId?: string): Promise<{
  configured: boolean;
  items: EvidenceRecord[];
}> {
  const token = await getFirebaseIdToken();
  const qs = quizId ? `?quizId=${encodeURIComponent(quizId)}` : "";
  const res = await fetch(`/api/evidence/list${qs}`, {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || `Failed to load evidence records (${res.status}).`);
  }
  return {
    configured: Boolean(data.configured),
    items: (Array.isArray(data.items) ? data.items : []) as EvidenceRecord[]
  };
}

/**
 * Securely streams a private evidence photograph from Google Drive through the backend.
 * Caller must revoke the returned object URL when finished.
 */
export async function fetchEvidenceImageObjectUrl(
  evidenceId: string,
  stage: EvidenceStage
): Promise<string> {
  const token = await getFirebaseIdToken();
  const res = await fetch(
    `/api/evidence/image/${encodeURIComponent(evidenceId)}/${encodeURIComponent(stage)}`,
    {
      headers: {
        Authorization: `Bearer ${token}`
      }
    }
  );
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData?.error || `Unable to load image (${res.status}).`);
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
