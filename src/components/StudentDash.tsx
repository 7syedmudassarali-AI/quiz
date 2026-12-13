import { useState, useEffect, useRef } from "react";
import { api, getDynamicAccessCode, calculateEarnedQuizScore } from "../lib/api";
import { offlineStorage } from "../lib/offlineStorage";
import { UserProfile, Quiz, Section, Submission, NavTab, StudentApplication } from "../types";
import { 
  Clock, 
  FileText, 
  PlayCircle, 
  CheckCircle2, 
  AlertCircle,
  Lock,
  Loader2,
  Award,
  User,
  Users,
  Wifi,
  WifiOff,
  RefreshCw,
  ArrowRight,
  UserPlus,
  BookOpen
} from "lucide-react";
import { motion } from "motion/react";

interface Props {
  user: UserProfile;
  onStartQuiz: (quizId: string) => void;
  onNavigateTab?: (tab: NavTab) => void;
}

export default function StudentDash({ user, onStartQuiz, onNavigateTab }: Props) {
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [submissions, setSubmissions] = useState<Record<string, {
    submitted: boolean;
    score?: number;
    total?: number;
    gradedScore?: number;
    gradedFeedback?: string;
  }>>({});
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [allSubmissions, setAllSubmissions] = useState<Submission[]>([]);
  const [verifyingQuiz, setVerifyingQuiz] = useState<Quiz | null>(null);
  const [accessCodeInput, setAccessCodeInput] = useState("");
  const [accessError, setAccessError] = useState(false);
  const [accessErrorMessage, setAccessErrorMessage] = useState("");
  const [timeLeft, setTimeLeft] = useState<number>(60);
  const [verifyingQuizLoading, setVerifyingQuizLoading] = useState(false);
  const [sessionAlert, setSessionAlert] = useState<{ title: string; message: string; isOffline?: boolean } | null>(null);
  const [syncStatus, setSyncStatus] = useState<{
    syncing: boolean;
    message: string | null;
    type: "success" | "error" | "info" | null;
  }>({ syncing: false, message: null, type: null });
  const [currentTime] = useState(Date.now());
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [approvedApplication, setApprovedApplication] = useState<StudentApplication | null>(null);
  const userRef = useRef(user);
  userRef.current = user;

  const applyStudentSubmissions = (subData: Submission[], currentQuizzes: Quiz[] = quizzes) => {
    const quizMap = new Map(currentQuizzes.map(q => [q.id, q]));
    const subMap: Record<string, {
      submitted: boolean;
      score?: number;
      total?: number;
      gradedScore?: number;
      gradedFeedback?: string;
    }> = {};

    subData.forEach(s => {
      let resolvedScore = s.score !== undefined && s.score !== null ? Number(s.score) : undefined;
      let resolvedTotal = s.totalMCQs !== undefined && s.totalMCQs !== null ? Number(s.totalMCQs) : (s.total || 0);

      const quiz = quizMap.get(s.quizId);
      // Only recalculate client-side if the quiz object has actual, un-sanitized questions (with options or answers)
      const hasRealQuestions = quiz && Array.isArray(quiz.questions) && quiz.questions.some(q => (q.options && q.options.length > 0) || q.correctAnswer);

      if (hasRealQuestions && s.gradedScore === undefined) {
        const { score: earnedScore, totalMarks } = calculateEarnedQuizScore(quiz, s.answers);
        if (totalMarks > 0) {
          resolvedScore = earnedScore;
          resolvedTotal = totalMarks;
          if (s.score !== earnedScore || s.totalMCQs !== totalMarks) {
            api.saveSubmission({ ...s, score: earnedScore, totalMCQs: resolvedTotal }).catch(() => {});
          }
        }
      }

      subMap[s.quizId] = {
        submitted: true,
        score: resolvedScore,
        total: resolvedTotal,
        gradedScore: s.gradedScore,
        gradedFeedback: s.gradedFeedback
      };
    });
    setSubmissions(subMap);
  };

  useEffect(() => {
    const triggerSync = async () => {
      if (!navigator.onLine) return;
      
      if (offlineStorage.hasOfflineSubmissions()) {
        setSyncStatus({
          syncing: true,
          message: "Active network detected! Syncing cached offline assessment submissions...",
          type: "info"
        });
        
        try {
          const result = await offlineStorage.syncOfflineSubmissions(async (sub) => {
            await api.saveSubmission(sub);
          });
          
          if (result.successCount > 0) {
            setSyncStatus({
              syncing: false,
              message: `Sync complete! Successfully synchronized ${result.successCount} assessment response(s) with the secure cloud network.`,
              type: "success"
            });
            // Refresh current student's submissions after offline sync completes
            const subData = await api.getSubmissions({ studentId: user.uid }, true);
            applyStudentSubmissions(subData);
          } else {
            setSyncStatus({ syncing: false, message: null, type: null });
          }
        } catch (err) {
          console.error("Auto sync failed:", err);
          setSyncStatus({
            syncing: false,
            message: "Synchronization postponed. Failed to reach secure network. Will retry later.",
            type: "error"
          });
        }
      }
    };

    triggerSync();

    const handleOnline = () => {
      setSessionAlert(null);
      triggerSync();
    };

    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("online", handleOnline);
    };
  }, [user.uid]);

  const loadStudentData = async (forceRefresh = false) => {
    setIsRefreshing(true);
    try {
      const [qData, sList, subData, myApps] = await Promise.all([
        api.getAvailableQuizzesForStudent(userRef.current.sections, forceRefresh),
        api.getSections(forceRefresh),
        api.getSubmissions({ studentId: user.uid }, forceRefresh),
        api.getStudentApplications(user.uid).catch(() => [] as StudentApplication[])
      ]);
      const approved = myApps.find(a => a.status === "approved") || null;
      setApprovedApplication(approved);

      let uList: UserProfile[] = [];
      try {
        const retrievedProfs = await api.getProfessors();
        if (retrievedProfs) uList = retrievedProfs;
      } catch (err) {
        console.warn("StudentDash: getProfessors list query limited or unauthorized: ", err);
      }

      // Ensure only genuinely uncalculated submissions with answers get verified against the full quiz
      const verifiedSubData = await Promise.all(subData.map(async (s) => {
        if (s.score === undefined && s.gradedScore === undefined && s.answers && Object.keys(s.answers).length > 0) {
          try {
            const fullQuiz = await api.getQuiz(s.quizId);
            if (fullQuiz && Array.isArray(fullQuiz.questions) && fullQuiz.questions.length > 0) {
              const { score: earned, totalMarks } = calculateEarnedQuizScore(fullQuiz, s.answers);
              if (earned > 0) {
                const repaired = { ...s, score: earned, totalMCQs: totalMarks > 0 ? totalMarks : s.totalMCQs };
                api.saveSubmission(repaired).catch(() => {});
                return repaired;
              }
            }
          } catch (e) {}
        }
        return s;
      }));

      setQuizzes(qData);
      setSections(sList);
      setAllUsers(uList);
      applyStudentSubmissions(verifiedSubData, qData);
    } catch (err) {
      console.error("StudentDash data load error:", err);
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    loadStudentData();
  }, [user.uid]);

  useEffect(() => {
    if (!verifyingQuiz) {
      setTimeLeft(60);
      return;
    }

    setTimeLeft(60);
    const interval = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [verifyingQuiz]);

  const handleStart = async (quiz: Quiz) => {
    if (!navigator.onLine) {
      setSessionAlert({
        title: "Offline Access Restricted",
        message: "An active internet connection is mandatory to retrieve and initialize assessment credentials.",
        isOffline: true
      });
      return;
    }

    if (quiz.status === 'on_hold') {
      setSessionAlert({
        title: "Assessment On Hold",
        message: "This assessment protocol is currently on hold under system overload protection. New attempts cannot start right now. Please wait for the professor to resume.",
        isOffline: false
      });
      return;
    }

    try {
      const validation = await api.validateQuizStart(quiz.id, user.uid, user.sections);
      if (!validation.allowed) {
        setSessionAlert({
          title: "Assessment Access Notice",
          message: validation.reason || "Unable to start quiz at this time.",
          isOffline: false
        });
        return;
      }
    } catch (err) {
      console.warn("Quiz start validation warning:", err);
    }

    if (quiz.isActive && quiz.deployedAt) {
      setVerifyingQuiz(quiz);
      setAccessCodeInput("");
      setAccessError(false);
      setAccessErrorMessage("");
    } else {
      onStartQuiz(quiz.id);
    }
  };

  const confirmAccessCode = async () => {
    if (!verifyingQuiz) return;

    if (!navigator.onLine) {
      setAccessError(true);
      setAccessErrorMessage("Connection severed. An active online connection is required to verify the security key.");
      return;
    }

    setVerifyingQuizLoading(true);
    try {
      const validation = await api.validateQuizStart(verifyingQuiz.id, user.uid, user.sections);
      if (!validation.allowed) {
        setAccessError(true);
        setAccessErrorMessage(validation.reason || "Assessment is on hold under system overload protection.");
        return;
      }

      const latestQuiz = await api.getQuiz(verifyingQuiz.id);
      if (!latestQuiz) {
        setAccessError(true);
        setAccessErrorMessage("Assessment Protocol not found on the secure network.");
        return;
      }

      if (latestQuiz.status === 'on_hold') {
        setAccessError(true);
        setAccessErrorMessage("This assessment was placed on hold under system overload protection. Please wait for your professor.");
        return;
      }

      const entered = accessCodeInput.trim().toUpperCase();
      let isCodeValid = false;
      const dynamicCode = latestQuiz.deployedAt ? getDynamicAccessCode(latestQuiz.id, latestQuiz.deployedAt).toUpperCase() : "";
      const originalCode = (latestQuiz.accessCode || "").trim().toUpperCase();

      if (entered === dynamicCode || (originalCode && entered === originalCode)) {
        isCodeValid = true;
      }

      if (isCodeValid) {
        onStartQuiz(verifyingQuiz.id);
        setVerifyingQuiz(null);
      } else {
        setAccessError(true);
        setAccessErrorMessage("Invalid Security Key. Please enter the current key shown on your professor's dashboard.");
      }
    } catch (e) {
      console.error(e);
      setAccessError(true);
      setAccessErrorMessage("Network integrity error. Failed to verify protocol.");
    } finally {
      setVerifyingQuizLoading(false);
    }
  };

  const getProfessorName = (professorId: string) => {
    const prof = allUsers.find(u => u.uid === professorId);
    return prof?.displayName || "Professor";
  };

  const isQuizAccessible = (quiz: Quiz) => {
    if (quiz.targetSections && quiz.targetSections.length > 0) {
      if (quiz.targetSections.includes("All")) {
        return true;
      }
      return !!(user.sections && user.sections.some(sec => quiz.targetSections?.includes(sec)));
    }
    if (!quiz.targetSection || quiz.targetSection === "All") {
      return true;
    }
    return !!(user.sections && user.sections.includes(quiz.targetSection));
  };

  const calculateSectionAverage = (quiz: Quiz) => {
    if (quiz.sectionAverages) {
      const mySections = user.sections || [];
      for (const sId of mySections) {
        if (quiz.sectionAverages[sId] !== undefined) {
          return quiz.sectionAverages[sId];
        }
      }
      if (quiz.sectionAverages["All"] !== undefined) {
        return quiz.sectionAverages["All"];
      }
    }

    const quizSubs = allSubmissions.filter(sub => sub.quizId === quiz.id);
    if (quizSubs.length === 0) return 0;

    const studentUserMap = new Map<string, UserProfile>(allUsers.map(u => [u.uid, u]));
    const targetSection = quiz.targetSection && quiz.targetSection !== "All" ? quiz.targetSection : null;
    const targetSections = quiz.targetSections && quiz.targetSections.length > 0 ? quiz.targetSections : null;

    let relevantSubs: Submission[] = [];

    if (targetSections) {
      relevantSubs = quizSubs.filter(sub => {
        const subUser = studentUserMap.get(sub.studentId);
        return subUser?.sections?.some(sec => targetSections.includes(sec));
      });
    } else if (targetSection) {
      relevantSubs = quizSubs.filter(sub => {
        const subUser = studentUserMap.get(sub.studentId);
        return subUser?.sections?.includes(targetSection);
      });
    } else {
      const currentUserSections = user.sections || [];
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

  return (
    <div className="max-w-7xl mx-auto space-y-12 px-2 sm:px-4">
      {sessionAlert && (
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-neutral-900 border border-neutral-700 p-5 rounded-2xl flex items-start gap-4 text-white"
        >
          {sessionAlert.isOffline ? (
            <WifiOff className="w-6 h-6 shrink-0 mt-0.5 text-white" />
          ) : (
            <AlertCircle className="w-6 h-6 shrink-0 mt-0.5 text-amber-400" />
          )}
          <div className="flex-1">
            <h4 className="font-bold text-sm tracking-tight text-white">{sessionAlert.title}</h4>
            <p className="text-xs text-neutral-300 mt-1 leading-relaxed">{sessionAlert.message}</p>
          </div>
          <button 
            onClick={() => setSessionAlert(null)}
            className="text-[10px] uppercase font-bold tracking-widest text-neutral-300 hover:text-white px-3 py-1 rounded-lg border border-neutral-700 hover:border-white font-mono cursor-pointer"
          >
            Dismiss
          </button>
        </motion.div>
      )}

      {syncStatus.message && (
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-5 rounded-2xl flex items-start gap-4 border bg-neutral-900 border-neutral-700 text-white"
        >
          {syncStatus.syncing ? (
            <RefreshCw className="w-6 h-6 shrink-0 mt-0.5 animate-spin text-white" />
          ) : (
            <CheckCircle2 className="w-6 h-6 shrink-0 mt-0.5 text-white" />
          )}
          <div className="flex-1">
            <h4 className="font-bold text-sm tracking-tight text-white">
              {syncStatus.syncing ? "Synchronizing Data..." : "Network Sync Status"}
            </h4>
            <p className="text-xs mt-1 leading-relaxed text-neutral-300">{syncStatus.message}</p>
          </div>
          {!syncStatus.syncing && (
            <button 
              onClick={() => setSyncStatus(p => ({ ...p, message: null }))}
              className="text-[10px] uppercase font-bold tracking-widest px-3 py-1 rounded-lg border border-neutral-700 hover:border-white text-neutral-300 hover:text-white font-mono cursor-pointer"
            >
              Dismiss
            </button>
          )}
        </motion.div>
      )}

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-8 border-b border-neutral-800">
        <div>
          <h2 className="text-4xl font-bold text-white tracking-tight mb-2">Available Sessions</h2>
          <p className="text-neutral-500 font-mono text-[10px] uppercase tracking-[0.2em] font-bold">Select an assessment protocol to begin</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 self-start md:self-auto">
          {onNavigateTab && (
            <button
              type="button"
              id="btn-student-dash-apply"
              onClick={() => onNavigateTab("apply")}
              className="flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-neutral-200 border border-white rounded-xl text-black text-xs font-bold uppercase tracking-wider transition-all cursor-pointer shadow-lg"
              title={approvedApplication ? "Open Course Outline, Section Mates & Online Meeting" : "Apply as a Section Leader or Learner"}
            >
              {approvedApplication ? (
                <BookOpen className="w-3.5 h-3.5 text-black" />
              ) : (
                <UserPlus className="w-3.5 h-3.5 text-black" />
              )}
              <span>{approvedApplication ? "My Course & Section" : "Apply"}</span>
            </button>
          )}
          <button
            onClick={() => loadStudentData(true)}
            disabled={isRefreshing}
            className="flex items-center gap-2 px-4 py-2.5 bg-neutral-900 border border-neutral-800 hover:border-neutral-600 rounded-xl text-neutral-300 hover:text-white text-xs font-mono transition-all cursor-pointer disabled:opacity-50"
            title="Fetch latest assessments without waiting"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin text-white" : "text-neutral-400"}`} />
            <span>{isRefreshing ? "Refreshing..." : "Refresh Sessions"}</span>
          </button>
        </div>
      </div>

      {approvedApplication && onNavigateTab && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-6 rounded-3xl bg-neutral-950 border border-emerald-500/35 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xl"
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[10px] font-bold uppercase tracking-wider">
                <CheckCircle2 className="w-3 h-3" />
                Application Approved
              </span>
              <span className="text-xs font-mono text-neutral-400">
                {approvedApplication.appliedRole === "section_leader" ? "Section Leader" : "Learner"}
                {approvedApplication.sectionName ? ` • ${approvedApplication.sectionName}` : ""}
              </span>
            </div>
            <h3 className="text-lg font-bold text-white tracking-tight">
              Your Course Outline, Section Mates &amp; Online Meeting Are Ready
            </h3>
            <p className="text-xs text-neutral-400">
              Open your program workspace to view weekly modules, connect with your section mates, and join your live online meeting.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab("apply")}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-extrabold uppercase tracking-wider transition-all cursor-pointer shrink-0 shadow-lg"
          >
            <span>Open Course Workspace</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </motion.div>
      )}

      <div className="space-y-6">
        <div className="flex items-center justify-between mb-4 border-b border-neutral-800 pb-3">
          <h3 className="text-xl font-bold text-white tracking-tight">Active Assessments</h3>
          <span className="px-2.5 py-1 bg-white/10 text-white border border-white/20 text-[10px] font-bold uppercase rounded-full">
            Live Runs
          </span>
        </div>

        {quizzes.filter(q => (q.isActive || q.status === 'on_hold') && isQuizAccessible(q)).length === 0 ? (
          <div className="bg-neutral-900/50 border-2 border-dashed border-neutral-800 rounded-3xl p-16 text-center">
            <AlertCircle className="w-12 h-12 text-neutral-700 mx-auto mb-4" />
            <h3 className="text-xl font-bold text-neutral-400 tracking-tight">No Active Protocols</h3>
            <p className="text-neutral-500 text-sm mt-1">Contact your professor to release assessment signals or click Refresh Sessions.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {quizzes
              .filter(q => (q.isActive || q.status === 'on_hold') && isQuizAccessible(q))
              .map((quiz) => {
                const subData = submissions[quiz.id];
                const hasSubmitted = subData?.submitted;
                return (
                  <motion.div
                    key={quiz.id}
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="group relative bg-neutral-950/70 rounded-3xl p-8 border border-neutral-800 hover:border-neutral-700 transition-all shadow-xl hover:shadow-white/5 flex flex-col min-h-[340px] overflow-hidden"
                  >
                    <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 blur-3xl -mr-16 -mt-16 rounded-full group-hover:bg-white/10 transition-colors z-10"></div>

                    {quiz.imageUrl && (
                      <div className="h-36 -mx-8 -mt-8 mb-6 overflow-hidden relative z-0 border-b border-neutral-800">
                        <img 
                          src={quiz.imageUrl} 
                          alt={quiz.title} 
                          className="w-full h-full object-cover group-hover:scale-105 transition-all duration-500"
                          referrerPolicy="no-referrer"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-neutral-950 to-transparent"></div>
                      </div>
                    )}

                    <div className="flex justify-between items-start mb-6 relative z-10">
                      <div className="flex flex-col gap-2">
                        <div className="bg-white/10 p-3 rounded-2xl border border-white/20 w-fit">
                          <FileText className="w-6 h-6 text-white" />
                        </div>
                        {quiz.targetSections && quiz.targetSections.length > 0 ? (
                          <span className="text-[9px] font-black uppercase tracking-widest text-neutral-300 px-2 py-0.5 bg-neutral-800 rounded border border-neutral-700 max-w-[180px] truncate" title={quiz.targetSections.map(sid => sections.find(s => s.id === sid)?.name || sid).join(", ")}>
                            {quiz.targetSections.includes("All") ? "All Sections" : quiz.targetSections.map(sid => sections.find(s => s.id === sid)?.name || sid).join(", ")}
                          </span>
                        ) : quiz.targetSection && quiz.targetSection !== "All" ? (
                          <span className="text-[9px] font-black uppercase tracking-widest text-neutral-300 px-2 py-0.5 bg-neutral-800 rounded border border-neutral-700">
                            {sections.find(s => s.id === quiz.targetSection)?.name || "Restricted Section"}
                          </span>
                        ) : null}
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        {quiz.status === 'on_hold' ? (
                          <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-amber-500/10 text-amber-300 text-[10px] font-mono font-bold uppercase tracking-wider rounded-lg border border-amber-500/30">
                            <AlertCircle className="w-3.5 h-3.5 text-amber-400" />
                            On Hold
                          </div>
                        ) : quiz.isActive && quiz.deployedAt && !hasSubmitted ? (
                          <div className="flex flex-col items-end gap-1">
                            <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-neutral-900 text-white text-[10px] font-mono font-bold uppercase tracking-wider rounded-lg border border-neutral-700 shadow-md">
                              <Lock className="w-3.5 h-3.5 text-white" />
                              Requires Key
                            </div>
                          </div>
                        ) : null}
                        {hasSubmitted && (
                          <>
                            <div className="flex items-center gap-2 px-3 py-1 bg-white/10 text-white text-[10px] font-bold uppercase tracking-widest border border-white/20 rounded-full">
                              <CheckCircle2 className="w-3 h-3 text-white" />
                              Finalized
                            </div>
                            {subData.gradedScore !== undefined ? (
                              <div className="bg-white/10 px-3 py-1.5 rounded-lg border border-white/20 flex flex-col items-center gap-0.5">
                                <span className="text-[8px] font-bold text-neutral-300 uppercase tracking-wider flex items-center gap-1">
                                  <span className="w-1 h-1 rounded-full bg-white animate-pulse" />
                                  Final Grade
                                </span>
                                <span className="text-xs font-black text-white">{subData.gradedScore} marks</span>
                              </div>
                            ) : subData.score !== undefined ? (
                              <div className="bg-neutral-900 px-3 py-1.5 rounded-lg border border-neutral-700 flex items-center gap-2 shadow-sm">
                                <span className="text-[9px] font-bold text-neutral-400 uppercase">Score:</span>
                                <span className="text-xs font-black text-white">{subData.score}/{subData.total || quiz.questions.length || 2} marks</span>
                              </div>
                            ) : null}
                          </>
                        )}
                      </div>
                    </div>

                    <h3 className="text-xl font-semibold text-white mb-2 line-clamp-1 group-hover:text-neutral-300 transition-colors relative z-10">{quiz.title}</h3>
                    <p className="text-sm text-neutral-400 line-clamp-2 mb-6 h-10 leading-relaxed text-[13px] relative z-10">{quiz.description}</p>

                    {quiz.status === 'on_hold' && (
                      <div className="mb-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-[11px] leading-relaxed relative z-10">
                        <div className="font-bold flex items-center gap-1.5 text-amber-300 mb-1">
                          <AlertCircle className="w-3.5 h-3.5" />
                          System Protection Engaged
                        </div>
                        Assessment is temporarily on hold. Submitted answers are safely preserved. New attempts will resume when load normalizes.
                      </div>
                    )}

                    <div className="mt-auto space-y-4 relative z-10">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-4 shrink-0">
                          <div className="flex items-center gap-2 text-[11px] text-neutral-400 font-mono">
                            <Clock className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                            <span>{quiz.durationMinutes}m</span>
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-neutral-400 font-mono">
                            <FileText className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                            <span>{quiz.questions.length}Q</span>
                          </div>
                        </div>
                      </div>

                      <button
                        disabled={hasSubmitted || quiz.status === 'on_hold'}
                        onClick={() => handleStart(quiz)}
                        className={`w-full py-4 rounded-xl font-bold text-xs uppercase tracking-[0.2em] flex items-center justify-center gap-3 transition-all border ${
                          hasSubmitted 
                            ? "bg-neutral-900 text-neutral-500 border-neutral-800 cursor-not-allowed" 
                            : quiz.status === 'on_hold'
                            ? "bg-amber-500/10 text-amber-400 border-amber-500/30 cursor-not-allowed opacity-75"
                            : "bg-white text-black hover:bg-neutral-200 border-white shadow-xl cursor-pointer active:scale-[0.98]"
                        }`}
                      >
                        {hasSubmitted ? "EXAM COMPLETED" : quiz.status === 'on_hold' ? "TEMPORARILY ON HOLD" : (
                          <>
                            <PlayCircle className="w-5 h-5 text-black" />
                            Start Protocol
                          </>
                        )}
                      </button>

                      {hasSubmitted && subData.gradedFeedback && (
                        <div className="mt-4 p-4 bg-neutral-900 border border-neutral-800 rounded-xl relative z-10 text-left">
                          <span className="text-[9px] font-bold text-white uppercase tracking-widest block mb-1">Assessor Feedback</span>
                          <p className="text-[11px] text-neutral-300 italic leading-relaxed">"{subData.gradedFeedback}"</p>
                        </div>
                      )}
                    </div>
                  </motion.div>
                );
              })}
          </div>
        )}
      </div>

      {/* Access Code verification Modal */}
      {verifyingQuiz && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-neutral-950 border border-neutral-800 p-10 rounded-3xl max-w-md w-full shadow-2xl"
          >
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-white/10 border border-white/20 rounded-2xl">
                  <Lock className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-white tracking-tight">Access Verification</h3>
                  <p className="text-[10px] text-neutral-400 uppercase tracking-widest font-black">Security Protocol Active</p>
                </div>
              </div>
            </div>

            <p className="text-neutral-300 text-sm mb-6 leading-relaxed">
              This session is restricted. Please enter the <span className="text-white font-bold">Assign Key</span> provided by your professor to initiate the assessment.
            </p>

            <div className="space-y-6">
              <div className="relative">
                <input
                  type="text"
                  autoFocus
                  disabled={verifyingQuizLoading}
                  placeholder="ENTER ACCESS CODE"
                  value={accessCodeInput}
                  onChange={(e) => {
                    setAccessCodeInput(e.target.value.toUpperCase());
                    setAccessError(false);
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && confirmAccessCode()}
                  className={`w-full bg-black px-6 py-5 rounded-2xl border transition-all text-center font-mono text-lg tracking-[0.3em] font-black outline-none placeholder:text-neutral-700 placeholder:tracking-normal placeholder:font-bold ${
                    accessError 
                      ? 'border-white text-white shadow-lg' 
                      : 'border-neutral-800 text-white focus:border-white'
                  } ${verifyingQuizLoading ? 'opacity-50 cursor-not-allowed' : ''}`}
                />
                {accessError && (
                  <p className="text-[10px] text-white font-extrabold uppercase tracking-wider mt-3 text-center leading-normal max-w-sm mx-auto">
                    {accessErrorMessage || "Invalid Security Key"}
                  </p>
                )}
              </div>

              <div className="flex gap-4">
                <button
                  disabled={verifyingQuizLoading}
                  onClick={() => setVerifyingQuiz(null)}
                  className="flex-grow py-4 rounded-xl text-xs font-black uppercase tracking-widest bg-neutral-900 border border-neutral-800 text-neutral-400 hover:text-white hover:bg-neutral-800 transition-all font-mono disabled:opacity-50 cursor-pointer"
                >
                  Abort
                </button>
                <button
                  disabled={verifyingQuizLoading}
                  onClick={confirmAccessCode}
                  className="flex-grow py-4 rounded-xl text-xs font-black uppercase tracking-widest bg-white text-black hover:bg-neutral-200 transition-all shadow-xl border border-white font-mono flex items-center justify-center gap-2 min-w-[120px] disabled:opacity-50 cursor-pointer"
                >
                  {verifyingQuizLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin text-black" />
                  ) : (
                    "Verify Key"
                  )}
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}