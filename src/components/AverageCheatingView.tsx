import { useState, useEffect, useCallback, useMemo } from "react";
import { api, calculateEarnedQuizScore } from "../lib/api";
import { Quiz, Submission, UserProfile, Section } from "../types";
import { 
  ShieldAlert, 
  ShieldCheck, 
  CheckCircle, 
  BarChart3, 
  Search, 
  RefreshCw, 
  Activity, 
  Trash2, 
  Users, 
  FileText, 
  AlertTriangle, 
  GraduationCap, 
  Layers, 
  TrendingUp, 
  Clock, 
  ChevronRight,
  Filter,
  CheckCircle2,
  X,
  Crown
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { format } from "date-fns";

interface Props {
  currentUser: UserProfile;
}

export default function AverageCheatingView({ currentUser }: Props) {
  const isAdmin = currentUser.role === "admin";
  const isFaculty = currentUser.role === "professor" || isAdmin;
  const isSuperAdmin = currentUser.email.trim().toLowerCase() === "7syedmudassarali@gmail.com" || 
                       currentUser.email.trim().toLowerCase() === "syed.mudassaralishah13@gmail.com";

  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [allSubmissions, setAllSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [activeViewTab, setActiveViewTab] = useState<"averages" | "breaches">("averages");

  // Actions
  const [isClearingBreachSubmissionId, setIsClearingBreachSubmissionId] = useState<string | null>(null);
  const [isDeletingSubmissionId, setIsDeletingSubmissionId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const showToast = (text: string, type: "success" | "error" = "success") => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 3500);
  };

  const loadData = useCallback(async (forceRefresh: boolean = false) => {
    try {
      setLoading(true);
      const [qList, sList, uList, subList] = await Promise.all([
        api.getQuizzes(isAdmin ? undefined : currentUser.uid),
        api.getSections(forceRefresh),
        api.getUsers(forceRefresh),
        api.getSubmissions({ professorId: isAdmin ? undefined : currentUser.uid })
      ]);
      // Only retain submissions for quizzes that currently exist in the professor panel (stand-down quizzes are kept; deleted quizzes are excluded)
      const existingQuizMap = new Map(qList.map(q => [q.id, q]));
      const validSubList = subList
        .filter(s => existingQuizMap.has(s.quizId))
        .map(s => {
          const realViolations = (s.violations || []).filter(
            v => v.type !== "audio-voice-activity" && v.type !== "audio-activity" && v.type !== "AUDIO_ACTIVITY"
          );
          if (realViolations.length === 0 && (s.score === 0 || s.score === undefined) && s.gradedScore === undefined) {
            const quiz = existingQuizMap.get(s.quizId);
            const { score: earnedScore, totalMarks } = calculateEarnedQuizScore(quiz, s.answers);
            if (earnedScore > 0) {
              const healed: Submission = {
                ...s,
                score: earnedScore,
                totalMCQs: totalMarks > 0 ? totalMarks : s.totalMCQs
              };
              api.saveSubmission(healed).catch(err => console.warn("Failed to persist healed score:", err));
              return healed;
            }
          }
          return s;
        });

      setQuizzes(qList);
      setSections(sList);
      setAllUsers(uList);
      setAllSubmissions(validSubList);
    } catch (err) {
      console.error("AverageCheatingView: Failed to load data:", err);
      showToast("Failed to load records", "error");
    } finally {
      setLoading(false);
    }
  }, [isAdmin, currentUser.uid]);

  const refreshBreachSubmissions = useCallback(async () => {
    try {
      const subList = await api.getSubmissions({ professorId: isAdmin ? undefined : currentUser.uid });
      setAllSubmissions(prev => {
        const quizMap = new Map(quizzes.map(q => [q.id, q]));
        const filtered = quizMap.size > 0 ? subList.filter(s => quizMap.has(s.quizId)) : subList;
        return filtered.map(s => {
          const realViolations = (s.violations || []).filter(
            v => v.type !== "audio-voice-activity" && v.type !== "audio-activity" && v.type !== "AUDIO_ACTIVITY"
          );
          if (realViolations.length === 0 && (s.score === 0 || s.score === undefined) && s.gradedScore === undefined) {
            const quiz = quizMap.get(s.quizId);
            const { score: earnedScore, totalMarks } = calculateEarnedQuizScore(quiz, s.answers);
            if (earnedScore > 0) {
              return {
                ...s,
                score: earnedScore,
                totalMCQs: totalMarks > 0 ? totalMarks : s.totalMCQs
              };
            }
          }
          return s;
        });
      });
    } catch (err) {
      console.warn("AverageCheatingView periodic poll failed:", err);
    }
  }, [isAdmin, currentUser.uid, quizzes]);

  useEffect(() => {
    if (!isFaculty) {
      setLoading(false);
      return;
    }
    loadData();
    const interval = setInterval(() => {
      refreshBreachSubmissions();
    }, 6000);
    return () => clearInterval(interval);
  }, [loadData, refreshBreachSubmissions, isFaculty]);

  const handleClearBreach = async (subId: string) => {
    if (!subId) return;
    try {
      const sub = allSubmissions.find(s => s.id === subId);
      if (!sub) return;

      let quiz = quizzes.find(q => q.id === sub.quizId) || null;
      if (!quiz) {
        quiz = await api.getQuiz(sub.quizId);
      }

      const { score: earnedScore, totalMarks } = calculateEarnedQuizScore(quiz, sub.answers);
      const restoredScore = quiz ? earnedScore : (sub.score || 0);
      const restoredTotal = totalMarks > 0 ? totalMarks : sub.totalMCQs;

      const updatedSubmission: Submission = {
        ...sub,
        score: restoredScore,
        totalMCQs: restoredTotal,
        gradedScore: sub.gradedScore !== undefined && sub.gradedScore > 0 ? sub.gradedScore : undefined,
        violations: []
      };
      await api.saveSubmission(updatedSubmission);
      setAllSubmissions(prev => prev.map(s => s.id === subId ? updatedSubmission : s));
      setIsClearingBreachSubmissionId(null);
      showToast(`Candidate's breach violations pardoned — ${restoredScore}${restoredTotal ? ` / ${restoredTotal}` : ""} marks restored`);
    } catch (err) {
      console.error("Failed to clear breaches:", err);
      showToast("Failed to pardon breaches", "error");
    }
  };

  const handleDeleteSubmission = async (subId: string) => {
    if (!subId) return;
    try {
      await api.deleteSubmission(subId);
      setAllSubmissions(prev => prev.filter(s => s.id !== subId));
      setIsDeletingSubmissionId(null);
      showToast("Submission deleted. Candidate may retake assessment.");
    } catch (err) {
      console.error("Failed to delete submission:", err);
      showToast("Failed to reset submission", "error");
    }
  };

  const safeFormatDate = (ts: number, fmt: string) => {
    try {
      if (!ts) return "N/A";
      return format(new Date(ts), fmt);
    } catch {
      return "Invalid date";
    }
  };

  const isProfessor = currentUser.role === "professor";
  const profSectionSet = useMemo(() => {
    return new Set([
      ...(currentUser.assignedSections || []).map(s => s.trim().toLowerCase()),
      ...(currentUser.sections || []).map(s => s.trim().toLowerCase())
    ]);
  }, [currentUser.assignedSections, currentUser.sections]);

  // Determine sections visible to the current user:
  // Super Admin sees all sections; Professors see sections assigned to them; regular admins see only sections they created
  const visibleSections = useMemo(() => {
    if (isSuperAdmin) {
      return sections;
    }
    if (isProfessor) {
      return sections.filter(sec => 
        profSectionSet.has(sec.id.trim().toLowerCase()) || 
        profSectionSet.has(sec.name.trim().toLowerCase())
      );
    }
    return sections.filter(sec => 
      sec.adminUid === currentUser.uid || 
      sec.id.startsWith(`${currentUser.uid}_`)
    );
  }, [isSuperAdmin, isProfessor, sections, profSectionSet, currentUser.uid]);

  const visibleSecIds = useMemo(() => new Set(visibleSections.map(s => s.id)), [visibleSections]);
  const visibleSecNames = useMemo(() => new Set(visibleSections.map(s => s.name.trim().toLowerCase())), [visibleSections]);

  // Filtered submissions based on visible sections scope
  const existingQuizIds = useMemo(() => new Set(quizzes.map(q => q.id)), [quizzes]);
  
  const filteredSubmissions = useMemo(() => {
    return allSubmissions.filter(sub => {
      if (!existingQuizIds.has(sub.quizId)) return false;

      // Super Admin sees all submissions
      if (isSuperAdmin) return true;

      // For professors & regular admins, restrict to students/quizzes within their sections
      const student = allUsers.find(u => 
        u.uid === sub.studentId || 
        (sub.studentEmail && u.email.trim().toLowerCase() === sub.studentEmail.trim().toLowerCase())
      );
      const isStudentInVisibleSec = student?.sections?.some(secIdOrName => 
        visibleSecIds.has(secIdOrName) || 
        visibleSecNames.has(secIdOrName.trim().toLowerCase()) ||
        (isProfessor && profSectionSet.has(secIdOrName.trim().toLowerCase()))
      );

      const quiz = quizzes.find(q => q.id === sub.quizId);
      const isQuizInVisibleSec = (quiz?.targetSections?.some(s => visibleSecIds.has(s) || visibleSecNames.has(s.trim().toLowerCase()))) ||
                                 (quiz?.targetSection && (visibleSecIds.has(quiz.targetSection) || visibleSecNames.has(quiz.targetSection.trim().toLowerCase())));
      const isQuizCreatedByMe = quiz?.professorId === currentUser.uid;

      return isStudentInVisibleSec || isQuizInVisibleSec || isQuizCreatedByMe;
    });
  }, [allSubmissions, existingQuizIds, isSuperAdmin, isProfessor, allUsers, visibleSecIds, visibleSecNames, profSectionSet, quizzes, currentUser.uid]);

  // Calculate Breaches Grouped by Section (restricted to visibleSections)
  const getBreachesBySection = () => {
    const breaches = filteredSubmissions.filter(s => {
      const realBreaches = (s.violations || []).filter(v => v.type !== "audio-voice-activity" && v.type !== "audio-activity" && v.type !== "AUDIO_ACTIVITY");
      return realBreaches.length > 0;
    });
    const grouped: Record<string, { 
      studentId: string; 
      submissionId: string; 
      studentName: string; 
      studentEmail: string; 
      quizTitle: string; 
      isQuizActive?: boolean; 
      violationCount: number; 
      violations: { type: string; timestamp: number }[]; 
      submittedAt: number 
    }[]> = {};

    visibleSections.forEach(sec => {
      grouped[sec.id] = [];
    });
    if (isSuperAdmin) {
      grouped["Unassigned"] = [];
    }

    breaches.forEach(sub => {
      const quiz = quizzes.find(q => q.id === sub.quizId);
      if (!quiz) return;

      const student = allUsers.find(u => 
        u.uid === sub.studentId || 
        u.email.trim().toLowerCase() === (sub.studentEmail || "").trim().toLowerCase()
      );

      const studentName = student?.displayName || "Student";
      const studentEmail = sub.studentEmail || student?.email || "unknown@domain.com";
      const quizTitle = quiz.title;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = studentName.toLowerCase().includes(q);
        const matchesEmail = studentEmail.toLowerCase().includes(q);
        const matchesQuiz = quizTitle.toLowerCase().includes(q);
        if (!matchesName && !matchesEmail && !matchesQuiz) return;
      }

      const realViolations = (sub.violations || []).filter(v => v.type !== "audio-voice-activity" && v.type !== "audio-activity" && v.type !== "AUDIO_ACTIVITY");

      const breachObj = {
        studentId: sub.studentId || student?.uid || "",
        submissionId: sub.id,
        studentName,
        studentEmail,
        quizTitle,
        isQuizActive: quiz.isActive,
        violationCount: realViolations.length,
        violations: realViolations,
        submittedAt: sub.submittedAt
      };

      if (student && student.sections && student.sections.length > 0) {
        let matched = false;
        student.sections.forEach(secIdOrName => {
          const foundSec = visibleSections.find(s => 
            s.id === secIdOrName || 
            s.name.trim().toLowerCase() === secIdOrName.trim().toLowerCase()
          );
          if (foundSec) {
            if (!grouped[foundSec.id]) grouped[foundSec.id] = [];
            grouped[foundSec.id].push(breachObj);
            matched = true;
          }
        });
        if (!matched && isSuperAdmin) {
          if (!grouped["Unassigned"]) grouped["Unassigned"] = [];
          grouped["Unassigned"].push(breachObj);
        }
      } else {
        const quizSecs = quiz.targetSections && quiz.targetSections.length > 0 
          ? quiz.targetSections 
          : (quiz.targetSection ? [quiz.targetSection] : []);
        const filteredSecs = quizSecs.filter(s => s !== "All" && s !== "unassigned");
        let matched = false;
        if (filteredSecs.length > 0) {
          filteredSecs.forEach(quizSec => {
            const foundSec = visibleSections.find(s => 
              s.id === quizSec || 
              s.name.trim().toLowerCase() === quizSec.trim().toLowerCase()
            );
            if (foundSec) {
              if (!grouped[foundSec.id]) grouped[foundSec.id] = [];
              grouped[foundSec.id].push(breachObj);
              matched = true;
            }
          });
        }
        if (!matched && isSuperAdmin) {
          if (!grouped["Unassigned"]) grouped["Unassigned"] = [];
          grouped["Unassigned"].push(breachObj);
        }
      }
    });

    if (grouped["Unassigned"] && grouped["Unassigned"].length === 0) {
      delete grouped["Unassigned"];
    }

    return grouped;
  };

  // Calculate Section Performance Averages (restricted to visibleSections)
  const getSectionAverages = () => {
    return visibleSections
      .map(sec => {
        const sectionStudents = allUsers.filter(u => 
          u.sections?.some(s => s === sec.id || s.trim().toLowerCase() === sec.name.trim().toLowerCase())
        );
        const studentUids = new Set(sectionStudents.map(u => u.uid));
        const studentEmails = new Set(sectionStudents.map(u => u.email.trim().toLowerCase()));

        const secSubmissions = filteredSubmissions.filter(sub => 
          (studentUids.has(sub.studentId) || 
           (sub.studentEmail && studentEmails.has(sub.studentEmail.trim().toLowerCase())))
        );

        if (secSubmissions.length === 0) {
          return {
            sectionId: sec.id,
            sectionName: sec.name,
            averageScoreNormalised: 0,
            totalSubmissionsCount: 0,
            quizBreakdown: []
          };
        }

        let totalNormalisedSum = 0;
        let validSubCount = 0;
        const quizSumMap: Record<string, { title: string; isActive?: boolean; sum: number; count: number; totalMCQs: number }> = {};

        secSubmissions.forEach(sub => {
          const quiz = quizzes.find(q => q.id === sub.quizId);
          if (!quiz) return;

          const rawScore = sub.gradedScore !== undefined ? sub.gradedScore : (sub.score !== undefined ? sub.score : 0);
          const score = typeof rawScore === "number" ? rawScore : (Number(rawScore) || 0);
          const total = Number(sub.totalMCQs || quiz.questions.length || 10);

          const percentage = total > 0 ? (score / total) * 100 : 0;
          totalNormalisedSum += percentage;
          validSubCount++;

          if (!quizSumMap[sub.quizId]) {
            quizSumMap[sub.quizId] = {
              title: quiz.title,
              isActive: quiz.isActive,
              sum: 0,
              count: 0,
              totalMCQs: total
            };
          }
          quizSumMap[sub.quizId].sum += score;
          quizSumMap[sub.quizId].count += 1;
          quizSumMap[sub.quizId].totalMCQs = total;
        });

        const overallAvg = validSubCount > 0 ? Number((totalNormalisedSum / validSubCount).toFixed(1)) : 0;

        const breakdown = Object.entries(quizSumMap).map(([quizId, data]) => ({
          quizId,
          quizTitle: data.title,
          isActive: data.isActive,
          averagePoints: Number((data.sum / data.count).toFixed(1)),
          totalPoints: data.totalMCQs,
          percentage: Number(((data.sum / data.count) / (data.totalMCQs || 1) * 100).toFixed(1)),
          submissionsCount: data.count
        }));

        return {
          sectionId: sec.id,
          sectionName: sec.name,
          averageScoreNormalised: overallAvg,
          totalSubmissionsCount: validSubCount,
          quizBreakdown: breakdown
        };
      });
  };

  if (!isFaculty) {
    return (
      <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl p-10 text-center max-w-lg mx-auto my-12">
        <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center mx-auto mb-4">
          <ShieldAlert className="w-6 h-6 text-white" />
        </div>
        <h2 className="text-lg font-bold text-white uppercase">Restricted Access</h2>
        <p className="text-xs text-neutral-400 mt-2">
          Average & Cheating Analytics is restricted to faculty professors and administrative personnel only.
        </p>
      </div>
    );
  }

  const breachesGrouped = getBreachesBySection();
  const sectionAverages = getSectionAverages();

  // Metrics KPI calculations
  const totalBreachesCount = Object.values(breachesGrouped).reduce((acc, list) => acc + list.length, 0);
  const totalSubmissionsMonitored = filteredSubmissions.length;
  const validAvgList = sectionAverages.filter(s => s.totalSubmissionsCount > 0);
  const overallAvgScore = validAvgList.length > 0
    ? Math.round(validAvgList.reduce((acc, s) => acc + s.averageScoreNormalised, 0) / validAvgList.length)
    : 0;

  return (
    <div id="average-cheating-analytics-container" className="space-y-8 animate-in fade-in duration-300 max-w-7xl mx-auto">
      {/* Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-6 right-6 z-50 px-5 py-3.5 rounded-xl border border-neutral-700 bg-neutral-900 text-white shadow-2xl flex items-center gap-3"
          >
            {toastMessage.type === "success" ? (
              <CheckCircle2 className="w-5 h-5 text-white flex-shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-neutral-400 flex-shrink-0" />
            )}
            <span className="text-xs font-semibold">{toastMessage.text}</span>
            <button onClick={() => setToastMessage(null)} className="ml-2 text-neutral-400 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-neutral-800 pb-6">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-white/10 text-white rounded-2xl border border-white/20 shadow-lg">
            <ShieldAlert className="w-6 h-6 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-2xl font-black tracking-tight text-white uppercase">
                Average & <span className="text-neutral-400">Cheating Analytics</span>
              </h2>
              {isSuperAdmin ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/10 text-white border border-white/20">
                  <Crown className="w-3 h-3 text-white" />
                  Super Admin View (All Sections)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/10 text-white border border-white/20">
                  <Layers className="w-3 h-3 text-white" />
                  Created Sections Scope ({visibleSections.length})
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-400 mt-0.5">
              {isSuperAdmin 
                ? "Full institutional audit: Live proctoring anomalies, all section averages & academic integrity logs"
                : "Live proctoring anomalies & score averages for academic sections created by your account"}
            </p>
          </div>
        </div>
      </div>

      {/* Notice if admin has not created any sections yet */}
      {!isSuperAdmin && visibleSections.length === 0 && !loading && (
        <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl p-6 text-center space-y-3">
          <div className="w-10 h-10 rounded-xl bg-neutral-800 border border-neutral-700 flex items-center justify-center mx-auto text-white">
            <Layers className="w-5 h-5 text-white" />
          </div>
          <h4 className="text-sm font-bold text-white">No Created Sections Found</h4>
          <p className="text-xs text-neutral-400 max-w-md mx-auto">
            You can only view averages and proctoring infractions for sections you have created. Create an academic section in your Admin Dashboard to start monitoring records.
          </p>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-neutral-900/70 border border-neutral-800 rounded-2xl p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider">Total Submissions</p>
            <FileText className="w-4 h-4 text-neutral-400" />
          </div>
          <p className="text-2xl font-black text-white mt-2">{totalSubmissionsMonitored}</p>
          <p className="text-[10px] text-neutral-500 mt-1">Across monitored protocols</p>
        </div>

        <div className="bg-neutral-900/70 border border-neutral-800 rounded-2xl p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider">Flagged Cheating</p>
            <ShieldAlert className="w-4 h-4 text-white" />
          </div>
          <p className="text-2xl font-black text-white mt-2">{totalBreachesCount}</p>
          <p className="text-[10px] text-neutral-500 mt-1">Proctoring infractions recorded</p>
        </div>

        <div className="bg-neutral-900/70 border border-neutral-800 rounded-2xl p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider">Average Class Score</p>
            <TrendingUp className="w-4 h-4 text-white" />
          </div>
          <p className="text-2xl font-black text-white mt-2">{overallAvgScore}%</p>
          <p className="text-[10px] text-neutral-500 mt-1">Normalised across sections</p>
        </div>

        <div className="bg-neutral-900/70 border border-neutral-800 rounded-2xl p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider">Sections Tracked</p>
            <Layers className="w-4 h-4 text-white" />
          </div>
          <p className="text-2xl font-black text-white mt-2">{visibleSections.length}</p>
          <p className="text-[10px] text-neutral-500 mt-1">
            {isSuperAdmin ? "All institutional sections" : "Your created sections"}
          </p>
        </div>
      </div>

      {/* Search & Tab Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-neutral-900/60 border border-neutral-800 p-3 rounded-2xl">
        <div className="flex items-center gap-1.5 p-1 bg-black/60 rounded-xl border border-neutral-800">
          <button
            onClick={() => setActiveViewTab("averages")}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeViewTab === "averages"
                ? "bg-white text-black shadow-md font-bold"
                : "text-neutral-400 hover:text-white"
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            Section Averages ({sectionAverages.length})
          </button>
          <button
            onClick={() => setActiveViewTab("breaches")}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeViewTab === "breaches"
                ? "bg-white text-black shadow-md font-bold"
                : "text-neutral-400 hover:text-white"
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Security Breaches ({totalBreachesCount})
          </button>
        </div>

        <div className="relative flex-grow sm:max-w-xs">
          <Search className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search candidate name, email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-black border border-neutral-800 rounded-xl pl-9 pr-4 py-2 text-xs text-neutral-200 placeholder-neutral-500 focus:outline-none focus:border-white transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-300"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Main Content Layout */}
      <div className="space-y-6">
        
        {/* SECTION 1: SECTION PERFORMANCE AVERAGES */}
        {activeViewTab === "averages" && (
          <div className="space-y-6">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-white" />
                <h3 className="text-base font-bold text-white uppercase tracking-tight">
                  Section Performance Averages
                </h3>
              </div>
              <span className="text-[11px] text-neutral-400 font-mono">
                {sectionAverages.length} Sections
              </span>
            </div>

            {sectionAverages.length === 0 ? (
              <div className="bg-neutral-900/40 border border-neutral-800 p-8 rounded-2xl text-center text-neutral-500">
                {!isSuperAdmin && visibleSections.length === 0
                  ? "You have not created any sections yet. Create a section to view performance averages."
                  : "No section assignment records found."}
              </div>
            ) : (
              <div className="space-y-4">
                {sectionAverages.map((secAvg) => (
                  <div 
                    key={secAvg.sectionId} 
                    className="bg-neutral-900/70 border border-neutral-800 hover:border-neutral-700 rounded-2xl p-5 space-y-4 transition-all shadow-sm"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-bold text-white text-sm">{secAvg.sectionName}</h4>
                        <p className="text-[11px] text-neutral-400 font-mono mt-0.5">
                          {secAvg.totalSubmissionsCount} submission{secAvg.totalSubmissionsCount === 1 ? "" : "s"} evaluated
                        </p>
                      </div>
                      <div className="flex flex-col items-end">
                        <span className="text-[10px] text-neutral-400 font-mono uppercase font-bold">Section Avg</span>
                        <span className="text-2xl font-black text-white font-mono">
                          {secAvg.averageScoreNormalised}%
                        </span>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full bg-neutral-950 rounded-full h-2.5 overflow-hidden border border-neutral-800">
                      <div
                        className="h-full rounded-full transition-all duration-700 bg-white"
                        style={{ width: `${Math.min(secAvg.averageScoreNormalised, 100)}%` }}
                      />
                    </div>

                    {/* Protocol Breakdown */}
                    {secAvg.quizBreakdown.length > 0 && (
                      <div className="pt-3 space-y-2 border-t border-neutral-800">
                        <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest block mb-1">
                          Breakdown Per Protocol
                        </p>
                        <div className="space-y-1.5 font-mono text-[11px]">
                          {secAvg.quizBreakdown.map((qb) => (
                            <div 
                              key={qb.quizId} 
                              className="flex justify-between items-center bg-black/60 px-3 py-2 rounded-xl border border-neutral-800"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="truncate max-w-[200px] text-neutral-200 font-sans font-medium">
                                  {qb.quizTitle}
                                </span>
                                {qb.isActive ? (
                                  <span className="text-[9px] font-mono font-bold bg-white/10 text-white border border-white/20 px-1.5 py-0.5 rounded shrink-0">
                                    LIVE
                                  </span>
                                ) : (
                                  <span className="text-[9px] font-mono font-bold bg-neutral-800 text-neutral-400 border border-neutral-700 px-1.5 py-0.5 rounded shrink-0">
                                    Stand Down
                                  </span>
                                )}
                              </div>
                              <span className="font-mono text-white font-bold ml-2 shrink-0">
                                {qb.averagePoints} / {qb.totalPoints} pts ({qb.percentage}%)
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* SECTION 2: SECTION-WISE SECURITY BREACHES */}
        {activeViewTab === "breaches" && (
          <div className="space-y-6">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-white" />
                <h3 className="text-base font-bold text-white uppercase tracking-tight">
                  Security Breaches & Infractions
                </h3>
              </div>
              <span className="text-[11px] text-white font-mono font-bold bg-white/10 px-2.5 py-0.5 rounded-full border border-white/20">
                {totalBreachesCount} Violations
              </span>
            </div>

            {Object.entries(breachesGrouped).filter(([_, records]) => records.length > 0).length === 0 ? (
              <div className="bg-neutral-900/40 border border-neutral-800 p-8 rounded-2xl text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center mx-auto text-white">
                  <CheckCircle className="w-6 h-6" />
                </div>
                <h4 className="text-sm font-bold text-white">High Integrity Standard Maintained</h4>
                <p className="text-xs text-neutral-400 max-w-sm mx-auto">
                  {!isSuperAdmin && visibleSections.length === 0
                    ? "No created sections to monitor. Create a section to view student infractions."
                    : "No lockdown violations or tab-switch infractions detected across the selected scope."}
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {Object.entries(breachesGrouped).map(([sectionId, records]) => {
                  if (records.length === 0) return null;
                  const secName = sections.find(s => s.id === sectionId)?.name || sectionId;

                  return (
                    <div key={sectionId} className="bg-neutral-900/70 border border-neutral-800 rounded-2xl p-5 space-y-4 shadow-sm">
                      <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
                        <span className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-white" />
                          Section: {secName}
                        </span>
                        <span className="px-2.5 py-0.5 bg-white/10 text-white text-[10px] uppercase font-bold rounded-lg border border-white/20 font-mono">
                          {records.length} Flagged Case{records.length > 1 ? "s" : ""}
                        </span>
                      </div>

                      <div className="space-y-3.5">
                        {records.map((b, idx) => (
                          <div 
                            key={idx} 
                            className="bg-black/70 p-4 rounded-xl border border-neutral-800 space-y-3"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <p className="text-xs font-bold text-white">{b.studentName}</p>
                                <p className="text-[10px] text-neutral-400 font-mono">{b.studentEmail}</p>
                              </div>
                              <span className="text-[10px] font-mono text-white font-bold bg-white/10 px-2 py-0.5 rounded border border-white/20 shrink-0">
                                {b.violationCount} Violations
                              </span>
                            </div>

                            <div className="text-[11px] text-neutral-400 flex items-center justify-between">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span>Protocol: <strong className="text-white">{b.quizTitle}</strong></span>
                                {b.isQuizActive ? (
                                  <span className="text-[9px] font-mono font-bold bg-white/10 text-white border border-white/20 px-1.5 py-0.2 rounded shrink-0">
                                    LIVE
                                  </span>
                                ) : (
                                  <span className="text-[9px] font-mono font-bold bg-neutral-800 text-neutral-400 border border-neutral-700 px-1.5 py-0.2 rounded shrink-0">
                                    Stand Down
                                  </span>
                                )}
                              </div>
                              <span className="text-[10px] font-mono text-neutral-500 shrink-0">
                                {safeFormatDate(b.submittedAt, "MMM d, h:mm a")}
                              </span>
                            </div>

                            {/* Detailed Violations Trail */}
                            <div className="bg-neutral-900 rounded-xl border border-neutral-800 p-3 text-[10px] text-neutral-300 font-mono space-y-1.5">
                              {b.violations.map((v, vidx) => (
                                <div key={vidx} className="flex justify-between items-center">
                                  <span>
                                    ↳ {
                                      v.type === "fullscreen-exit" || v.type === "fullscreen_change"
                                        ? "Exited Fullscreen Mode"
                                        : v.type === "visibility-hidden" || v.type === "tab_switch"
                                        ? "Minimized / Switched Tab"
                                        : v.type === "window-blur"
                                        ? "Lost Window Focus / Clicked Away"
                                        : v.type === "key-escape-press"
                                        ? "Escape Key Pressed (Attempted Exit)"
                                        : v.type === "key-system-press"
                                        ? "Windows / OS Shortcut Key Intercepted"
                                        : v.type === "audio-voice-activity" || v.type === "audio-activity" || v.type === "AUDIO_ACTIVITY"
                                        ? "Audio Activity (Informational — Not Cheating)"
                                        : v.type === "mic-permission-denied"
                                        ? "Microphone Permission Inactive"
                                        : v.type || "Lockdown Violation"
                                    }
                                  </span>
                                  <span className="text-[9px] text-neutral-400 font-mono">
                                    {safeFormatDate(v.timestamp, "h:mm:ss a")}
                                  </span>
                                </div>
                              ))}
                            </div>

                            {/* Action Buttons */}
                            <div className="pt-2 border-t border-neutral-800">
                              {isClearingBreachSubmissionId === b.submissionId ? (
                                <div className="p-2.5 bg-neutral-900 border border-neutral-700 rounded-xl space-y-2">
                                  <p className="text-[10px] text-white font-bold uppercase tracking-wider text-center">
                                    Pardon and clear breach violations (answers & score preserved)?
                                  </p>
                                  <div className="flex gap-2">
                                    <button
                                      onClick={() => handleClearBreach(b.submissionId)}
                                      className="flex-1 py-1.5 bg-white hover:bg-neutral-200 text-black rounded-lg text-xs font-bold transition-colors cursor-pointer"
                                    >
                                      Yes, Pardon
                                    </button>
                                    <button
                                      onClick={() => setIsClearingBreachSubmissionId(null)}
                                      className="flex-1 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer border border-neutral-700"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              ) : isDeletingSubmissionId === b.submissionId ? (
                                <div className="p-2.5 bg-neutral-900 border border-neutral-700 rounded-xl space-y-2">
                                  <p className="text-[10px] text-white font-bold uppercase tracking-wider text-center">
                                    Delete submission so candidate can retake this assessment?
                                  </p>
                                  <div className="flex gap-2">
                                    <button
                                      onClick={() => handleDeleteSubmission(b.submissionId)}
                                      className="flex-1 py-1.5 bg-white hover:bg-neutral-200 text-black rounded-lg text-xs font-bold transition-colors cursor-pointer"
                                    >
                                      Yes, Reset Submission
                                    </button>
                                    <button
                                      onClick={() => setIsDeletingSubmissionId(null)}
                                      className="flex-1 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer border border-neutral-700"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <div className="flex flex-col sm:flex-row gap-2">
                                  <button
                                    onClick={() => setIsClearingBreachSubmissionId(b.submissionId)}
                                    className="flex-1 py-1.5 px-3 bg-white hover:bg-neutral-200 text-black text-xs font-bold rounded-xl border border-white transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                                    title="Pardon student violations, keeping exam score intact"
                                  >
                                    <CheckCircle className="w-3.5 h-3.5 text-black" />
                                    Pardon Breach
                                  </button>
                                  <button
                                    onClick={() => setIsDeletingSubmissionId(b.submissionId)}
                                    className="flex-1 py-1.5 px-3 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-bold rounded-xl border border-neutral-700 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                                    title="Deletes submission so student can retake test"
                                  >
                                    <RefreshCw className="w-3.5 h-3.5 text-neutral-400" />
                                    Reset Submission
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  );
}
