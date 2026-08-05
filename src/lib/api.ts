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
import { offlineStorage } from "./offlineStorage";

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

// --- Cloudflare D1 Integration & Failover System ---

let isFirestoreHealthy = false;
let isD1Healthy = true;

function markFirestoreHealthy(healthy: boolean) {
  isFirestoreHealthy = false; // User requested to stop using Firestore
}

function markD1Healthy(healthy: boolean) {
  if (isD1Healthy !== healthy) {
    isD1Healthy = healthy;
    console.log(`[Database Sync/Failover] Cloudflare D1 health state is now: ${healthy ? "HEALTHY" : "UNHEALTHY"}`);
    if (!healthy) {
      // Automatically attempt to retry Cloudflare D1 in 30 seconds
      setTimeout(() => {
        isD1Healthy = true;
        console.log("[Database Sync/Failover] Retrying Cloudflare D1 connection...");
      }, 30000);
    }
  }
}

// Execute query on the server proxy for Cloudflare D1
async function d1Query(sql: string, params: any[] = []): Promise<any[]> {
  let lastErr: any;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch("/api/d1/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sql, params })
      });
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || `HTTP error ${res.status}`);
      }
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || "Query execution failed");
      }
      markD1Healthy(true);
      return data.result?.results || [];
    } catch (err: any) {
      lastErr = err;
      if (attempt < 3) {
        await new Promise(resolve => setTimeout(resolve, 300 * attempt));
      }
    }
  }
  console.warn("Cloudflare D1 Query Proxy unavailable:", lastErr?.message || lastErr);
  markD1Healthy(false);
  throw lastErr;
}

// Parse SQLite text columns back to their nested object/array structures
function mapUser(row: any): UserProfile {
  return {
    uid: row.uid,
    email: row.email,
    role: row.role,
    displayName: row.displayName,
    photoURL: row.photoURL,
    sections: row.sections ? JSON.parse(row.sections) : undefined,
    assignedSections: row.assignedSections ? JSON.parse(row.assignedSections) : undefined,
    allowedAdminUids: row.allowedAdminUids ? JSON.parse(row.allowedAdminUids) : undefined,
    createdAt: row.createdAt
  };
}

function mapSection(row: any): Section {
  return {
    id: row.id,
    name: row.name,
    adminUid: row.adminUid,
    createdAt: row.createdAt
  };
}

function mapQuiz(row: any): Quiz {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    professorId: row.professorId,
    imageUrl: row.imageUrl || undefined,
    questions: row.questions ? JSON.parse(row.questions) : [],
    startTime: row.startTime,
    durationMinutes: row.durationMinutes,
    isActive: row.isActive === 1,
    targetSection: row.targetSection || undefined,
    targetSections: row.targetSections ? JSON.parse(row.targetSections) : undefined,
    accessCode: row.accessCode || undefined,
    createdAt: row.createdAt,
    deployedAt: row.deployedAt || undefined,
    sectionAverages: row.sectionAverages ? JSON.parse(row.sectionAverages) : undefined
  };
}

function mapSubmission(row: any): Submission {
  let answersObj = {};
  if (typeof row.answers === "string") {
    try { answersObj = JSON.parse(row.answers); } catch (e) { answersObj = {}; }
  } else if (row.answers && typeof row.answers === "object") {
    answersObj = row.answers;
  }

  let violationsList: any[] = [];
  if (typeof row.violations === "string") {
    try { violationsList = JSON.parse(row.violations); } catch (e) { violationsList = []; }
  } else if (Array.isArray(row.violations)) {
    violationsList = row.violations;
  }

  return {
    id: String(row.id),
    quizId: String(row.quizId),
    professorId: String(row.professorId),
    studentId: String(row.studentId),
    studentEmail: String(row.studentEmail),
    answers: answersObj,
    submittedAt: Number(row.submittedAt),
    score: row.score !== null && row.score !== undefined && row.score !== "" ? Number(row.score) : undefined,
    totalMCQs: row.totalMCQs !== null && row.totalMCQs !== undefined && row.totalMCQs !== "" ? Number(row.totalMCQs) : undefined,
    gradedScore: row.gradedScore !== null && row.gradedScore !== undefined && row.gradedScore !== "" ? Number(row.gradedScore) : undefined,
    gradedFeedback: row.gradedFeedback || undefined,
    violations: violationsList
  };
}

// Primary read operator using Cloudflare D1 SQL
async function runWithFailover<T>(
  firestoreOp: () => Promise<T>,
  d1Op: () => Promise<T>,
  fallbackValue: T
): Promise<T> {
  try {
    return await d1Op();
  } catch (err) {
    console.warn("Cloudflare D1 read failed:", err);
    try {
      return await firestoreOp();
    } catch (fsErr) {
      console.warn("Fallback read failed:", fsErr);
      return fallbackValue;
    }
  }
}

// Primary write operator using Cloudflare D1 SQL
async function writeWithSync(
  firestoreOp: () => Promise<void>,
  d1Op: () => Promise<void>
): Promise<void> {
  try {
    await d1Op();
    markD1Healthy(true);
  } catch (err: any) {
    console.warn("Cloudflare D1 write error:", err);
    markD1Healthy(false);
    throw new Error(err?.message || "Cloudflare D1 database operation failed");
  }
}

export const api = {
  // Users
  async getUser(uid: string): Promise<UserProfile | null> {
    return runWithFailover(
      async () => {
        const snap = await getDoc(doc(db, "users", uid));
        if (!snap.exists()) return null;
        return snap.data() as UserProfile;
      },
      async () => {
        const rows = await d1Query("SELECT * FROM users WHERE uid = ?", [uid]);
        if (rows.length === 0) return null;
        return mapUser(rows[0]);
      },
      null
    );
  },

  async getUserByEmail(email: string): Promise<UserProfile | null> {
    const emailLower = email.trim().toLowerCase();
    return runWithFailover(
      async () => {
        const q = query(collection(db, "users"), where("email", "==", emailLower));
        const snap = await getDocs(q);
        let found: UserProfile | null = null;
        snap.forEach((docSnap) => {
          found = docSnap.data() as UserProfile;
        });
        return found;
      },
      async () => {
        const rows = await d1Query("SELECT * FROM users WHERE LOWER(email) = ?", [emailLower]);
        if (rows.length === 0) return null;
        return mapUser(rows[0]);
      },
      null
    );
  },

  async saveUser(profile: UserProfile): Promise<void> {
    const emailLower = profile.email ? profile.email.trim().toLowerCase() : "";
    await writeWithSync(
      async () => {
        await setDoc(doc(db, "users", profile.uid), profile, { merge: true });
        if (emailLower) {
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
        await d1Query(
          "INSERT OR REPLACE INTO users (uid, email, role, displayName, photoURL, sections, assignedSections, allowedAdminUids, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
          [
            profile.uid,
            profile.email,
            profile.role,
            profile.displayName,
            profile.photoURL,
            profile.sections ? JSON.stringify(profile.sections) : null,
            profile.assignedSections ? JSON.stringify(profile.assignedSections) : null,
            profile.allowedAdminUids ? JSON.stringify(profile.allowedAdminUids) : null,
            profile.createdAt || Date.now()
          ]
        );
        if (emailLower) {
          if (profile.role === "admin") {
            await d1Query("INSERT OR REPLACE INTO whitelisted_admins (email, updatedAt) VALUES (?, ?)", [emailLower, Date.now()]).catch(() => {});
          } else if (profile.role === "professor") {
            await d1Query("INSERT OR REPLACE INTO whitelisted_professors (email, updatedAt) VALUES (?, ?)", [emailLower, Date.now()]).catch(() => {});
          }
        }
      }
    );
  },

  // Quizzes
  async getQuizzes(professorId?: string): Promise<Quiz[]> {
    return runWithFailover(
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
        let rows;
        if (professorId) {
          rows = await d1Query("SELECT * FROM quizzes WHERE professorId = ? ORDER BY createdAt DESC", [professorId]);
        } else {
          rows = await d1Query("SELECT * FROM quizzes ORDER BY createdAt DESC");
        }
        return rows.map(mapQuiz).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      },
      []
    );
  },

  async getQuiz(id: string): Promise<Quiz | null> {
    return runWithFailover(
      async () => {
        const snap = await getDoc(doc(db, "quizzes", id));
        if (!snap.exists()) return null;
        return snap.data() as Quiz;
      },
      async () => {
        const rows = await d1Query("SELECT * FROM quizzes WHERE id = ?", [id]);
        if (rows.length === 0) return null;
        return mapQuiz(rows[0]);
      },
      null
    );
  },

  async saveQuiz(quiz: Quiz): Promise<void> {
    await writeWithSync(
      async () => {
        await setDoc(doc(db, "quizzes", quiz.id), quiz, { merge: true });
      },
      async () => {
        await d1Query(
          "INSERT OR REPLACE INTO quizzes (id, title, description, professorId, imageUrl, questions, startTime, durationMinutes, isActive, targetSection, targetSections, accessCode, createdAt, deployedAt, sectionAverages) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
          [
            quiz.id,
            quiz.title,
            quiz.description,
            quiz.professorId,
            quiz.imageUrl || null,
            JSON.stringify(quiz.questions || []),
            quiz.startTime,
            quiz.durationMinutes,
            quiz.isActive ? 1 : 0,
            quiz.targetSection || null,
            quiz.targetSections ? JSON.stringify(quiz.targetSections) : null,
            quiz.accessCode || null,
            quiz.createdAt,
            quiz.deployedAt || null,
            quiz.sectionAverages ? JSON.stringify(quiz.sectionAverages) : null
          ]
        );
      }
    );
  },

  async deleteQuiz(id: string): Promise<void> {
    await writeWithSync(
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
        await d1Query("DELETE FROM submissions WHERE quizId = ?", [id]);
        await d1Query("DELETE FROM quizzes WHERE id = ?", [id]);
      }
    );
  },

  // Submissions
  async getSubmissions(filters: { quizId?: string; studentId?: string; professorId?: string }): Promise<Submission[]> {
    const remoteSubs = await runWithFailover(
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
        let querySql = "SELECT * FROM submissions";
        const params: any[] = [];
        const conditions: string[] = [];
        if (filters.quizId) {
          conditions.push("quizId = ?");
          params.push(filters.quizId);
        }
        if (filters.studentId) {
          conditions.push("studentId = ?");
          params.push(filters.studentId);
        }
        if (filters.professorId) {
          conditions.push("professorId = ?");
          params.push(filters.professorId);
        }
        if (conditions.length > 0) {
          querySql += " WHERE " + conditions.join(" AND ");
        }
        querySql += " ORDER BY submittedAt DESC";
        const rows = await d1Query(querySql, params);
        return rows.map(mapSubmission);
      },
      []
    );

    // Merge with encrypted offlineStorage cache so recent local updates or un-synced offline submissions are included
    const offlineList = offlineStorage.getOfflineSubmissions();
    const subMap = new Map<string, Submission>();

    remoteSubs.forEach(s => subMap.set(s.id, s));

    offlineList.forEach(item => {
      const decrypted = offlineStorage.decryptSubmission(item.encryptedData, item.id);
      if (decrypted) {
        const existing = subMap.get(decrypted.id);
        if (existing) {
          subMap.set(decrypted.id, {
            ...decrypted,
            ...existing,
            gradedScore: existing.gradedScore !== undefined ? existing.gradedScore : decrypted.gradedScore,
            gradedFeedback: existing.gradedFeedback !== undefined ? existing.gradedFeedback : decrypted.gradedFeedback,
          });
        } else {
          subMap.set(decrypted.id, decrypted);
        }
      }
    });

    const allSubs = Array.from(subMap.values());
    allSubs.sort((a, b) => (b.submittedAt || 0) - (a.submittedAt || 0));

    return allSubs.filter(data => {
      if (filters.studentId && data.studentId !== filters.studentId) return false;
      if (filters.quizId && data.quizId !== filters.quizId) return false;
      if (filters.professorId && data.professorId !== filters.professorId) return false;
      return true;
    });
  },

  async saveSubmission(submission: Submission): Promise<void> {
    // 1. Save to encrypted offline storage immediately so local UI reads reflect the update even if quota is hit
    try {
      offlineStorage.saveOfflineSubmission(submission);
    } catch (err) {
      console.warn("Failed to cache offline submission:", err);
    }

    // 2. Sync to cloud / backend
    await writeWithSync(
      async () => {
        await setDoc(doc(db, "submissions", submission.id), submission, { merge: true });
      },
      async () => {
        await d1Query(
          "INSERT OR REPLACE INTO submissions (id, quizId, professorId, studentId, studentEmail, answers, submittedAt, score, totalMCQs, gradedScore, gradedFeedback, violations) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
          [
            submission.id,
            submission.quizId,
            submission.professorId,
            submission.studentId,
            submission.studentEmail,
            JSON.stringify(submission.answers || {}),
            submission.submittedAt,
            submission.score !== undefined ? submission.score : null,
            submission.totalMCQs !== undefined ? submission.totalMCQs : null,
            submission.gradedScore !== undefined ? submission.gradedScore : null,
            submission.gradedFeedback || null,
            JSON.stringify(submission.violations || [])
          ]
        );
      }
    );
  },

  async deleteSubmission(id: string): Promise<void> {
    await writeWithSync(
      async () => {
        await deleteDoc(doc(db, "submissions", id));
      },
      async () => {
        await d1Query("DELETE FROM submissions WHERE id = ?", [id]);
      }
    );
  },

  // Admin / Sections
  async getUsers(): Promise<UserProfile[]> {
    return runWithFailover(
      async () => {
        const snap = await getDocs(collection(db, "users"));
        const users: UserProfile[] = [];
        snap.forEach((docSnap) => {
          users.push(docSnap.data() as UserProfile);
        });
        return users;
      },
      async () => {
        const rows = await d1Query("SELECT * FROM users ORDER BY createdAt DESC");
        return rows.map(mapUser).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      },
      []
    );
  },

  async getProfessors(): Promise<UserProfile[]> {
    return runWithFailover(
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
        const rows = await d1Query("SELECT * FROM users WHERE role = 'professor' ORDER BY createdAt DESC");
        return rows.map(mapUser).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      },
      []
    );
  },

  async deleteUser(uid: string): Promise<void> {
    await writeWithSync(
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
        try {
          const rows = await d1Query("SELECT * FROM users WHERE uid = ?", [uid]);
          if (rows.length > 0) {
            const profile = mapUser(rows[0]);
            if (profile.email) {
              const emailLower = profile.email.trim().toLowerCase();
              if (profile.role === "admin") {
                await d1Query("DELETE FROM whitelisted_admins WHERE email = ?", [emailLower]).catch(() => {});
              } else if (profile.role === "professor") {
                await d1Query("DELETE FROM whitelisted_professors WHERE email = ?", [emailLower]).catch(() => {});
              }
            }
          }
        } catch (err) {
          console.warn("api: D1 lookup for user whitelist cleanup failed:", err);
        }
        await d1Query("DELETE FROM users WHERE uid = ?", [uid]);
      }
    );
  },

  async getSections(): Promise<Section[]> {
    return runWithFailover(
      async () => {
        const snap = await getDocs(collection(db, "academic_sections"));
        const sections: Section[] = [];
        snap.forEach((docSnap) => {
          sections.push(docSnap.data() as Section);
        });
        return sections;
      },
      async () => {
        const rows = await d1Query("SELECT * FROM academic_sections ORDER BY createdAt DESC");
        return rows.map(mapSection).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      },
      []
    );
  },

  async saveSection(section: Section): Promise<void> {
    await writeWithSync(
      async () => {
        await setDoc(doc(db, "academic_sections", section.id), section, { merge: true });
      },
      async () => {
        await d1Query(
          "INSERT OR REPLACE INTO academic_sections (id, name, adminUid, createdAt) VALUES (?, ?, ?, ?)",
          [section.id, section.name, section.adminUid, section.createdAt]
        );
      }
    );
  },

  async deleteSection(id: string): Promise<void> {
    await writeWithSync(
      async () => {
        await deleteDoc(doc(db, "academic_sections", id));
      },
      async () => {
        await d1Query("DELETE FROM academic_sections WHERE id = ?", [id]);
      }
    );
  }
};

export function getDynamicAccessCode(quizId: string, deployedAt?: number, currentTime?: number): string {
  if (!deployedAt) return "";
  const t = currentTime || Date.now();
  const elapsedMinutes = Math.floor((t - deployedAt) / 60000);
  const minuteIndex = Math.max(0, elapsedMinutes);
  
  // Combined seed string
  const seedStr = `${quizId}_minute_${minuteIndex}`;
  
  // Polynomial rolling hash to disperse input
  let hash = 0;
  const p = 31;
  const m = 1e9 + 9;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash * p + seedStr.charCodeAt(i)) % m;
  }
  
  // Complete dispersion using sine fractional multiplication
  const x = Math.sin(hash) * 10000;
  const randFraction = x - Math.floor(x);
  
  // Generate a random-looking 3-digit number from 100 to 999
  const codeVal = Math.floor(randFraction * 900) + 100;
  return codeVal.toString();
}
