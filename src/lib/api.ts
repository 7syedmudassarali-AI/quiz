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

export const api = {
  // Users
  async getUser(uid: string): Promise<UserProfile | null> {
    try {
      const snap = await getDoc(doc(db, "users", uid));
      if (!snap.exists()) return null;
      return snap.data() as UserProfile;
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${uid}`);
    }
  },

  async getUserByEmail(email: string): Promise<UserProfile | null> {
    try {
      const q = query(collection(db, "users"), where("email", "==", email.trim().toLowerCase()));
      const snap = await getDocs(q);
      let found: UserProfile | null = null;
      snap.forEach((docSnap) => {
        found = docSnap.data() as UserProfile;
      });
      return found;
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, "users");
    }
  },

  async saveUser(profile: UserProfile): Promise<void> {
    try {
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
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${profile.uid}`);
    }
  },

  // Quizzes
  async getQuizzes(professorId?: string): Promise<Quiz[]> {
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
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, "quizzes");
    }
  },

  async getQuiz(id: string): Promise<Quiz | null> {
    try {
      const snap = await getDoc(doc(db, "quizzes", id));
      if (!snap.exists()) return null;
      return snap.data() as Quiz;
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `quizzes/${id}`);
    }
  },

  async saveQuiz(quiz: Quiz): Promise<void> {
    try {
      await setDoc(doc(db, "quizzes", quiz.id), quiz, { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `quizzes/${quiz.id}`);
    }
  },

  async deleteQuiz(id: string): Promise<void> {
    try {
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
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `quizzes/${id}`);
    }
  },

  // Submissions
  async getSubmissions(filters: { quizId?: string; studentId?: string; professorId?: string }): Promise<Submission[]> {
    try {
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
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, "submissions");
    }
  },

  async saveSubmission(submission: Submission): Promise<void> {
    try {
      await setDoc(doc(db, "submissions", submission.id), submission, { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `submissions/${submission.id}`);
    }
  },

  async deleteSubmission(id: string): Promise<void> {
    try {
      await deleteDoc(doc(db, "submissions", id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `submissions/${id}`);
    }
  },

  // Admin / Sections
  async getUsers(): Promise<UserProfile[]> {
    try {
      const snap = await getDocs(collection(db, "users"));
      const users: UserProfile[] = [];
      snap.forEach((docSnap) => {
        users.push(docSnap.data() as UserProfile);
      });
      return users;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, "users");
    }
  },

  async getProfessors(): Promise<UserProfile[]> {
    try {
      const q = query(collection(db, "users"), where("role", "==", "professor"));
      const snap = await getDocs(q);
      const professors: UserProfile[] = [];
      snap.forEach((docSnap) => {
        professors.push(docSnap.data() as UserProfile);
      });
      return professors;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, "users");
    }
  },

  async deleteUser(uid: string): Promise<void> {
    try {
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
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
    }
  },

  async getSections(): Promise<Section[]> {
    try {
      const snap = await getDocs(collection(db, "academic_sections"));
      const sections: Section[] = [];
      snap.forEach((docSnap) => {
        sections.push(docSnap.data() as Section);
      });
      return sections;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, "academic_sections");
    }
  },

  async saveSection(section: Section): Promise<void> {
    try {
      await setDoc(doc(db, "academic_sections", section.id), section, { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `academic_sections/${section.id}`);
    }
  },

  async deleteSection(id: string): Promise<void> {
    try {
      await deleteDoc(doc(db, "academic_sections", id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `academic_sections/${id}`);
    }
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
