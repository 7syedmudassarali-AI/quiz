import { useState, useEffect } from "react";
import { UserProfile, Quiz, Section, Submission, NavTab } from "../types";
import { api } from "../lib/api";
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
  }>>({});
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [allSubmissions, setAllSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] = useState<"all" | "above_avg" | "has_feedback">("all");

  const loadData = async (forceRefresh: boolean = false) => {
    setLoading(true);
    try {
      const [quizData, secData, userData] = await Promise.all([
        api.getQuizzes(),
        api.getSections(forceRefresh),
        api.getUsers(forceRefresh)
      ]);

      setQuizzes(quizData);
      setSections(secData);
      setAllUsers(userData);

      const existingQuizIdSet = new Set(quizData.map(q => q.id));

      if (currentUser.role === "student") {
        const [studentSubs, allSubs] = await Promise.all([
          api.getSubmissions({ studentId: currentUser.uid }),
          api.getSubmissions()
        ]);
        const validAllSubs = allSubs.filter((s: Submission) => existingQuizIdSet.has(s.quizId));
        setAllSubmissions(validAllSubs);

        const subMap: Record<string, any> = {};
        studentSubs.filter((sub: Submission) => existingQuizIdSet.has(sub.quizId)).forEach((sub: Submission) => {
          subMap[sub.quizId] = {
            submitted: true,
            score: sub.score,
            total: sub.total,
            gradedScore: sub.gradedScore,
            gradedFeedback: sub.gradedFeedback,
            submittedAt: sub.submittedAt
          };
        });
        setSubmissions(subMap);
      } else {
        // Professor or Admin
        const allSubs = await api.getSubmissions(
          currentUser.role === "professor" ? { professorId: currentUser.uid } : undefined
        );
        const validAllSubs = allSubs.filter((s: Submission) => existingQuizIdSet.has(s.quizId));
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
      const s = sub.gradedScore !== undefined && sub.gradedScore !== null 
        ? sub.gradedScore 
        : (sub.score !== undefined && sub.score !== null ? sub.score : 0);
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
      const userMark = subData?.gradedScore !== undefined ? subData.gradedScore : (subData?.score || 0);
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
    const userMark = sub.gradedScore !== undefined ? sub.gradedScore : (sub.score || 0);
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
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-slate-800">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-600/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 shrink-0">
            <Award className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-3xl font-bold text-slate-100 tracking-tight">Gradebook & Analytics</h2>
            <p className="text-slate-400 text-sm mt-1 max-w-2xl leading-relaxed">
              Official academic performance records for assessments you have attempted. Review finalized scores, faculty feedback remarks, and section benchmark statistics.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => loadData(true)}
            disabled={loading}
            className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-slate-300 rounded-xl text-xs font-semibold border border-slate-800 transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50"
            title="Refresh grade records"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-indigo-400" : ""}`} />
            Refresh
          </button>

          {onNavigateTab && (
            <button
              onClick={() => onNavigateTab("overview")}
              className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 shadow-lg shadow-indigo-600/20 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              My Assessments
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Cumulative Grade */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 relative overflow-hidden shadow-md hover:border-slate-700 transition">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest font-mono">
              Cumulative Average
            </span>
            <span className="p-1.5 bg-indigo-500/10 rounded-lg text-indigo-400 border border-indigo-500/20">
              <TrendingUp className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black text-white font-mono">{cumulativePercentage}%</span>
            <span className="text-xs text-indigo-400 font-bold">
              {Number(cumulativePercentage) >= 80 ? "Grade A" : Number(cumulativePercentage) >= 65 ? "Grade B" : "Passing"}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-2">
            Across {eligibleQuizzes.length} attempted assessment{eligibleQuizzes.length !== 1 ? "s" : ""}
          </p>
        </div>

        {/* Attempted Quizzes Count */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 relative overflow-hidden shadow-md hover:border-slate-700 transition">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest font-mono">
              Attempted Tests
            </span>
            <span className="p-1.5 bg-emerald-500/10 rounded-lg text-emerald-400 border border-emerald-500/20">
              <CheckCircle2 className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black text-white font-mono">{eligibleQuizzes.length}</span>
            <span className="text-xs text-emerald-400 font-bold font-mono">Submitted</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-2">
            {eligibleQuizzes.filter(q => !q.isActive).length} finalized · {eligibleQuizzes.filter(q => q.isActive).length} active runs
          </p>
        </div>

        {/* Best Mark Achieved */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 relative overflow-hidden shadow-md hover:border-slate-700 transition">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest font-mono">
              Peak Performance
            </span>
            <span className="p-1.5 bg-amber-500/10 rounded-lg text-amber-400 border border-amber-500/20">
              <Sparkles className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black text-white font-mono">{highestScorePct.toFixed(0)}%</span>
            <span className="text-xs text-amber-400 font-bold">Highest Score</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-2">
            Top record attained in cohort
          </p>
        </div>

        {/* Section Benchmark */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 relative overflow-hidden shadow-md hover:border-slate-700 transition">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest font-mono">
              Section Standing
            </span>
            <span className="p-1.5 bg-sky-500/10 rounded-lg text-sky-400 border border-sky-500/20">
              <Users className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black text-white font-mono">{aboveAvgCount}/{eligibleQuizzes.length || 0}</span>
            <span className="text-xs text-sky-400 font-bold font-mono">≥ Peer Avg</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-2">
            Assessments meeting or exceeding cohort average
          </p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="relative w-full md:w-80">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input
            type="text"
            placeholder="Search by assessment title or assessor..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2.5 pl-10 pr-4 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500/50"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          {/* Quick Filters */}
          <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
            <button
              onClick={() => setFilterType("all")}
              className={`px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors ${
                filterType === "all" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              All
            </button>
            <button
              onClick={() => setFilterType("above_avg")}
              className={`px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors ${
                filterType === "above_avg" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Above Avg
            </button>
            <button
              onClick={() => setFilterType("has_feedback")}
              className={`px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors ${
                filterType === "has_feedback" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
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
          <RefreshCw className="w-8 h-8 text-indigo-500 animate-spin mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-400">Loading gradebook analytics...</p>
        </div>
      ) : filteredQuizzes.length === 0 ? (
        <div className="bg-slate-900/40 border-2 border-dashed border-slate-800 rounded-3xl p-16 text-center">
          <Award className="w-12 h-12 text-slate-700 mx-auto mb-4" />
          <h4 className="text-lg font-bold text-slate-300">
            {eligibleQuizzes.length === 0 
              ? "No Attempted Assessments Yet" 
              : "No Results Match Your Filter"}
          </h4>
          <p className="text-xs text-slate-500 mt-2 max-w-md mx-auto leading-relaxed">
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
                className="px-4 py-2 bg-indigo-600/20 text-indigo-400 border border-indigo-500/30 rounded-xl text-xs font-semibold hover:bg-indigo-600/30 transition-colors"
              >
                Clear Filters
              </button>
            ) : onNavigateTab ? (
              <button
                onClick={() => onNavigateTab("overview")}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold uppercase tracking-wider transition-all shadow-lg shadow-indigo-600/20 flex items-center gap-2"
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
              const userMark = subData?.gradedScore !== undefined ? subData.gradedScore : (subData?.score !== undefined ? subData.score : 0);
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
                  className="bg-slate-900 border border-slate-800 rounded-2xl p-6 relative overflow-hidden flex flex-col justify-between gap-6 shadow-xl hover:border-slate-700 transition group"
                >
                  <div className="space-y-4">
                    {/* Status & Section Pill */}
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`text-[9px] font-mono tracking-wider font-extrabold px-2.5 py-0.5 rounded uppercase border ${
                          quiz.isActive 
                            ? "text-emerald-400 bg-emerald-400/10 border-emerald-400/20" 
                            : "text-indigo-400 bg-indigo-400/10 border-indigo-400/20"
                        }`}>
                          {quiz.isActive ? "Active Run" : "Concluded"}
                        </span>

                        {subData?.gradedScore !== undefined ? (
                          <span className="text-[9px] font-mono font-bold text-amber-400 bg-amber-400/10 border border-amber-400/20 px-2 py-0.5 rounded">
                            Evaluated
                          </span>
                        ) : (
                          <span className="text-[9px] font-mono font-bold text-slate-400 bg-slate-950 border border-slate-800 px-2 py-0.5 rounded">
                            Attempted
                          </span>
                        )}
                      </div>

                      {quiz.targetSections && quiz.targetSections.length > 0 ? (
                        <span 
                          className="text-[9px] font-mono font-bold text-slate-400 bg-slate-950 px-2 py-0.5 rounded border border-slate-800 truncate max-w-[140px]" 
                          title={quiz.targetSections.map(sid => sections.find(s => s.id === sid)?.name || sid).join(", ")}
                        >
                          Sec: {quiz.targetSections.includes("All") ? "All" : quiz.targetSections.map(sid => sections.find(s => s.id === sid)?.name || sid).join(", ")}
                        </span>
                      ) : quiz.targetSection && quiz.targetSection !== "All" ? (
                        <span className="text-[9px] font-mono font-bold text-slate-400 bg-slate-950 px-2 py-0.5 rounded border border-slate-800">
                          {sections.find(s => s.id === quiz.targetSection)?.name || quiz.targetSection}
                        </span>
                      ) : null}
                    </div>

                    {/* Quiz Title */}
                    <div>
                      <h3 className="text-base font-bold text-white tracking-tight group-hover:text-indigo-300 transition-colors line-clamp-2">
                        {quiz.title}
                      </h3>
                      {quiz.description && (
                        <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                          {quiz.description}
                        </p>
                      )}
                    </div>

                    {/* Score Bar & Metrics */}
                    <div className="bg-slate-950 rounded-xl p-4 border border-slate-800/80 space-y-3">
                      <div className="flex items-end justify-between">
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 font-mono block">
                            Final Grade
                          </span>
                          <span className="text-2xl font-black text-white font-mono">
                            {userMark} <span className="text-sm font-semibold text-slate-600">/ {totalPossible}</span>
                          </span>
                        </div>
                        <div className="text-right">
                          <span className={`text-xs font-black font-mono px-2 py-0.5 rounded ${
                            scorePct >= 80 ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" :
                            scorePct >= 60 ? "bg-indigo-500/10 text-indigo-400 border border-indigo-500/20" :
                            "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                          }`}>
                            {scorePct.toFixed(0)}%
                          </span>
                        </div>
                      </div>

                      {/* Visual Progress Bar */}
                      <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                        <div 
                          className={`h-full rounded-full transition-all duration-500 ${
                            scorePct >= 80 ? "bg-emerald-500" : scorePct >= 60 ? "bg-indigo-500" : "bg-amber-500"
                          }`}
                          style={{ width: `${Math.min(100, Math.max(0, scorePct))}%` }}
                        />
                      </div>

                      {/* Section Comparison */}
                      <div className="pt-1 flex items-center justify-between text-xs border-t border-slate-800/50">
                        <span className="text-[11px] text-slate-400 font-mono flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-slate-500" />
                          Sec Avg: <strong className="text-slate-200">{sectionAvg}</strong>
                        </span>

                        <span className={`text-[10px] font-bold font-mono px-1.5 py-0.5 rounded ${
                          diffFromAvg >= 0 
                            ? "text-emerald-400 bg-emerald-500/10" 
                            : "text-rose-400 bg-rose-500/10"
                        }`}>
                          {diffFromAvg >= 0 ? `+${diffFromAvg} Above` : `${diffFromAvg} Below`}
                        </span>
                      </div>
                    </div>

                    {/* Assessor Feedback */}
                    {subData.gradedFeedback ? (
                      <div className="p-3.5 bg-indigo-500/5 border border-indigo-500/20 rounded-xl space-y-1">
                        <span className="text-[9px] font-bold text-indigo-400 uppercase tracking-widest block font-mono">
                          Faculty Assessor Feedback
                        </span>
                        <p className="text-xs text-slate-300 italic leading-relaxed">
                          &quot;{subData.gradedFeedback}&quot;
                        </p>
                      </div>
                    ) : null}
                  </div>

                  {/* Card Footer */}
                  <div className="pt-3 border-t border-slate-800/70 flex items-center justify-between text-xs text-slate-400">
                    <div className="flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-slate-500" />
                      <span className="text-[11px] text-slate-400 truncate max-w-[160px]">
                        Assessor: <strong className="text-slate-200">{profName}</strong>
                      </span>
                    </div>

                    <span className="text-[10px] font-mono text-slate-500">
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
