import { 
  UserProfile, 
  Quiz, 
  Submission, 
  Section, 
  ActivityLog, 
  ActivityLogType,
  LogSeverity, 
  Complaint, 
  ComplaintStatus, 
  AccessPermissions, 
  BroadcastNotification, 
  NotificationAudience, 
  NotificationSeverity,
  QuizStatus,
  StudentApplication,
  ApplicationRoleType,
  ApplicationStatus,
  RoleApplication,
  ProgramWorkspaceConfig,
  SectionMate,
  AttendanceStatus,
  SectionAttendanceRecord
} from "../types";
import { offlineStorage } from "./offlineStorage";

// --- Cloudflare D1 Integration ---

let isD1Healthy = true;

// In-memory cache with safe invalidation strategy to prevent unnecessary duplicate D1 reads
let cachedUsers: UserProfile[] | null = null;
let cachedUsersTime = 0;
let inFlightUsersPromise: Promise<UserProfile[]> | null = null;

let cachedProfessors: UserProfile[] | null = null;
let cachedProfessorsTime = 0;
let inFlightProfessorsPromise: Promise<UserProfile[]> | null = null;

let cachedSections: Section[] | null = null;
let cachedSectionsTime = 0;
let inFlightSectionsPromise: Promise<Section[]> | null = null;

let cachedActiveQuizzes: Quiz[] | null = null;
let cachedActiveQuizzesTime = 0;
let inFlightActiveQuizzesPromise: Promise<Quiz[]> | null = null;

// Individual quiz cache & in-flight deduplication
const cachedQuizzesById = new Map<string, { data: Quiz; time: number }>();
const inFlightQuizzesById = new Map<string, Promise<Quiz | null>>();

// Quiz list cache (by professorId or __all__) & in-flight deduplication
const cachedQuizzesList = new Map<string, { data: Quiz[]; time: number }>();
const inFlightQuizzesList = new Map<string, Promise<Quiz[]>>();

// User by UID & Email cache & in-flight deduplication
const cachedUsersByUid = new Map<string, { data: UserProfile; time: number }>();
const inFlightUsersByUid = new Map<string, Promise<UserProfile | null>>();
const cachedUsersByEmail = new Map<string, { data: UserProfile; time: number }>();
const inFlightUsersByEmail = new Map<string, Promise<UserProfile | null>>();

// General submissions cache (by full filter signature) & in-flight deduplication
const cachedSubmissionsMap = new Map<string, { data: Submission[]; time: number }>();
const inFlightSubmissionsMap = new Map<string, Promise<Submission[]>>();

const CACHE_TTL_MS = 30000; // 30-second TTL prevents repeated bursts while keeping data fresh
const ACTIVE_QUIZZES_CACHE_TTL_MS = 15000; // 15-second TTL for active quiz availability checks

export function invalidateUsersCache(uid?: string, email?: string) {
  cachedUsers = null;
  cachedUsersTime = 0;
  inFlightUsersPromise = null;
  cachedProfessors = null;
  cachedProfessorsTime = 0;
  inFlightProfessorsPromise = null;
  if (uid) {
    cachedUsersByUid.delete(uid);
    inFlightUsersByUid.delete(uid);
  } else {
    cachedUsersByUid.clear();
    inFlightUsersByUid.clear();
  }
  if (email) {
    cachedUsersByEmail.delete(email.trim().toLowerCase());
    inFlightUsersByEmail.delete(email.trim().toLowerCase());
  } else {
    cachedUsersByEmail.clear();
    inFlightUsersByEmail.clear();
  }
}

export function invalidateSectionsCache() {
  cachedSections = null;
  cachedSectionsTime = 0;
  inFlightSectionsPromise = null;
}

export function invalidateQuizzesCache(quizId?: string) {
  cachedActiveQuizzes = null;
  cachedActiveQuizzesTime = 0;
  inFlightActiveQuizzesPromise = null;
  cachedQuizzesList.clear();
  inFlightQuizzesList.clear();
  if (quizId) {
    cachedQuizzesById.delete(quizId);
    inFlightQuizzesById.delete(quizId);
  } else {
    cachedQuizzesById.clear();
    inFlightQuizzesById.clear();
  }
}

export function invalidateSubmissionsCache(studentId?: string, quizId?: string) {
  if (!studentId && !quizId) {
    cachedSubmissionsMap.clear();
    inFlightSubmissionsMap.clear();
    return;
  }
  for (const key of Array.from(cachedSubmissionsMap.keys())) {
    try {
      const parsed = JSON.parse(key);
      if (
        (studentId && parsed.studentId === studentId) ||
        (quizId && parsed.quizId === quizId) ||
        parsed.studentId === null
      ) {
        cachedSubmissionsMap.delete(key);
        inFlightSubmissionsMap.delete(key);
      }
    } catch (e) {
      cachedSubmissionsMap.delete(key);
      inFlightSubmissionsMap.delete(key);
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
  let sectionAveragesObj = undefined;
  let audioMonitoringEnabled: boolean | undefined = undefined;

  if (row.sectionAverages) {
    try {
      const parsed = JSON.parse(row.sectionAverages);
      if (parsed && typeof parsed === "object") {
        if (parsed.__enableAudioMonitoring !== undefined) {
          audioMonitoringEnabled = Boolean(parsed.__enableAudioMonitoring);
          const { __enableAudioMonitoring, ...cleanAverages } = parsed;
          sectionAveragesObj = Object.keys(cleanAverages).length > 0 ? cleanAverages : undefined;
        } else {
          sectionAveragesObj = parsed;
        }
      }
    } catch (e) {
      sectionAveragesObj = undefined;
    }
  }

  if (row.enableAudioMonitoring !== undefined && row.enableAudioMonitoring !== null) {
    audioMonitoringEnabled = row.enableAudioMonitoring === 1 || row.enableAudioMonitoring === true || row.enableAudioMonitoring === "1";
  }

  return {
    id: row.id,
    title: row.title,
    description: row.description,
    professorId: row.professorId,
    imageUrl: row.imageUrl || undefined,
    questions: row.questions ? (typeof row.questions === "string" ? JSON.parse(row.questions) : row.questions) : [],
    startTime: row.startTime,
    durationMinutes: row.durationMinutes,
    isActive: row.isActive === 1,
    status: (row.status as QuizStatus) || (row.isActive === 1 ? "active" : "draft"),
    statusReason: row.statusReason || undefined,
    statusUpdatedAt: row.statusUpdatedAt ? Number(row.statusUpdatedAt) : undefined,
    targetSection: row.targetSection || undefined,
    targetSections: row.targetSections ? (typeof row.targetSections === "string" ? JSON.parse(row.targetSections) : row.targetSections) : undefined,
    accessCode: row.accessCode || undefined,
    createdAt: row.createdAt,
    deployedAt: row.deployedAt || undefined,
    sectionAverages: sectionAveragesObj,
    enableAudioMonitoring: audioMonitoringEnabled !== undefined ? audioMonitoringEnabled : true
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

function mapLog(row: any): ActivityLog {
  let parsedMeta: any = undefined;
  if (typeof row.metadata === "string") {
    try { parsedMeta = JSON.parse(row.metadata); } catch (e) { parsedMeta = undefined; }
  } else if (row.metadata && typeof row.metadata === "object") {
    parsedMeta = row.metadata;
  }

  return {
    id: String(row.id || Math.random().toString(36).substring(2, 9)),
    type: (row.type as any) || "system",
    action: String(row.action || "System Event"),
    details: String(row.details || ""),
    userEmail: row.userEmail ? String(row.userEmail) : undefined,
    userRole: row.userRole ? String(row.userRole) : undefined,
    quizId: row.quizId ? String(row.quizId) : undefined,
    severity: (row.severity as LogSeverity) || "info",
    timestamp: Number(row.timestamp) || Date.now(),
    metadata: parsedMeta
  };
}

function mapComplaint(row: any): Complaint {
  return {
    id: String(row.id || Math.random().toString(36).substring(2, 9)),
    studentId: String(row.studentId || ""),
    studentName: String(row.studentName || "Student"),
    studentEmail: String(row.studentEmail || ""),
    subject: String(row.subject || ""),
    category: (row.category as any) || "other",
    description: String(row.description || ""),
    quizId: row.quizId ? String(row.quizId) : undefined,
    quizTitle: row.quizTitle ? String(row.quizTitle) : undefined,
    sectionId: row.sectionId ? String(row.sectionId) : undefined,
    status: (row.status as ComplaintStatus) || "open",
    adminResponse: row.adminResponse ? String(row.adminResponse) : undefined,
    resolvedBy: row.resolvedBy ? String(row.resolvedBy) : undefined,
    resolvedAt: row.resolvedAt ? Number(row.resolvedAt) : undefined,
    submittedBy: row.submittedBy ? String(row.submittedBy) : undefined,
    submittedByName: row.submittedByName ? String(row.submittedByName) : undefined,
    submittedByEmail: row.submittedByEmail ? String(row.submittedByEmail) : undefined,
    submittedByRole: row.submittedByRole ? String(row.submittedByRole) : undefined,
    createdAt: Number(row.createdAt) || Date.now(),
    updatedAt: Number(row.updatedAt) || Date.now()
  };
}

function mapBroadcastNotification(row: any): BroadcastNotification {
  return {
    id: String(row.id || Math.random().toString(36).substring(2, 9)),
    title: String(row.title || "Notification"),
    message: String(row.message || ""),
    audience: (row.audience as NotificationAudience) || "all",
    severity: (row.severity as NotificationSeverity) || "info",
    isActive: row.isActive === 1 || row.isActive === true,
    showAsPopup: row.showAsPopup === 1 || row.showAsPopup === true,
    createdAt: Number(row.createdAt) || Date.now(),
    createdBy: row.createdBy ? String(row.createdBy) : undefined,
    expiresAt: row.expiresAt ? Number(row.expiresAt) : undefined
  };
}

function mapStudentApplication(row: any): StudentApplication {
  return {
    id: String(row.id || Math.random().toString(36).substring(2, 9)),
    studentId: String(row.studentId || ""),
    studentName: String(row.studentName || "Student"),
    studentEmail: String(row.studentEmail || ""),
    appliedRole: (row.appliedRole as ApplicationRoleType) === "section_leader" ? "section_leader" : "learner",
    sectionId: row.sectionId ? String(row.sectionId) : undefined,
    sectionName: row.sectionName ? String(row.sectionName) : undefined,
    preferredDay: row.preferredDay ? String(row.preferredDay) : undefined,
    preferredTime: row.preferredTime ? String(row.preferredTime) : undefined,
    institutionName: row.institutionName ? String(row.institutionName) : undefined,
    registrationNumber: row.registrationNumber ? String(row.registrationNumber) : undefined,
    cgpaOrSemester: row.cgpaOrSemester ? String(row.cgpaOrSemester) : undefined,
    motivation: String(row.motivation || ""),
    experience: row.experience ? String(row.experience) : undefined,
    status: (row.status as ApplicationStatus) || "pending",
    reviewedBy: row.reviewedBy ? String(row.reviewedBy) : undefined,
    reviewNote: row.reviewNote ? String(row.reviewNote) : undefined,
    createdAt: Number(row.createdAt) || Date.now(),
    updatedAt: Number(row.updatedAt) || Date.now()
  };
}

function mapRoleApplication(row: any): RoleApplication {
  return {
    id: String(row.id || Math.random().toString(36).substring(2, 9)),
    studentId: String(row.studentId || ""),
    studentName: String(row.studentName || "Student"),
    studentEmail: String(row.studentEmail || ""),
    appliedRole: (row.appliedRole as ApplicationRoleType) === "section_leader" ? "section_leader" : "learner",
    sectionId: row.sectionId ? String(row.sectionId) : undefined,
    sectionName: row.sectionName ? String(row.sectionName) : undefined,
    preferredDay: row.preferredDay ? String(row.preferredDay) : undefined,
    preferredTime: row.preferredTime ? String(row.preferredTime) : undefined,
    institutionName: row.institutionName ? String(row.institutionName) : undefined,
    motivation: String(row.motivation || ""),
    experience: row.experience ? String(row.experience) : undefined,
    status: (row.status as ApplicationStatus) || "pending",
    reviewedBy: row.reviewedBy ? String(row.reviewedBy) : undefined,
    reviewerNote: row.reviewNote ? String(row.reviewNote) : undefined,
    createdAt: Number(row.createdAt) || Date.now(),
    updatedAt: Number(row.updatedAt) || Date.now()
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
  async getUser(uid: string, forceRefresh = false): Promise<UserProfile | null> {
    if (!uid) return null;
    const now = Date.now();
    const cached = cachedUsersByUid.get(uid);
    if (!forceRefresh && cached && (now - cached.time < CACHE_TTL_MS)) {
      return cached.data;
    }
    if (!forceRefresh && inFlightUsersByUid.has(uid)) {
      return inFlightUsersByUid.get(uid)!;
    }

    const fetchPromise = runWithFailover(
      async () => cached?.data || null,
      async () => {
        const rows = await d1Query(
          "SELECT uid, email, role, displayName, photoURL, sections, assignedSections, allowedAdminUids, createdAt FROM users WHERE uid = ?",
          [uid]
        );
        if (rows.length === 0) return null;
        const u = mapUser(rows[0]);
        cachedUsersByUid.set(uid, { data: u, time: Date.now() });
        if (u.email) {
          cachedUsersByEmail.set(u.email.trim().toLowerCase(), { data: u, time: Date.now() });
        }
        return u;
      },
      cached?.data || null
    ).finally(() => {
      inFlightUsersByUid.delete(uid);
    });

    inFlightUsersByUid.set(uid, fetchPromise);
    return fetchPromise;
  },

  async getUserByEmail(email: string, forceRefresh = false): Promise<UserProfile | null> {
    const emailLower = email ? email.trim().toLowerCase() : "";
    if (!emailLower) return null;
    const now = Date.now();
    const cached = cachedUsersByEmail.get(emailLower);
    if (!forceRefresh && cached && (now - cached.time < CACHE_TTL_MS)) {
      return cached.data;
    }
    if (!forceRefresh && inFlightUsersByEmail.has(emailLower)) {
      return inFlightUsersByEmail.get(emailLower)!;
    }

    const fetchPromise = runWithFailover(
      async () => cached?.data || null,
      async () => {
        const rows = await d1Query(
          "SELECT uid, email, role, displayName, photoURL, sections, assignedSections, allowedAdminUids, createdAt FROM users WHERE LOWER(email) = ?",
          [emailLower]
        );
        if (rows.length === 0) return null;
        const u = mapUser(rows[0]);
        cachedUsersByEmail.set(emailLower, { data: u, time: Date.now() });
        cachedUsersByUid.set(u.uid, { data: u, time: Date.now() });
        return u;
      },
      cached?.data || null
    ).finally(() => {
      inFlightUsersByEmail.delete(emailLower);
    });

    inFlightUsersByEmail.set(emailLower, fetchPromise);
    return fetchPromise;
  },

  async saveUser(profile: UserProfile): Promise<void> {
    const emailLower = profile.email ? profile.email.trim().toLowerCase() : "";
    invalidateUsersCache(profile.uid, emailLower);
    await writeWithSync(
      async () => {},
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
  async getQuizzes(professorId?: string, forceRefresh = false): Promise<Quiz[]> {
    const cacheKey = professorId ? `prof_${professorId}` : "__all__";
    const now = Date.now();
    const cached = cachedQuizzesList.get(cacheKey);
    if (!forceRefresh && cached && (now - cached.time < CACHE_TTL_MS)) {
      return cached.data;
    }
    if (!forceRefresh && inFlightQuizzesList.has(cacheKey)) {
      return inFlightQuizzesList.get(cacheKey)!;
    }

    const fetchPromise = runWithFailover(
      async () => cached?.data || [],
      async () => {
        let rows;
        const selectCols = "SELECT id, title, description, professorId, imageUrl, questions, startTime, durationMinutes, isActive, status, statusReason, statusUpdatedAt, targetSection, targetSections, accessCode, createdAt, deployedAt, sectionAverages FROM quizzes";
        if (professorId) {
          rows = await d1Query(`${selectCols} WHERE professorId = ? ORDER BY createdAt DESC`, [professorId]);
        } else {
          rows = await d1Query(`${selectCols} ORDER BY createdAt DESC`);
        }
        const mapped = rows.map(mapQuiz);
        cachedQuizzesList.set(cacheKey, { data: mapped, time: Date.now() });
        mapped.forEach(q => {
          cachedQuizzesById.set(q.id, { data: q, time: Date.now() });
        });
        return mapped;
      },
      cached?.data || []
    ).finally(() => {
      inFlightQuizzesList.delete(cacheKey);
    });

    inFlightQuizzesList.set(cacheKey, fetchPromise);
    return fetchPromise;
  },

  async getAvailableQuizzesForStudent(studentSections?: string[], forceRefresh = false): Promise<Quiz[]> {
    const filterForStudent = (list: Quiz[]) => {
      return list.filter(quiz => {
        if (!quiz.isActive && quiz.status !== "active" && quiz.status !== "deploying" && quiz.status !== "on_hold") return false;
        if (quiz.targetSections && quiz.targetSections.length > 0) {
          if (quiz.targetSections.includes("All")) return true;
          return !!(studentSections && studentSections.some(sec => quiz.targetSections?.includes(sec)));
        }
        if (!quiz.targetSection || quiz.targetSection === "All") {
          return true;
        }
        return !!(studentSections && studentSections.includes(quiz.targetSection));
      });
    };

    const now = Date.now();
    if (!forceRefresh && cachedActiveQuizzes && (now - cachedActiveQuizzesTime < ACTIVE_QUIZZES_CACHE_TTL_MS)) {
      return filterForStudent(cachedActiveQuizzes);
    }

    if (!forceRefresh && inFlightActiveQuizzesPromise) {
      const activeList = await inFlightActiveQuizzesPromise;
      return filterForStudent(activeList);
    }

    inFlightActiveQuizzesPromise = runWithFailover(
      async () => cachedActiveQuizzes || [],
      async () => {
        // Select explicit columns and sanitize questions for security & bandwidth (prevents leaking options/answers in student dashboard)
        const rows = await d1Query("SELECT id, title, description, professorId, imageUrl, startTime, durationMinutes, isActive, status, statusReason, statusUpdatedAt, targetSection, targetSections, accessCode, createdAt, deployedAt, sectionAverages, questions FROM quizzes WHERE isActive = 1 OR status IN ('active', 'deploying', 'on_hold') ORDER BY createdAt DESC");
        const activeQuizzes = rows.map((row: any) => {
          let parsedQuestions: any[] = [];
          if (typeof row.questions === "string") {
            try { parsedQuestions = JSON.parse(row.questions); } catch (e) { parsedQuestions = []; }
          } else if (Array.isArray(row.questions)) {
            parsedQuestions = row.questions;
          }
          // Obfuscate questions for student list: only retain length stub, hide text/options/answers
          const sanitizedQuestions = Array.from({ length: parsedQuestions.length }, (_, i) => ({
            id: parsedQuestions[i]?.id || `q_${i}`,
            text: "",
            type: parsedQuestions[i]?.type || "mcq"
          }));
          return {
            ...mapQuiz(row),
            questions: sanitizedQuestions as any
          };
        });
        cachedActiveQuizzes = activeQuizzes;
        cachedActiveQuizzesTime = Date.now();
        return activeQuizzes;
      },
      cachedActiveQuizzes || []
    ).finally(() => {
      inFlightActiveQuizzesPromise = null;
    });

    const activeList = await inFlightActiveQuizzesPromise;
    return filterForStudent(activeList);
  },

  async getQuiz(id: string, forceRefresh = false): Promise<Quiz | null> {
    const now = Date.now();
    const cached = cachedQuizzesById.get(id);
    if (!forceRefresh && cached && (now - cached.time < CACHE_TTL_MS)) {
      return cached.data;
    }
    if (!forceRefresh && inFlightQuizzesById.has(id)) {
      return inFlightQuizzesById.get(id)!;
    }

    const fetchPromise = runWithFailover(
      async () => cached?.data || null,
      async () => {
        const rows = await d1Query(
          "SELECT id, title, description, professorId, imageUrl, questions, startTime, durationMinutes, isActive, status, statusReason, statusUpdatedAt, targetSection, targetSections, accessCode, createdAt, deployedAt, sectionAverages FROM quizzes WHERE id = ?",
          [id]
        );
        if (rows.length === 0) return null;
        const q = mapQuiz(rows[0]);
        cachedQuizzesById.set(id, { data: q, time: Date.now() });
        return q;
      },
      cached?.data || null
    ).finally(() => {
      inFlightQuizzesById.delete(id);
    });

    inFlightQuizzesById.set(id, fetchPromise);
    return fetchPromise;
  },

  async saveQuiz(quiz: Quiz): Promise<void> {
    invalidateQuizzesCache(quiz.id);
    const sectionAveragesWithMeta = {
      ...(quiz.sectionAverages || {}),
      __enableAudioMonitoring: quiz.enableAudioMonitoring !== false
    };

    await writeWithSync(
      async () => {},
      async () => {
        await d1Query(
          "INSERT OR REPLACE INTO quizzes (id, title, description, professorId, imageUrl, questions, startTime, durationMinutes, isActive, status, statusReason, statusUpdatedAt, targetSection, targetSections, accessCode, createdAt, deployedAt, sectionAverages) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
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
            quiz.status || (quiz.isActive ? "active" : "draft"),
            quiz.statusReason || null,
            quiz.statusUpdatedAt || (quiz.deployedAt || Date.now()),
            quiz.targetSection || null,
            quiz.targetSections ? JSON.stringify(quiz.targetSections) : null,
            quiz.accessCode || null,
            quiz.createdAt,
            quiz.deployedAt || null,
            JSON.stringify(sectionAveragesWithMeta)
          ]
        );
      }
    );
  },

  async validateQuizStart(quizId: string, studentId: string, studentSections?: string[]): Promise<{ allowed: boolean; status?: string; reason?: string }> {
    try {
      const res = await fetch("/api/quiz/validate-start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quizId, studentId, studentSections })
      });
      if (res.ok) {
        return await res.json();
      }
      const errData = await res.json().catch(() => ({}));
      return { allowed: false, status: errData.status, reason: errData.reason || "Validation rejected by server" };
    } catch (err: any) {
      console.warn("api: validateQuizStart fallback:", err);
      const quiz = await this.getQuiz(quizId);
      if (!quiz) return { allowed: false, reason: "Assessment not found on network" };
      if (!quiz.isActive && quiz.status !== "active" && quiz.status !== "deploying") {
        return { allowed: false, reason: "Assessment protocol is currently inactive or stood down." };
      }
      if (quiz.status === "on_hold") {
        return { allowed: false, status: "on_hold", reason: quiz.statusReason || "Assessment is temporarily paused under overload protection." };
      }
      return { allowed: true, status: quiz.status || "active" };
    }
  },

  async setQuizStatus(quizId: string, status: QuizStatus, statusReason?: string): Promise<void> {
    invalidateQuizzesCache(quizId);
    try {
      await fetch("/api/quiz/set-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quizId, status, statusReason })
      });
    } catch (e) {
      console.warn("api: setQuizStatus proxy failed:", e);
    }
    const isActive = (status === "active" || status === "deploying" || status === "on_hold" || status === "recovering") ? 1 : 0;
    await d1Query("UPDATE quizzes SET status = ?, statusReason = ?, statusUpdatedAt = ?, isActive = ? WHERE id = ?", [
      status,
      statusReason || null,
      Date.now(),
      isActive,
      quizId
    ]).catch(() => {});
  },

  async getSystemHealth(): Promise<{ status: string; overloaded: boolean; avgLatencyMs: number; errorRate: number }> {
    try {
      const res = await fetch("/api/system/health");
      if (res.ok) {
        return await res.json();
      }
    } catch (e) {}
    return { status: "healthy", overloaded: false, avgLatencyMs: 0, errorRate: 0 };
  },

  async deleteQuiz(id: string): Promise<void> {
    invalidateQuizzesCache(id);
    invalidateSubmissionsCache(undefined, id);
    await writeWithSync(
      async () => {},
      async () => {
        await d1Query("DELETE FROM submissions WHERE quizId = ?", [id]);
        await d1Query("DELETE FROM quizzes WHERE id = ?", [id]);
      }
    );
    offlineStorage.removeOfflineSubmissionsForQuiz(id);
  },

  // Submissions
  async getSubmissions(filters: { quizId?: string; studentId?: string; professorId?: string } = {}, forceRefresh = false): Promise<Submission[]> {
    const cacheKey = JSON.stringify({
      quizId: filters.quizId || null,
      studentId: filters.studentId || null,
      professorId: filters.professorId || null
    });

    const now = Date.now();
    const cached = cachedSubmissionsMap.get(cacheKey);
    let remoteSubs: Submission[] = [];

    if (!forceRefresh && cached && (now - cached.time < CACHE_TTL_MS)) {
      remoteSubs = cached.data;
    } else if (!forceRefresh && inFlightSubmissionsMap.has(cacheKey)) {
      remoteSubs = await inFlightSubmissionsMap.get(cacheKey)!;
    } else {
      const fetchPromise = runWithFailover(
        async () => cached?.data || [],
        async () => {
          let querySql = "SELECT id, quizId, professorId, studentId, studentEmail, answers, submittedAt, score, totalMCQs, gradedScore, gradedFeedback, violations FROM submissions";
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
          const mapped = rows.map(mapSubmission);
          cachedSubmissionsMap.set(cacheKey, { data: mapped, time: Date.now() });
          return mapped;
        },
        cached?.data || []
      ).finally(() => {
        inFlightSubmissionsMap.delete(cacheKey);
      });

      inFlightSubmissionsMap.set(cacheKey, fetchPromise);
      remoteSubs = await fetchPromise;
    }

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
            score: (existing.score !== undefined && existing.score !== null)
              ? Math.max(Number(existing.score) || 0, Number(decrypted.score) || 0)
              : decrypted.score,
            totalMCQs: existing.totalMCQs || decrypted.totalMCQs,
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
    invalidateSubmissionsCache(submission.studentId);
    // 1. Save to encrypted offline storage immediately so local UI reads reflect the update
    try {
      offlineStorage.saveOfflineSubmission(submission);
    } catch (err) {
      console.warn("Failed to cache offline submission:", err);
    }

    // 2. Sync to cloud D1 SQL
    await writeWithSync(
      async () => {},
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
    invalidateSubmissionsCache();
    offlineStorage.removeOfflineSubmission(id);
    await writeWithSync(
      async () => {},
      async () => {
        await d1Query("DELETE FROM submissions WHERE id = ?", [id]);
      }
    );
  },

  invalidateSubmissionsCache(studentId?: string): void {
    invalidateSubmissionsCache(studentId);
  },

  // Admin / Sections
  async getUsers(forceRefresh = false): Promise<UserProfile[]> {
    const now = Date.now();
    if (!forceRefresh && cachedUsers && (now - cachedUsersTime < CACHE_TTL_MS)) {
      return cachedUsers;
    }
    if (!forceRefresh && inFlightUsersPromise) {
      return inFlightUsersPromise;
    }

    inFlightUsersPromise = runWithFailover(
      async () => cachedUsers || [],
      async () => {
        const rows = await d1Query("SELECT uid, email, role, displayName, photoURL, sections, assignedSections, allowedAdminUids, createdAt FROM users ORDER BY createdAt DESC");
        const users = rows.map(mapUser);
        cachedUsers = users;
        cachedUsersTime = Date.now();
        users.forEach(u => {
          if (u.uid) cachedUsersByUid.set(u.uid, { data: u, time: Date.now() });
          if (u.email) cachedUsersByEmail.set(u.email.trim().toLowerCase(), { data: u, time: Date.now() });
        });
        return users;
      },
      cachedUsers || []
    ).finally(() => {
      inFlightUsersPromise = null;
    });

    return inFlightUsersPromise;
  },

  async getProfessors(forceRefresh = false): Promise<UserProfile[]> {
    const now = Date.now();
    if (!forceRefresh && cachedProfessors && (now - cachedProfessorsTime < CACHE_TTL_MS)) {
      return cachedProfessors;
    }
    if (!forceRefresh && inFlightProfessorsPromise) {
      return inFlightProfessorsPromise;
    }

    inFlightProfessorsPromise = runWithFailover(
      async () => cachedProfessors || [],
      async () => {
        const rows = await d1Query("SELECT uid, email, role, displayName, photoURL, sections, assignedSections, allowedAdminUids, createdAt FROM users WHERE role = 'professor' ORDER BY createdAt DESC");
        const profs = rows.map(mapUser);
        cachedProfessors = profs;
        cachedProfessorsTime = Date.now();
        profs.forEach(u => {
          if (u.uid) cachedUsersByUid.set(u.uid, { data: u, time: Date.now() });
          if (u.email) cachedUsersByEmail.set(u.email.trim().toLowerCase(), { data: u, time: Date.now() });
        });
        return profs;
      },
      cachedProfessors || []
    ).finally(() => {
      inFlightProfessorsPromise = null;
    });

    return inFlightProfessorsPromise;
  },

  async deleteUser(uid: string): Promise<void> {
    invalidateUsersCache();
    await writeWithSync(
      async () => {},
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

  async getSections(forceRefresh = false): Promise<Section[]> {
    const now = Date.now();
    if (!forceRefresh && cachedSections && (now - cachedSectionsTime < CACHE_TTL_MS)) {
      return cachedSections;
    }
    if (!forceRefresh && inFlightSectionsPromise) {
      return inFlightSectionsPromise;
    }

    inFlightSectionsPromise = runWithFailover(
      async () => cachedSections || [],
      async () => {
        const rows = await d1Query("SELECT * FROM academic_sections ORDER BY createdAt DESC");
        const sections = rows.map(mapSection);
        cachedSections = sections;
        cachedSectionsTime = Date.now();
        return sections;
      },
      cachedSections || []
    ).finally(() => {
      inFlightSectionsPromise = null;
    });

    return inFlightSectionsPromise;
  },

  async saveSection(section: Section): Promise<void> {
    invalidateSectionsCache();
    await writeWithSync(
      async () => {},
      async () => {
        await d1Query(
          "INSERT OR REPLACE INTO academic_sections (id, name, adminUid, createdAt) VALUES (?, ?, ?, ?)",
          [section.id, section.name, section.adminUid, section.createdAt]
        );
      }
    );
  },

  async deleteSection(id: string): Promise<void> {
    invalidateSectionsCache();
    await writeWithSync(
      async () => {},
      async () => {
        await d1Query("DELETE FROM academic_sections WHERE id = ?", [id]);
      }
    );
  },

  // System & Audit Logs
  async getLogs(limit: number = 200): Promise<ActivityLog[]> {
    return runWithFailover(
      async () => [],
      async () => {
        try {
          const rows = await d1Query(
            "SELECT id, type, action, details, userEmail, userRole, quizId, severity, metadata, timestamp FROM activity_logs ORDER BY timestamp DESC LIMIT ?",
            [limit]
          );
          return rows.map(mapLog);
        } catch (err) {
          console.warn("Failed to fetch activity logs from D1:", err);
          return [];
        }
      },
      []
    );
  },

  async logActivity(log: Omit<ActivityLog, "id" | "timestamp"> & { id?: string; timestamp?: number }): Promise<void> {
    const id = log.id || `log_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const timestamp = log.timestamp || Date.now();
    try {
      await d1Query(
        "INSERT INTO activity_logs (id, type, action, details, userEmail, userRole, quizId, severity, metadata, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
          id,
          log.type,
          log.action,
          log.details,
          log.userEmail || null,
          log.userRole || null,
          log.quizId || null,
          log.severity || "info",
          log.metadata ? JSON.stringify(log.metadata) : null,
          timestamp
        ]
      );
    } catch (err) {
      console.warn("Failed to persist activity log to D1:", err);
    }
  },

  async clearLogs(): Promise<void> {
    try {
      await d1Query("DELETE FROM activity_logs");
    } catch (err) {
      console.warn("Failed to clear activity logs:", err);
    }
  },

  async deleteLog(logId: string): Promise<void> {
    try {
      await d1Query("DELETE FROM activity_logs WHERE id = ?", [logId]);
    } catch (err) {
      console.warn("Failed to delete activity log:", err);
    }
  },

  async deleteLogs(logIds: string[]): Promise<void> {
    if (!logIds || logIds.length === 0) return;
    try {
      const placeholders = logIds.map(() => "?").join(",");
      await d1Query(`DELETE FROM activity_logs WHERE id IN (${placeholders})`, logIds);
    } catch (err) {
      console.warn("Failed to delete activity logs in batch:", err);
    }
  },

  // Complaints & Grievance Management
  async purgeExpiredComplaints(): Promise<number> {
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    try {
      const rows = await d1Query(
        "SELECT id FROM complaints WHERE (status = 'resolved' OR status = 'closed') AND resolvedAt IS NOT NULL AND resolvedAt <= ?",
        [sevenDaysAgo]
      );
      if (rows && rows.length > 0) {
        await d1Query(
          "DELETE FROM complaints WHERE (status = 'resolved' OR status = 'closed') AND resolvedAt IS NOT NULL AND resolvedAt <= ?",
          [sevenDaysAgo]
        );
        console.log(`[Auto-Purge] Automatically deleted ${rows.length} resolved complaints older than 7 days.`);
      }
      return rows?.length || 0;
    } catch (err) {
      console.warn("Failed to auto-purge expired complaints:", err);
      return 0;
    }
  },

  async getComplaints(filters?: { studentId?: string; studentEmail?: string; status?: string }): Promise<Complaint[]> {
    return runWithFailover(
      async () => [],
      async () => {
        let sql = "SELECT id, studentId, studentName, studentEmail, subject, category, description, quizId, quizTitle, sectionId, status, adminResponse, resolvedBy, resolvedAt, submittedBy, submittedByName, submittedByEmail, submittedByRole, createdAt, updatedAt FROM complaints";
        const params: any[] = [];
        const conditions: string[] = [];

        if (filters?.studentId && filters?.studentEmail) {
          conditions.push("(studentId = ? OR studentId = ? OR LOWER(studentEmail) = LOWER(?) OR LOWER(studentEmail) = LOWER(?))");
          params.push(filters.studentId, filters.studentEmail, filters.studentEmail, filters.studentId);
        } else if (filters?.studentId) {
          conditions.push("(studentId = ? OR LOWER(studentEmail) = LOWER(?))");
          params.push(filters.studentId, filters.studentId);
        } else if (filters?.studentEmail) {
          conditions.push("LOWER(studentEmail) = LOWER(?)");
          params.push(filters.studentEmail);
        }
        if (filters?.status && filters.status !== "all") {
          conditions.push("status = ?");
          params.push(filters.status);
        }

        if (conditions.length > 0) {
          sql += " WHERE " + conditions.join(" AND ");
        }
        sql += " ORDER BY createdAt DESC";

        const rows = await d1Query(sql, params);
        return rows.map(mapComplaint);
      },
      []
    );
  },

  async saveComplaint(complaint: Omit<Complaint, "id" | "createdAt" | "updatedAt" | "status"> & { id?: string; status?: ComplaintStatus }): Promise<Complaint> {
    const id = complaint.id || `cmp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const now = Date.now();
    const fullComplaint: Complaint = {
      id,
      studentId: complaint.studentId,
      studentName: complaint.studentName,
      studentEmail: complaint.studentEmail,
      subject: complaint.subject,
      category: complaint.category,
      description: complaint.description,
      quizId: complaint.quizId,
      quizTitle: complaint.quizTitle,
      sectionId: complaint.sectionId,
      status: complaint.status || "open",
      adminResponse: undefined,
      resolvedBy: undefined,
      resolvedAt: undefined,
      submittedBy: complaint.submittedBy,
      submittedByName: complaint.submittedByName,
      submittedByEmail: complaint.submittedByEmail,
      submittedByRole: complaint.submittedByRole,
      createdAt: now,
      updatedAt: now
    };

    await writeWithSync(
      async () => {},
      async () => {
        await d1Query(
          `INSERT OR REPLACE INTO complaints (
            id, studentId, studentName, studentEmail, subject, category,
            description, quizId, quizTitle, sectionId, status,
            adminResponse, resolvedBy, resolvedAt, submittedBy, submittedByName,
            submittedByEmail, submittedByRole, createdAt, updatedAt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            fullComplaint.id,
            fullComplaint.studentId,
            fullComplaint.studentName,
            fullComplaint.studentEmail,
            fullComplaint.subject,
            fullComplaint.category,
            fullComplaint.description,
            fullComplaint.quizId || null,
            fullComplaint.quizTitle || null,
            fullComplaint.sectionId || null,
            fullComplaint.status,
            fullComplaint.adminResponse || null,
            fullComplaint.resolvedBy || null,
            fullComplaint.resolvedAt || null,
            fullComplaint.submittedBy || null,
            fullComplaint.submittedByName || null,
            fullComplaint.submittedByEmail || null,
            fullComplaint.submittedByRole || null,
            fullComplaint.createdAt,
            fullComplaint.updatedAt
          ]
        );
      }
    );

    // Auto record in activity logs
    await this.logActivity({
      type: "complaint",
      action: "Complaint Filed",
      details: `Student ${fullComplaint.studentName} (${fullComplaint.studentEmail}) filed a complaint: '${fullComplaint.subject}' [${fullComplaint.category}]`,
      userEmail: fullComplaint.studentEmail,
      userRole: "student",
      quizId: fullComplaint.quizId,
      severity: "warning"
    });

    return fullComplaint;
  },

  async sendResolutionEmail(params: {
    toEmail: string;
    toName?: string;
    professorEmail?: string;
    professorName?: string;
    submittedByEmail?: string;
    submittedByName?: string;
    ticketId: string;
    subject: string;
    category?: string;
    quizTitle?: string;
    adminResponse?: string;
    status: ComplaintStatus | string;
    resolvedBy?: string;
    resolvedAt?: number;
  }): Promise<{ success: boolean; messageId?: string; recipientsSent?: string[]; error?: string; rawError?: any }> {
    try {
      const res = await fetch("/api/brevo/send-resolution-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        return { 
          success: false, 
          error: data.error || `HTTP ${res.status}: Failed to send email via Brevo`,
          rawError: data
        };
      }
      return { success: true, messageId: data.messageId, recipientsSent: data.recipientsSent };
    } catch (err: any) {
      console.warn("Failed to send Brevo automated resolution email:", err.message);
      return { success: false, error: err.message || "Network error contacting email server" };
    }
  },

  async sendStudentMonthlyReport(params: {
    toEmail: string;
    toName: string;
    monthName: string;
    testsAttempted: number;
    averageScorePct: number;
    totalScore?: number;
    totalMaxScore?: number;
    totalViolations: number;
    finalStatus: string;
    sections?: string[];
    testDetails?: Array<{
      quizTitle: string;
      dateStr: string;
      scoreText: string;
      violationsCount: number;
      status: string;
    }>;
    adminRemarks?: string;
    generatedAt?: number;
  }): Promise<{ success: boolean; messageId?: string; error?: string; rawError?: any }> {
    try {
      const res = await fetch("/api/brevo/send-student-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: data.error || `HTTP ${res.status}: Failed to send student report via Brevo`,
          rawError: data
        };
      }
      return { success: true, messageId: data.messageId };
    } catch (err: any) {
      console.warn("Failed to send Brevo student report email:", err.message);
      return { success: false, error: err.message || "Network error contacting email server" };
    }
  },

  async sendComplaintSubmissionEmail(params: {
    studentEmail: string;
    studentName?: string;
    professorEmail: string;
    professorName?: string;
    subject: string;
    category?: string;
    quizTitle?: string;
    description: string;
    complaintId?: string;
  }): Promise<{ success: boolean; messageId?: string; recipientsSent?: string[]; error?: string; rawError?: any }> {
    try {
      const res = await fetch("/api/brevo/send-complaint-submission", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: data.error || `HTTP ${res.status}: Failed to dispatch complaint submission email`,
          rawError: data
        };
      }
      return { success: true, messageId: data.messageId, recipientsSent: data.recipientsSent };
    } catch (err: any) {
      console.warn("Failed to send Brevo complaint submission notification:", err.message);
      return { success: false, error: err.message || "Network error contacting email server" };
    }
  },

  async sendApplicationDecisionEmail(params: {
    toEmail: string;
    toName?: string;
    appliedRole: ApplicationRoleType | string;
    decision: "approved" | "rejected";
    preferredDay?: string;
    preferredTime?: string;
    institutionName?: string;
    reviewerNote?: string;
    reviewedBy?: string;
    reviewedAt?: number;
    applicationId?: string;
    meetingUrl?: string;
    sectionName?: string;
  }): Promise<{ success: boolean; messageId?: string; recipientsSent?: string[]; error?: string }> {
    try {
      const res = await fetch("/api/brevo/send-application-decision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: data.error || `HTTP ${res.status}: Failed to send application decision email via Brevo`
        };
      }
      return {
        success: true,
        messageId: data.messageId,
        recipientsSent: data.recipientsSent
      };
    } catch (err: any) {
      console.warn("Failed to send Brevo application decision email:", err.message);
      return { success: false, error: err.message || "Network error contacting email server" };
    }
  },

  // --- Systeme.io Welcome Email Delivery (Isolated from Brevo) ---
  async sendSystemeWelcomeEmail(params: {
    studentEmail: string;
    studentName?: string;
    sectionName?: string;
    department?: string;
    portalUrl?: string;
  }): Promise<{
    success: boolean;
    service: string;
    studentEmail: string;
    message: string;
    deliveryStatus: string;
    senderVerificationRequired?: boolean;
    contactId?: number | null;
    tagId?: number | null;
    error?: string;
  }> {
    try {
      const res = await fetch("/api/systeme/send-welcome-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        return {
          success: false,
          service: "systeme.io",
          studentEmail: params.studentEmail,
          deliveryStatus: "failed",
          message: data.error || `HTTP ${res.status}: Failed to send email via Systeme.io`,
          error: data.error
        };
      }
      return data;
    } catch (err: any) {
      console.error("Failed to send Systeme.io welcome email:", err);
      return {
        success: false,
        service: "systeme.io",
        studentEmail: params.studentEmail,
        deliveryStatus: "network_error",
        message: err.message || "Network error communicating with Systeme.io server",
        error: err.message
      };
    }
  },

  async updateComplaintStatus(
    id: string,
    status: ComplaintStatus,
    adminResponse?: string,
    resolvedBy?: string
  ): Promise<{ emailSent?: boolean; recipientsSent?: string[]; emailError?: string }> {
    const now = Date.now();
    
    // Fetch complaint record first so we have accurate student details for the Brevo email
    let complaintData: any = null;
    try {
      const rows = await d1Query("SELECT * FROM complaints WHERE id = ?", [id]);
      if (rows && rows.length > 0) {
        complaintData = rows[0];
      }
    } catch (e) {
      console.warn("Could not pre-fetch complaint details for email:", e);
    }

    await writeWithSync(
      async () => {},
      async () => {
        await d1Query(
          `UPDATE complaints SET 
            status = ?, 
            adminResponse = COALESCE(?, adminResponse), 
            resolvedBy = COALESCE(?, resolvedBy), 
            resolvedAt = CASE WHEN ? IN ('resolved', 'closed') THEN ? ELSE resolvedAt END,
            updatedAt = ? 
           WHERE id = ?`,
          [
            status,
            adminResponse || null,
            resolvedBy || null,
            status,
            now,
            now,
            id
          ]
        );
      }
    );

    // If status is resolved or closed, send automated Brevo email to both student and professor
    let emailSent = false;
    let recipientsSent: string[] = [];
    let emailError: string | undefined = undefined;

    if ((status === "resolved" || status === "closed") && (complaintData?.studentEmail || complaintData?.submittedByEmail)) {
      try {
        const profEmail = complaintData.submittedByEmail || (complaintData.submittedByRole === 'faculty' ? complaintData.submittedByName : undefined);
        const emailRes = await this.sendResolutionEmail({
          toEmail: complaintData.studentEmail || "",
          toName: complaintData.studentName || "Student",
          professorEmail: profEmail,
          professorName: complaintData.submittedByName,
          submittedByEmail: complaintData.submittedByEmail,
          submittedByName: complaintData.submittedByName,
          ticketId: id.substring(0, 8),
          subject: complaintData.subject || "Academic Inquiry / Grievance",
          category: complaintData.category,
          quizTitle: complaintData.quizTitle,
          adminResponse: adminResponse || complaintData.adminResponse,
          status,
          resolvedBy: (resolvedBy && !resolvedBy.includes("@")) ? resolvedBy : "Resolved by Admin",
          resolvedAt: now
        });
        emailSent = emailRes.success;
        recipientsSent = emailRes.recipientsSent || [];
        if (!emailRes.success) {
          emailError = emailRes.error;
        }
      } catch (err: any) {
        emailError = err.message;
        console.warn("Brevo email dispatch non-blocking error:", err);
      }
    }

    // Log the resolution action
    await this.logActivity({
      type: "complaint",
      action: `Complaint ${status.toUpperCase().replace("_", " ")}`,
      details: `Complaint ${id} status updated to '${status}' by Resolved by Admin.${emailSent ? ` [Automated Brevo notification email dispatched to: candidate & course professor]` : emailError ? ` [Brevo email dispatch failed: ${emailError}]` : ""}. Response: ${adminResponse ? `"${adminResponse.substring(0, 60)}..."` : "None"}`,
      userEmail: "Resolved by Admin",
      userRole: "admin",
      severity: status === "resolved" ? "info" : "warning"
    });

    return { emailSent, recipientsSent, emailError };
  },

  async deleteComplaint(id: string, deletedBy?: string): Promise<void> {
    await writeWithSync(
      async () => {},
      async () => {
        await d1Query("DELETE FROM complaints WHERE id = ?", [id]);
      }
    );

    // Auto record in activity logs
    await this.logActivity({
      type: "complaint",
      action: "Complaint Deleted",
      details: `Complaint ticket ${id} was deleted by Admin`,
      userEmail: "Resolved by Admin",
      userRole: "admin",
      severity: "warning"
    });
  },

  async deleteResolvedComplaints(onlyOlderThanDays: number = 7, adminEmail?: string): Promise<number> {
    const cutoff = Date.now() - (onlyOlderThanDays * 24 * 60 * 60 * 1000);
    const rows = await d1Query(
      "SELECT id FROM complaints WHERE (status = 'resolved' OR status = 'closed') AND (resolvedAt IS NULL OR resolvedAt <= ?)",
      [cutoff]
    );
    const count = rows?.length || 0;
    if (count > 0) {
      await writeWithSync(
        async () => {},
        async () => {
          await d1Query(
            "DELETE FROM complaints WHERE (status = 'resolved' OR status = 'closed') AND (resolvedAt IS NULL OR resolvedAt <= ?)",
            [cutoff]
          );
        }
      );

      await this.logActivity({
        type: "complaint",
        action: "Batch Complaint Deletion",
        details: `Purged ${count} resolved complaint tickets (> ${onlyOlderThanDays} days old) by Admin`,
        userEmail: "Resolved by Admin",
        userRole: "admin",
        severity: "info"
      });
    }
    return count;
  },

  // --- Access Permissions & PDF Download Controls ---
  async getAccessPermissions(): Promise<AccessPermissions> {
    return runWithFailover(
      async () => ({
        allowProfessorAnswerKeyDownload: true,
        allowProfessorReportPDFDownload: true
      }),
      async () => {
        const rows = await d1Query("SELECT * FROM app_settings WHERE key = 'access_permissions'");
        if (rows && rows.length > 0) {
          try {
            const parsed = JSON.parse(rows[0].value);
            return {
              allowProfessorAnswerKeyDownload: parsed.allowProfessorAnswerKeyDownload ?? true,
              allowProfessorReportPDFDownload: parsed.allowProfessorReportPDFDownload ?? true,
              updatedAt: rows[0].updatedAt,
              updatedBy: rows[0].updatedBy
            };
          } catch (e) {
            // default fallback
          }
        }
        return {
          allowProfessorAnswerKeyDownload: true,
          allowProfessorReportPDFDownload: true
        };
      },
      {
        allowProfessorAnswerKeyDownload: true,
        allowProfessorReportPDFDownload: true
      }
    );
  },

  async updateAccessPermissions(perms: Partial<AccessPermissions>, updatedBy?: string): Promise<AccessPermissions> {
    const current = await this.getAccessPermissions();
    const updated: AccessPermissions = {
      ...current,
      ...perms,
      updatedAt: Date.now(),
      updatedBy: updatedBy || current.updatedBy || "Admin"
    };

    await writeWithSync(
      async () => {},
      async () => {
        await d1Query(
          "INSERT OR REPLACE INTO app_settings (key, value, updatedAt, updatedBy) VALUES (?, ?, ?, ?)",
          ["access_permissions", JSON.stringify(updated), updated.updatedAt, updated.updatedBy]
        );
      }
    );

    await this.logActivity({
      type: "system",
      action: "Access Security Permissions Updated",
      details: `Professor PDF downloads updated: Answer Key [${updated.allowProfessorAnswerKeyDownload ? "UNLOCKED" : "LOCKED"}], Student PDF Report [${updated.allowProfessorReportPDFDownload ? "UNLOCKED" : "LOCKED"}] by ${updated.updatedBy}`,
      userEmail: updatedBy,
      userRole: "admin",
      severity: "info"
    });

    return updated;
  },

  // --- Role-Based Broadcast Login Notifications ---
  async getBroadcastNotifications(userRole?: string): Promise<BroadcastNotification[]> {
    return runWithFailover(
      async () => [],
      async () => {
        let sql = "SELECT * FROM broadcast_notifications";
        const params: any[] = [];

        if (userRole && userRole !== "admin") {
          sql += " WHERE isActive = 1 AND (audience = 'all' OR audience = ?)";
          params.push(userRole);
        }
        sql += " ORDER BY createdAt DESC";

        const rows = await d1Query(sql, params);
        return rows.map(mapBroadcastNotification);
      },
      []
    );
  },

  async saveBroadcastNotification(notification: Omit<BroadcastNotification, "id" | "createdAt"> & { id?: string }): Promise<BroadcastNotification> {
    const id = notification.id || `notif_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const now = Date.now();
    const fullNotification: BroadcastNotification = {
      id,
      title: notification.title,
      message: notification.message,
      audience: notification.audience,
      severity: notification.severity,
      isActive: notification.isActive,
      showAsPopup: notification.showAsPopup,
      createdAt: now,
      createdBy: notification.createdBy,
      expiresAt: notification.expiresAt
    };

    await writeWithSync(
      async () => {},
      async () => {
        await d1Query(
          "INSERT OR REPLACE INTO broadcast_notifications (id, title, message, audience, severity, isActive, showAsPopup, createdAt, createdBy, expiresAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
          [
            fullNotification.id,
            fullNotification.title,
            fullNotification.message,
            fullNotification.audience,
            fullNotification.severity,
            fullNotification.isActive ? 1 : 0,
            fullNotification.showAsPopup ? 1 : 0,
            fullNotification.createdAt,
            fullNotification.createdBy || null,
            fullNotification.expiresAt || null
          ]
        );
      }
    );

    await this.logActivity({
      type: "system",
      action: "Broadcast Notification Published",
      details: `Notification '${fullNotification.title}' created for audience: ${fullNotification.audience.toUpperCase()} (Popup: ${fullNotification.showAsPopup ? "Yes" : "No"})`,
      userEmail: fullNotification.createdBy,
      userRole: "admin",
      severity: fullNotification.severity === "urgent" ? "warning" : "info"
    });

    return fullNotification;
  },

  async toggleNotificationStatus(id: string, isActive: boolean, adminEmail?: string): Promise<void> {
    await writeWithSync(
      async () => {},
      async () => {
        await d1Query("UPDATE broadcast_notifications SET isActive = ? WHERE id = ?", [isActive ? 1 : 0, id]);
      }
    );

    await this.logActivity({
      type: "system",
      action: "Notification Status Toggled",
      details: `Notification ${id} set to ${isActive ? "ACTIVE" : "INACTIVE"} by ${adminEmail || "Admin"}`,
      userEmail: adminEmail,
      userRole: "admin",
      severity: "info"
    });
  },

  async deleteBroadcastNotification(id: string, adminEmail?: string): Promise<void> {
    await writeWithSync(
      async () => {},
      async () => {
        await d1Query("DELETE FROM broadcast_notifications WHERE id = ?", [id]);
      }
    );

    await this.logActivity({
      type: "system",
      action: "Broadcast Notification Deleted",
      details: `Notification ticket ${id} deleted by ${adminEmail || "Admin"}`,
      userEmail: adminEmail,
      userRole: "admin",
      severity: "warning"
    });
  },

  // --- Student Role Applications (Section Leader / Learner) ---
  async getStudentApplications(studentId: string): Promise<StudentApplication[]> {
    if (!studentId) return [];
    return runWithFailover(
      async () => [],
      async () => {
        const rows = await d1Query(
          `SELECT id, studentId, studentName, studentEmail, appliedRole, sectionId, sectionName,
                  preferredDay, preferredTime, institutionName,
                  registrationNumber, cgpaOrSemester, motivation, experience, status,
                  reviewedBy, reviewNote, createdAt, updatedAt
           FROM student_applications
           WHERE studentId = ?
           ORDER BY createdAt DESC`,
          [studentId]
        );
        return rows.map(mapStudentApplication);
      },
      []
    );
  },

  async submitStudentApplication(application: {
    studentId: string;
    studentName: string;
    studentEmail: string;
    appliedRole: ApplicationRoleType;
    sectionId?: string;
    sectionName?: string;
    preferredDay?: string;
    preferredTime?: string;
    institutionName?: string;
    registrationNumber?: string;
    cgpaOrSemester?: string;
    motivation: string;
    experience?: string;
  }): Promise<StudentApplication> {
    const existing = await d1Query(
      "SELECT id FROM student_applications WHERE studentId = ? LIMIT 1",
      [application.studentId]
    );
    if (existing && existing.length > 0) {
      throw new Error("You have already submitted an application. Each student can apply only once.");
    }

    const id = `app_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const now = Date.now();
    const fullApp: StudentApplication = {
      id,
      studentId: application.studentId,
      studentName: application.studentName,
      studentEmail: application.studentEmail,
      appliedRole: application.appliedRole,
      sectionId: application.sectionId || undefined,
      sectionName: application.sectionName || undefined,
      preferredDay: application.preferredDay || undefined,
      preferredTime: application.preferredTime || undefined,
      institutionName: application.institutionName || undefined,
      registrationNumber: application.registrationNumber || undefined,
      cgpaOrSemester: application.cgpaOrSemester || undefined,
      motivation: application.motivation,
      experience: application.experience || undefined,
      status: "pending",
      createdAt: now,
      updatedAt: now
    };

    await writeWithSync(
      async () => {},
      async () => {
        await d1Query(
          `INSERT INTO student_applications (
            id, studentId, studentName, studentEmail, appliedRole, sectionId, sectionName,
            preferredDay, preferredTime, institutionName,
            registrationNumber, cgpaOrSemester, motivation, experience, status,
            reviewedBy, reviewNote, createdAt, updatedAt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            fullApp.id,
            fullApp.studentId,
            fullApp.studentName,
            fullApp.studentEmail,
            fullApp.appliedRole,
            fullApp.sectionId || null,
            fullApp.sectionName || null,
            fullApp.preferredDay || null,
            fullApp.preferredTime || null,
            fullApp.institutionName || null,
            fullApp.registrationNumber || null,
            fullApp.cgpaOrSemester || null,
            fullApp.motivation,
            fullApp.experience || null,
            fullApp.status,
            null,
            null,
            fullApp.createdAt,
            fullApp.updatedAt
          ]
        );
      }
    );

    const roleLabel = fullApp.appliedRole === "section_leader" ? "Section Leader" : "Learner";
    await this.logActivity({
      type: "account",
      action: `Student Applied as ${roleLabel}`,
      details: `${fullApp.studentName} (${fullApp.studentEmail}) submitted an application for ${roleLabel}${fullApp.institutionName ? ` from ${fullApp.institutionName}` : ""}${fullApp.preferredDay && fullApp.preferredTime ? ` (${fullApp.preferredDay}, ${fullApp.preferredTime})` : ""}.`,
      userEmail: fullApp.studentEmail,
      userRole: "student",
      severity: "info"
    });

    return fullApp;
  },

  async withdrawStudentApplication(id: string, studentId: string): Promise<void> {
    if (!id || !studentId) return;
    await writeWithSync(
      async () => {},
      async () => {
        await d1Query(
          "DELETE FROM student_applications WHERE id = ? AND studentId = ? AND status = 'pending'",
          [id, studentId]
        );
      }
    );
  },

  async getRoleApplications(
    filters?: { requesterId?: string; studentId?: string },
    _forceRefresh?: boolean
  ): Promise<RoleApplication[]> {
    return runWithFailover(
      async () => [],
      async () => {
        let sql = `SELECT id, studentId, studentName, studentEmail, appliedRole, sectionId, sectionName,
                          preferredDay, preferredTime, institutionName,
                          motivation, experience, status, reviewedBy, reviewNote, createdAt, updatedAt
                   FROM student_applications`;
        const params: any[] = [];
        if (filters?.studentId) {
          sql += " WHERE studentId = ?";
          params.push(filters.studentId);
        }
        sql += " ORDER BY createdAt DESC";
        const rows = await d1Query(sql, params);
        const mapped = rows.map(mapRoleApplication);

        // If requester is a professor (non-admin), scope applications to their assigned sections if any
        if (filters?.requesterId && !filters?.studentId) {
          try {
            const requester = await this.getUser(filters.requesterId);
            if (requester && requester.role === "professor") {
              const profSections = new Set([
                ...(requester.assignedSections || []).map(s => s.trim().toLowerCase()),
                ...(requester.sections || []).map(s => s.trim().toLowerCase())
              ]);
              if (profSections.size > 0) {
                return mapped.filter(
                  app =>
                    !app.sectionId && !app.sectionName
                      ? true
                      : (app.sectionId && profSections.has(app.sectionId.trim().toLowerCase())) ||
                        (app.sectionName && profSections.has(app.sectionName.trim().toLowerCase()))
                );
              }
            }
          } catch {
            // ignore lookup error and return mapped list
          }
        }
        return mapped;
      },
      []
    );
  },

  async reviewRoleApplication(
    id: string,
    params: {
      status: "approved" | "rejected" | "pending";
      reviewerId: string;
      reviewedBy: string;
      reviewerNote?: string;
      sectionName?: string;
    }
  ): Promise<RoleApplication & { emailNotification?: { sent: boolean; recipient?: string; error?: string } }> {
    const now = Date.now();
    const cleanedSection = params.sectionName !== undefined ? params.sectionName.trim() : undefined;
    await writeWithSync(
      async () => {},
      async () => {
        if (cleanedSection !== undefined) {
          await d1Query(
            `UPDATE student_applications
             SET status = ?, reviewedBy = ?, reviewNote = ?, sectionName = ?, sectionId = ?, updatedAt = ?
             WHERE id = ?`,
            [
              params.status,
              params.reviewedBy,
              params.reviewerNote || null,
              cleanedSection || null,
              cleanedSection || null,
              now,
              id
            ]
          );
        } else {
          await d1Query(
            `UPDATE student_applications
             SET status = ?, reviewedBy = ?, reviewNote = ?, updatedAt = ?
             WHERE id = ?`,
            [params.status, params.reviewedBy, params.reviewerNote || null, now, id]
          );
        }
      }
    );

    const rows = await d1Query(
      `SELECT id, studentId, studentName, studentEmail, appliedRole, sectionId, sectionName,
              preferredDay, preferredTime, institutionName,
              motivation, experience, status, reviewedBy, reviewNote, createdAt, updatedAt
       FROM student_applications
       WHERE id = ?`,
      [id]
    );

    const updatedApp: RoleApplication =
      rows && rows.length > 0
        ? mapRoleApplication(rows[0])
        : {
            id,
            studentId: "",
            studentName: "Student",
            studentEmail: "",
            appliedRole: "learner",
            motivation: "",
            status: params.status,
            reviewedBy: params.reviewedBy,
            reviewerNote: params.reviewerNote,
            createdAt: now,
            updatedAt: now
          };

    // If approved with a section, enroll the student in that section on their user profile as well
    if (params.status === "approved" && updatedApp.sectionName && updatedApp.studentId) {
      try {
        const studentProfile = await this.getUser(updatedApp.studentId, true);
        if (studentProfile) {
          const existingSections = Array.isArray(studentProfile.sections) ? studentProfile.sections : [];
          if (!existingSections.some(s => s.trim().toLowerCase() === updatedApp.sectionName!.trim().toLowerCase())) {
            await this.saveUser({
              ...studentProfile,
              sections: [...existingSections, updatedApp.sectionName.trim()]
            });
          }
        }
      } catch (enrollErr) {
        console.warn("Could not sync assigned section to user profile:", enrollErr);
      }
    }

    let emailNotification: { sent: boolean; recipient?: string; error?: string } | undefined = undefined;
    if ((params.status === "approved" || params.status === "rejected") && updatedApp.studentEmail) {
      try {
        const emailRes = await this.sendApplicationDecisionEmail({
          toEmail: updatedApp.studentEmail,
          toName: updatedApp.studentName,
          appliedRole: updatedApp.appliedRole,
          decision: params.status,
          preferredDay: updatedApp.preferredDay,
          preferredTime: updatedApp.preferredTime,
          institutionName: updatedApp.institutionName,
          reviewerNote: params.reviewerNote || updatedApp.reviewerNote,
          reviewedBy: params.reviewedBy,
          reviewedAt: now,
          applicationId: updatedApp.id,
          meetingUrl: params.status === "approved" ? buildSectionMeetingUrl(updatedApp.preferredDay, updatedApp.preferredTime) : undefined,
          sectionName: updatedApp.sectionName
        });
        emailNotification = {
          sent: emailRes.success,
          recipient: updatedApp.studentEmail,
          error: emailRes.error
        };
      } catch (emailErr: any) {
        emailNotification = {
          sent: false,
          recipient: updatedApp.studentEmail,
          error: emailErr?.message || "Brevo email dispatch failed"
        };
      }
    }

    await this.logActivity({
      type: "account",
      action: `Role Application ${params.status.toUpperCase()}`,
      details: `${updatedApp.studentName} (${updatedApp.studentEmail}) application for ${updatedApp.appliedRole === "section_leader" ? "Section Leader" : "Learner"} marked as ${params.status} by ${params.reviewedBy}.${emailNotification ? (emailNotification.sent ? ` [Brevo notification sent to ${updatedApp.studentEmail}]` : ` [Brevo email failed: ${emailNotification.error}]`) : ""}`,
      userEmail: params.reviewedBy,
      severity: params.status === "rejected" ? "warning" : "info"
    });

    return {
      ...updatedApp,
      emailNotification
    };
  },

  async getProgramWorkspaceConfig(): Promise<ProgramWorkspaceConfig> {
    return runWithFailover(
      async () => DEFAULT_PROGRAM_WORKSPACE_CONFIG,
      async () => {
        const rows = await d1Query("SELECT value, updatedAt, updatedBy FROM app_settings WHERE key = 'program_workspace_config'");
        if (rows && rows.length > 0 && rows[0].value) {
          try {
            const parsed = JSON.parse(rows[0].value);
            return {
              programTitle: parsed.programTitle || DEFAULT_PROGRAM_WORKSPACE_CONFIG.programTitle,
              programSubtitle: parsed.programSubtitle || DEFAULT_PROGRAM_WORKSPACE_CONFIG.programSubtitle,
              weeks: Array.isArray(parsed.weeks) && parsed.weeks.length > 0 ? parsed.weeks : DEFAULT_PROGRAM_WORKSPACE_CONFIG.weeks,
              meeting: {
                ...DEFAULT_PROGRAM_WORKSPACE_CONFIG.meeting,
                ...(parsed.meeting || {})
              },
              sectionMeetingLinks: parsed.sectionMeetingLinks || {},
              updatedAt: rows[0].updatedAt ? Number(rows[0].updatedAt) : undefined,
              updatedBy: rows[0].updatedBy ? String(rows[0].updatedBy) : undefined
            };
          } catch {
            // fallback to defaults
          }
        }
        return DEFAULT_PROGRAM_WORKSPACE_CONFIG;
      },
      DEFAULT_PROGRAM_WORKSPACE_CONFIG
    );
  },

  async saveProgramWorkspaceConfig(config: ProgramWorkspaceConfig, updatedBy?: string): Promise<ProgramWorkspaceConfig> {
    const now = Date.now();
    const payload: ProgramWorkspaceConfig = {
      ...config,
      updatedAt: now,
      updatedBy: updatedBy || config.updatedBy || "Admin"
    };

    await writeWithSync(
      async () => {},
      async () => {
        await d1Query(
          "INSERT OR REPLACE INTO app_settings (key, value, updatedAt, updatedBy) VALUES (?, ?, ?, ?)",
          ["program_workspace_config", JSON.stringify(payload), now, payload.updatedBy]
        );
      }
    );

    return payload;
  },

  async getApprovedSectionMates(
    currentApp: StudentApplication | RoleApplication
  ): Promise<{
    mates: SectionMate[];
    allApproved: SectionMate[];
    matchBasis: "section" | "schedule" | "cohort";
    cohortLabel: string;
  }> {
    return runWithFailover<{
      mates: SectionMate[];
      allApproved: SectionMate[];
      matchBasis: "section" | "schedule" | "cohort";
      cohortLabel: string;
    }>(
      async () => ({
        mates: [],
        allApproved: [],
        matchBasis: "cohort" as const,
        cohortLabel: "Approved Cohort"
      }),
      async () => {
        const rows = await d1Query(
          `SELECT id, studentId, studentName, studentEmail, appliedRole, sectionId, sectionName,
                  preferredDay, preferredTime, institutionName
           FROM student_applications
           WHERE status = 'approved'
           ORDER BY createdAt ASC`
        );

        const allApproved: SectionMate[] = (rows || []).map((row: any) => ({
          id: String(row.id),
          studentId: String(row.studentId || ""),
          name: String(row.studentName || row.studentEmail || "Member"),
          email: String(row.studentEmail || ""),
          appliedRole: row.appliedRole === "section_leader" ? "section_leader" : "learner",
          institutionName: row.institutionName ? String(row.institutionName) : undefined,
          preferredDay: row.preferredDay ? String(row.preferredDay) : undefined,
          preferredTime: row.preferredTime ? String(row.preferredTime) : undefined,
          sectionName: row.sectionName ? String(row.sectionName) : (row.sectionId ? String(row.sectionId) : undefined),
          isCurrentUser: String(row.studentId) === currentApp.studentId
        }));

        const targetSection = (currentApp.sectionName || currentApp.sectionId || "").trim().toLowerCase();
        const targetDay = (currentApp.preferredDay || "").trim().toLowerCase();
        const targetTime = (currentApp.preferredTime || "").trim().toLowerCase();

        let mates: SectionMate[] = [];
        let matchBasis: "section" | "schedule" | "cohort" = "cohort";
        let cohortLabel = "Approved Program Cohort";

        if (targetSection) {
          mates = allApproved.filter(m => (m.sectionName || "").trim().toLowerCase() === targetSection);
          matchBasis = "section";
          cohortLabel = currentApp.sectionName || currentApp.sectionId || "Assigned Section";
        } else if (targetDay && targetTime) {
          mates = allApproved.filter(
            m =>
              !m.sectionName &&
              (m.preferredDay || "").trim().toLowerCase() === targetDay &&
              (m.preferredTime || "").trim().toLowerCase() === targetTime
          );
          if (mates.length > 0) {
            matchBasis = "schedule";
            cohortLabel = `${currentApp.preferredDay} • ${currentApp.preferredTime}`;
          }
        }

        if (mates.length === 0) {
          mates = allApproved;
          matchBasis = "cohort";
          cohortLabel = "Approved Program Cohort";
        }

        const sortMates = (list: SectionMate[]) =>
          [...list].sort((a, b) => {
            if (a.appliedRole !== b.appliedRole) {
              return a.appliedRole === "section_leader" ? -1 : 1;
            }
            return a.name.localeCompare(b.name);
          });

        return {
          mates: sortMates(mates),
          allApproved: sortMates(allApproved),
          matchBasis,
          cohortLabel
        };
      },
      {
        mates: [],
        allApproved: [],
        matchBasis: "cohort" as const,
        cohortLabel: "Approved Cohort"
      }
    );
  },

  async getSectionAttendance(
    sectionKey: string,
    studentId?: string
  ): Promise<SectionAttendanceRecord[]> {
    const cleanKey = sectionKey.trim().toLowerCase();
    return runWithFailover<SectionAttendanceRecord[]>(
      async () => [],
      async () => {
        const sql = studentId
          ? `SELECT * FROM section_attendance WHERE sectionKey = ? OR studentId = ? ORDER BY sessionDate DESC, updatedAt DESC`
          : `SELECT * FROM section_attendance WHERE sectionKey = ? ORDER BY sessionDate DESC, studentName ASC`;
        const params = studentId ? [cleanKey, studentId] : [cleanKey];
        const rows = await d1Query(sql, params);
        return (rows || []).map((row: any): SectionAttendanceRecord => ({
          id: String(row.id),
          sectionKey: String(row.sectionKey || cleanKey),
          sectionName: row.sectionName ? String(row.sectionName) : undefined,
          sessionDate: String(row.sessionDate || ""),
          weekNumber: row.weekNumber !== null && row.weekNumber !== undefined ? Number(row.weekNumber) : undefined,
          sessionTitle: row.sessionTitle ? String(row.sessionTitle) : undefined,
          studentId: String(row.studentId || ""),
          studentName: String(row.studentName || ""),
          studentEmail: String(row.studentEmail || ""),
          status: (row.status as AttendanceStatus) || "present",
          note: row.note ? String(row.note) : undefined,
          markedById: String(row.markedById || ""),
          markedByName: row.markedByName ? String(row.markedByName) : undefined,
          createdAt: Number(row.createdAt || Date.now()),
          updatedAt: Number(row.updatedAt || Date.now())
        }));
      },
      []
    );
  },

  async saveSectionAttendanceBatch(
    entries: Array<{
      sectionKey: string;
      sectionName?: string;
      sessionDate: string;
      weekNumber?: number;
      sessionTitle?: string;
      studentId: string;
      studentName: string;
      studentEmail: string;
      status: AttendanceStatus;
      note?: string;
      markedById: string;
      markedByName?: string;
    }>
  ): Promise<SectionAttendanceRecord[]> {
    if (entries.length === 0) return [];
    const now = Date.now();
    const savedRecords: SectionAttendanceRecord[] = entries.map((entry) => {
      const cleanKey = entry.sectionKey.trim().toLowerCase();
      const wk = entry.weekNumber ?? 0;
      const safeStudentKey = (entry.studentId || entry.studentEmail).trim();
      const id = `${cleanKey}__${entry.sessionDate}__w${wk}__${safeStudentKey}`;
      return {
        id,
        sectionKey: cleanKey,
        sectionName: entry.sectionName,
        sessionDate: entry.sessionDate,
        weekNumber: entry.weekNumber,
        sessionTitle: entry.sessionTitle,
        studentId: entry.studentId,
        studentName: entry.studentName,
        studentEmail: entry.studentEmail,
        status: entry.status,
        note: entry.note?.trim() || undefined,
        markedById: entry.markedById,
        markedByName: entry.markedByName,
        createdAt: now,
        updatedAt: now
      };
    });

    await writeWithSync(
      async () => {},
      async () => {
        for (const rec of savedRecords) {
          await d1Query(
            `INSERT OR REPLACE INTO section_attendance
             (id, sectionKey, sectionName, sessionDate, weekNumber, sessionTitle, studentId, studentName, studentEmail, status, note, markedById, markedByName, createdAt, updatedAt)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              rec.id,
              rec.sectionKey,
              rec.sectionName || null,
              rec.sessionDate,
              rec.weekNumber ?? null,
              rec.sessionTitle || null,
              rec.studentId,
              rec.studentName,
              rec.studentEmail,
              rec.status,
              rec.note || null,
              rec.markedById,
              rec.markedByName || null,
              rec.createdAt,
              rec.updatedAt
            ]
          );
        }
      }
    );

    return savedRecords;
  },

  invalidateUsersCache,
  invalidateSectionsCache
};

export function resolveAttendanceSectionKey(
  app: Pick<StudentApplication, "sectionName" | "sectionId" | "preferredDay" | "preferredTime">,
  cohortLabel?: string,
  effectiveDay?: string,
  effectiveTime?: string
): string {
  const sec = (app.sectionName || app.sectionId || "").trim().toLowerCase();
  if (sec) return `section:${sec}`;
  const day = (effectiveDay || app.preferredDay || "").trim().toLowerCase();
  const time = (effectiveTime || app.preferredTime || "").trim().toLowerCase();
  if (day && time) return `slot:${day}|${time}`;
  return `cohort:${(cohortLabel || "default").trim().toLowerCase()}`;
}

export function buildSectionMeetingUrl(preferredDay?: string, preferredTime?: string): string {
  const base = "https://meet.jit.si/uet-lahore-python";
  const daySlug = (preferredDay || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  let timeSlug = "";
  const rawTime = (preferredTime || "").trim();
  if (rawTime) {
    const startPart = rawTime.split(/–|-|to/i)[0]?.trim() || rawTime;
    const match12h = startPart.match(/^(\d{1,2}):(\d{2})\s*(am|pm)$/i);
    if (match12h) {
      const hour = String(parseInt(match12h[1], 10));
      const minute = match12h[2] === "00" ? "" : match12h[2];
      const meridiem = match12h[3].toLowerCase();
      timeSlug = `${hour}${minute}${meridiem}`;
    } else {
      timeSlug = startPart
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
    }
  }

  const parts = [base, daySlug, timeSlug].filter(Boolean);
  return parts.length > 1 ? parts.join("-") : `${base}-session`;
}

export const DEFAULT_PROGRAM_WORKSPACE_CONFIG: ProgramWorkspaceConfig = {
  programTitle: "6-Week Python & Problem Solving Program",
  programSubtitle: "Structured weekly curriculum, section collaboration, and live interactive sessions.",
  meeting: {
    platform: "Jitsi Meet",
    meetingUrl: "https://meet.jit.si/uet-lahore-python-session",
    meetingId: "Dynamic by Day & Time",
    passcode: "",
    hostName: "Assigned Section Leader & Faculty Coordinator",
    scheduleNote: "Join 5 minutes before your scheduled section day and time."
  },
  sectionMeetingLinks: {},
  weeks: [
    {
      week: 1,
      title: "Python Foundations & Problem Solving Setup",
      summary: "Variables, primitive types, console I/O, arithmetic expressions, and writing clean first scripts.",
      topics: [
        "Environment setup, syntax rules, and debugging basics",
        "Variables, data types (int, float, str, bool)",
        "Input/output formatting and basic expressions"
      ],
      deliverable: "Week 1 Diagnostic Practice & Warmup Exercises"
    },
    {
      week: 2,
      title: "Control Flow & Conditional Logic",
      summary: "Mastering branching, boolean algebra, loops, and iterative problem decomposition.",
      topics: [
        "if / elif / else decision trees and truthiness",
        "for loops, while loops, range(), break & continue",
        "Pattern building and loop invariants"
      ],
      deliverable: "Control Flow Lab & Section Discussion"
    },
    {
      week: 3,
      title: "Functions, Scope & Modular Design",
      summary: "Breaking complex problems into reusable functions with clear parameters and return values.",
      topics: [
        "Defining functions, arguments, defaults, and return values",
        "Local vs global variable scope",
        "Writing clean modular code and unit checks"
      ],
      deliverable: "Modular Utility Toolkit Assignment"
    },
    {
      week: 4,
      title: "Data Structures: Lists, Tuples, Sets & Dictionaries",
      summary: "Selecting and manipulating Python's core collections for efficient data processing.",
      topics: [
        "Lists, slicing, list comprehensions, and sorting",
        "Dictionaries, frequency maps, and key-value lookups",
        "Sets, tuples, and choosing the right structure"
      ],
      deliverable: "Data Processing Mini-Challenge"
    },
    {
      week: 5,
      title: "Strings, File Handling & Error Resilience",
      summary: "Parsing real-world text data, reading/writing files safely, and handling exceptions.",
      topics: [
        "String parsing, splitting, formatting, and validation",
        "Reading & writing CSV/text files with context managers",
        "try / except blocks and defensive programming"
      ],
      deliverable: "File-Based Data Analyzer Lab"
    },
    {
      week: 6,
      title: "Capstone Project & Final Section Showcase",
      summary: "Integrating everything learned into a complete end-to-end project reviewed with your section.",
      topics: [
        "Designing and structuring a complete Python CLI/utility project",
        "Peer code review with your Section Leader and section mates",
        "Final showcase presentation and assessment check"
      ],
      deliverable: "Capstone Project Presentation & Final Evaluation"
    }
  ]
};

export function getDynamicAccessCode(quizId: string, deployedAt?: number, _currentTime?: number): string {
  if (!deployedAt) return "";
  
  // Combined seed string tied to the deployment timestamp (valid for the 5-minute deployment window, changes on re-deploy)
  const seedStr = `${quizId}_deploy_${deployedAt}`;
  
  // FNV-1a 32-bit hash with avalanche mixing for uniform dispersion
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  hash = (hash ^ (hash >>> 16)) >>> 0;
  
  // Generate a random-looking 3-digit number from 100 to 999
  const codeVal = (hash % 900) + 100;
  return codeVal.toString();
}

export function calculateEarnedQuizScore(
  quiz: Quiz | undefined | null,
  answers: Record<string, any> | undefined | null,
  previousQuiz?: Quiz | null
): { score: number; totalMarks: number } {
  let score = 0;
  let totalMarks = 0;
  if (!quiz || !Array.isArray(quiz.questions)) {
    return { score: 0, totalMarks: 0 };
  }
  const ansMap = answers || {};
  quiz.questions.forEach((q, qIndex) => {
    const qMarks = q.type === "mcq" ? 1 : (q.marks ?? 2);
    totalMarks += qMarks;

    const studentAnswer = ansMap[q.id];
    if (studentAnswer === undefined || studentAnswer === null || studentAnswer === "") {
      return;
    }

    if (q.type === "mcq") {
      const correctOptIndex = q.correctOption;
      const correctValue =
        q.options && correctOptIndex !== undefined && correctOptIndex >= 0 && correctOptIndex < q.options.length
          ? q.options[correctOptIndex]
          : (q.correctAnswer ?? null);

      let isCorrect = false;

      // 1. Direct string match with the correct option value (trimmed, case-insensitive)
      if (
        correctValue !== null &&
        String(studentAnswer).trim().toLowerCase() === String(correctValue).trim().toLowerCase()
      ) {
        isCorrect = true;
      }

      // 2. Direct index match (in case student answer was recorded as index 0, 1, 2... or "0", "1", "2")
      if (!isCorrect && correctOptIndex !== undefined) {
        if (studentAnswer === correctOptIndex || String(studentAnswer).trim() === String(correctOptIndex)) {
          isCorrect = true;
        }
      }

      // 3. Match by option item position in current quiz options
      if (!isCorrect && q.options && correctOptIndex !== undefined) {
        const studentIndex = q.options.findIndex(
          opt => opt && String(opt).trim().toLowerCase() === String(studentAnswer).trim().toLowerCase()
        );
        if (studentIndex !== -1 && studentIndex === correctOptIndex) {
          isCorrect = true;
        }
      }

      // 4. Match against previous quiz structure (if option text was edited, but student picked index matching new correctOption)
      if (!isCorrect && previousQuiz && Array.isArray(previousQuiz.questions)) {
        const prevQ = previousQuiz.questions.find(pq => pq.id === q.id) || previousQuiz.questions[qIndex];
        if (prevQ && prevQ.options && correctOptIndex !== undefined) {
          const prevIndex = prevQ.options.findIndex(
            opt => opt && String(opt).trim().toLowerCase() === String(studentAnswer).trim().toLowerCase()
          );
          if (prevIndex !== -1 && prevIndex === correctOptIndex) {
            isCorrect = true;
          }
        }
      }

      // 5. Explicit correctAnswer fallback
      if (!isCorrect && q.correctAnswer) {
        if (String(studentAnswer).trim().toLowerCase() === String(q.correctAnswer).trim().toLowerCase()) {
          isCorrect = true;
        }
      }

      if (isCorrect) {
        score += qMarks;
      }
    } else if (q.type === "text" || q.type === "code") {
      if (
        q.correctAnswer &&
        String(studentAnswer).trim().toLowerCase() === String(q.correctAnswer).trim().toLowerCase()
      ) {
        score += qMarks;
      }
    }
  });
  return { score, totalMarks };
}
