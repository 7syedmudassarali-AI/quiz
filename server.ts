import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import cors from "cors";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

dotenv.config({ override: true });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Cloudflare D1 query runner
async function queryD1(sql: string, params: any[] = []) {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
  const databaseId = process.env.CLOUDFLARE_DATABASE_ID?.trim();

  if (!accountId || !apiToken || !databaseId) {
    throw new Error("Missing Cloudflare D1 configuration environment variables.");
  }

  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${databaseId}/query`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ sql, params })
  });

  const data = await response.json() as any;
  if (!data.success) {
    throw new Error(data.errors?.[0]?.message || "Cloudflare D1 query failed");
  }

  return data.result?.[0] || { results: [], success: true };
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
  )`
];

async function initD1Tables() {
  console.log("Initializing Cloudflare D1 Tables...");
  try {
    for (const sql of tables) {
      await queryD1(sql);
    }
    console.log("Cloudflare D1 Tables Initialized successfully!");

    // Run migrations/alterations to ensure newer columns exist on pre-existing tables
    console.log("Running schema alterations check...");
    const alterations = [
      { table: "users", column: "email", type: "TEXT" },
      { table: "users", column: "role", type: "TEXT" },
      { table: "users", column: "displayName", type: "TEXT" },
      { table: "users", column: "photoURL", type: "TEXT" },
      { table: "users", column: "sections", type: "TEXT" },
      { table: "users", column: "assignedSections", type: "TEXT" },
      { table: "users", column: "allowedAdminUids", type: "TEXT" },
      { table: "users", column: "createdAt", type: "INTEGER" },

      { table: "quizzes", column: "targetSections", type: "TEXT" },
      { table: "quizzes", column: "sectionAverages", type: "TEXT" },
      { table: "quizzes", column: "deployedAt", type: "INTEGER" },

      { table: "submissions", column: "totalMCQs", type: "INTEGER" },
      { table: "submissions", column: "gradedScore", type: "REAL" },
      { table: "submissions", column: "gradedFeedback", type: "TEXT" },
      { table: "submissions", column: "violations", type: "TEXT" }
    ];

    for (const alt of alterations) {
      try {
        await queryD1(`ALTER TABLE ${alt.table} ADD COLUMN ${alt.column} ${alt.type}`);
        console.log(`Successfully added column ${alt.column} to table ${alt.table}`);
      } catch (err: any) {
        const msg = (err.message || String(err)).toLowerCase();
        if (
          msg.includes("duplicate column name") || 
          msg.includes("already exists") ||
          msg.includes("duplicate")
        ) {
          // Normal: Column already exists, safe to ignore
        } else {
          console.warn(`Column alteration info for ${alt.table}.${alt.column}:`, err.message || err);
        }
      }
    }
    console.log("Schema alterations check completed!");
  } catch (err) {
    console.error("Failed to initialize Cloudflare D1 Tables:", err);
  }
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(cors());
  app.use(express.json());

  // Run database initialization on server boot
  await initD1Tables();

  // --- Health Endpoint ---
  app.get("/api/health", async (req, res) => {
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
  app.post("/api/d1/query", async (req, res) => {
    try {
      const { sql, params } = req.body;
      const result = await queryD1(sql, params || []);
      res.json({ success: true, result });
    } catch (err: any) {
      console.error("D1 Proxy Error:", err);
      res.status(500).json({ success: false, error: err.message });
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

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(`Working directory: ${process.cwd()}`);
  });
}

startServer();
