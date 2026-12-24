import { useState, useEffect } from "react";
import { UserProfile, Quiz, Section, Submission, NavTab } from "../types";
import { api, calculateEarnedQuizScore, getRealViolations } from "../lib/api";
import { 
  Award, 
  Search, 
  TrendingUp, 
  CheckCircle2, 
  BookOpen, 
  User, 
  Users, 
  ArrowRight, 
  RefreshCw, 
  FileText,
  AlertCircle,
  HelpCircle,
  Clock,
  Sparkles
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface Props {
  currentUser: UserProfile;
  onNavigateTab?: (tab: NavTab) => void;
}

export default function GradebookView({ currentUser, onNavigateTab }: Props) {
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [submissions, setSubmissions] = useState<Record<string, {
    submitted: boolean;
    score?: number;
    total?: number;
    gradedScore?: number;
    gradedFeedback?: string;
    submittedAt?: number;
    hasViolation?: boolean;
    violationCount?: number;
  }>>({});
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [allSubmissions, setAllSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] = useState<"all" | "above_avg" | "has_feedback">("all");

  const loadData = async (forceRefresh: boolean = false) => {
    setLoading(true);
    try {
      const isStudent = currentUser.role === "student";
      const isProfessor = currentUser.role === "professor";

      const [quizData, secData, userData] = await Promise.all([
        api.getQuizzes(isProfessor ? currentUser.uid : undefined, forceRefresh),
        api.getSections(forceRefresh),
        isStudent ? api.getProfessors(forceRefresh) : api.getUsers(forceRefresh)
      ]);

      setQuizzes(quizData);
      setSections(secData);
      setAllUsers(userData);

      const existingQuizIdSet = new Set(quizData.map(q => q.id));

      const quizMap = new Map(quizData.map(q => [q.id, q]));
      const ensureRestoredScore = (s: Submission): Submission => {
        const realViolations = getRealViolations(s.violations);
        if (realViolations.length > 0 && s.gradedScore === undefined) {
          if (s.score !== 0) {
            const updated = { ...s, score: 0 };
            api.saveSubmission(updated).catch(() => {});
            return updated;
          }
          return s;
        }
        if ((s.score === undefined || s.score === null) && s.gradedScore === undefined) {
          const quiz = quizMap.get(s.quizId);
          if (quiz && Array.isArray(quiz.questions) && quiz.questions.length > 0 && s.answers && Object.keys(s.answers).length > 0) {
            const { score: earnedScore, totalMarks } = calculateEarnedQuizScore(quiz, s.answers);
            if (earnedScore !== undefined && earnedScore !== null) {
              const updated = {
                ...s,
                score: earnedScore,
                totalMCQs: totalMarks > 0 ? totalMarks : s.totalMCQs
              };
              api.saveSubmission(updated).catch(() => {});
              return updated;
            }
          }
        }
        return s;
      };

      if (isStudent) {
        // Students ONLY fetch their own submissions - never full table scans of other candidates
        const studentSubs = await api.getSubmissions({ studentId: currentUser.uid }, forceRefresh);
        const validStudentSubs = studentSubs
          .filter((sub: Submission) => existingQuizIdSet.has(sub.quizId))
          .map(ensureRestoredScore);

        setAllSubmissions(validStudentSubs);

        const subMap: Record<string, any> = {};
        validStudentSubs.forEach((sub: Submission) => {
          const realViolations = getRealViolations(sub.violations);
          const hasViolation = realViolations.length > 0;
          subMap[sub.quizId] = {
            submitted: true,
            score: hasViolation && sub.gradedScore === undefined ? 0 : sub.score,
            total: sub.total || sub.totalMCQs,
            gradedScore: sub.gradedScore,
            gradedFeedback: sub.gradedFeedback,
            submittedAt: sub.submittedAt,
            hasViolation,
            violationCount: realViolations.length
          };
        });
        setSubmissions(subMap);
      } else {
        // Professor or Admin
        const allSubs = await api.getSubmissions(
          isProfessor ? { professorId: currentUser.uid } : undefined,
          forceRefresh
        );
        const validAllSubs = allSubs
          .filter((s: Submission) => existingQuizIdSet.has(s.quizId))
          .map(ensureRestoredScore);
        setAllSubmissions(validAllSubs);
      }
    } catch (err) {
      console.error("Error loading gradebook data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [currentUser.uid]);

  const getProfessorName = (profId: string) => {
    const prof = allUsers.find(u => u.uid === profId);
    return prof?.displayName || "Faculty Assessor";
  };

  const calculateSectionAverage = (quiz: Quiz) => {
    // 1. Prefer precalculated section averages stored directly on the quiz object
    if (quiz.sectionAverages) {
      const mySections = currentUser.sections || [];
      for (const sId of mySections) {
        if (quiz.sectionAverages[sId] !== undefined) {
          return quiz.sectionAverages[sId];
        }
      }
      if (quiz.sectionAverages["All"] !== undefined) {
        return quiz.sectionAverages["All"];
      }
    }

    // 2. Fallback to in-memory calculation from authorized submissions if present
    const quizSubs = allSubmissions.filter(s => s.quizId === quiz.id);
    if (quizSubs.length === 0) return 0;

    const studentUserMap = new Map<string, UserProfile>(allUsers.map(u => [u.uid, u]));
    let relevantSubs = quizSubs;

    if (quiz.targetSection && quiz.targetSection !== "All") {
      relevantSubs = quizSubs.filter(sub => {
        const subUser = studentUserMap.get(sub.studentId);
        return subUser?.sections?.includes(quiz.targetSection as string);
      });
    } else {
      const currentUserSections = currentUser.sections || [];
      relevantSubs = quizSubs.filter(sub => {
        const subUser = studentUserMap.get(sub.studentId);
        return subUser?.sections?.some(sec => currentUserSections.includes(sec));
      });
      if (relevantSubs.length === 0) {
        relevantSubs = quizSubs;
      }
    }

    if (relevantSubs.length === 0) return 0;

    const sum = relevantSubs.reduce((acc, sub) => {
      const hasRealViolation = getRealViolations(sub.violations).length > 0;
      const s = sub.gradedScore !== undefined && sub.gradedScore !== null 
        ? sub.gradedScore 
        : (hasRealViolation ? 0 : (sub.score !== undefined && sub.score !== null ? sub.score : 0));
      return acc + s;
    }, 0);

    return Number((sum / relevantSubs.length).toFixed(1));
  };

  // Determine the eligible quizzes: students can ONLY see assessments in which they have taken or attempted the quiz
  const eligibleQuizzes = quizzes.filter(q => {
    if (currentUser.role === "student") {
      return !!submissions[q.id]?.submitted;
    } else if (currentUser.role === "professor") {
      return q.professorId === currentUser.uid;
    }
    return true; // Admin can view all
  });

  // Filtered list based on search and sub-filter
  const filteredQuizzes = eligibleQuizzes.filter(quiz => {
    const subData = submissions[quiz.id];
    if (currentUser.role === "student" && !subData) return false;

    // Search filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const titleMatch = quiz.title.toLowerCase().includes(q);
      const profMatch = getProfessorName(quiz.professorId).toLowerCase().includes(q);
      if (!titleMatch && !profMatch) return false;
    }

    // Sub-filter
    if (filterType === "above_avg") {
      const userMark = subData?.gradedScore !== undefined
        ? subData.gradedScore
        : (subData?.hasViolation ? 0 : (subData?.score || 0));
      const avg = calculateSectionAverage(quiz);
      if (userMark < avg) return false;
    }

    if (filterType === "has_feedback") {
      if (!subData?.gradedFeedback?.trim()) return false;
    }

    return true;
  });

  // Compute analytics exclusively from attempted quizzes
  let totalScoreSum = 0;
  let totalPossibleSum = 0;
  let highestScorePct = 0;
  let aboveAvgCount = 0;

  eligibleQuizzes.forEach(quiz => {
    const sub = submissions[quiz.id];
    if (!sub) return;
    const userMark = sub.gradedScore !== undefined
      ? sub.gradedScore
      : (sub.hasViolation ? 0 : (sub.score || 0));
    const totalPossible = sub.total || quiz.questions.reduce((acc, q) => acc + (q.type === 'mcq' ? 1 : (q.marks ?? 2)), 0);
    
    totalScoreSum += userMark;
    totalPossibleSum += totalPossible;

    const pct = totalPossible > 0 ? (userMark / totalPossible) * 100 : 0;
    if (pct > highestScorePct) highestScorePct = pct;

    const avg = calculateSectionAverage(quiz);
    if (userMark >= avg) aboveAvgCount++;
  });

  const cumulativePercentage = totalPossibleSum > 0 
    ? ((totalScoreSum / totalPossibleSum) * 100).toFixed(1) 
    : "0.0";

  return (
    <div id="gradebook-analytics-view" className="space-y-8 pb-12">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-neutral-800">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center text-white shrink-0 shadow-lg shadow-white/5">
            <Award className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-3xl font-bold text-white tracking-tight">Gradebook & Analytics</h2>
            <p className="text-neutral-400 text-sm mt-1 max-w-2xl leading-relaxed">
              Official academic performance records for assessments you have attempted. Review finalized scores, faculty feedback remarks, and section benchmark statistics.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => loadData(true)}
            disabled={loading}
            className="px-4 py-2.5 bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white rounded-xl text-xs font-semibold border border-neutral-800 transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50"
            title="Refresh grade records"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-white" : ""}`} />
            Refresh
          </button>

          {onNavigateTab && (
            <button
              onClick={() => onNavigateTab("overview")}
              className="px-4 py-2.5 bg-white hover:bg-neutral-200 text-black border border-white rounded-xl text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 shadow-md cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              My Assessments
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Cumulative Grade */}
        <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl p-3.5 sm:p-5 relative overflow-hidden shadow-md hover:border-neutral-700 transition">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[9px] sm:text-[10px] font-bold text-neutral-500 uppercase tracking-wider sm:tracking-widest font-mono truncate">
              Cumulative Average
            </span>
            <span className="p-1 sm:p-1.5 bg-white/10 rounded-lg text-white border border-white/20 shrink-0">
              <TrendingUp className="w-3 sm:w-3.5 h-3 sm:h-3.5" />
            </span>
          </div>
          <div className="flex flex-wrap items-baseline gap-1 sm:gap-2">
            <span className="text-2xl sm:text-3xl font-black text-white font-mono">{cumulativePercentage}%</span>
            <span className="text-[10px] sm:text-xs text-neutral-300 font-bold">
              {Number(cumulativePercentage) >= 80 ? "Grade A" : Number(cumulativePercentage) >= 65 ? "Grade B" : "Passing"}
            </span>
          </div>
          <p className="text-[10px] sm:text-[11px] text-neutral-500 mt-1.5 sm:mt-2 truncate">
            Across {eligibleQuizzes.length} attempted test{eligibleQuizzes.length !== 1 ? "s" : ""}
          </p>
        </div>

        {/* Attempted Quizzes Count */}
        <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl p-3.5 sm:p-5 relative overflow-hidden shadow-md hover:border-neutral-700 transition">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[9px] sm:text-[10px] font-bold text-neutral-500 uppercase tracking-wider sm:tracking-widest font-mono truncate">
              Attempted Tests
            </span>
            <span className="p-1 sm:p-1.5 bg-white/10 rounded-lg text-white border border-white/20 shrink-0">
              <CheckCircle2 className="w-3 sm:w-3.5 h-3 sm:h-3.5" />
            </span>
          </div>
          <div className="flex flex-wrap items-baseline gap-1 sm:gap-2">
            <span className="text-2xl sm:text-3xl font-black text-white font-mono">{eligibleQuizzes.length}</span>
            <span className="text-[10px] sm:text-xs text-white font-bold font-mono">Submitted</span>
          </div>
          <p className="text-[10px] sm:text-[11px] text-neutral-500 mt-1.5 sm:mt-2 truncate">
            {eligibleQuizzes.filter(q => !q.isActive).length} finalized · {eligibleQuizzes.filter(q => q.isActive).length} active
          </p>
        </div>

        {/* Best Mark Achieved */}
        <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl p-3.5 sm:p-5 relative overflow-hidden shadow-md hover:border-neutral-700 transition">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[9px] sm:text-[10px] font-bold text-neutral-500 uppercase tracking-wider sm:tracking-widest font-mono truncate">
              Peak Performance
            </span>
            <span className="p-1 sm:p-1.5 bg-white/10 rounded-lg text-white border border-white/20 shrink-0">
              <Sparkles className="w-3 sm:w-3.5 h-3 sm:h-3.5" />
            </span>
          </div>
          <div className="flex flex-wrap items-baseline gap-1 sm:gap-2">
            <span className="text-2xl sm:text-3xl font-black text-white font-mono">{highestScorePct.toFixed(0)}%</span>
            <span className="text-[10px] sm:text-xs text-neutral-300 font-bold">Highest Score</span>
          </div>
          <p className="text-[10px] sm:text-[11px] text-neutral-500 mt-1.5 sm:mt-2 truncate">
            Top record attained
          </p>
        </div>

        {/* Section Benchmark */}
        <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl p-3.5 sm:p-5 relative overflow-hidden shadow-md hover:border-neutral-700 transition">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[9px] sm:text-[10px] font-bold text-neutral-500 uppercase tracking-wider sm:tracking-widest font-mono truncate">
              Section Standing
            </span>
            <span className="p-1 sm:p-1.5 bg-white/10 rounded-lg text-white border border-white/20 shrink-0">
              <Users className="w-3 sm:w-3.5 h-3 sm:h-3.5" />
            </span>
          </div>
          <div className="flex flex-wrap items-baseline gap-1 sm:gap-2">
            <span className="text-2xl sm:text-3xl font-black text-white font-mono">{aboveAvgCount}/{eligibleQuizzes.length || 0}</span>
            <span className="text-[10px] sm:text-xs text-white font-bold font-mono">≥ Peer Avg</span>
          </div>
          <p className="text-[10px] sm:text-[11px] text-neutral-500 mt-1.5 sm:mt-2 truncate">
            Meeting cohort average
          </p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl p-4 flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="relative w-full md:w-80">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
          <input
            type="text"
            placeholder="Search by assessment title or assessor..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-black border border-neutral-800 rounded-xl py-2.5 pl-10 pr-4 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-white font-mono"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          {/* Quick Filters */}
          <div className="flex items-center gap-1 bg-black p-1 rounded-xl border border-neutral-800">
            <button
              onClick={() => setFilterType("all")}
              className={`px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                filterType === "all" ? "bg-white text-black shadow-sm font-black" : "text-neutral-400 hover:text-white"
              }`}
            >
              All
            </button>
            <button
              onClick={() => setFilterType("above_avg")}
              className={`px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                filterType === "above_avg" ? "bg-white text-black shadow-sm font-black" : "text-neutral-400 hover:text-white"
              }`}
            >
              Above Avg
            </button>
            <button
              onClick={() => setFilterType("has_feedback")}
              className={`px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                filterType === "has_feedback" ? "bg-white text-black shadow-sm font-black" : "text-neutral-400 hover:text-white"
              }`}
            >
              With Feedback
            </button>
          </div>
        </div>
      </div>

      {/* Records Listing */}
      {loading ? (
        <div className="py-24 text-center">
          <RefreshCw className="w-8 h-8 text-white animate-spin mx-auto mb-3" />
          <p className="text-sm font-medium text-neutral-400">Loading gradebook analytics...</p>
        </div>
      ) : filteredQuizzes.length === 0 ? (
        <div className="bg-neutral-900/40 border-2 border-dashed border-neutral-800 rounded-3xl p-16 text-center">
          <Award className="w-12 h-12 text-neutral-700 mx-auto mb-4" />
          <h4 className="text-lg font-bold text-neutral-300">
            {eligibleQuizzes.length === 0 
              ? "No Attempted Assessments Yet" 
              : "No Results Match Your Filter"}
          </h4>
          <p className="text-xs text-neutral-500 mt-2 max-w-md mx-auto leading-relaxed">
            {eligibleQuizzes.length === 0
              ? "You have not attempted or completed any assessments yet. Once you take an assessment, your recorded grades, assessor feedback, and section analytics will appear here."
              : "Try clearing your search query or quick filters to view other grade records."}
          </p>

          <div className="mt-6 flex justify-center gap-3">
            {searchQuery || filterType !== "all" ? (
              <button
                onClick={() => {
                  setSearchQuery("");
                  setFilterType("all");
                }}
                className="px-4 py-2 bg-neutral-900 text-white border border-neutral-700 rounded-xl text-xs font-semibold hover:bg-neutral-800 transition-colors cursor-pointer"
              >
                Clear Filters
              </button>
            ) : onNavigateTab ? (
              <button
                onClick={() => onNavigateTab("overview")}
                className="px-5 py-2.5 bg-white hover:bg-neutral-200 text-black border border-white rounded-xl text-xs font-bold uppercase tracking-wider transition-all shadow-md flex items-center gap-2 cursor-pointer"
              >
                View Available Assessments
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <AnimatePresence>
            {filteredQuizzes.map((quiz) => {
              const subData = submissions[quiz.id];
              const isPenalized = Boolean(subData?.hasViolation && subData.gradedScore === undefined);
              const userMark = subData?.gradedScore !== undefined
                ? subData.gradedScore
                : (isPenalized ? 0 : (subData?.score !== undefined ? subData.score : 0));
              const totalPossible = subData?.total || quiz.questions.reduce((acc, q) => acc + (q.type === 'mcq' ? 1 : (q.marks ?? 2)), 0);
              const sectionAvg = calculateSectionAverage(quiz);
              const profName = getProfessorName(quiz.professorId);
              const scorePct = totalPossible > 0 ? (userMark / totalPossible) * 100 : 0;
              const diffFromAvg = Number((userMark - sectionAvg).toFixed(1));

              return (
                <motion.div
                  key={quiz.id}
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="bg-neutral-950/70 border border-neutral-800 rounded-2xl p-6 relative overflow-hidden flex flex-col justify-between gap-6 shadow-xl hover:border-neutral-700 transition group"
                >
                  <div className="space-y-4">
                    {/* Status & Section Pill */}
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`text-[9px] font-mono tracking-wider font-extrabold px-2.5 py-0.5 rounded uppercase border ${
                          quiz.isActive 
                            ? "text-white bg-white/10 border-white/20" 
                            : "text-neutral-400 bg-neutral-900 border-neutral-800"
                        }`}>
                          {quiz.isActive ? "Active Run" : "Concluded"}
                        </span>

                        {isPenalized ? (
                          <span className="text-[9px] font-mono font-bold text-rose-400 bg-rose-500/10 border border-rose-500/30 px-2 py-0.5 rounded inline-flex items-center gap-1">
                            <AlertCircle className="w-2.5 h-2.5" />
                            Violation ({subData?.violationCount || 1})
                          </span>
                        ) : subData?.gradedScore !== undefined ? (
                          <span className="text-[9px] font-mono font-bold text-white bg-white/10 border border-white/20 px-2 py-0.5 rounded">
                            Evaluated
                          </span>
                        ) : (
                          <span className="text-[9px] font-mono font-bold text-neutral-400 bg-black border border-neutral-800 px-2 py-0.5 rounded">
                            Attempted
                          </span>
                        )}
                      </div>

                      {quiz.targetSections && quiz.targetSections.length > 0 ? (
                        <span 
                          className="text-[9px] font-mono font-bold text-neutral-400 bg-black px-2 py-0.5 rounded border border-neutral-800 truncate max-w-[140px]" 
                          title={quiz.targetSections.map(sid => sections.find(s => s.id === sid)?.name || sid).join(", ")}
                        >
                          Sec: {quiz.targetSections.includes("All") ? "All" : quiz.targetSections.map(sid => sections.find(s => s.id === sid)?.name || sid).join(", ")}
                        </span>
                      ) : quiz.targetSection && quiz.targetSection !== "All" ? (
                        <span className="text-[9px] font-mono font-bold text-neutral-400 bg-black px-2 py-0.5 rounded border border-neutral-800">
                          {sections.find(s => s.id === quiz.targetSection)?.name || quiz.targetSection}
                        </span>
                      ) : null}
                    </div>

                    {/* Quiz Title */}
                    <div>
                      <h3 className="text-base font-bold text-white tracking-tight group-hover:text-neutral-300 transition-colors line-clamp-2">
                        {quiz.title}
                      </h3>
                      {quiz.description && (
                        <p className="text-xs text-neutral-400 mt-1 line-clamp-2 leading-relaxed">
                          {quiz.description}
                        </p>
                      )}
                    </div>

                    {/* Score Bar & Metrics */}
                    <div className={`bg-black rounded-xl p-4 border space-y-3 ${isPenalized ? "border-rose-500/30" : "border-neutral-800"}`}>
                      <div className="flex items-end justify-between">
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 font-mono block">
                            Final Grade
                          </span>
                          <span className={`text-2xl font-black font-mono ${isPenalized ? "text-rose-400" : "text-white"}`}>
                            {userMark} <span className="text-sm font-semibold text-neutral-600">/ {totalPossible}</span>
                          </span>
                        </div>
                        <div className="text-right">
                          <span className={`text-xs font-black font-mono px-2 py-0.5 rounded border ${
                            isPenalized
                              ? "bg-rose-500/10 text-rose-400 border-rose-500/30"
                              : "bg-white/10 text-white border-white/20"
                          }`}>
                            {scorePct.toFixed(0)}%
                          </span>
                        </div>
                      </div>

                      {isPenalized && (
                        <p className="text-[11px] text-rose-300/90 leading-snug">
                          Marks set to 0 due to {subData?.violationCount || 1} violation{(subData?.violationCount || 1) === 1 ? "" : "s"} during this quiz.
                        </p>
                      )}

                      {/* Visual Progress Bar */}
                      <div className="w-full bg-neutral-800 rounded-full h-1.5 overflow-hidden">
                        <div 
                          className={`h-full rounded-full transition-all duration-500 ${isPenalized ? "bg-rose-500" : "bg-white"}`}
                          style={{ width: `${Math.min(100, Math.max(0, scorePct))}%` }}
                        />
                      </div>

                      {/* Section Comparison */}
                      <div className="pt-1 flex items-center justify-between text-xs border-t border-neutral-800/80">
                        <span className="text-[11px] text-neutral-400 font-mono flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-neutral-500" />
                          Sec Avg: <strong className="text-white">{sectionAvg}</strong>
                        </span>

                        <span className="text-[10px] font-bold font-mono px-1.5 py-0.5 rounded text-neutral-300 bg-neutral-900 border border-neutral-800">
                          {diffFromAvg >= 0 ? `+${diffFromAvg} Above` : `${diffFromAvg} Below`}
                        </span>
                      </div>
                    </div>

                    {/* Assessor Feedback */}
                    {subData.gradedFeedback ? (
                      <div className="p-3.5 bg-neutral-900/60 border border-neutral-800 rounded-xl space-y-1">
                        <span className="text-[9px] font-bold text-white uppercase tracking-widest block font-mono">
                          Faculty Assessor Feedback
                        </span>
                        <p className="text-xs text-neutral-300 italic leading-relaxed">
                          &quot;{subData.gradedFeedback}&quot;
                        </p>
                      </div>
                    ) : null}
                  </div>

                  {/* Card Footer */}
                  <div className="pt-3 border-t border-neutral-800/80 flex items-center justify-between text-xs text-neutral-400">
                    <div className="flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-neutral-500" />
                      <span className="text-[11px] text-neutral-400 truncate max-w-[160px]">
                        Assessor: <strong className="text-white">{profName}</strong>
                      </span>
                    </div>

                    <span className="text-[10px] font-mono text-neutral-500">
                      {quiz.questions?.length || 0} Questions
                    </span>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
