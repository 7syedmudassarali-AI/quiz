interface Env {
  DB: any;
}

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

const ALTER_MIGRATIONS = [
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

async function ensureSchema(db: any) {
  for (const sql of INITIAL_SCHEMA) {
    try {
      await db.prepare(sql).run();
    } catch (e: any) {
      console.error("D1 init table error:", e.message);
    }
  }
  for (const sql of ALTER_MIGRATIONS) {
    try {
      await db.prepare(sql).run();
    } catch (e: any) {
      // Ignore errors if columns already exist
    }
  }
}

export const onRequest = async (context: { request: Request; env: Env }) => {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, HEAD, POST, OPTIONS, DELETE, PUT",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Content-Type": "application/json"
  };

  if (method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (!env.DB) {
    return new Response(
      JSON.stringify({ error: "Cloudflare D1 binding 'DB' is missing. Please bind your D1 database to your Page/Worker project with binding name 'DB'." }),
      { status: 500, headers: corsHeaders }
    );
  }

  try {
    // GET /api/health
    if (path === "/api/health") {
      await ensureSchema(env.DB);
      return new Response(
        JSON.stringify({
          status: "online",
          database: "cloudflare_d1_native",
          d1: {
            configured: true,
            status: "connected",
            error: null
          },
          timestamp: new Date().toISOString()
        }),
        { headers: corsHeaders }
      );
    }

    // --- Users Endpoints ---
    if (path === "/api/users" && method === "GET") {
      const { results } = await env.DB.prepare("SELECT * FROM users").all();
      const users = results.map((u: any) => ({
        ...u,
        sections: JSON.parse(u.sections || "[]"),
        assignedSections: JSON.parse(u.assignedSections || "[]")
      }));
      return new Response(JSON.stringify(users), { headers: corsHeaders });
    }

    if (path.startsWith("/api/users/") && method === "GET") {
      const uid = path.substring("/api/users/".length);
      const user = await env.DB.prepare("SELECT * FROM users WHERE uid = ?").bind(uid).first();
      if (user) {
        return new Response(
          JSON.stringify({
            ...user,
            sections: JSON.parse(user.sections || "[]"),
            assignedSections: JSON.parse(user.assignedSections || "[]")
          }),
          { headers: corsHeaders }
        );
      }
      return new Response(JSON.stringify({ error: "User not found" }), { status: 404, headers: corsHeaders });
    }

    if (path === "/api/users" && method === "POST") {
      const body: any = await request.json();
      const { uid, email, displayName, photoURL, role, sections, assignedSections } = body;
      await env.DB.prepare(`
        INSERT INTO users (uid, email, displayName, photoURL, role, sections, assignedSections)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(uid) DO UPDATE SET
          email=excluded.email,
          displayName=excluded.displayName,
          photoURL=excluded.photoURL,
          role=excluded.role,
          sections=excluded.sections,
          assignedSections=excluded.assignedSections
      `).bind(
        uid,
        email,
        displayName || null,
        photoURL || null,
        role,
        JSON.stringify(sections || []),
        JSON.stringify(assignedSections || [])
      ).run();
      return new Response(JSON.stringify({ success: true }), { headers: corsHeaders });
    }

    if (path.startsWith("/api/users/") && method === "DELETE") {
      const uid = path.substring("/api/users/".length);
      await env.DB.prepare("DELETE FROM users WHERE uid = ?").bind(uid).run();
      return new Response(JSON.stringify({ success: true }), { headers: corsHeaders });
    }

    // --- Quizzes Endpoints ---
    if (path === "/api/quizzes" && method === "GET") {
      const profId = url.searchParams.get("professorId");
      let results;
      if (profId) {
        const query = await env.DB.prepare("SELECT * FROM quizzes WHERE professorId = ?").bind(profId).all();
        results = query.results;
      } else {
        const query = await env.DB.prepare("SELECT * FROM quizzes").all();
        results = query.results;
      }
      const mapped = results.map((q: any) => ({
        ...q,
        questions: JSON.parse(q.questions || "[]"),
        isActive: Boolean(q.isActive),
        targetSection: q.targetSection || "All",
        targetSections: JSON.parse(q.targetSections || "[]"),
        imageUrl: q.imageUrl || "",
        accessCode: q.accessCode || ""
      }));
      return new Response(JSON.stringify(mapped), { headers: corsHeaders });
    }

    if (path.startsWith("/api/quizzes/") && method === "GET") {
      const id = path.substring("/api/quizzes/".length);
      const quiz = await env.DB.prepare("SELECT * FROM quizzes WHERE id = ?").bind(id).first();
      if (quiz) {
        return new Response(
          JSON.stringify({
            ...quiz,
            questions: JSON.parse(quiz.questions || "[]"),
            isActive: Boolean(quiz.isActive),
            targetSection: quiz.targetSection || "All",
            targetSections: JSON.parse(quiz.targetSections || "[]"),
            imageUrl: quiz.imageUrl || "",
            accessCode: quiz.accessCode || ""
          }),
          { headers: corsHeaders }
        );
      }
      return new Response(JSON.stringify({ error: "Quiz not found" }), { status: 404, headers: corsHeaders });
    }

    if (path === "/api/quizzes" && method === "POST") {
      const body: any = await request.json();
      const { id, title, description, professorId, type, questions, startTime, durationMinutes, isActive, targetSection, targetSections, imageUrl, accessCode } = body;
      await env.DB.prepare(`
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
      `).bind(
        id,
        title,
        description || null,
        professorId,
        type || null,
        JSON.stringify(questions || []),
        startTime || null,
        durationMinutes || null,
        isActive ? 1 : 0,
        targetSection || "All",
        JSON.stringify(targetSections || []),
        imageUrl || "",
        accessCode || ""
      ).run();
      return new Response(JSON.stringify({ success: true }), { headers: corsHeaders });
    }

    if (path.startsWith("/api/quizzes/") && method === "DELETE") {
      const id = path.substring("/api/quizzes/".length);
      await env.DB.prepare("DELETE FROM submissions WHERE quizId = ?").bind(id).run();
      await env.DB.prepare("DELETE FROM quizzes WHERE id = ?").bind(id).run();
      return new Response(JSON.stringify({ success: true }), { headers: corsHeaders });
    }

    // --- Submissions Endpoints ---
    if (path === "/api/submissions" && method === "GET") {
      const quizId = url.searchParams.get("quizId");
      const studentId = url.searchParams.get("studentId");
      const professorId = url.searchParams.get("professorId");

      let queryStr = "SELECT * FROM submissions WHERE 1=1";
      const params = [];

      if (quizId) {
        queryStr += " AND quizId = ?";
        params.push(quizId);
      }
      if (studentId) {
        queryStr += " AND studentId = ?";
        params.push(studentId);
      }
      if (professorId) {
        queryStr += " AND professorId = ?";
        params.push(professorId);
      }

      let reqPrepared = env.DB.prepare(queryStr);
      if (params.length > 0) {
        reqPrepared = reqPrepared.bind(...params);
      }
      const { results } = await reqPrepared.all();

      const mapped = results.map((s: any) => ({
        ...s,
        answers: JSON.parse(s.answers || "[]"),
        violations: s.violations ? JSON.parse(s.violations) : [],
        score: s.score !== null && s.score !== undefined ? Number(s.score) : undefined,
        totalMCQs: s.totalMCQs !== null && s.totalMCQs !== undefined ? Number(s.totalMCQs) : undefined,
        gradedScore: s.gradedScore !== null && s.gradedScore !== undefined ? Number(s.gradedScore) : undefined,
        gradedFeedback: s.gradedFeedback || undefined
      }));
      return new Response(JSON.stringify(mapped), { headers: corsHeaders });
    }

    if (path === "/api/submissions" && method === "POST") {
      const body: any = await request.json();
      const { id, quizId, professorId, studentId, studentEmail, answers, submittedAt, violations, score, totalMCQs, gradedScore, gradedFeedback } = body;
      await env.DB.prepare(`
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
      `).bind(
        id,
        quizId,
        professorId || null,
        studentId,
        studentEmail || null,
        JSON.stringify(answers || []),
        submittedAt || null,
        JSON.stringify(violations || []),
        score !== undefined ? score : null,
        totalMCQs !== undefined ? totalMCQs : null,
        gradedScore !== undefined ? gradedScore : null,
        gradedFeedback !== undefined ? gradedFeedback : null
      ).run();
      return new Response(JSON.stringify({ success: true }), { headers: corsHeaders });
    }

    if (path.startsWith("/api/submissions/") && method === "DELETE") {
      const id = path.substring("/api/submissions/".length);
      await env.DB.prepare("DELETE FROM submissions WHERE id = ?").bind(id).run();
      return new Response(JSON.stringify({ success: true }), { headers: corsHeaders });
    }

    // --- Sections Endpoints ---
    if (path === "/api/sections" && method === "GET") {
      const { results } = await env.DB.prepare("SELECT * FROM sections").all();
      return new Response(JSON.stringify(results), { headers: corsHeaders });
    }

    if (path === "/api/sections" && method === "POST") {
      const body: any = await request.json();
      const { id, name, adminUid, createdAt } = body;
      await env.DB.prepare(`
        INSERT INTO sections (id, name, adminUid, createdAt)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name=excluded.name,
          adminUid=excluded.adminUid,
          createdAt=excluded.createdAt
      `).bind(id, name, adminUid, createdAt).run();
      return new Response(JSON.stringify({ success: true }), { headers: corsHeaders });
    }

    if (path.startsWith("/api/sections/") && method === "DELETE") {
      const id = path.substring("/api/sections/".length);
      await env.DB.prepare("DELETE FROM sections WHERE id = ?").bind(id).run();
      return new Response(JSON.stringify({ success: true }), { headers: corsHeaders });
    }

    return new Response(JSON.stringify({ error: `Not Found: ${method} ${path}` }), { status: 404, headers: corsHeaders });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message || "Internal Server Error" }), { status: 500, headers: corsHeaders });
  }
};
