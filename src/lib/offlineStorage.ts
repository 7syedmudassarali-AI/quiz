import { Submission } from "../types";

const ENCRYPTION_SECRET = "quiz-portal-quantum-cryptography-salt-2026";
const STORAGE_KEY = "offline_quiz_submissions";

/**
 * Encrypts a text string using a lightweight XOR cipher and base64 encoding.
 * This secures the answers in localStorage so they cannot be inspected in plain text.
 */
function encrypt(text: string, key: string): string {
  let result = "";
  for (let i = 0; i < text.length; i++) {
    const charCode = text.charCodeAt(i) ^ key.charCodeAt(i % key.length);
    result += String.fromCharCode(charCode);
  }
  return btoa(unescape(encodeURIComponent(result)));
}

/**
 * Decrypts a base64 encoded, XOR-ciphered string back to plain text.
 */
function decrypt(encoded: string, key: string): string {
  try {
    const text = decodeURIComponent(escape(atob(encoded)));
    let result = "";
    for (let i = 0; i < text.length; i++) {
      const charCode = text.charCodeAt(i) ^ key.charCodeAt(i % key.length);
      result += String.fromCharCode(charCode);
    }
    return result;
  } catch (err) {
    console.error("Decryption failed:", err);
    throw new Error("Integrity error: Failed to decrypt cached submission data.");
  }
}

export const offlineStorage = {
  /**
   * Encrypts and saves a quiz submission to localStorage
   */
  saveOfflineSubmission(submission: Submission): void {
    try {
      const allSubmissions = this.getOfflineSubmissions();
      // Remove any existing offline copy for this submission to avoid duplicates
      const filtered = allSubmissions.filter(item => item.id !== submission.id);
      
      const serialized = JSON.stringify(submission);
      const encryptedData = encrypt(serialized, ENCRYPTION_SECRET + "_" + submission.id);
      
      filtered.push({
        id: submission.id,
        encryptedData,
        savedAt: Date.now()
      });
      
      localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
      console.log(`[Offline Storage] Encrypted and saved submission ${submission.id} to local cache.`);
    } catch (err) {
      console.error("[Offline Storage] Failed to save offline submission:", err);
    }
  },

  /**
   * Retrieves all decrypted offline submissions from localStorage
   */
  getOfflineSubmissions(): { id: string; encryptedData: string; savedAt: number }[] {
    try {
      const data = localStorage.getItem(STORAGE_KEY);
      if (!data) return [];
      return JSON.parse(data);
    } catch (err) {
      console.error("[Offline Storage] Failed to read storage:", err);
      return [];
    }
  },

  /**
   * Decrypts a single offline submission record
   */
  decryptSubmission(encryptedData: string, id: string): Submission | null {
    try {
      const decryptedStr = decrypt(encryptedData, ENCRYPTION_SECRET + "_" + id);
      return JSON.parse(decryptedStr) as Submission;
    } catch (err) {
      console.error(`[Offline Storage] Decryption failed for submission ${id}:`, err);
      return null;
    }
  },

  /**
   * Removes a quiz submission from offline cache (e.g., after successful sync)
   */
  removeOfflineSubmission(id: string): void {
    try {
      const allSubmissions = this.getOfflineSubmissions();
      const filtered = allSubmissions.filter(item => item.id !== id);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
      console.log(`[Offline Storage] Removed synced submission ${id} from local cache.`);
    } catch (err) {
      console.error("[Offline Storage] Failed to remove offline submission:", err);
    }
  },

  /**
   * Removes all cached offline submissions belonging to a specific quiz ID
   */
  removeOfflineSubmissionsForQuiz(quizId: string): void {
    try {
      const allSubmissions = this.getOfflineSubmissions();
      const filtered = allSubmissions.filter(item => {
        const submission = this.decryptSubmission(item.encryptedData, item.id);
        return submission ? submission.quizId !== quizId : true;
      });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
      console.log(`[Offline Storage] Purged offline cached submissions for deleted quiz ${quizId}.`);
    } catch (err) {
      console.error("[Offline Storage] Failed to remove submissions for quiz:", err);
    }
  },

  /**
   * Checks if there are any cached offline submissions
   */
  hasOfflineSubmissions(): boolean {
    return this.getOfflineSubmissions().length > 0;
  },

  /**
   * Synchronizes all offline submissions by uploading them to the cloud.
   * Calls the provided upload callback for each record.
   */
  async syncOfflineSubmissions(
    uploadCallback: (submission: Submission) => Promise<void>
  ): Promise<{ successCount: number; failedCount: number }> {
    const list = this.getOfflineSubmissions();
    let successCount = 0;
    let failedCount = 0;

    if (list.length === 0) {
      return { successCount, failedCount };
    }

    console.log(`[Offline Storage] Initiating synchronization for ${list.length} pending offline submissions...`);

    for (const item of list) {
      const submission = this.decryptSubmission(item.encryptedData, item.id);
      if (!submission) {
        // If decryption is impossible, we skip it to prevent blockage (or handle corrupted state)
        failedCount++;
        continue;
      }

      try {
        await uploadCallback(submission);
        this.removeOfflineSubmission(item.id);
        successCount++;
        console.log(`[Offline Storage] Sync SUCCESS: Submission ${item.id} uploaded and cleared.`);
      } catch (err) {
        failedCount++;
        console.warn(`[Offline Storage] Sync FAILED for submission ${item.id}. Retrying later. Error:`, err);
      }
    }

    return { successCount, failedCount };
  }
};
