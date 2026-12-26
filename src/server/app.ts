import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import Database from "better-sqlite3";
import path from "path";
import { sendBrevoResolutionEmail, sendBrevoMonthlyReportEmail, sendBrevoComplaintSubmittedEmail } from "./email.js";
import { sendSystemeWelcomeEmail, checkSystemeStatus } from "./systeme.js";
import { createFirebaseAuthMiddleware, type AuthenticatedRequest } from "./auth.js";
import {
  detectImageMimeType,
  downloadEvidenceFromGoogleDrive,
  DriveNotConfiguredError,
  getDriveConfigStatus,
  MAX_EVIDENCE_IMAGE_BYTES,
  uploadEvidenceToGoogleDrive
} from "./driveEvidence.js";

dotenv.config({ override: true });

export const app = express();

app.use(cors());
app.use(express.json({ limit: "5mb" }));
app.use(express.static(path.join(process.cwd(), "public")));

let localDbInstance: any = null;
function getLocalDb() {
  if (!localDbInstance) {
    const dbPath = path.join(process.cwd(), "local_d1.sqlite");
    localDbInstance = new Database(dbPath);
    localDbInstance.pragma("journal_mode = WAL");
  }
  return localDbInstance;
}

// Cloudflare D1 query runner with local SQLite fallback
const PRIMARY_CLOUDFLARE_TOKEN = "cfat_GLjJ7dPypjLR7xy1rn1Rx8g1hOi3aa9ucMKviTMO5cfcc366";

// System health and overload metrics ring buffer (no extra database queries)
interface QueryMetric {
  durationMs: number;
  success: boolean;
  timestamp: number;
}
const queryMetrics: QueryMetric[] = [];
const MAX_METRICS = 30;

export function recordQueryMetric(durationMs: number, success: boolean) {
  queryMetrics.push({ durationMs, success, timestamp: Date.now() });
  if (queryMetrics.length > MAX_METRICS) {
    queryMetrics.shift();
  }
}

export function getSystemHealthMetrics() {
  const now = Date.now();
  // Filter metrics from last 60 seconds
  const recent = queryMetrics.filter(m => now - m.timestamp < 60000);
  if (recent.length === 0) {
    return {
      status: "healthy",
      avgLatencyMs: 0,
      errorRate: 0,
      totalQueries: 0,
      overloaded: false
    };
  }
  const totalDuration = recent.reduce((sum, m) => sum + m.durationMs, 0);
  const avgLatencyMs = Math.round(totalDuration / recent.length);
  const errors = recent.filter(m => !m.success).length;
  const errorRate = Number((errors / recent.length).toFixed(2));
  
  // Overload hysteresis: average latency > 2500ms or error rate > 30% with at least 5 queries
  const isOverloaded = recent.length >= 5 && (avgLatencyMs > 2500 || errorRate >= 0.3);
  return {
    status: isOverloaded ? "overloaded" : (avgLatencyMs > 1500 ? "degraded" : "healthy"),
    avgLatencyMs,
    errorRate,
    totalQueries: recent.length,
    overloaded: isOverloaded
  };
}

export async function queryD1(sql: string, params: any[] = []) {
  const startTime = Date.now();
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim() || "ffda8dfe1c5a23fb676bb2c53b390e27";
  const databaseId = process.env.CLOUDFLARE_DATABASE_ID?.trim() || "cd19418c-14b9-4e39-8c40-dd57a154d79c";
  const envToken = process.env.CLOUDFLARE_API_TOKEN?.trim();

  // Exclude known revoked tokens and prioritize valid tokens
  const tokenCandidates: string[] = [];
  if (envToken && !envToken.startsWith("cfat_ayDTg")) {
    tokenCandidates.push(envToken);
  }
  if (!tokenCandidates.includes(PRIMARY_CLOUDFLARE_TOKEN)) {
    tokenCandidates.push(PRIMARY_CLOUDFLARE_TOKEN);
  }

  if (accountId && databaseId && tokenCandidates.length > 0) {
    for (const token of tokenCandidates) {
      try {
        const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${databaseId}/query`;
        const response = await fetch(url, {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${token}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ sql, params })
        });

        const data = await response.json() as any;
        if (data.success) {
          recordQueryMetric(Date.now() - startTime, true);
          return data.result?.[0] || { results: [], success: true };
        }
        const errMsg = data.errors?.[0]?.message || "";
        if (errMsg.includes("duplicate column name")) {
          recordQueryMetric(Date.now() - startTime, true);
          return { results: [], success: true };
        }
        if (errMsg.includes("Authentication error") || data.errors?.[0]?.code === 10000) {
          // Continue to next candidate token if this one had an auth error
          continue;
        }
        console.warn("Cloudflare D1 query error, using local D1 SQLite fallback:", errMsg);
      } catch (remoteErr: any) {
        console.warn("Cloudflare D1 network call failed, using local D1 SQLite fallback:", remoteErr.message);
      }
    }
  }

  // Fallback to local SQLite database (D1 compatible)
  try {
    const db = getLocalDb();
    const cleanSql = sql.trim().toUpperCase();
    const isSelect = cleanSql.startsWith("SELECT") || cleanSql.startsWith("PRAGMA");
    const stmt = db.prepare(sql);
    if (isSelect) {
      const results = stmt.all(...params);
      recordQueryMetric(Date.now() - startTime, true);
      return { results, success: true };
    } else {
      stmt.run(...params);
      recordQueryMetric(Date.now() - startTime, true);
      return { results: [], success: true };
    }
  } catch (localErr: any) {
    recordQueryMetric(Date.now() - startTime, false);
    if (localErr.message?.includes("duplicate column name")) {
      return { results: [], success: true };
    }
    console.error("Local D1 SQLite Query Execution Error:", localErr);
    throw localErr;
  }
}

const tables = [
  `CREATE TABLE IF NOT EXISTS users (
    uid TEXT PRIMARY KEY,
    email TEXT,
    role TEXT,
    displayName TEXT,
    photoURL TEXT,
    sections TEXT,
    assignedSections TEXT,
    allowedAdminUids TEXT,
    createdAt INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS academic_sections (
    id TEXT PRIMARY KEY,
    name TEXT,
    adminUid TEXT,
    createdAt INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS quizzes (
    id TEXT PRIMARY KEY,
    title TEXT,
    description TEXT,
    professorId TEXT,
    imageUrl TEXT,
    questions TEXT,
    startTime INTEGER,
    durationMinutes INTEGER,
    isActive INTEGER,
    targetSection TEXT,
    targetSections TEXT,
    accessCode TEXT,
    createdAt INTEGER,
    deployedAt INTEGER,
    sectionAverages TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS submissions (
    id TEXT PRIMARY KEY,
    quizId TEXT,
    professorId TEXT,
    studentId TEXT,
    studentEmail TEXT,
    answers TEXT,
    submittedAt INTEGER,
    score REAL,
    totalMCQs INTEGER,
    gradedScore REAL,
    gradedFeedback TEXT,
    violations TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS whitelisted_admins (
    email TEXT PRIMARY KEY,
    updatedAt INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS whitelisted_professors (
    email TEXT PRIMARY KEY,
    updatedAt INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS activity_logs (
    id TEXT PRIMARY KEY,
    type TEXT,
    action TEXT,
    details TEXT,
    userEmail TEXT,
    userRole TEXT,
    quizId TEXT,
    severity TEXT,
    metadata TEXT,
    timestamp INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS complaints (
    id TEXT PRIMARY KEY,
    studentId TEXT,
    studentName TEXT,
    studentEmail TEXT,
    subject TEXT,
    category TEXT,
    description TEXT,
    quizId TEXT,
    quizTitle TEXT,
    sectionId TEXT,
    status TEXT,
    adminResponse TEXT,
    resolvedBy TEXT,
    resolvedAt INTEGER,
    createdAt INTEGER,
    updatedAt INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT,
    updatedAt INTEGER,
    updatedBy TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS broadcast_notifications (
    id TEXT PRIMARY KEY,
    title TEXT,
    message TEXT,
    audience TEXT,
    severity TEXT,
    isActive INTEGER,
    showAsPopup INTEGER,
    createdAt INTEGER,
    createdBy TEXT,
    expiresAt INTEGER
  )`,
  `CREATE INDEX IF NOT EXISTS idx_users_createdAt ON users(createdAt DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_users_role ON users(role)`,
  `CREATE INDEX IF NOT EXISTS idx_quizzes_createdAt ON quizzes(createdAt DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_submissions_submittedAt ON submissions(submittedAt DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_submissions_quizId ON submissions(quizId)`,
  `CREATE INDEX IF NOT EXISTS idx_submissions_studentId ON submissions(studentId)`,
  `CREATE INDEX IF NOT EXISTS idx_submissions_professorId ON submissions(professorId)`,
  `CREATE INDEX IF NOT EXISTS idx_academic_sections_createdAt ON academic_sections(createdAt DESC)`
];


export async function repairSubmissionScores(targetStudentId?: string) {
  try {
    const qRows = await queryD1("SELECT id, questions FROM quizzes");
    const quizQuestionsMap = new Map<string, any[]>();
    for (const q of (qRows.results || [])) {
      try {
        const parsed = typeof q.questions === "string" ? JSON.parse(q.questions) : q.questions;
        if (Array.isArray(parsed)) {
          quizQuestionsMap.set(q.id, parsed);
        }
      } catch (e) {}
    }

    let sql = "SELECT id, quizId, answers, score, totalMCQs, gradedScore, studentId FROM submissions WHERE (score = 0 OR score IS NULL) AND (gradedScore IS NULL OR gradedScore = '')";
    const params: any[] = [];
    if (targetStudentId) {
      sql += " AND studentId = ?";
      params.push(targetStudentId);
    } else {
      sql += " LIMIT 100";
    }
    const sRows = await queryD1(sql, params);

    for (const s of (sRows.results || [])) {
      if (s.gradedScore !== null && s.gradedScore !== undefined && s.gradedScore !== "") {
        continue; // Respect professor manual override
      }
      const questions = quizQuestionsMap.get(s.quizId);
      if (!questions || questions.length === 0) continue;

      let answers: Record<string, any> = {};
      try {
        answers = typeof s.answers === "string" ? JSON.parse(s.answers || "{}") : (s.answers || {});
      } catch (e) {}

      let earnedScore = 0;
      let totalMarks = 0;

      questions.forEach((q: any) => {
        const qMarks = q.type === "mcq" ? (q.marks ?? 1) : (q.marks ?? 2);
        totalMarks += qMarks;

        const studentAns = answers[q.id];
        if (studentAns === undefined || studentAns === null || studentAns === "") return;

        if (q.type === "mcq") {
          const correctOptIndex = q.correctOption;
          const correctValue = (q.options && correctOptIndex !== undefined && correctOptIndex >= 0 && correctOptIndex < q.options.length)
            ? q.options[correctOptIndex]
            : (q.correctAnswer ?? null);

          let isCorrect = false;
          if (correctValue !== null && String(studentAns).trim().toLowerCase() === String(correctValue).trim().toLowerCase()) {
            isCorrect = true;
          }
          if (!isCorrect && correctOptIndex !== undefined) {
            if (studentAns === correctOptIndex || String(studentAns).trim() === String(correctOptIndex)) {
              isCorrect = true;
            }
          }
          if (!isCorrect && q.options && correctOptIndex !== undefined) {
            const studentIdx = q.options.findIndex((opt: any) => opt && String(opt).trim().toLowerCase() === String(studentAns).trim().toLowerCase());
            if (studentIdx !== -1 && studentIdx === correctOptIndex) {
              isCorrect = true;
            }
          }
          if (!isCorrect && q.correctAnswer) {
            if (String(studentAns).trim().toLowerCase() === String(q.correctAnswer).trim().toLowerCase()) {
              isCorrect = true;
            }
          }
          if (isCorrect) {
            earnedScore += qMarks;
          }
        } else if (q.type === "text" || q.type === "code") {
          if (q.correctAnswer && String(studentAns).trim().toLowerCase() === String(q.correctAnswer).trim().toLowerCase()) {
            earnedScore += qMarks;
          }
        }
      });

      if (s.score !== earnedScore || s.totalMCQs !== totalMarks) {
        console.log(`[Score Repair Engine] Restoring actual marks for ${s.id}: ${s.score} -> ${earnedScore} (out of ${totalMarks})`);
        await queryD1("UPDATE submissions SET score = ?, totalMCQs = ? WHERE id = ?", [earnedScore, totalMarks, s.id]);
      }
    }
  } catch (err) {
    console.warn("repairSubmissionScores warning:", err);
  }
}

let isInitialized = false;
let initPromise: Promise<void> | null = null;

const COMPOSITE_INDEXES = [
  // Fast student submissions history seek & scan
  `CREATE INDEX IF NOT EXISTS idx_sub_student_submitted ON submissions(studentId, submittedAt DESC)`,
  // Fast professor submissions filter
  `CREATE INDEX IF NOT EXISTS idx_sub_prof_submitted ON submissions(professorId, submittedAt DESC)`,
  // Fast quiz submissions seek
  `CREATE INDEX IF NOT EXISTS idx_sub_quiz_submitted ON submissions(quizId, submittedAt DESC)`,
  // Fast active quizzes lookup for students
  `CREATE INDEX IF NOT EXISTS idx_quizzes_active_status_created ON quizzes(isActive, status, createdAt DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_quizzes_active_created ON quizzes(isActive, createdAt DESC)`,
  // Fast professor quiz list
  `CREATE INDEX IF NOT EXISTS idx_quizzes_prof_created ON quizzes(professorId, createdAt DESC)`,
  // Fast user role filter (e.g. professors list)
  `CREATE INDEX IF NOT EXISTS idx_users_role_created ON users(role, createdAt DESC)`,
  // Fast user email expression lookup
  `CREATE INDEX IF NOT EXISTS idx_users_email_lower_expr ON users(LOWER(email))`,
  `CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users(email)`,
  // Fast audit log retrieval
  `CREATE INDEX IF NOT EXISTS idx_logs_timestamp ON activity_logs(timestamp DESC)`,
  // Fast complaint student lookup
  `CREATE INDEX IF NOT EXISTS idx_complaints_student_created ON complaints(studentId, createdAt DESC)`
];

function ensureLocalFallbackSchema() {
  try {
    const db = getLocalDb();
    db.exec(`CREATE TABLE IF NOT EXISTS _schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT,
      appliedAt INTEGER
    )`);
    for (const sql of tables) {
      db.exec(sql);
    }
    for (const idxSql of COMPOSITE_INDEXES) {
      try {
        db.exec(idxSql);
      } catch {
        // ignore if column does not exist yet
      }
    }
  } catch (err) {
    console.warn("ensureLocalFallbackSchema warning:", err);
  }
}

export async function initD1Tables(): Promise<void> {
  if (isInitialized) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    console.log("Checking Cloudflare D1 Schema Migrations...");
    try {
      // 1. Ensure migrations tracking table exists
      await queryD1(`CREATE TABLE IF NOT EXISTS _schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT,
        appliedAt INTEGER
      )`);

      // 2. Check current schema version
      const versionRows = await queryD1("SELECT version FROM _schema_migrations ORDER BY version DESC LIMIT 1");
      const currentVersion = versionRows.results?.[0]?.version || 0;

      if (currentVersion >= 8) {
        console.log(`Cloudflare D1 Schema is up-to-date (version ${currentVersion}). Skipping table creation and alterations.`);
        ensureLocalFallbackSchema();
        isInitialized = true;
        return;
      }

      if (currentVersion < 1) {
        console.log(`Applying Cloudflare D1 Migration version 1...`);
        // 3. Create initial base tables
        for (const sql of tables) {
          await queryD1(sql);
        }

        // 4. Run alterations once
        const alterations = [
          { table: "users", column: "email", type: "TEXT" },
          { table: "users", column: "role", type: "TEXT" },
          { table: "users", column: "displayName", type: "TEXT" },
          { table: "users", column: "photoURL", type: "TEXT" },
          { table: "users", column: "sections", type: "TEXT" },
          { table: "users", column: "assignedSections", type: "TEXT" },
          { table: "users", column: "allowedAdminUids", type: "TEXT" },
          { table: "users", column: "createdAt", type: "INTEGER" },

          { table: "quizzes", column: "title", type: "TEXT" },
          { table: "quizzes", column: "description", type: "TEXT" },
          { table: "quizzes", column: "professorId", type: "TEXT" },
          { table: "quizzes", column: "imageUrl", type: "TEXT" },
          { table: "quizzes", column: "questions", type: "TEXT" },
          { table: "quizzes", column: "startTime", type: "INTEGER" },
          { table: "quizzes", column: "durationMinutes", type: "INTEGER" },
          { table: "quizzes", column: "isActive", type: "INTEGER" },
          { table: "quizzes", column: "status", type: "TEXT" },
          { table: "quizzes", column: "statusReason", type: "TEXT" },
          { table: "quizzes", column: "statusUpdatedAt", type: "INTEGER" },
          { table: "quizzes", column: "targetSection", type: "TEXT" },
          { table: "quizzes", column: "targetSections", type: "TEXT" },
          { table: "quizzes", column: "accessCode", type: "TEXT" },
          { table: "quizzes", column: "createdAt", type: "INTEGER" },
          { table: "quizzes", column: "deployedAt", type: "INTEGER" },
          { table: "quizzes", column: "sectionAverages", type: "TEXT" },

          { table: "submissions", column: "quizId", type: "TEXT" },
          { table: "submissions", column: "professorId", type: "TEXT" },
          { table: "submissions", column: "studentId", type: "TEXT" },
          { table: "submissions", column: "studentEmail", type: "TEXT" },
          { table: "submissions", column: "answers", type: "TEXT" },
          { table: "submissions", column: "submittedAt", type: "INTEGER" },
          { table: "submissions", column: "score", type: "REAL" },
          { table: "submissions", column: "totalMCQs", type: "INTEGER" },
          { table: "submissions", column: "gradedScore", type: "REAL" },
          { table: "submissions", column: "gradedFeedback", type: "TEXT" },
          { table: "submissions", column: "violations", type: "TEXT" },

          { table: "complaints", column: "submittedBy", type: "TEXT" },
          { table: "complaints", column: "submittedByName", type: "TEXT" },
          { table: "complaints", column: "submittedByEmail", type: "TEXT" },
          { table: "complaints", column: "submittedByRole", type: "TEXT" }
        ];

        for (const alt of alterations) {
          try {
            await queryD1(`ALTER TABLE ${alt.table} ADD COLUMN ${alt.column} ${alt.type}`);
          } catch (err: any) {
            // Safe to ignore duplicate column errors
          }
        }

        // 5. Create composite indexes
        for (const idxSql of COMPOSITE_INDEXES) {
          await queryD1(idxSql).catch(() => {});
        }

        // 6. Record migration 1 in _schema_migrations
        await queryD1(
          "INSERT OR REPLACE INTO _schema_migrations (version, name, appliedAt) VALUES (?, ?, ?)",
          [1, "v1_baseline_schema_and_composite_indexes", Date.now()]
        );

        console.log("Cloudflare D1 Migration version 1 applied and recorded successfully!");
      }

      if (currentVersion < 3) {
        console.log("Applying Cloudflare D1 Migration version 3 (student_applications)...");
        await queryD1(`CREATE TABLE IF NOT EXISTS student_applications (
          id TEXT PRIMARY KEY,
          studentId TEXT,
          studentName TEXT,
          studentEmail TEXT,
          appliedRole TEXT,
          sectionId TEXT,
          sectionName TEXT,
          registrationNumber TEXT,
          cgpaOrSemester TEXT,
          motivation TEXT,
          experience TEXT,
          status TEXT,
          reviewedBy TEXT,
          reviewNote TEXT,
          createdAt INTEGER,
          updatedAt INTEGER
        )`);
        await queryD1(`CREATE INDEX IF NOT EXISTS idx_applications_student_created ON student_applications(studentId, createdAt DESC)`);
        await queryD1(`CREATE INDEX IF NOT EXISTS idx_applications_role_status ON student_applications(appliedRole, status, createdAt DESC)`);
        await queryD1(
          "INSERT OR REPLACE INTO _schema_migrations (version, name, appliedAt) VALUES (?, ?, ?)",
          [3, "v3_student_applications_table", Date.now()]
        );
        console.log("Cloudflare D1 Migration version 3 applied and recorded successfully!");
      }

      if (currentVersion < 4) {
        console.log("Applying Cloudflare D1 Migration version 4 (student_applications day/time/institution columns)...");
        const v4Alterations = [
          { column: "preferredDay", type: "TEXT" },
          { column: "preferredTime", type: "TEXT" },
          { column: "institutionName", type: "TEXT" }
        ];
        for (const alt of v4Alterations) {
          try {
            await queryD1(`ALTER TABLE student_applications ADD COLUMN ${alt.column} ${alt.type}`);
          } catch {
            // Safe to ignore duplicate column errors
          }
        }
        await queryD1(
          "INSERT OR REPLACE INTO _schema_migrations (version, name, appliedAt) VALUES (?, ?, ?)",
          [4, "v4_student_applications_schedule_institution", Date.now()]
        );
        console.log("Cloudflare D1 Migration version 4 applied and recorded successfully!");
      }

      if (currentVersion < 5) {
        console.log("Applying Cloudflare D1 Migration version 5 (section_attendance)...");
        await queryD1(`CREATE TABLE IF NOT EXISTS section_attendance (
          id TEXT PRIMARY KEY,
          sectionKey TEXT NOT NULL,
          sectionName TEXT,
          sessionDate TEXT NOT NULL,
          weekNumber INTEGER,
          sessionTitle TEXT,
          studentId TEXT NOT NULL,
          studentName TEXT NOT NULL,
          studentEmail TEXT NOT NULL,
          status TEXT NOT NULL,
          note TEXT,
          markedById TEXT NOT NULL,
          markedByName TEXT,
          createdAt INTEGER NOT NULL,
          updatedAt INTEGER NOT NULL
        )`);
        await queryD1(`CREATE INDEX IF NOT EXISTS idx_attendance_section_date ON section_attendance(sectionKey, sessionDate DESC)`);
        await queryD1(`CREATE INDEX IF NOT EXISTS idx_attendance_student ON section_attendance(studentId, sessionDate DESC)`);
        await queryD1(
          "INSERT OR REPLACE INTO _schema_migrations (version, name, appliedAt) VALUES (?, ?, ?)",
          [5, "v5_section_attendance_table", Date.now()]
        );
        console.log("Cloudflare D1 Migration version 5 applied and recorded successfully!");
      }

      if (currentVersion < 8) {
        console.log("Applying Cloudflare D1 Migration version 8 (quiz_evidence metadata table)...");
        await queryD1(`CREATE TABLE IF NOT EXISTS quiz_evidence (
          evidence_id TEXT PRIMARY KEY,
          submission_id TEXT,
          student_id TEXT NOT NULL,
          quiz_id TEXT NOT NULL,
          start_photo_drive_file_id TEXT,
          end_photo_drive_file_id TEXT,
          start_photo_uploaded_at INTEGER,
          end_photo_uploaded_at INTEGER,
          upload_status TEXT NOT NULL DEFAULT 'pending'
        )`);
        await queryD1(`CREATE INDEX IF NOT EXISTS idx_evidence_quiz_id ON quiz_evidence(quiz_id)`);
        await queryD1(`CREATE INDEX IF NOT EXISTS idx_evidence_student_id ON quiz_evidence(student_id)`);
        await queryD1(`CREATE INDEX IF NOT EXISTS idx_evidence_submission_id ON quiz_evidence(submission_id)`);
        await queryD1(`CREATE INDEX IF NOT EXISTS idx_evidence_status ON quiz_evidence(upload_status)`);
        await queryD1(
          "INSERT OR REPLACE INTO _schema_migrations (version, name, appliedAt) VALUES (?, ?, ?)",
          [8, "v8_quiz_evidence_drive_metadata", Date.now()]
        );
        console.log("Cloudflare D1 Migration version 8 applied and recorded successfully!");
      }

      ensureLocalFallbackSchema();
      isInitialized = true;
    } catch (err) {
      console.error("Failed to initialize Cloudflare D1 Tables:", err);
    }
  })().finally(() => {
    initPromise = null;
  });

  return initPromise;
}

// --- Health Endpoint ---
app.get(["/api/health", "/health"], async (req, res) => {
  let d1Status = "offline";
  try {
    await queryD1("SELECT 1");
    d1Status = "online";
  } catch (e) {
    d1Status = "error";
  }

  res.json({ 
    status: "online", 
    database: {
      firestore: "online",
      cloudflare_d1: d1Status
    },
    system: getSystemHealthMetrics(),
    timestamp: new Date().toISOString()
  });
});

// --- System Health and Overload Protection Diagnostic Endpoint ---
app.get("/api/system/health", (req, res) => {
  const health = getSystemHealthMetrics();
  res.json({
    status: health.status,
    overloaded: health.overloaded,
    avgLatencyMs: health.avgLatencyMs,
    errorRate: health.errorRate,
    totalRecentQueries: health.totalQueries,
    policy: {
      allowActiveSave: true,
      pauseNewStarts: health.overloaded,
      stabilityCheckDurationSeconds: 15,
      autoRecoveryWaitMs: 30000
    },
    timestamp: Date.now()
  });
});

// --- Server-Side Quiz Start Authorization & Overload Gate ---
app.post("/api/quiz/validate-start", async (req, res) => {
  try {
    const { quizId, studentId, studentSections } = req.body;
    if (!quizId || !studentId) {
      return res.status(400).json({ allowed: false, reason: "Missing quizId or studentId" });
    }

    // Check if the requesting account is blocked by Super Administrator
    try {
      const [blockedRes, userCheckRes] = await Promise.all([
        queryD1("SELECT value FROM app_settings WHERE key = 'blocked_users'"),
        queryD1("SELECT uid, email, role FROM users WHERE uid = ?", [studentId])
      ]);
      const blockedRows = Array.isArray(blockedRes) ? blockedRes : (blockedRes?.results || []);
      const userCheckRows = Array.isArray(userCheckRes) ? userCheckRes : (userCheckRes?.results || []);
      const dbUser = userCheckRows?.[0];
      const dbEmail = (dbUser?.email || "").trim().toLowerCase();
      const isSuperAdmin =
        dbEmail === "7syedmudassarali@gmail.com" ||
        dbEmail === "syed.mudassaralishah13@gmail.com";

      if (!isSuperAdmin && blockedRows && blockedRows.length > 0 && blockedRows[0]?.value) {
        const blockedMap = JSON.parse(blockedRows[0].value);
        if (blockedMap && typeof blockedMap === "object") {
          const isEmailBlocked = Boolean(dbEmail && blockedMap[dbEmail]);
          const isUidBlocked = Object.values(blockedMap).some((entry: any) => entry && entry.uid === studentId);
          if (isEmailBlocked || isUidBlocked) {
            return res.status(403).json({
              allowed: false,
              reason: "Your account has been blocked by the Super Administrator. Please contact your administrator."
            });
          }
        }
      }
    } catch {
      // Proceed safely if app_settings lookup fails transiently
    }

    const health = getSystemHealthMetrics();
    const d1Res = await queryD1(
      "SELECT id, title, isActive, status, statusReason, targetSection, targetSections, accessCode, deployedAt FROM quizzes WHERE id = ?",
      [quizId]
    );
    const rows = Array.isArray(d1Res) ? d1Res : (d1Res?.results || []);
    if (!rows || rows.length === 0 || !rows[0]) {
      return res.status(404).json({ allowed: false, reason: "Assessment not found on the secure network." });
    }
    const quiz = rows[0];

    // Status checks
    const isActiveQuiz = 
      quiz.isActive === 1 || 
      quiz.isActive === true || 
      quiz.isActive === "1" || 
      quiz.isActive === "true" ||
      quiz.status === "active" || 
      quiz.status === "deploying";

    if (!isActiveQuiz && quiz.status !== "active" && quiz.status !== "deploying") {
      return res.status(403).json({ allowed: false, reason: "Assessment protocol is currently inactive or stood down." });
    }

    if (quiz.status === "on_hold") {
      return res.status(503).json({
        allowed: false,
        status: "on_hold",
        reason: quiz.statusReason || "Assessment is temporarily paused under automatic overload protection to safeguard server stability. Please wait a moment while the system recovers."
      });
    }

    // Section authorization check
    let quizSections: string[] = ["All"];
    if (quiz.targetSections) {
      try {
        quizSections = typeof quiz.targetSections === "string" ? JSON.parse(quiz.targetSections) : quiz.targetSections;
      } catch (e) {
        quizSections = [quiz.targetSection || "All"];
      }
    } else if (quiz.targetSection) {
      quizSections = [quiz.targetSection];
    }
    if (!Array.isArray(quizSections) || quizSections.length === 0) {
      quizSections = ["All"];
    }

    let resolvedSections: string[] = Array.isArray(studentSections) ? studentSections : (studentSections ? [studentSections] : []);
    if (resolvedSections.length === 0 && studentId) {
      try {
        const uD1Res = await queryD1("SELECT sections, role FROM users WHERE uid = ?", [studentId]);
        const userRows = Array.isArray(uD1Res) ? uD1Res : (uD1Res?.results || []);
        if (userRows && userRows.length > 0 && userRows[0]) {
          if (userRows[0].role === "admin" || userRows[0].role === "professor") {
            return res.json({ allowed: true, status: quiz.status || "active" });
          }
          if (userRows[0].sections) {
            resolvedSections = typeof userRows[0].sections === "string" ? JSON.parse(userRows[0].sections) : userRows[0].sections;
          }
        }
      } catch (e) {
        // Safe fallback
      }
    }

    if (!quizSections.includes("All")) {
      const hasAccess = resolvedSections.some((s: string) => quizSections.includes(s));
      if (!hasAccess && resolvedSections.length > 0) {
        return res.status(403).json({ allowed: false, reason: "You are not enrolled in the academic section assigned to this assessment." });
      }
    }

    return res.json({ allowed: true, status: quiz.status || "active" });
  } catch (err: any) {
    console.error("validate-start error:", err);
    res.status(500).json({ allowed: false, reason: err.message || "Failed to validate quiz start" });
  }
});

// --- Server-Side Quiz Status Management (Deploy, Hold, Resume) ---
app.post("/api/quiz/set-status", async (req, res) => {
  try {
    const { quizId, status, statusReason } = req.body;
    if (!quizId || !status) {
      return res.status(400).json({ success: false, error: "quizId and status required" });
    }
    const now = Date.now();
    const isActive = (status === "active" || status === "deploying" || status === "on_hold" || status === "recovering") ? 1 : 0;
    await queryD1(
      "UPDATE quizzes SET status = ?, statusReason = ?, statusUpdatedAt = ?, isActive = ? WHERE id = ?",
      [status, statusReason || null, now, isActive, quizId]
    );
    res.json({ success: true, status, statusReason, updatedAt: now });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// --- Helpers to keep Base64 image blobs out of Cloudflare D1 ---
function stripEmbeddedPhotosFromSubmissionParams(sql: string, params: any[]): any[] {
  if (!Array.isArray(params) || params.length === 0) return params;
  const upperSql = String(sql || "").toUpperCase();
  if (!upperSql.includes("SUBMISSIONS") || (!upperSql.includes("INSERT") && !upperSql.includes("UPDATE"))) {
    return params;
  }
  return params.map((param) => {
    if (typeof param !== "string" || !param.includes("__proctoringPhotos")) {
      return param;
    }
    try {
      const parsed = JSON.parse(param);
      if (parsed && typeof parsed === "object" && "__proctoringPhotos" in parsed) {
        const { __proctoringPhotos: _removed, ...cleanAnswers } = parsed;
        return JSON.stringify(cleanAnswers);
      }
    } catch {
      // Leave non-JSON strings untouched
    }
    return param;
  });
}

// --- Cloudflare D1 Query Proxy ---
app.post(["/api/d1/query", "/d1/query"], async (req, res) => {
  try {
    if (!isInitialized) {
      await initD1Tables();
    }
    const { sql, params } = req.body;
    const sanitizedParams = stripEmbeddedPhotosFromSubmissionParams(sql, params || []);
    const result = await queryD1(sql, sanitizedParams);
    res.json({ success: true, result });
  } catch (err: any) {
    console.error("D1 Proxy Error:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// --- Secure Google Drive Quiz Evidence API (D1 stores ONLY Drive file IDs & metadata) ---
const requireFirebaseAuth = createFirebaseAuthMiddleware(queryD1);

function parseQuizSections(quiz: any): string[] {
  if (!quiz) return ["All"];
  if (quiz.targetSections) {
    try {
      const parsed = typeof quiz.targetSections === "string" ? JSON.parse(quiz.targetSections) : quiz.targetSections;
      if (Array.isArray(parsed) && parsed.length > 0) return parsed.map((s) => String(s).trim()).filter(Boolean);
    } catch {
      // fall through
    }
  }
  if (quiz.targetSection) return [String(quiz.targetSection).trim()];
  return ["All"];
}

function professorCanAccessQuiz(
  portalUser: NonNullable<AuthenticatedRequest["portalUser"]>,
  quiz: any
): boolean {
  if (portalUser.role === "admin") return true;
  if (portalUser.role !== "professor" || !quiz) return false;
  if (quiz.professorId && quiz.professorId === portalUser.uid) return true;
  const quizSections = parseQuizSections(quiz);
  if (quizSections.includes("All")) {
    return portalUser.assignedSections.length > 0;
  }
  return portalUser.assignedSections.some((sec) => quizSections.includes(sec));
}

function studentCanAccessQuiz(
  portalUser: NonNullable<AuthenticatedRequest["portalUser"]>,
  quiz: any
): boolean {
  if (portalUser.role === "admin" || portalUser.role === "professor") return true;
  if (!quiz) return false;
  const quizSections = parseQuizSections(quiz);
  if (quizSections.includes("All")) return true;
  if (portalUser.sections.length === 0) return true;
  return portalUser.sections.some((sec) => quizSections.includes(sec));
}

function formatEvidencePublicRow(row: any, quizTitle?: string, studentEmail?: string, displayName?: string) {
  const email = studentEmail || "";
  const rollNo = email.includes("@")
    ? email.split("@")[0].toUpperCase()
    : String(row.student_id || "UNKNOWN").toUpperCase();
  return {
    evidence_id: String(row.evidence_id),
    submission_id: row.submission_id ? String(row.submission_id) : `${row.quiz_id}_${row.student_id}`,
    student_id: String(row.student_id),
    studentEmail: email || undefined,
    studentName: displayName || undefined,
    rollNo,
    quiz_id: String(row.quiz_id),
    quizTitle: quizTitle || String(row.quiz_id),
    hasStartPhoto: Boolean(row.start_photo_drive_file_id),
    hasEndPhoto: Boolean(row.end_photo_drive_file_id),
    start_photo_uploaded_at: row.start_photo_uploaded_at ? Number(row.start_photo_uploaded_at) : null,
    end_photo_uploaded_at: row.end_photo_uploaded_at ? Number(row.end_photo_uploaded_at) : null,
    upload_status: String(row.upload_status || "pending")
  };
}

// 1. Check whether backend Google Drive storage is configured (never exposes secrets)
app.get("/api/evidence/status", requireFirebaseAuth, (req: AuthenticatedRequest, res) => {
  const portalUser = req.portalUser;
  if (!portalUser || (portalUser.role !== "admin" && portalUser.role !== "professor")) {
    return res.status(403).json({ success: false, error: "Forbidden." });
  }
  const status = getDriveConfigStatus();
  return res.json({
    success: true,
    configured: status.configured,
    mode: status.mode,
    rootFolderName: status.rootFolderName
  });
});

// 2. Upload START or END evidence photo directly to Google Drive; store ONLY file ID + metadata in D1
app.post("/api/evidence/upload", requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (!isInitialized) await initD1Tables();
    const portalUser = req.portalUser!;
    const studentId = portalUser.uid; // Always derived from verified Firebase ID token

    const quizId = String(req.body?.quizId || "").trim();
    const requestedSubmissionId = req.body?.submissionId ? String(req.body.submissionId).trim() : "";
    const stage = String(req.body?.stage || "").trim().toUpperCase();
    const capturedAtRaw = Number(req.body?.capturedAt);
    const capturedAt = Number.isFinite(capturedAtRaw) && capturedAtRaw > 0 ? capturedAtRaw : Date.now();
    const imageDataUrl = String(req.body?.imageBase64 || "").trim();

    if (!quizId || quizId.length > 160 || !/^[a-zA-Z0-9._-]+$/.test(quizId)) {
      return res.status(400).json({ success: false, error: "Invalid quizId." });
    }
    if (stage !== "START" && stage !== "END") {
      return res.status(400).json({ success: false, error: "Stage must be START or END." });
    }

    const evidenceId = `${quizId}_${studentId}`;
    const submissionId = requestedSubmissionId || evidenceId;

    // Verify quiz exists and student is authorized for this quiz
    const quizRes = await queryD1(
      "SELECT id, title, professorId, targetSection, targetSections FROM quizzes WHERE id = ? LIMIT 1",
      [quizId]
    );
    const quiz = quizRes?.results?.[0];
    if (!quiz) {
      return res.status(404).json({ success: false, error: "Quiz not found." });
    }
    if (!studentCanAccessQuiz(portalUser, quiz)) {
      return res.status(403).json({ success: false, error: "You are not authorized for this quiz." });
    }

    // If a submission already exists for requestedSubmissionId, verify ownership
    if (submissionId) {
      const subRes = await queryD1(
        "SELECT id, studentId, quizId FROM submissions WHERE id = ? LIMIT 1",
        [submissionId]
      );
      const existingSub = subRes?.results?.[0];
      if (existingSub && existingSub.studentId !== studentId) {
        return res.status(403).json({ success: false, error: "You do not own this quiz submission." });
      }
    }

    // Check existing evidence record to prevent duplicate uploads
    const existingRes = await queryD1(
      "SELECT evidence_id, submission_id, student_id, quiz_id, start_photo_drive_file_id, end_photo_drive_file_id, start_photo_uploaded_at, end_photo_uploaded_at, upload_status FROM quiz_evidence WHERE evidence_id = ? LIMIT 1",
      [evidenceId]
    );
    const existingRow = existingRes?.results?.[0];

    if (stage === "START" && existingRow?.start_photo_drive_file_id) {
      return res.json({
        success: true,
        alreadyUploaded: true,
        evidence: formatEvidencePublicRow(existingRow, quiz.title, portalUser.email)
      });
    }
    if (stage === "END" && existingRow?.end_photo_drive_file_id) {
      return res.json({
        success: true,
        alreadyUploaded: true,
        evidence: formatEvidencePublicRow(existingRow, quiz.title, portalUser.email)
      });
    }

    // Validate base64 data URL & strict MIME + magic bytes + size
    if (!imageDataUrl) {
      return res.status(400).json({ success: false, error: "Missing image payload." });
    }

    let declaredMime = "image/jpeg";
    let base64Part = imageDataUrl;
    if (imageDataUrl.startsWith("data:")) {
      const match = imageDataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
      if (!match) {
        return res.status(400).json({ success: false, error: "Only JPEG, PNG, and WebP images are permitted." });
      }
      declaredMime = match[1].toLowerCase();
      base64Part = match[2];
    }

    const imageBytes = Buffer.from(base64Part.replace(/\s+/g, ""), "base64");
    if (imageBytes.length < 100) {
      return res.status(400).json({ success: false, error: "Captured image file is empty or corrupted." });
    }
    if (imageBytes.length > MAX_EVIDENCE_IMAGE_BYTES) {
      return res.status(413).json({ success: false, error: "Image exceeds maximum allowed size of 2 MB." });
    }

    const detectedMime = detectImageMimeType(imageBytes);
    if (!detectedMime || (imageDataUrl.startsWith("data:") && detectedMime !== declaredMime)) {
      return res.status(400).json({ success: false, error: "Invalid image file content or mismatched image type." });
    }

    // Upload directly to private Google Drive (never stores image bytes in D1)
    try {
      const uploaded = await uploadEvidenceToGoogleDrive({
        studentId,
        quizId,
        stage: stage as "START" | "END",
        capturedAt,
        imageBytes,
        mimeType: detectedMime
      });

      const nextStartId = stage === "START" ? uploaded.fileId : (existingRow?.start_photo_drive_file_id || null);
      const nextEndId = stage === "END" ? uploaded.fileId : (existingRow?.end_photo_drive_file_id || null);
      const nextStartAt = stage === "START" ? uploaded.uploadedAt : (existingRow?.start_photo_uploaded_at || null);
      const nextEndAt = stage === "END" ? uploaded.uploadedAt : (existingRow?.end_photo_uploaded_at || null);

      const uploadStatus = "uploaded";

      await queryD1(
        `INSERT INTO quiz_evidence (
          evidence_id, submission_id, student_id, quiz_id,
          start_photo_drive_file_id, end_photo_drive_file_id,
          start_photo_uploaded_at, end_photo_uploaded_at, upload_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(evidence_id) DO UPDATE SET
          submission_id = excluded.submission_id,
          start_photo_drive_file_id = COALESCE(excluded.start_photo_drive_file_id, quiz_evidence.start_photo_drive_file_id),
          end_photo_drive_file_id = COALESCE(excluded.end_photo_drive_file_id, quiz_evidence.end_photo_drive_file_id),
          start_photo_uploaded_at = COALESCE(excluded.start_photo_uploaded_at, quiz_evidence.start_photo_uploaded_at),
          end_photo_uploaded_at = COALESCE(excluded.end_photo_uploaded_at, quiz_evidence.end_photo_uploaded_at),
          upload_status = excluded.upload_status`,
        [evidenceId, submissionId, studentId, quizId, nextStartId, nextEndId, nextStartAt, nextEndAt, uploadStatus]
      );

      return res.json({
        success: true,
        alreadyUploaded: false,
        evidence: formatEvidencePublicRow(
          {
            evidence_id: evidenceId,
            submission_id: submissionId,
            student_id: studentId,
            quiz_id: quizId,
            start_photo_drive_file_id: nextStartId,
            end_photo_drive_file_id: nextEndId,
            start_photo_uploaded_at: nextStartAt,
            end_photo_uploaded_at: nextEndAt,
            upload_status: uploadStatus
          },
          quiz.title,
          portalUser.email
        )
      });
    } catch (driveErr: any) {
      // Track failed upload status in D1 WITHOUT writing any image data
      await queryD1(
        `INSERT INTO quiz_evidence (
          evidence_id, submission_id, student_id, quiz_id,
          start_photo_drive_file_id, end_photo_drive_file_id,
          start_photo_uploaded_at, end_photo_uploaded_at, upload_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'failed')
        ON CONFLICT(evidence_id) DO UPDATE SET
          submission_id = excluded.submission_id,
          upload_status = 'failed'`,
        [
          evidenceId,
          submissionId,
          studentId,
          quizId,
          existingRow?.start_photo_drive_file_id || null,
          existingRow?.end_photo_drive_file_id || null,
          existingRow?.start_photo_uploaded_at || null,
          existingRow?.end_photo_uploaded_at || null
        ]
      ).catch(() => {});

      const isConfigErr = driveErr instanceof DriveNotConfiguredError;
      return res.status(isConfigErr ? 503 : 502).json({
        success: false,
        retryable: true,
        notConfigured: isConfigErr,
        upload_status: "failed",
        error: driveErr?.message || "Failed to upload evidence photo to Google Drive."
      });
    }
  } catch (err: any) {
    console.error("Evidence upload error:", err);
    return res.status(500).json({
      success: false,
      retryable: true,
      error: err?.message || "Unexpected error during evidence upload."
    });
  }
});

// 3. Record failed/pending metadata status without storing image bytes in D1
app.post("/api/evidence/mark-status", requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (!isInitialized) await initD1Tables();
    const studentId = req.portalUser!.uid;
    const quizId = String(req.body?.quizId || "").trim();
    const status = req.body?.status === "pending" ? "pending" : "failed";
    if (!quizId || quizId.length > 160) {
      return res.status(400).json({ success: false, error: "Invalid quizId." });
    }
    const evidenceId = `${quizId}_${studentId}`;
    await queryD1(
      `INSERT INTO quiz_evidence (
        evidence_id, submission_id, student_id, quiz_id, upload_status
      ) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(evidence_id) DO UPDATE SET
        upload_status = CASE
          WHEN quiz_evidence.start_photo_drive_file_id IS NOT NULL AND quiz_evidence.end_photo_drive_file_id IS NOT NULL
            THEN 'uploaded'
          ELSE excluded.upload_status
        END`,
      [evidenceId, evidenceId, studentId, quizId, status]
    );
    return res.json({ success: true, evidence_id: evidenceId, upload_status: status });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to update evidence status." });
  }
});

// 4. Student can check their own evidence upload status for a specific quiz
app.get("/api/evidence/mine/:quizId", requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (!isInitialized) await initD1Tables();
    const studentId = req.portalUser!.uid;
    const quizId = String(req.params.quizId || "").trim();
    if (!quizId) return res.status(400).json({ success: false, error: "Invalid quizId." });

    const rowRes = await queryD1(
      "SELECT evidence_id, submission_id, student_id, quiz_id, start_photo_drive_file_id, end_photo_drive_file_id, start_photo_uploaded_at, end_photo_uploaded_at, upload_status FROM quiz_evidence WHERE evidence_id = ? AND student_id = ? LIMIT 1",
      [`${quizId}_${studentId}`, studentId]
    );
    const row = rowRes?.results?.[0];
    if (!row) {
      return res.json({ success: true, evidence: null });
    }
    return res.json({
      success: true,
      evidence: formatEvidencePublicRow(row, undefined, req.portalUser!.email)
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to fetch evidence status." });
  }
});

// 5. Admin & Professor evidence list (strictly role/section-scoped; NO public Drive URLs or Base64)
app.get("/api/evidence/list", requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (!isInitialized) await initD1Tables();
    const portalUser = req.portalUser!;
    if (portalUser.role !== "admin" && portalUser.role !== "professor") {
      return res.status(403).json({ success: false, error: "Only administrators and professors can view evidence." });
    }

    const filterQuizId = req.query.quizId ? String(req.query.quizId).trim() : "";

    const [quizzesRes, usersRes] = await Promise.all([
      queryD1("SELECT id, title, professorId, targetSection, targetSections FROM quizzes"),
      queryD1("SELECT uid, email, displayName FROM users")
    ]);

    const quizMap = new Map<string, any>();
    for (const q of quizzesRes?.results || []) {
      quizMap.set(String(q.id), q);
    }

    const userMap = new Map<string, { email: string; displayName: string }>();
    for (const u of usersRes?.results || []) {
      userMap.set(String(u.uid), {
        email: String(u.email || ""),
        displayName: String(u.displayName || "")
      });
    }

    if (filterQuizId) {
      const targetQuiz = quizMap.get(filterQuizId);
      if (targetQuiz && !professorCanAccessQuiz(portalUser, targetQuiz)) {
        return res.status(403).json({
          success: false,
          error: "You do not have permission to view evidence for this quiz."
        });
      }
    }

    let evidenceSql =
      "SELECT evidence_id, submission_id, student_id, quiz_id, start_photo_drive_file_id, end_photo_drive_file_id, start_photo_uploaded_at, end_photo_uploaded_at, upload_status FROM quiz_evidence";
    const evidenceParams: any[] = [];
    if (filterQuizId) {
      evidenceSql += " WHERE quiz_id = ?";
      evidenceParams.push(filterQuizId);
    }
    evidenceSql += " ORDER BY COALESCE(end_photo_uploaded_at, start_photo_uploaded_at, 0) DESC";

    const evRes = await queryD1(evidenceSql, evidenceParams);
    const items = [];
    for (const row of evRes?.results || []) {
      const quiz = quizMap.get(String(row.quiz_id));
      if (!professorCanAccessQuiz(portalUser, quiz)) continue;
      const u = userMap.get(String(row.student_id));
      items.push(formatEvidencePublicRow(row, quiz?.title, u?.email, u?.displayName));
    }

    const driveStatus = getDriveConfigStatus();
    return res.json({
      success: true,
      configured: driveStatus.configured,
      items
    });
  } catch (err: any) {
    console.error("Evidence list error:", err);
    return res.status(500).json({ success: false, error: err?.message || "Failed to load evidence records." });
  }
});

// 6. Secure backend proxy stream for a single private evidence photo (NO public Drive URLs)
app.get("/api/evidence/image/:evidenceId/:stage", requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (!isInitialized) await initD1Tables();
    const portalUser = req.portalUser!;
    if (portalUser.role !== "admin" && portalUser.role !== "professor") {
      return res.status(403).json({ success: false, error: "Forbidden." });
    }

    const evidenceId = String(req.params.evidenceId || "").trim();
    const stage = String(req.params.stage || "").trim().toUpperCase();
    if (!evidenceId || (stage !== "START" && stage !== "END")) {
      return res.status(400).json({ success: false, error: "Invalid evidence request." });
    }

    const evRes = await queryD1(
      "SELECT evidence_id, quiz_id, student_id, start_photo_drive_file_id, end_photo_drive_file_id FROM quiz_evidence WHERE evidence_id = ? LIMIT 1",
      [evidenceId]
    );
    const row = evRes?.results?.[0];
    if (!row) {
      return res.status(404).json({ success: false, error: "Evidence record not found." });
    }

    const quizRes = await queryD1(
      "SELECT id, professorId, targetSection, targetSections FROM quizzes WHERE id = ? LIMIT 1",
      [row.quiz_id]
    );
    const quiz = quizRes?.results?.[0];
    if (!professorCanAccessQuiz(portalUser, quiz)) {
      return res.status(403).json({
        success: false,
        error: "You do not have permission to view this student's photograph."
      });
    }

    const fileId = stage === "START" ? row.start_photo_drive_file_id : row.end_photo_drive_file_id;
    if (!fileId) {
      return res.status(404).json({ success: false, error: "Photograph not available." });
    }

    const { bytes, contentType } = await downloadEvidenceFromGoogleDrive(String(fileId));
    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "private, max-age=300");
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.send(bytes);
  } catch (err: any) {
    const statusCode =
      err instanceof DriveNotConfiguredError
        ? 503
        : typeof err?.statusCode === "number"
          ? err.statusCode
          : 502;
    return res.status(statusCode).json({
      success: false,
      error: err?.message || "Failed to retrieve photograph from Google Drive."
    });
  }
});

// Recalculate and restore actual marks for all or targeted student submissions
app.post(["/api/submissions/recalculate"], async (req, res) => {
  try {
    const { studentId } = req.body || {};
    await repairSubmissionScores(studentId);
    res.json({ success: true, message: "Submission scores recalculated and synchronized successfully." });
  } catch (err: any) {
    console.error("Recalculate error:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// --- Brevo Transactional Email Proxy ---
app.post(["/api/brevo/send-resolution-email", "/api/send-email"], async (req, res) => {
  try {
    const { 
      toEmail, 
      toName, 
      professorEmail,
      professorName,
      submittedByEmail,
      submittedByName,
      ticketId, 
      subject, 
      category, 
      quizTitle, 
      adminResponse, 
      status, 
      resolvedBy, 
      resolvedAt 
    } = req.body;

    if (!toEmail && !professorEmail && !submittedByEmail) {
      return res.status(400).json({ success: false, error: "Recipient email is required" });
    }

    const emailResult = await sendBrevoResolutionEmail({
      toEmail: toEmail || "",
      toName: toName || "Student",
      professorEmail,
      professorName,
      submittedByEmail,
      submittedByName,
      ticketId: ticketId || `ticket_${Date.now()}`,
      subject: subject || "Issue Resolution Notice",
      category,
      quizTitle,
      adminResponse,
      status: status || "resolved",
      resolvedBy,
      resolvedAt: resolvedAt || Date.now()
    });

    res.json({ success: true, ...emailResult });
  } catch (err: any) {
    console.error("Error sending Brevo resolution email:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// --- Brevo Monthly Performance Report Proxy ---
app.post(["/api/brevo/send-student-report", "/api/send-monthly-report"], async (req, res) => {
  try {
    const {
      toEmail,
      toName,
      monthName,
      testsAttempted,
      averageScorePct,
      totalScore,
      totalMaxScore,
      totalViolations,
      finalStatus,
      sections,
      testDetails,
      adminRemarks,
      generatedAt
    } = req.body;

    if (!toEmail) {
      return res.status(400).json({ success: false, error: "Recipient email is required" });
    }

    const emailResult = await sendBrevoMonthlyReportEmail({
      toEmail,
      toName: toName || "Student",
      monthName: monthName || "Current Month",
      testsAttempted: Number(testsAttempted) || 0,
      averageScorePct: Number(averageScorePct) || 0,
      totalScore: totalScore !== undefined ? Number(totalScore) : undefined,
      totalMaxScore: totalMaxScore !== undefined ? Number(totalMaxScore) : undefined,
      totalViolations: Number(totalViolations) || 0,
      finalStatus: finalStatus || "Good Standing",
      sections: sections || [],
      testDetails: testDetails || [],
      adminRemarks: adminRemarks || undefined,
      generatedAt: generatedAt || Date.now()
    });

    res.json({ success: true, ...emailResult });
  } catch (err: any) {
    console.error("Error sending Brevo monthly report email:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// --- Brevo Complaint / Grievance Submission Proxy ---
app.post(["/api/brevo/send-complaint-submission", "/api/send-complaint-submission"], async (req, res) => {
  try {
    const {
      studentEmail,
      studentName,
      professorEmail,
      professorName,
      subject,
      category,
      quizTitle,
      description,
      complaintId
    } = req.body;

    if (!studentEmail && !professorEmail) {
      return res.status(400).json({ success: false, error: "At least one recipient email (student or professor) is required" });
    }

    const emailResult = await sendBrevoComplaintSubmittedEmail({
      studentEmail,
      studentName: studentName || "Student Candidate",
      professorEmail: professorEmail || "Academic Instructor",
      professorName: professorName || "Professor",
      subject: subject || "Academic Support / Grievance",
      category,
      quizTitle,
      description: description || "",
      complaintId
    });

    res.json({ success: true, ...emailResult });
  } catch (err: any) {
    console.error("Error sending Brevo complaint submission email:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// --- Systeme.io Welcome Email Services (Isolated from Brevo) ---
app.get("/api/systeme/status", async (req, res) => {
  try {
    const status = await checkSystemeStatus();
    res.json(status);
  } catch (err: any) {
    res.status(500).json({ connected: false, error: err.message });
  }
});

app.post("/api/systeme/send-welcome-email", async (req, res) => {
  try {
    const { studentEmail, studentName, sectionName, department, portalUrl } = req.body;
    if (!studentEmail) {
      return res.status(400).json({ success: false, error: "studentEmail is required" });
    }

    const result = await sendSystemeWelcomeEmail({
      studentEmail,
      studentName,
      sectionName,
      department,
      portalUrl
    });

    res.json(result);
  } catch (err: any) {
    console.error("Error sending Systeme.io welcome email:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});




