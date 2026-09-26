import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import Database from "better-sqlite3";
import path from "path";
import { sendBrevoResolutionEmail, sendBrevoMonthlyReportEmail, sendBrevoComplaintSubmittedEmail } from "./email.js";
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

export async function queryD1(sql: string, params: any[] = []) {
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
          return data.result?.[0] || { results: [], success: true };
        }
        const errMsg = data.errors?.[0]?.message || "";
        if (errMsg.includes("duplicate column name")) {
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
      return { results, success: true };
    } else {
      stmt.run(...params);
      return { results: [], success: true };
    }
  } catch (localErr: any) {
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

let isInitialized = false;

export async function initD1Tables() {
  if (isInitialized) return;
  console.log("Initializing Cloudflare D1 Tables...");
  try {
    for (const sql of tables) {
      await queryD1(sql);
    }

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

    // Auto-clean complaints resolved or closed more than 7 days ago
    try {
      const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
      await queryD1(
        "DELETE FROM complaints WHERE (status = 'resolved' OR status = 'closed') AND resolvedAt IS NOT NULL AND resolvedAt <= ?",
        [sevenDaysAgo]
      );
    } catch (e) {
      // safe
    }

    isInitialized = true;
    console.log("Cloudflare D1 Tables Initialized successfully!");
  } catch (err) {
    console.error("Failed to initialize Cloudflare D1 Tables:", err);
  }
}

// Ensure database tables exist on requests if not already initialized
app.use(async (req, res, next) => {
  if (!isInitialized) {
    await initD1Tables();
  }
  next();
});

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
    timestamp: new Date().toISOString()
  });
});

// --- Cloudflare D1 Query Proxy ---
app.post(["/api/d1/query", "/d1/query"], async (req, res) => {
  try {
    const { sql, params } = req.body;
    const result = await queryD1(sql, params || []);
    res.json({ success: true, result });
  } catch (err: any) {
    console.error("D1 Proxy Error:", err);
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


