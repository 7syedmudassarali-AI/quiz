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
  try {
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
      console.warn(`Dual sync to ${url} returned HTTP ${response.status}`);
    }
  } catch (error) {
    console.error(`Dual sync to ${url} failed with exception:`, error);
  }
}

export const api = {
  // Users
  async getUser(uid: string): Promise<UserProfile | null> {
    const path = `users/${uid}`;
    try {
      const snap = await getDoc(doc(db, "users", uid));
      if (!snap.exists()) return null;
      return snap.data() as UserProfile;
    } catch (e) {
      handleFirestoreError(e, OperationType.GET, path);
    }
  },

  async getUserByEmail(email: string): Promise<UserProfile | null> {
    const path = "users";
    try {
      const q = query(collection(db, "users"), where("email", "==", email.trim().toLowerCase()));
      const snap = await getDocs(q);
      let found: UserProfile | null = null;
      snap.forEach((docSnap) => {
        found = docSnap.data() as UserProfile;
      });
      return found;
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, path);
    }
  },

  async saveUser(profile: UserProfile): Promise<void> {
    const path = `users/${profile.uid}`;
    try {
      await setDoc(doc(db, "users", profile.uid), profile, { merge: true });
      
      // Dual-write to Cloudflare D1
      await syncToCloudflare("/api/users", "POST", profile);

      // Auto-sync whitelist documents to facilitate role validation in security rules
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
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  },

  // Quizzes
  async getQuizzes(professorId?: string): Promise<Quiz[]> {
    const path = "quizzes";
    try {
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
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, path);
    }
  },

  async getQuiz(id: string): Promise<Quiz | null> {
    const path = `quizzes/${id}`;
    try {
      const snap = await getDoc(doc(db, "quizzes", id));
      if (!snap.exists()) return null;
      return snap.data() as Quiz;
    } catch (e) {
      handleFirestoreError(e, OperationType.GET, path);
    }
  },

  async saveQuiz(quiz: Quiz): Promise<void> {
    const path = `quizzes/${quiz.id}`;
    try {
      await setDoc(doc(db, "quizzes", quiz.id), quiz, { merge: true });

      // Dual-write to Cloudflare D1
      await syncToCloudflare("/api/quizzes", "POST", quiz);
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  },

  async deleteQuiz(id: string): Promise<void> {
    const path = `quizzes/${id}`;
    try {
      // Determine user privilege to ensure the correct query shape matching firestore security rules
      let subsSnap;
      if (auth.currentUser) {
        const userDoc = await getDoc(doc(db, "users", auth.currentUser.uid));
        const userData = userDoc.exists() ? userDoc.data() as UserProfile : null;
        const role = userData?.role || "student";

        if (role === "admin") {
          // Admins can query all submissions of this quiz directly without rule restriction
          subsSnap = await getDocs(query(collection(db, "submissions"), where("quizId", "==", id)));
        } else {
          // Non-admin professors must filter by professorId to satisfy the list security rule constraints
          subsSnap = await getDocs(query(collection(db, "submissions"), where("professorId", "==", auth.currentUser.uid)));
        }
      } else {
        subsSnap = await getDocs(query(collection(db, "submissions"), where("quizId", "==", id)));
      }

      // Loop through and delete submissions matching this quiz ID
      for (const subDoc of subsSnap.docs) {
        if (subDoc.data().quizId === id) {
          await deleteDoc(doc(db, "submissions", subDoc.id));
        }
      }

      // Finally delete the quiz document
      await deleteDoc(doc(db, "quizzes", id));

      // Dual-delete from Cloudflare D1
      await syncToCloudflare("/api/quizzes/" + id, "DELETE");
    } catch (e) {
      handleFirestoreError(e, OperationType.DELETE, path);
    }
  },

  // Submissions
  async getSubmissions(filters: { quizId?: string; studentId?: string; professorId?: string }): Promise<Submission[]> {
    const path = "submissions";
    try {
      const collRef = collection(db, "submissions");
      let snap;
      // Fetch using the most specific filter to reduce data loading, then filter rest in browser.
      // This protects us from missing compound indexes in Firestore.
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
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, path);
    }
  },

  async saveSubmission(submission: Submission): Promise<void> {
    const path = `submissions/${submission.id}`;
    try {
      await setDoc(doc(db, "submissions", submission.id), submission, { merge: true });

      // Dual-write to Cloudflare D1
      await syncToCloudflare("/api/submissions", "POST", submission);
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  },

  async deleteSubmission(id: string): Promise<void> {
    const path = `submissions/${id}`;
    try {
      await deleteDoc(doc(db, "submissions", id));

      // Dual-delete from Cloudflare D1
      await syncToCloudflare("/api/submissions/" + id, "DELETE");
    } catch (e) {
      handleFirestoreError(e, OperationType.DELETE, path);
    }
  },

  // Admin / Sections
  async getUsers(): Promise<UserProfile[]> {
    const path = "users";
    try {
      const snap = await getDocs(collection(db, "users"));
      const users: UserProfile[] = [];
      snap.forEach((docSnap) => {
        users.push(docSnap.data() as UserProfile);
      });
      return users;
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, path);
    }
  },

  async getProfessors(): Promise<UserProfile[]> {
    const path = "users";
    try {
      const q = query(collection(db, "users"), where("role", "==", "professor"));
      const snap = await getDocs(q);
      const professors: UserProfile[] = [];
      snap.forEach((docSnap) => {
        professors.push(docSnap.data() as UserProfile);
      });
      return professors;
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, path);
    }
  },

  async deleteUser(uid: string): Promise<void> {
    const path = `users/${uid}`;
    try {
      // First try to read the user to delete corresponding whitelist entries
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

      // Dual-delete from Cloudflare D1
      await syncToCloudflare("/api/users/" + uid, "DELETE");
    } catch (e) {
      handleFirestoreError(e, OperationType.DELETE, path);
    }
  },

  async getSections(): Promise<Section[]> {
    const path = "academic_sections";
    try {
      const snap = await getDocs(collection(db, "academic_sections"));
      const sections: Section[] = [];
      snap.forEach((docSnap) => {
        sections.push(docSnap.data() as Section);
      });
      return sections;
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, path);
    }
  },

  async saveSection(section: Section): Promise<void> {
    const path = `academic_sections/${section.id}`;
    try {
      await setDoc(doc(db, "academic_sections", section.id), section, { merge: true });

      // Dual-write to Cloudflare D1
      await syncToCloudflare("/api/sections", "POST", section);
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  },

  async deleteSection(id: string): Promise<void> {
    const path = `academic_sections/${id}`;
    try {
      await deleteDoc(doc(db, "academic_sections", id));

      // Dual-delete from Cloudflare D1
      await syncToCloudflare("/api/sections/" + id, "DELETE");
    } catch (e) {
      handleFirestoreError(e, OperationType.DELETE, path);
    }
  }
};
