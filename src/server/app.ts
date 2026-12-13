import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import Database from "better-sqlite3";
import path from "path";
import { sendBrevoResolutionEmail, sendBrevoMonthlyReportEmail, sendBrevoComplaintSubmittedEmail, sendBrevoApplicationDecisionEmail } from "./email.js";
import { sendSystemeWelcomeEmail, checkSystemeStatus } from "./systeme.js";

dotenv.config({ override: true });

export const app = express();

app.use(cors());
app.use(express.json());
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
  `CREATE INDEX IF NOT EXISTS idx_academic_sections_createdAt ON academic_sections(createdAt DESC)`,
  `CREATE TABLE IF NOT EXISTS student_applications (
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
    preferredDay TEXT,
    preferredTime TEXT,
    institutionName TEXT,
    createdAt INTEGER,
    updatedAt INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS python_class_applications (
    id TEXT PRIMARY KEY,
    position TEXT NOT NULL,
    fullName TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL,
    department TEXT NOT NULL,
    rollNumber TEXT,
    experienceLevel TEXT NOT NULL,
    preferredSchedule TEXT NOT NULL,
    motivation TEXT NOT NULL,
    priorExperience TEXT,
    portfolioUrl TEXT,
    committed INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'pending',
    createdAt INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS section_attendance (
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
  )`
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
    try {
      db.exec(`CREATE INDEX IF NOT EXISTS idx_applications_student_created ON student_applications(studentId, createdAt DESC)`);
      db.exec(`CREATE INDEX IF NOT EXISTS idx_applications_role_status ON student_applications(appliedRole, status, createdAt DESC)`);
      db.exec(`CREATE INDEX IF NOT EXISTS idx_attendance_section_date ON section_attendance(sectionKey, sessionDate DESC)`);
      db.exec(`CREATE INDEX IF NOT EXISTS idx_attendance_student ON section_attendance(studentId, sessionDate DESC)`);
    } catch {
      // ignore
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

      if (currentVersion >= 5) {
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

// --- Cloudflare D1 Query Proxy ---
app.post(["/api/d1/query", "/d1/query"], async (req, res) => {
  try {
    if (!isInitialized) {
      await initD1Tables();
    }
    const { sql, params } = req.body;
    const result = await queryD1(sql, params || []);
    res.json({ success: true, result });
  } catch (err: any) {
    console.error("D1 Proxy Error:", err);
    res.status(500).json({ success: false, error: err.message });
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

// --- Brevo Application Accept / Reject Notification Proxy ---
app.post("/api/brevo/send-application-decision", async (req, res) => {
  try {
    const {
      toEmail,
      toName,
      appliedRole,
      decision,
      preferredDay,
      preferredTime,
      institutionName,
      reviewerNote,
      reviewedBy,
      reviewedAt,
      applicationId,
      meetingUrl,
      sectionName
    } = req.body;

    if (!toEmail) {
      return res.status(400).json({ success: false, error: "Applicant email is required" });
    }
    if (decision !== "approved" && decision !== "rejected") {
      return res.status(400).json({ success: false, error: "Decision must be 'approved' or 'rejected'" });
    }

    const emailResult = await sendBrevoApplicationDecisionEmail({
      toEmail,
      toName: toName || "Applicant",
      appliedRole: appliedRole || "learner",
      decision,
      preferredDay,
      preferredTime,
      institutionName,
      reviewerNote,
      reviewedBy,
      reviewedAt: reviewedAt || Date.now(),
      applicationId,
      meetingUrl,
      sectionName
    });

    res.json({ success: true, ...emailResult });
  } catch (err: any) {
    console.error("Error sending Brevo application decision email:", err);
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

// --- Python Class Applications Routes ---
app.get("/api/python-applications", async (_req, res) => {
  try {
    if (!isInitialized) {
      await initD1Tables();
    }
    const result = await queryD1(
      `SELECT id, position, fullName, email, phone, department, rollNumber, experienceLevel,
              preferredSchedule, motivation, priorExperience, portfolioUrl, committed, status, createdAt
       FROM python_class_applications
       ORDER BY createdAt DESC`
    );
    const applications = (result.results || []).map((row: any) => ({
      ...row,
      committed: row.committed === 1 || row.committed === true
    }));
    res.json({ success: true, applications });
  } catch (err: any) {
    console.error("Error fetching python applications:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post("/api/python-applications", async (req, res) => {
  try {
    if (!isInitialized) {
      await initD1Tables();
    }
    const {
      position,
      fullName,
      email,
      phone,
      department,
      rollNumber,
      experienceLevel,
      preferredSchedule,
      motivation,
      priorExperience,
      portfolioUrl,
      committed
    } = req.body || {};

    if (!position || !fullName || !email || !phone || !department || !preferredSchedule || !motivation) {
      return res.status(400).json({ success: false, error: "Missing required application fields." });
    }

    const id = `py_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const createdAt = Date.now();

    await queryD1(
      `INSERT INTO python_class_applications (
        id, position, fullName, email, phone, department, rollNumber, experienceLevel,
        preferredSchedule, motivation, priorExperience, portfolioUrl, committed, status, createdAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        position,
        fullName,
        email,
        phone,
        department,
        rollNumber || null,
        experienceLevel || "Complete Beginner",
        preferredSchedule,
        motivation,
        priorExperience || null,
        portfolioUrl || null,
        committed === false ? 0 : 1,
        "pending",
        createdAt
      ]
    );

    res.json({
      success: true,
      application: {
        id,
        position,
        fullName,
        email,
        phone,
        department,
        rollNumber: rollNumber || "",
        experienceLevel: experienceLevel || "Complete Beginner",
        preferredSchedule,
        motivation,
        priorExperience: priorExperience || "",
        portfolioUrl: portfolioUrl || "",
        committed: committed !== false,
        status: "pending",
        createdAt
      }
    });
  } catch (err: any) {
    console.error("Error creating python application:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

app.patch("/api/python-applications/:id", async (req, res) => {
  try {
    if (!isInitialized) {
      await initD1Tables();
    }
    const { id } = req.params;
    const { status } = req.body || {};
    if (!["pending", "accepted", "rejected"].includes(status)) {
      return res.status(400).json({ success: false, error: "Invalid status value." });
    }
    await queryD1("UPDATE python_class_applications SET status = ? WHERE id = ?", [status, id]);
    res.json({ success: true });
  } catch (err: any) {
    console.error("Error updating python application:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete("/api/python-applications/:id", async (req, res) => {
  try {
    if (!isInitialized) {
      await initD1Tables();
    }
    const { id } = req.params;
    await queryD1("DELETE FROM python_class_applications WHERE id = ?", [id]);
    res.json({ success: true });
  } catch (err: any) {
    console.error("Error deleting python application:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});



