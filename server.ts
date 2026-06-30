import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import cors from "cors";
import { fileURLToPath } from "url";
import admin from "firebase-admin";
import "dotenv/config";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// --- Database Configuration (Cloudflare D1 or Local SQLite) ---

const db = new Database("database.sqlite");

async function executeQuery(sql: string, params: any[] = []) {
  const { CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN, CLOUDFLARE_DATABASE_ID } = process.env;
  
  // Use Cloudflare D1 if credentials are provided
  if (CLOUDFLARE_ACCOUNT_ID && CLOUDFLARE_API_TOKEN && CLOUDFLARE_DATABASE_ID) {
    console.log(`[Query] Cloudflare D1: ${sql.substring(0, 50)}...`);
    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${CLOUDFLARE_ACCOUNT_ID}/d1/database/${CLOUDFLARE_DATABASE_ID}/query`,
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${CLOUDFLARE_API_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ sql, params }),
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      console.error("D1 API HTTP Error:", response.status, errorText);
      throw new Error(`Cloudflare D1 HTTP ${response.status}: ${errorText}`);
    }

    const data: any = await response.json();
    if (!data.success) {
      console.error("D1 Error Output:", JSON.stringify(data.errors));
      throw new Error(data.errors?.[0]?.message || "Cloudflare D1 API Failure");
    }
    
    const result = data.result[0];
    return {
      results: result.results || [],
      meta: result.meta || {}
    };
  }

  // Fallback to local SQLite only when Cloudflare D1 is NOT configured
  const stmt = db.prepare(sql);
  if (sql.trim().toUpperCase().startsWith("SELECT")) {
    return {
      results: stmt.all(...params),
      meta: {}
    };
  } else {
    const info = stmt.run(...params);
    return {
      results: [],
      meta: { changes: info.changes, last_row_id: info.lastInsertRowid }
    };
  }
}

// Initial Schema (Can be run on local SQLite; for D1, we will attempt to auto-initialize)
const INITIAL_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    uid TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    displayName TEXT,
    photoURL TEXT,
    role TEXT NOT NULL,
    sections TEXT,
    assignedSections TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS quizzes (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    professorId TEXT NOT NULL,
    type TEXT,
    questions TEXT NOT NULL,
    startTime TEXT,
    durationMinutes INTEGER,
    isActive BOOLEAN DEFAULT 1,
    targetSection TEXT,
    targetSections TEXT,
    imageUrl TEXT,
    accessCode TEXT,
    createdAt TEXT DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS submissions (
    id TEXT PRIMARY KEY,
    quizId TEXT NOT NULL,
    professorId TEXT,
    studentId TEXT NOT NULL,
    studentEmail TEXT,
    answers TEXT NOT NULL,
    submittedAt TEXT DEFAULT CURRENT_TIMESTAMP,
    violations TEXT,
    score INTEGER,
    totalMCQs INTEGER,
    gradedScore INTEGER,
    gradedFeedback TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS sections (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    adminUid TEXT NOT NULL,
    createdAt INTEGER NOT NULL
  )`
];

// Initialize local DB
INITIAL_SCHEMA.forEach(sql => db.exec(sql));

// Ensure columns exist for local SQLite migrations
try {
  db.exec("ALTER TABLE users ADD COLUMN sections TEXT");
} catch (e) {}
try {
  db.exec("ALTER TABLE users ADD COLUMN assignedSections TEXT");
} catch (e) {}
try {
  db.exec("ALTER TABLE submissions ADD COLUMN score INTEGER");
} catch (e) {}
try {
  db.exec("ALTER TABLE submissions ADD COLUMN totalMCQs INTEGER");
} catch (e) {}
try {
  db.exec("ALTER TABLE submissions ADD COLUMN gradedScore INTEGER");
} catch (e) {}
try {
  db.exec("ALTER TABLE submissions ADD COLUMN gradedFeedback TEXT");
} catch (e) {}
try {
  db.exec("ALTER TABLE quizzes ADD COLUMN targetSection TEXT");
} catch (e) {}
try {
  db.exec("ALTER TABLE quizzes ADD COLUMN targetSections TEXT");
} catch (e) {}
try {
  db.exec("ALTER TABLE quizzes ADD COLUMN imageUrl TEXT");
} catch (e) {}
try {
  db.exec("ALTER TABLE quizzes ADD COLUMN accessCode TEXT");
} catch (e) {}

async function initRemoteDatabase() {
  const { CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN, CLOUDFLARE_DATABASE_ID } = process.env;
  if (CLOUDFLARE_ACCOUNT_ID && CLOUDFLARE_API_TOKEN && CLOUDFLARE_DATABASE_ID) {
    console.log("Attempting to initialize Cloudflare D1 tables...");
    for (const sql of INITIAL_SCHEMA) {
      try {
        await executeQuery(sql);
      } catch (e: any) {
        console.error(`D1 Init Error (Query: ${sql.substring(0, 50)}...):`, e.message);
      }
    }

    console.log("Applying Cloudflare D1 table column migrations...");
    const migrations = [
      "ALTER TABLE users ADD COLUMN sections TEXT",
      "ALTER TABLE users ADD COLUMN assignedSections TEXT",
      "ALTER TABLE submissions ADD COLUMN score INTEGER",
      "ALTER TABLE submissions ADD COLUMN totalMCQs INTEGER",
      "ALTER TABLE submissions ADD COLUMN gradedScore INTEGER",
      "ALTER TABLE submissions ADD COLUMN gradedFeedback TEXT",
      "ALTER TABLE quizzes ADD COLUMN targetSection TEXT",
      "ALTER TABLE quizzes ADD COLUMN targetSections TEXT",
      "ALTER TABLE quizzes ADD COLUMN imageUrl TEXT",
      "ALTER TABLE quizzes ADD COLUMN accessCode TEXT"
    ];

    for (const sql of migrations) {
      try {
        await executeQuery(sql);
      } catch (e: any) {
        // Safe to ignore if column already exists
        console.log(`D1 Migration status for query: ${sql} - ${e.message}`);
      }
    }
  }
}

// Initialize Firebase Admin (Lazy)
let firebaseAdminApp: admin.app.App | null = null;
function getFirebaseAdmin() {
  if (!firebaseAdminApp) {
    const serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (serviceAccount) {
      try {
        firebaseAdminApp = admin.initializeApp({
          credential: admin.credential.cert(JSON.parse(serviceAccount)),
        });
      } catch (e) {
        console.warn("Firebase Admin failed to initialize with service account, using default.");
      }
    }
    
    if (!firebaseAdminApp) {
        // Fallback or just use env if available in AI Studio
        // Usually, we don't have the cert, but we might have the project ID
        try {
            firebaseAdminApp = admin.initializeApp();
        } catch (e) {
            console.warn("Firebase Admin initialization failed. Auth verification will be disabled.");
        }
    }
  }
  return firebaseAdminApp;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(cors());
  app.use(express.json());

  // --- API Routes ---

  app.get("/api/health", async (req, res) => {
    let activeDb = "sqlite";
    let d1Status = "none";
    let d1Error = null;

    const { CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN, CLOUDFLARE_DATABASE_ID } = process.env;
    if (CLOUDFLARE_ACCOUNT_ID && CLOUDFLARE_API_TOKEN && CLOUDFLARE_DATABASE_ID) {
      try {
        const response = await fetch(
          `https://api.cloudflare.com/client/v4/accounts/${CLOUDFLARE_ACCOUNT_ID}/d1/database/${CLOUDFLARE_DATABASE_ID}/query`,
          {
            method: "POST",
            headers: {
              "Authorization": `Bearer ${CLOUDFLARE_API_TOKEN}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ sql: "SELECT 1" }),
          }
        );
        if (response.ok) {
          const data: any = await response.json();
          if (data.success) {
            activeDb = "cloudflare_d1";
            d1Status = "connected";
          } else {
            d1Status = "unauthorized_or_error";
            d1Error = data.errors?.[0]?.message || "Cloudflare D1 query failed";
          }
        } else {
          d1Status = "http_error";
          const errBody = await response.text();
          try {
            const parsed = JSON.parse(errBody);
            d1Error = parsed.errors?.[0]?.message || `HTTP Code ${response.status}`;
          } catch {
            d1Error = `HTTP Code ${response.status}: ${errBody.substring(0, 100)}`;
          }
        }
      } catch (e: any) {
        d1Status = "network_error";
        d1Error = e.message;
      }
    }

    res.json({ 
      status: "online", 
      database: activeDb,
      d1: {
        configured: !!(CLOUDFLARE_ACCOUNT_ID && CLOUDFLARE_API_TOKEN && CLOUDFLARE_DATABASE_ID),
        status: d1Status,
        error: d1Error
      },
      timestamp: new Date().toISOString()
    });
  });

  // User Profile
  app.get("/api/users", async (req, res) => {
    try {
      const { results } = await executeQuery("SELECT * FROM users");
      const users = results.map((u: any) => ({
        ...u,
        sections: JSON.parse(u.sections || "[]"),
        assignedSections: JSON.parse(u.assignedSections || "[]")
      }));
      res.json(users);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.get("/api/users/:uid", async (req, res) => {
    try {
      const { results } = await executeQuery("SELECT * FROM users WHERE uid = ?", [req.params.uid]);
      const user = results[0];
      if (user) {
        res.json({
          ...user,
          sections: JSON.parse(user.sections || "[]"),
          assignedSections: JSON.parse(user.assignedSections || "[]")
        });
      } else {
        res.status(404).json({ error: "User not found" });
      }
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post("/api/users", async (req, res) => {
    try {
      const { uid, email, displayName, photoURL, role, sections, assignedSections } = req.body;
      await executeQuery(`
        INSERT INTO users (uid, email, displayName, photoURL, role, sections, assignedSections)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(uid) DO UPDATE SET
          email=excluded.email,
          displayName=excluded.displayName,
          photoURL=excluded.photoURL,
          role=excluded.role,
          sections=excluded.sections,
          assignedSections=excluded.assignedSections
      `, [
        uid, 
        email, 
        displayName, 
        photoURL, 
        role, 
        JSON.stringify(sections || []), 
        JSON.stringify(assignedSections || [])
      ]);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.delete("/api/users/:uid", async (req, res) => {
    try {
      await executeQuery("DELETE FROM users WHERE uid = ?", [req.params.uid]);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // Quizzes
  app.get("/api/quizzes", async (req, res) => {
    try {
      const professorId = req.query.professorId as string;
      let results;
      if (professorId) {
        ({ results } = await executeQuery("SELECT * FROM quizzes WHERE professorId = ?", [professorId]));
      } else {
        ({ results } = await executeQuery("SELECT * FROM quizzes"));
      }
      
      const result = results.map((q: any) => ({
        ...q,
        questions: JSON.parse(q.questions || "[]"),
        isActive: Boolean(q.isActive),
        targetSection: q.targetSection || "All",
        targetSections: JSON.parse(q.targetSections || "[]"),
        imageUrl: q.imageUrl || "",
        accessCode: q.accessCode || ""
      }));
      res.json(result);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.get("/api/quizzes/:id", async (req, res) => {
    try {
      const { results } = await executeQuery("SELECT * FROM quizzes WHERE id = ?", [req.params.id]);
      const quiz = results[0] as any;
      if (quiz) {
        res.json({
          ...quiz,
          questions: JSON.parse(quiz.questions || "[]"),
          isActive: Boolean(quiz.isActive),
          targetSection: quiz.targetSection || "All",
          targetSections: JSON.parse(quiz.targetSections || "[]"),
          imageUrl: quiz.imageUrl || "",
          accessCode: quiz.accessCode || ""
        });
      } else {
        res.status(404).json({ error: "Quiz not found" });
      }
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post("/api/quizzes", async (req, res) => {
    try {
      const { id, title, description, professorId, type, questions, startTime, durationMinutes, isActive, targetSection, targetSections, imageUrl, accessCode } = req.body;
      await executeQuery(`
        INSERT INTO quizzes (id, title, description, professorId, type, questions, startTime, durationMinutes, isActive, targetSection, targetSections, imageUrl, accessCode)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          title=excluded.title,
          description=excluded.description,
          professorId=excluded.professorId,
          type=excluded.type,
          questions=excluded.questions,
          startTime=excluded.startTime,
          durationMinutes=excluded.durationMinutes,
          isActive=excluded.isActive,
          targetSection=excluded.targetSection,
          targetSections=excluded.targetSections,
          imageUrl=excluded.imageUrl,
          accessCode=excluded.accessCode
      `, [
        id, 
        title, 
        description, 
        professorId, 
        type, 
        JSON.stringify(questions), 
        startTime, 
        durationMinutes, 
        isActive ? 1 : 0, 
        targetSection || "All", 
        JSON.stringify(targetSections || []),
        imageUrl || "",
        accessCode || ""
      ]);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.delete("/api/quizzes/:id", async (req, res) => {
    try {
      await executeQuery("DELETE FROM submissions WHERE quizId = ?", [req.params.id]);
      await executeQuery("DELETE FROM quizzes WHERE id = ?", [req.params.id]);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // Submissions
  app.get("/api/submissions", async (req, res) => {
    try {
      const { quizId, studentId, professorId } = req.query;
      let query = "SELECT * FROM submissions WHERE 1=1";
      const params = [];

      if (quizId) {
        query += " AND quizId = ?";
        params.push(quizId);
      }
      if (studentId) {
        query += " AND studentId = ?";
        params.push(studentId);
      }
      if (professorId) {
        query += " AND professorId = ?";
        params.push(professorId);
      }

      const { results } = await executeQuery(query, params);
      const result = results.map((s: any) => ({
        ...s,
        answers: JSON.parse(s.answers || "[]"),
        violations: s.violations ? JSON.parse(s.violations) : [],
        score: s.score !== null && s.score !== undefined ? Number(s.score) : undefined,
        totalMCQs: s.totalMCQs !== null && s.totalMCQs !== undefined ? Number(s.totalMCQs) : undefined,
        gradedScore: s.gradedScore !== null && s.gradedScore !== undefined ? Number(s.gradedScore) : undefined,
        gradedFeedback: s.gradedFeedback || undefined
      }));
      res.json(result);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post("/api/submissions", async (req, res) => {
    try {
      const { id, quizId, professorId, studentId, studentEmail, answers, submittedAt, violations, score, totalMCQs, gradedScore, gradedFeedback } = req.body;
      await executeQuery(`
        INSERT INTO submissions (id, quizId, professorId, studentId, studentEmail, answers, submittedAt, violations, score, totalMCQs, gradedScore, gradedFeedback)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          quizId=excluded.quizId,
          professorId=excluded.professorId,
          studentId=excluded.studentId,
          studentEmail=excluded.studentEmail,
          answers=excluded.answers,
          submittedAt=excluded.submittedAt,
          violations=excluded.violations,
          score=excluded.score,
          totalMCQs=excluded.totalMCQs,
          gradedScore=excluded.gradedScore,
          gradedFeedback=excluded.gradedFeedback
      `, [
        id, 
        quizId, 
        professorId, 
        studentId, 
        studentEmail, 
        JSON.stringify(answers), 
        submittedAt, 
        JSON.stringify(violations),
        score !== undefined ? score : null,
        totalMCQs !== undefined ? totalMCQs : null,
        gradedScore !== undefined ? gradedScore : null,
        gradedFeedback !== undefined ? gradedFeedback : null
      ]);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.delete("/api/submissions/:id", async (req, res) => {
    try {
      await executeQuery("DELETE FROM submissions WHERE id = ?", [req.params.id]);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // Sections
  app.get("/api/sections", async (req, res) => {
    try {
      const { results } = await executeQuery("SELECT * FROM sections");
      res.json(results);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post("/api/sections", async (req, res) => {
    try {
      const { id, name, adminUid, createdAt } = req.body;
      await executeQuery(`
        INSERT INTO sections (id, name, adminUid, createdAt)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name=excluded.name,
          adminUid=excluded.adminUid,
          createdAt=excluded.createdAt
      `, [id, name, adminUid, createdAt]);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.delete("/api/sections/:id", async (req, res) => {
    try {
      await executeQuery("DELETE FROM sections WHERE id = ?", [req.params.id]);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // --- Vite Middleware ---

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", async () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(`Working directory: ${process.cwd()}`);
    
    // Attempt D1 initialization on startup
    await initRemoteDatabase();
  });
}

startServer();
