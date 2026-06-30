import { UserProfile, Quiz, Submission, Section } from "../types";
import { 
  collection, 
  doc, 
  getDoc, 
  setDoc, 
  getDocs, 
  deleteDoc, 
  query, 
  where 
} from "firebase/firestore";
import { db, auth } from "./firebase";

enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function syncToCloudflare(url: string, method: "POST" | "DELETE", body?: any) {
  const options: RequestInit = {
    method,
  };
  if (body !== undefined) {
    options.headers = {
      "Content-Type": "application/json"
    };
    options.body = JSON.stringify(body);
  }
  const response = await fetch(url, options);
  if (!response.ok) {
    throw new Error(`Cloudflare dual-write HTTP status ${response.status}`);
  }
}

/**
 * Executes a read operation with an automatic fallback mechanism.
 * If the primary Firestore call fails (e.g., due to quota limits),
 * it automatically switches to reading from the SQL Engine (Cloudflare D1 / Local SQLite).
 */
async function runWithFallback<T>(
  firestoreOp: () => Promise<T>,
  sqliteOp: () => Promise<T>,
  opName: string
): Promise<T> {
  try {
    // Attempt Firestore primary read first
    return await firestoreOp();
  } catch (firestoreError: any) {
    console.warn(`[Failover] Firestore read operation '${opName}' failed. Error:`, firestoreError.message || firestoreError);
    console.warn(`[Failover] Shifting read traffic to SQL Engine (Cloudflare D1 / Local SQLite)...`);
    try {
      return await sqliteOp();
    } catch (sqliteError: any) {
      console.error(`[Failover] Critical: Both Firestore and SQL Engine failed for '${opName}'.`);
      // Throw the primary Firestore error to let the app handle/diagnose the issue
      throw firestoreError;
    }
  }
}

/**
 * Executes a write operation resiliently.
 * It attempts to write to BOTH database engines. If one fails (e.g., Firestore quota exceeded),
 * it proceeds to write to the other. As long as at least one write succeeds, the app remains fully functional!
 */
async function runResilientWrite(
  firestoreWrite: () => Promise<void>,
  sqliteWrite: () => Promise<void>,
  opName: string
): Promise<void> {
  let firestoreFailed = false;
  let firestoreError: any = null;

  try {
    await firestoreWrite();
  } catch (err: any) {
    firestoreFailed = true;
    firestoreError = err;
    console.warn(`[Resilient Write] Firestore '${opName}' write failed (quota limit/offline):`, err.message || err);
  }

  try {
    await sqliteWrite();
  } catch (err: any) {
    console.warn(`[Resilient Write] SQL Engine '${opName}' write failed (error/offline):`, err.message || err);
    if (firestoreFailed) {
      // Both failed - we cannot persist the data. Throw a descriptive error.
      throw new Error(`Dual-write failed for '${opName}'. Firestore error: ${firestoreError?.message || firestoreError}. SQL error: ${err.message || err}`);
    }
  }

  if (firestoreFailed) {
    console.info(`[Resilient Write] Firestore write failed, but Cloudflare D1 write succeeded! Portal remains fully active.`);
  }
}

export const api = {
  // Users
  async getUser(uid: string): Promise<UserProfile | null> {
    const path = `users/${uid}`;
    return runWithFallback(
      async () => {
        const snap = await getDoc(doc(db, "users", uid));
        if (!snap.exists()) return null;
        return snap.data() as UserProfile;
      },
      async () => {
        const response = await fetch(`/api/users/${uid}`);
        if (!response.ok) {
          if (response.status === 404) return null;
          throw new Error(`HTTP ${response.status}`);
        }
        return await response.json();
      },
      `getUser(${uid})`
    );
  },

  async getUserByEmail(email: string): Promise<UserProfile | null> {
    const path = "users";
    return runWithFallback(
      async () => {
        const q = query(collection(db, "users"), where("email", "==", email.trim().toLowerCase()));
        const snap = await getDocs(q);
        let found: UserProfile | null = null;
        snap.forEach((docSnap) => {
          found = docSnap.data() as UserProfile;
        });
        return found;
      },
      async () => {
        const response = await fetch(`/api/users`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const users: UserProfile[] = await response.json();
        return users.find(u => u.email?.trim().toLowerCase() === email.trim().toLowerCase()) || null;
      },
      `getUserByEmail(${email})`
    );
  },

  async saveUser(profile: UserProfile): Promise<void> {
    const path = `users/${profile.uid}`;
    return runResilientWrite(
      async () => {
        await setDoc(doc(db, "users", profile.uid), profile, { merge: true });
        if (profile.email) {
          const emailLower = profile.email.trim().toLowerCase();
          if (profile.role === "admin") {
            await setDoc(doc(db, "whitelisted_admins", emailLower), { 
              email: emailLower, 
              updatedAt: Date.now() 
            }).catch((err) => {
              console.warn("api: Failed to write to whitelisted_admins:", err);
            });
          } else if (profile.role === "professor") {
            await setDoc(doc(db, "whitelisted_professors", emailLower), { 
              email: emailLower, 
              updatedAt: Date.now() 
            }).catch((err) => {
              console.warn("api: Failed to write to whitelisted_professors:", err);
            });
          }
        }
      },
      async () => {
        await syncToCloudflare("/api/users", "POST", profile);
      },
      `saveUser(${profile.uid})`
    );
  },

  // Quizzes
  async getQuizzes(professorId?: string): Promise<Quiz[]> {
    const path = "quizzes";
    return runWithFallback(
      async () => {
        let q;
        if (professorId) {
          q = query(collection(db, "quizzes"), where("professorId", "==", professorId));
        } else {
          q = collection(db, "quizzes");
        }
        const snap = await getDocs(q);
        const quizzes: Quiz[] = [];
        snap.forEach((docSnap) => {
          quizzes.push(docSnap.data() as Quiz);
        });
        return quizzes;
      },
      async () => {
        const url = professorId ? `/api/quizzes?professorId=${encodeURIComponent(professorId)}` : `/api/quizzes`;
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return await response.json();
      },
      `getQuizzes(${professorId || "all"})`
    );
  },

  async getQuiz(id: string): Promise<Quiz | null> {
    const path = `quizzes/${id}`;
    return runWithFallback(
      async () => {
        const snap = await getDoc(doc(db, "quizzes", id));
        if (!snap.exists()) return null;
        return snap.data() as Quiz;
      },
      async () => {
        const response = await fetch(`/api/quizzes/${encodeURIComponent(id)}`);
        if (!response.ok) {
          if (response.status === 404) return null;
          throw new Error(`HTTP ${response.status}`);
        }
        return await response.json();
      },
      `getQuiz(${id})`
    );
  },

  async saveQuiz(quiz: Quiz): Promise<void> {
    const path = `quizzes/${quiz.id}`;
    return runResilientWrite(
      async () => {
        await setDoc(doc(db, "quizzes", quiz.id), quiz, { merge: true });
      },
      async () => {
        await syncToCloudflare("/api/quizzes", "POST", quiz);
      },
      `saveQuiz(${quiz.id})`
    );
  },

  async deleteQuiz(id: string): Promise<void> {
    const path = `quizzes/${id}`;
    return runResilientWrite(
      async () => {
        let subsSnap;
        if (auth.currentUser) {
          const userDoc = await getDoc(doc(db, "users", auth.currentUser.uid));
          const userData = userDoc.exists() ? userDoc.data() as UserProfile : null;
          const role = userData?.role || "student";

          if (role === "admin") {
            subsSnap = await getDocs(query(collection(db, "submissions"), where("quizId", "==", id)));
          } else {
            subsSnap = await getDocs(query(collection(db, "submissions"), where("professorId", "==", auth.currentUser.uid)));
          }
        } else {
          subsSnap = await getDocs(query(collection(db, "submissions"), where("quizId", "==", id)));
        }

        for (const subDoc of subsSnap.docs) {
          if (subDoc.data().quizId === id) {
            await deleteDoc(doc(db, "submissions", subDoc.id));
          }
        }

        await deleteDoc(doc(db, "quizzes", id));
      },
      async () => {
        await syncToCloudflare("/api/quizzes/" + encodeURIComponent(id), "DELETE");
      },
      `deleteQuiz(${id})`
    );
  },

  // Submissions
  async getSubmissions(filters: { quizId?: string; studentId?: string; professorId?: string }): Promise<Submission[]> {
    const path = "submissions";
    return runWithFallback(
      async () => {
        const collRef = collection(db, "submissions");
        let snap;
        if (filters.studentId) {
          snap = await getDocs(query(collRef, where("studentId", "==", filters.studentId)));
        } else if (filters.professorId) {
          snap = await getDocs(query(collRef, where("professorId", "==", filters.professorId)));
        } else if (filters.quizId) {
          snap = await getDocs(query(collRef, where("quizId", "==", filters.quizId)));
        } else {
          snap = await getDocs(collRef);
        }
        
        const submissions: Submission[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data() as Submission;
          let match = true;
          if (filters.studentId && data.studentId !== filters.studentId) match = false;
          if (filters.quizId && data.quizId !== filters.quizId) match = false;
          if (filters.professorId && data.professorId !== filters.professorId) match = false;
          if (match) {
            submissions.push(data);
          }
        });
        return submissions;
      },
      async () => {
        const params = new URLSearchParams();
        if (filters.quizId) params.append("quizId", filters.quizId);
        if (filters.studentId) params.append("studentId", filters.studentId);
        if (filters.professorId) params.append("professorId", filters.professorId);
        
        const response = await fetch(`/api/submissions?${params.toString()}`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return await response.json();
      },
      `getSubmissions(${JSON.stringify(filters)})`
    );
  },

  async saveSubmission(submission: Submission): Promise<void> {
    const path = `submissions/${submission.id}`;
    return runResilientWrite(
      async () => {
        await setDoc(doc(db, "submissions", submission.id), submission, { merge: true });
      },
      async () => {
        await syncToCloudflare("/api/submissions", "POST", submission);
      },
      `saveSubmission(${submission.id})`
    );
  },

  async deleteSubmission(id: string): Promise<void> {
    const path = `submissions/${id}`;
    return runResilientWrite(
      async () => {
        await deleteDoc(doc(db, "submissions", id));
      },
      async () => {
        await syncToCloudflare("/api/submissions/" + encodeURIComponent(id), "DELETE");
      },
      `deleteSubmission(${id})`
    );
  },

  // Admin / Sections
  async getUsers(): Promise<UserProfile[]> {
    const path = "users";
    return runWithFallback(
      async () => {
        const snap = await getDocs(collection(db, "users"));
        const users: UserProfile[] = [];
        snap.forEach((docSnap) => {
          users.push(docSnap.data() as UserProfile);
        });
        return users;
      },
      async () => {
        const response = await fetch(`/api/users`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return await response.json();
      },
      "getUsers()"
    );
  },

  async getProfessors(): Promise<UserProfile[]> {
    const path = "users";
    return runWithFallback(
      async () => {
        const q = query(collection(db, "users"), where("role", "==", "professor"));
        const snap = await getDocs(q);
        const professors: UserProfile[] = [];
        snap.forEach((docSnap) => {
          professors.push(docSnap.data() as UserProfile);
        });
        return professors;
      },
      async () => {
        const response = await fetch(`/api/users`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const users: UserProfile[] = await response.json();
        return users.filter(u => u.role === "professor");
      },
      "getProfessors()"
    );
  },

  async deleteUser(uid: string): Promise<void> {
    const path = `users/${uid}`;
    return runResilientWrite(
      async () => {
        try {
          const userRef = doc(db, "users", uid);
          const userSnap = await getDoc(userRef);
          if (userSnap.exists()) {
            const profile = userSnap.data() as UserProfile;
            if (profile.email) {
              const emailLower = profile.email.trim().toLowerCase();
              if (profile.role === "admin") {
                await deleteDoc(doc(db, "whitelisted_admins", emailLower)).catch(() => {});
              } else if (profile.role === "professor") {
                await deleteDoc(doc(db, "whitelisted_professors", emailLower)).catch(() => {});
              }
            }
          }
        } catch (err) {
          console.warn("api: Safe lookup for user whitelist cleanup failed:", err);
        }
        
        await deleteDoc(doc(db, "users", uid));
      },
      async () => {
        await syncToCloudflare("/api/users/" + encodeURIComponent(uid), "DELETE");
      },
      `deleteUser(${uid})`
    );
  },

  async getSections(): Promise<Section[]> {
    const path = "academic_sections";
    return runWithFallback(
      async () => {
        const snap = await getDocs(collection(db, "academic_sections"));
        const sections: Section[] = [];
        snap.forEach((docSnap) => {
          sections.push(docSnap.data() as Section);
        });
        return sections;
      },
      async () => {
        const response = await fetch(`/api/sections`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return await response.json();
      },
      "getSections()"
    );
  },

  async saveSection(section: Section): Promise<void> {
    const path = `academic_sections/${section.id}`;
    return runResilientWrite(
      async () => {
        await setDoc(doc(db, "academic_sections", section.id), section, { merge: true });
      },
      async () => {
        await syncToCloudflare("/api/sections", "POST", section);
      },
      `saveSection(${section.id})`
    );
  },

  async deleteSection(id: string): Promise<void> {
    const path = `academic_sections/${id}`;
    return runResilientWrite(
      async () => {
        await deleteDoc(doc(db, "academic_sections", id));
      },
      async () => {
        await syncToCloudflare("/api/sections/" + encodeURIComponent(id), "DELETE");
      },
      `deleteSection(${id})`
    );
  }
};
