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

// --- Cloudflare D1 Integration & Failover System ---

let isFirestoreHealthy = true;
let isD1Healthy = true;

function markFirestoreHealthy(healthy: boolean) {
  if (isFirestoreHealthy !== healthy) {
    isFirestoreHealthy = healthy;
    console.log(`[Database Sync/Failover] Firestore health state is now: ${healthy ? "HEALTHY" : "QUOTA EXCEEDED / UNHEALTHY"}`);
    if (!healthy) {
      // Automatically attempt to retry Firestore in 30 seconds
      setTimeout(() => {
        isFirestoreHealthy = true;
        console.log("[Database Sync/Failover] Retrying Firestore connection...");
      }, 30000);
    }
  }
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
  } catch (err) {
    console.error("Cloudflare D1 Query Proxy failed:", err);
    markD1Healthy(false);
    throw err;
  }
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
  return {
    id: row.id,
    quizId: row.quizId,
    professorId: row.professorId,
    studentId: row.studentId,
    studentEmail: row.studentEmail,
    answers: row.answers ? JSON.parse(row.answers) : {},
    submittedAt: row.submittedAt,
    score: row.score !== null ? row.score : undefined,
    totalMCQs: row.totalMCQs !== null ? row.totalMCQs : undefined,
    gradedScore: row.gradedScore !== null ? row.gradedScore : undefined,
    gradedFeedback: row.gradedFeedback || undefined,
    violations: row.violations ? JSON.parse(row.violations) : []
  };
}

// Safe read operator with failover
async function runWithFailover<T>(
  firestoreOp: () => Promise<T>,
  d1Op: () => Promise<T>,
  fallbackValue: T
): Promise<T> {
  if (isFirestoreHealthy) {
    try {
      return await firestoreOp();
    } catch (err: any) {
      console.warn("Firestore read failed, checking fallback:", err);
      const errMsg = err?.message || String(err);
      if (
        errMsg.includes("Quota") || 
        errMsg.includes("quota") || 
        errMsg.includes("permission") || 
        errMsg.includes("Permission") || 
        errMsg.includes("offline")
      ) {
        markFirestoreHealthy(false);
      }
      if (isD1Healthy) {
        try {
          console.log("Routing read request to Cloudflare D1 database...");
          return await d1Op();
        } catch (d1Err) {
          console.error("Cloudflare D1 read fallback also failed:", d1Err);
          return fallbackValue;
        }
      } else {
        return fallbackValue;
      }
    }
  } else {
    if (isD1Healthy) {
      try {
        console.log("Firestore is currently marked unhealthy/out-of-quota. Routing directly to Cloudflare D1.");
        return await d1Op();
      } catch (d1Err) {
        console.error("Cloudflare D1 read failed, retrying Firestore as last resort:", d1Err);
        try {
          const res = await firestoreOp();
          markFirestoreHealthy(true);
          return res;
        } catch (fsErr) {
          console.error("Last resort Firestore read retry also failed:", fsErr);
          return fallbackValue;
        }
      }
    } else {
      try {
        const res = await firestoreOp();
        markFirestoreHealthy(true);
        return res;
      } catch (fsErr) {
        return fallbackValue;
      }
    }
  }
}

// Dual-write operator to keep both databases in sync
async function writeWithSync(
  firestoreOp: () => Promise<void>,
  d1Op: () => Promise<void>
): Promise<void> {
  const awaitPromises: Promise<void>[] = [];

  // 1. Firestore Write
  const fsPromise = firestoreOp()
    .then(() => {
      markFirestoreHealthy(true);
    })
    .catch((err) => {
      console.error("Sync Write: Firestore write failed:", err);
      const errMsg = err?.message || String(err);
      if (
        errMsg.includes("Quota") || 
        errMsg.includes("quota") || 
        errMsg.includes("permission") || 
        errMsg.includes("Permission") || 
        errMsg.includes("offline")
      ) {
        markFirestoreHealthy(false);
      }
    });

  if (isFirestoreHealthy) {
    awaitPromises.push(fsPromise);
  } else {
    console.warn("Sync Write: Firestore is marked unhealthy, executing write in background to check for recovery.");
  }

  // 2. Cloudflare D1 Write
  const d1Promise = d1Op()
    .then(() => {
      markD1Healthy(true);
    })
    .catch((err) => {
      console.error("Sync Write: Cloudflare D1 write failed:", err);
      markD1Healthy(false);
    });

  if (isD1Healthy) {
    awaitPromises.push(d1Promise);
  } else {
    console.warn("Sync Write: Cloudflare D1 is marked unhealthy, executing write in background to check for recovery.");
  }

  // 3. Fallback: If both are marked unhealthy, we await both to verify status
  if (awaitPromises.length === 0) {
    console.warn("Sync Write: Both databases are marked unhealthy. Awaiting both writes as fallback.");
    awaitPromises.push(fsPromise, d1Promise);
  }

  await Promise.all(awaitPromises);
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
          rows = await d1Query("SELECT * FROM quizzes WHERE professorId = ?", [professorId]);
        } else {
          rows = await d1Query("SELECT * FROM quizzes");
        }
        return rows.map(mapQuiz);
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
    return runWithFailover(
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
        const rows = await d1Query(querySql, params);
        return rows.map(mapSubmission);
      },
      []
    );
  },

  async saveSubmission(submission: Submission): Promise<void> {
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
        const rows = await d1Query("SELECT * FROM users");
        return rows.map(mapUser);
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
        const rows = await d1Query("SELECT * FROM users WHERE role = 'professor'");
        return rows.map(mapUser);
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
        const rows = await d1Query("SELECT * FROM academic_sections");
        return rows.map(mapSection);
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
