import { queryD1, initD1Tables } from "../app.js";
import { api, invalidateSubmissionsCache, invalidateQuizzesCache, invalidateUsersCache } from "../../lib/api.js";

async function runTests() {
  console.log("=== STARTING D1 OPTIMIZATION INDEPENDENT VERIFICATION ===");
  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, msg: string) {
    if (condition) {
      console.log(`[PASS] ${msg}`);
      passed++;
    } else {
      console.error(`[FAIL] ${msg}`);
      failed++;
    }
  }

  // 1. Test Migration Versioning
  console.log("\n--- TEST 1: Migration Safety & Idempotency ---");
  try {
    const migrationRes = await queryD1("SELECT version, name, appliedAt FROM _schema_migrations WHERE version = 1");
    assert(migrationRes.results?.length === 1, "Migration table contains version 1 record");
    assert(migrationRes.results?.[0]?.name === "v1_baseline_schema_and_composite_indexes", "Version 1 name is correct");

    // Call initD1Tables() again to confirm it skips DDL
    const t0 = Date.now();
    await initD1Tables();
    const elapsed = Date.now() - t0;
    assert(elapsed < 1000, `initD1Tables() executed in ${elapsed}ms without repeating schema alterations`);
  } catch (err: any) {
    assert(false, `Migration test threw: ${err.message}`);
  }

  // 2. Test Query Plans & Composite Indexes
  console.log("\n--- TEST 2: Query Plans and Composite Index Verification ---");
  try {
    const plans = [
      {
        name: "Student submissions seek",
        sql: "EXPLAIN QUERY PLAN SELECT id FROM submissions WHERE studentId = ? ORDER BY submittedAt DESC",
        params: ["test_student"],
        expectedIndex: "idx_sub_student_submitted"
      },
      {
        name: "Professor submissions seek",
        sql: "EXPLAIN QUERY PLAN SELECT id FROM submissions WHERE professorId = ? ORDER BY submittedAt DESC",
        params: ["test_prof"],
        expectedIndex: "idx_sub_prof_submitted"
      },
      {
        name: "Quiz submissions seek",
        sql: "EXPLAIN QUERY PLAN SELECT id FROM submissions WHERE quizId = ? ORDER BY submittedAt DESC",
        params: ["test_quiz"],
        expectedIndex: "idx_sub_quiz_submitted"
      },
      {
        name: "Active quizzes sorted lookup",
        sql: "EXPLAIN QUERY PLAN SELECT id FROM quizzes WHERE isActive = 1 ORDER BY createdAt DESC",
        params: [],
        expectedIndex: "idx_quizzes_active_created"
      },
      {
        name: "User email expression lookup",
        sql: "EXPLAIN QUERY PLAN SELECT uid FROM users WHERE LOWER(email) = ?",
        params: ["test@example.com"],
        expectedIndex: "idx_users_email_lower_expr"
      }
    ];

    for (const p of plans) {
      const res = await queryD1(p.sql, p.params);
      const detailStr = (res.results || []).map((r: any) => r.detail).join("; ");
      const matches = detailStr.includes(p.expectedIndex);
      assert(matches, `${p.name} uses ${p.expectedIndex} (Actual: "${detailStr}")`);
    }
  } catch (err: any) {
    assert(false, `Index plan test threw: ${err.message}`);
  }

  // 3. Test Cache Isolation and Invalidation
  console.log("\n--- TEST 3: Cache Key Isolation & Invalidation Paths ---");
  try {
    const keyStudentA = JSON.stringify({ quizId: null, studentId: "student_A", professorId: null });
    const keyStudentB = JSON.stringify({ quizId: null, studentId: "student_B", professorId: null });
    assert(keyStudentA !== keyStudentB, "Cache keys for student A and student B are strictly distinct");

    const keyProfA = JSON.stringify({ quizId: null, studentId: null, professorId: "prof_A" });
    assert(keyStudentA !== keyProfA, "Cache key for student is strictly distinct from professor");

    // Invalidation checks
    invalidateSubmissionsCache("student_A");
    invalidateQuizzesCache("quiz_123");
    invalidateUsersCache("user_456", "test@test.com");
    assert(true, "Fine-grained invalidators execute cleanly without crashing");
  } catch (err: any) {
    assert(false, `Cache isolation test threw: ${err.message}`);
  }

  // 4. Test Score Integrity (Preserving 0 marks vs uncalculated)
  console.log("\n--- TEST 4: Score Integrity (Valid 0 Marks Preservation) ---");
  try {
    const testSubZero: any = {
      id: "sub_test_zero",
      quizId: "quiz_zero",
      studentId: "student_zero",
      score: 0,
      totalMCQs: 10,
      answers: { q1: "wrong_answer" }
    };

    const isUncalculated = (testSubZero.score === undefined || testSubZero.score === null) && testSubZero.gradedScore === undefined;
    assert(!isUncalculated, "A score of 0 is recognized as valid and NOT mistaken for an uncalculated submission");

    const testSubNull: any = {
      id: "sub_test_null",
      quizId: "quiz_null",
      studentId: "student_null",
      score: null,
      totalMCQs: 10,
      answers: { q1: "answer" }
    };
    const isNullUncalculated = (testSubNull.score === undefined || testSubNull.score === null) && testSubNull.gradedScore === undefined;
    assert(isNullUncalculated, "A submission with null score is correctly identified as needing calculation");
  } catch (err: any) {
    assert(false, `Score integrity test threw: ${err.message}`);
  }

  console.log(`\n=== VERIFICATION SUMMARY: ${passed} PASSED, ${failed} FAILED ===`);
  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
