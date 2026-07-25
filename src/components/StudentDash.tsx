import { useState, useEffect } from "react";
import { api, getDynamicAccessCode } from "../lib/api";
import { offlineStorage } from "../lib/offlineStorage";
import { UserProfile, Quiz, Section, Submission } from "../types";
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
  RefreshCw
} from "lucide-react";
import { motion } from "motion/react";

interface Props {
  user: UserProfile;
  onStartQuiz: (quizId: string) => void;
}

export default function StudentDash({ user, onStartQuiz }: Props) {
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
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<{
    syncing: boolean;
    message: string | null;
    type: "success" | "error" | "info" | null;
  }>({ syncing: false, message: null, type: null });
  const [currentTime, setCurrentTime] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(async () => {
      const now = Date.now();
      setCurrentTime(now);

      for (const quiz of quizzes) {
        if (quiz.isActive && quiz.deployedAt) {
          const elapsed = now - quiz.deployedAt;
          if (elapsed >= 5 * 60 * 1000) {
            try {
              const updatedQuiz = { ...quiz, isActive: false };
              await api.saveQuiz(updatedQuiz);
              setQuizzes(prev => prev.map(q => q.id === quiz.id ? updatedQuiz : q));
            } catch (err) {
              console.error("Auto stand-down failed:", err);
            }
          }
        }
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [quizzes]);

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
            // Refresh submissions
            const subData = await api.getSubmissions({ studentId: user.uid });
            const subMap: Record<string, {
              submitted: boolean;
              score?: number;
              total?: number;
              gradedScore?: number;
              gradedFeedback?: string;
            }> = {};
            subData.forEach(s => {
              subMap[s.quizId] = {
                submitted: true,
                score: s.score,
                total: s.totalMCQs,
                gradedScore: s.gradedScore,
                gradedFeedback: s.gradedFeedback
              };
            });
            setSubmissions(subMap);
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
      setOnlineError(null);
      triggerSync();
    };

    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("online", handleOnline);
    };
  }, [user.uid]);

  useEffect(() => {
    let isMounted = true;

    const refreshQuizzesAndSubmissions = async () => {
      try {
        const [qData, subData] = await Promise.all([
          api.getQuizzes(),
          api.getSubmissions({ studentId: user.uid })
        ]);
        if (!isMounted) return;

        setQuizzes(qData);

        const quizIds = new Set(qData.map(q => q.id));
        const filteredSubData = subData.filter(sub => quizIds.has(sub.quizId));

        const subMap: Record<string, {
          submitted: boolean;
          score?: number;
          total?: number;
          gradedScore?: number;
          gradedFeedback?: string;
        }> = {};
        filteredSubData.forEach(s => {
          subMap[s.quizId] = {
            submitted: true,
            score: s.score,
            total: s.totalMCQs,
            gradedScore: s.gradedScore,
            gradedFeedback: s.gradedFeedback
          };
        });
        setSubmissions(subMap);
      } catch (err) {
        console.error("StudentDash polling error:", err);
      }
    };

    const fetchData = async () => {
      // 1. Fetch mandatory student-specific records securely
      const [qData, sList, subData] = await Promise.all([
        api.getQuizzes(),
        api.getSections(),
        api.getSubmissions({ studentId: user.uid }),
      ]);

      if (!isMounted) return;

      // 2. Safely attempt to fetch professor profiles only (publicly readable/listable)
      let uList: UserProfile[] = [];
      try {
        const retrievedProfs = await api.getProfessors();
        if (retrievedProfs && isMounted) uList = retrievedProfs;
      } catch (err) {
        console.warn("StudentDash: getProfessors list query limited or unauthorized: ", err);
      }

      // 3. Class average statistics calculation is restricted for security. Set empty array.
      const allSubList: Submission[] = [];
      
      const quizIds = new Set(qData.map(q => q.id));
      const filteredAllSubList = allSubList.filter(sub => quizIds.has(sub.quizId));
      const filteredSubData = subData.filter(sub => quizIds.has(sub.quizId));

      setQuizzes(qData);
      setSections(sList);
      setAllUsers(uList);
      setAllSubmissions(filteredAllSubList);

      const subMap: Record<string, {
        submitted: boolean;
        score?: number;
        total?: number;
        gradedScore?: number;
        gradedFeedback?: string;
      }> = {};
      filteredSubData.forEach(s => {
        subMap[s.quizId] = {
          submitted: true,
          score: s.score,
          total: s.totalMCQs,
          gradedScore: s.gradedScore,
          gradedFeedback: s.gradedFeedback
        };
      });
      setSubmissions(subMap);
    };

    fetchData();

    // Poll for quiz deployments and updates every 2.5 seconds
    const pollInterval = setInterval(() => {
      refreshQuizzesAndSubmissions();
    }, 2500);

    return () => {
      isMounted = false;
      clearInterval(pollInterval);
    };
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

  const handleStart = (quiz: Quiz) => {
    if (!navigator.onLine) {
      setOnlineError("An active internet connection is mandatory to retrieve and initialize assessment credentials.");
      return;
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
      const latestQuiz = await api.getQuiz(verifyingQuiz.id);
      if (!latestQuiz) {
        setAccessError(true);
        setAccessErrorMessage("Assessment Protocol not found on the secure network.");
        return;
      }

      const entered = accessCodeInput.trim();
      
      let isCodeValid = false;
      if (latestQuiz.isActive && latestQuiz.deployedAt) {
        const now = Date.now();
        const codeCurrent = getDynamicAccessCode(latestQuiz.id, latestQuiz.deployedAt, now);
        
        if (entered === codeCurrent) {
          isCodeValid = true;
        }
      } else {
        const originalCode = (latestQuiz.accessCode || "").trim().toUpperCase();
        if (entered.toUpperCase() === originalCode) {
          isCodeValid = true;
        }
      }

      if (isCodeValid) {
        onStartQuiz(verifyingQuiz.id);
        setVerifyingQuiz(null);
      } else {
        setAccessError(true);
        setAccessErrorMessage("Invalid Security Key. Please enter the current active 3-digit key shown on your professor's dashboard.");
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
      {onlineError && (
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-red-500/10 border border-red-500/20 p-5 rounded-2xl flex items-start gap-4 text-red-400"
        >
          <WifiOff className="w-6 h-6 shrink-0 mt-0.5" />
          <div className="flex-1">
            <h4 className="font-bold text-sm tracking-tight">Offline Access Restricted</h4>
            <p className="text-xs text-red-300/80 mt-1 leading-relaxed">{onlineError}</p>
          </div>
          <button 
            onClick={() => setOnlineError(null)}
            className="text-[10px] uppercase font-bold tracking-widest text-red-500 hover:text-red-400 px-3 py-1 rounded-lg border border-red-500/10 hover:border-red-500/30 font-mono"
          >
            Dismiss
          </button>
        </motion.div>
      )}

      {syncStatus.message && (
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className={`p-5 rounded-2xl flex items-start gap-4 border ${
            syncStatus.type === "success" 
              ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
              : syncStatus.type === "error"
                ? "bg-amber-500/10 border-amber-500/20 text-amber-400"
                : "bg-indigo-500/10 border-indigo-500/20 text-indigo-400"
          }`}
        >
          {syncStatus.syncing ? (
            <RefreshCw className="w-6 h-6 shrink-0 mt-0.5 animate-spin" />
          ) : (
            <CheckCircle2 className="w-6 h-6 shrink-0 mt-0.5" />
          )}
          <div className="flex-1">
            <h4 className="font-bold text-sm tracking-tight">
              {syncStatus.syncing ? "Synchronizing Data..." : "Network Sync Status"}
            </h4>
            <p className={`text-xs mt-1 leading-relaxed ${
              syncStatus.type === "success" 
                ? "text-emerald-300/80"
                : syncStatus.type === "error"
                  ? "text-amber-300/80"
                  : "text-indigo-300/80"
            }`}>{syncStatus.message}</p>
          </div>
          {!syncStatus.syncing && (
            <button 
              onClick={() => setSyncStatus(p => ({ ...p, message: null }))}
              className="text-[10px] uppercase font-bold tracking-widest px-3 py-1 rounded-lg border border-current opacity-60 hover:opacity-100 font-mono"
            >
              Dismiss
            </button>
          )}
        </motion.div>
      )}

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-8 border-b border-slate-800">
        <div>
          <h2 className="text-4xl font-bold text-slate-100 tracking-tight mb-2">Available Sessions</h2>
          <div className="flex items-center gap-3">
            <p className="text-slate-500 font-mono text-[10px] uppercase tracking-[0.2em] font-bold">Select an assessment protocol to begin</p>
            <div className="h-1 w-1 rounded-full bg-slate-700"></div>
            <p className="text-indigo-400 font-mono text-[10px] uppercase tracking-[0.2em] font-bold">{quizzes.filter(q => q.isActive).length} SIGNALS ACTIVE</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Active Quizzes (Col Span 2) */}
        <div className="lg:col-span-2 space-y-6">
          <div className="flex items-center justify-between mb-4 border-b border-slate-800/40 pb-3">
            <h3 className="text-xl font-bold text-slate-100 tracking-tight">Active Assessments</h3>
            <span className="px-2.5 py-1 bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 text-[10px] font-bold uppercase rounded-full">
              Live Runs
            </span>
          </div>

          {quizzes.filter(q => q.isActive && isQuizAccessible(q)).length === 0 ? (
            <div className="bg-slate-900/50 border-2 border-dashed border-slate-800 rounded-3xl p-16 text-center">
              <AlertCircle className="w-12 h-12 text-slate-800 mx-auto mb-4" />
              <h3 className="text-xl font-bold text-slate-500 tracking-tight">No Active Protocols</h3>
              <p className="text-slate-600 text-sm mt-1">Contact your professor to release assessment signals.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {quizzes
                .filter(q => q.isActive && isQuizAccessible(q))
                .map((quiz) => {
                  const subData = submissions[quiz.id];
                  const hasSubmitted = subData?.submitted;
                  return (
                    <motion.div
                      key={quiz.id}
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="group relative bg-slate-900 rounded-3xl p-8 border border-slate-800 hover:border-slate-700 transition-all shadow-xl hover:shadow-indigo-500/5 flex flex-col min-h-[340px] overflow-hidden"
                    >
                      <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-600/5 blur-3xl -mr-16 -mt-16 rounded-full group-hover:bg-indigo-600/10 transition-colors z-10"></div>

                      {quiz.imageUrl && (
                        <div className="h-36 -mx-8 -mt-8 mb-6 overflow-hidden relative z-0 border-b border-slate-800">
                          <img 
                            src={quiz.imageUrl} 
                            alt={quiz.title} 
                            className="w-full h-full object-cover group-hover:scale-105 transition-all duration-500"
                            referrerPolicy="no-referrer"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-slate-900 to-transparent"></div>
                        </div>
                      )}

                      <div className="flex justify-between items-start mb-6 relative z-10">
                        <div className="flex flex-col gap-2">
                          <div className="bg-indigo-600/10 p-3 rounded-2xl border border-indigo-500/20 w-fit">
                            <FileText className="w-6 h-6 text-indigo-400" />
                          </div>
                          {quiz.targetSections && quiz.targetSections.length > 0 ? (
                            <span className="text-[9px] font-black uppercase tracking-widest text-indigo-300 px-2 py-0.5 bg-indigo-500/10 rounded border border-indigo-500/20 max-w-[180px] truncate" title={quiz.targetSections.map(sid => sections.find(s => s.id === sid)?.name || sid).join(", ")}>
                              {quiz.targetSections.includes("All") ? "All Sections" : quiz.targetSections.map(sid => sections.find(s => s.id === sid)?.name || sid).join(", ")}
                            </span>
                          ) : quiz.targetSection && quiz.targetSection !== "All" ? (
                            <span className="text-[9px] font-black uppercase tracking-widest text-indigo-300 px-2 py-0.5 bg-indigo-500/10 rounded border border-indigo-500/20">
                              {sections.find(s => s.id === quiz.targetSection)?.name || "Restricted Section"}
                            </span>
                          ) : null}
                        </div>
                        <div className="flex flex-col items-end gap-2">
                          {quiz.isActive && quiz.deployedAt && !hasSubmitted && (
                            <div className="flex flex-col items-end gap-1">
                              <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-800 text-indigo-400 text-[10px] font-mono font-bold uppercase tracking-wider rounded-lg border border-indigo-500/20 shadow-md">
                                <Lock className="w-3.5 h-3.5 text-indigo-400" />
                                Requires Key
                              </div>
                            </div>
                          )}
                          {hasSubmitted && (
                            <>
                              <div className="flex items-center gap-2 px-3 py-1 bg-emerald-500/10 text-emerald-500 text-[10px] font-bold uppercase tracking-widest border border-emerald-500/20 rounded-full">
                                <CheckCircle2 className="w-3 h-3" />
                                Finalized
                              </div>
                              {subData.gradedScore !== undefined ? (
                                <div className="bg-emerald-500/10 px-3 py-1.5 rounded-lg border border-emerald-500/20 flex flex-col items-center gap-0.5">
                                  <span className="text-[8px] font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1">
                                    <span className="w-1 h-1 rounded-full bg-emerald-400 animate-pulse" />
                                    Final Grade
                                  </span>
                                  <span className="text-xs font-black text-emerald-400">{subData.gradedScore} marks</span>
                                </div>
                              ) : subData.score !== undefined ? (
                                <div className="bg-slate-800 px-3 py-1 rounded-lg border border-slate-700 flex items-center gap-2">
                                  <span className="text-[9px] font-bold text-slate-500 uppercase">Score:</span>
                                  <span className="text-xs font-black text-indigo-400">{subData.score}/{subData.total}</span>
                                </div>
                              ) : null}
                            </>
                          )}
                        </div>
                      </div>

                      <h3 className="text-xl font-semibold text-slate-100 mb-2 line-clamp-1 group-hover:text-indigo-300 transition-colors relative z-10">{quiz.title}</h3>
                      <p className="text-sm text-slate-400 line-clamp-2 mb-8 h-10 leading-relaxed text-[13px] relative z-10">{quiz.description}</p>

                      <div className="mt-auto space-y-6 relative z-10">
                        <div className="flex justify-between items-center">
                          <div className="flex gap-4">
                            <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono">
                              <Clock className="w-3.5 h-3.5 text-slate-600" />
                              <span>{quiz.durationMinutes}m</span>
                            </div>
                            <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono">
                              <FileText className="w-3.5 h-3.5 text-slate-600" />
                              <span>{quiz.questions.length}Q</span>
                            </div>
                          </div>

                          {quiz.deployedAt && !hasSubmitted && (
                            <span className="text-[11px] font-mono text-amber-400 font-bold flex items-center gap-1.5 bg-amber-500/10 px-2.5 py-1 rounded-lg border border-amber-500/20">
                              <Clock className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
                              Closes in: {(() => {
                                const remaining = Math.max(0, 5 * 60 * 1000 - (currentTime - quiz.deployedAt));
                                const mins = Math.floor(remaining / 60000);
                                const secs = Math.floor((remaining % 60000) / 1000);
                                return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
                              })()}
                            </span>
                          )}
                        </div>

                        <button
                          disabled={hasSubmitted}
                          onClick={() => handleStart(quiz)}
                          className={`w-full py-4 rounded-xl font-bold text-xs uppercase tracking-[0.2em] flex items-center justify-center gap-3 transition-all border ${
                            hasSubmitted 
                              ? "bg-slate-800 text-slate-500 border-slate-700 cursor-not-allowed" 
                              : "bg-indigo-600 text-white hover:bg-indigo-500 shadow-xl shadow-indigo-600/10 border-indigo-500 active:scale-[0.98]"
                          }`}
                        >
                          {hasSubmitted ? "EXAM COMPLETED" : (
                            <>
                              <PlayCircle className="w-5 h-5" />
                              Start Protocol
                            </>
                          )}
                        </button>

                        {hasSubmitted && subData.gradedFeedback && (
                          <div className="mt-4 p-4 bg-emerald-500/5 border border-emerald-500/10 rounded-xl relative z-10 text-left">
                            <span className="text-[9px] font-bold text-emerald-400 uppercase tracking-widest block mb-1">Assessor Feedback</span>
                            <p className="text-[11px] text-slate-300 italic leading-relaxed">"{subData.gradedFeedback}"</p>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  );
                })}
            </div>
          )}
        </div>

        {/* Right Column: Sidebar for Stand Down & Attempted Quizzes Results (Col Span 1) */}
        <div className="lg:col-span-1 space-y-6 lg:border-l lg:border-slate-800 lg:pl-8">
          <div className="border-b border-slate-800/40 pb-3">
            <h3 className="text-xl font-bold text-slate-100 tracking-tight mb-2">Gradebook & Analytics</h3>
            <p className="text-slate-500 text-xs leading-relaxed">
              Submissions for inactive (stood down) quizzes. Review grades, assessor details, and section benchmark statistics.
            </p>
          </div>

          {quizzes.filter(q => !q.isActive && submissions[q.id]?.submitted && isQuizAccessible(q)).length === 0 ? (
            <div className="bg-slate-900/30 border border-slate-800 rounded-3xl p-8 text-center">
              <Award className="w-8 h-8 text-slate-700 mx-auto mb-3" />
              <h4 className="text-sm font-semibold text-slate-500">No Stand Down Results Yet</h4>
              <p className="text-slate-600 text-xs mt-1">When an assessment you attempted is stood down (deactivated) by your professor, grades and metrics will render here.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {quizzes
                .filter(q => !q.isActive && submissions[q.id]?.submitted && isQuizAccessible(q))
                .map((quiz) => {
                  const subData = submissions[quiz.id];
                  const userMark = subData.gradedScore !== undefined ? subData.gradedScore : (subData.score !== undefined ? subData.score : 0);
                  const totalPossible = subData.total || quiz.questions.reduce((acc, q) => acc + (q.type === 'mcq' ? 1 : (q.marks ?? 2)), 0);
                  const sectionAvg = calculateSectionAverage(quiz);
                  const profName = getProfessorName(quiz.professorId);

                  return (
                    <motion.div
                      key={quiz.id}
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="bg-slate-900 border border-slate-800 rounded-2xl p-6 relative overflow-hidden space-y-4 shadow-lg hover:border-slate-700 transition"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[9px] font-mono tracking-wider font-extrabold text-indigo-400 bg-indigo-400/10 border border-indigo-400/20 px-2 py-0.5 rounded uppercase">
                            Stood Down
                          </span>
                          {quiz.targetSections && quiz.targetSections.length > 0 ? (
                            <span className="text-[9px] font-mono font-bold text-slate-500 max-w-[120px] truncate" title={quiz.targetSections.map(sid => sections.find(s => s.id === sid)?.name || sid).join(", ")}>
                              Sec: {quiz.targetSections.includes("All") ? "All" : quiz.targetSections.map(sid => sections.find(s => s.id === sid)?.name || sid).join(", ")}
                            </span>
                          ) : quiz.targetSection && quiz.targetSection !== "All" ? (
                            <span className="text-[9px] font-mono font-bold text-slate-500">
                              Section: {sections.find(s => s.id === quiz.targetSection)?.name || quiz.targetSection}
                            </span>
                          ) : null}
                        </div>
                        <h4 className="font-semibold text-slate-100 text-md line-clamp-1">{quiz.title}</h4>
                      </div>

                      <div className="grid grid-cols-2 gap-3 pt-2">
                        {/* Student Mark Box */}
                        <div className="bg-slate-950 p-3 rounded-xl border border-slate-800/80 hover:border-slate-850 transition flex flex-col gap-0.5">
                          <span className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold font-mono flex items-center gap-1">
                            <Award className="w-3.5 h-3.5 text-indigo-400" />
                            My Grade
                          </span>
                          <span className="text-lg font-black text-white font-mono">
                            {userMark}<span className="text-xs text-slate-600">/{totalPossible}</span>
                          </span>
                        </div>

                        {/* Section Average Box */}
                        <div className="bg-slate-950 p-3 rounded-xl border border-slate-800/80 hover:border-slate-850 transition flex flex-col gap-0.5">
                          <span className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold font-mono flex items-center gap-1">
                            <Users className="w-3.5 h-3.5 text-emerald-400" />
                            Sec. Avg
                          </span>
                          <span className="text-lg font-black text-emerald-400 font-mono">
                            {sectionAvg}<span className="text-xs text-slate-600">/{totalPossible}</span>
                          </span>
                        </div>
                      </div>

                      <div className="border-t border-slate-800/60 pt-3 flex items-center justify-between text-xs text-slate-400">
                        <div className="flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-slate-500" />
                          <span className="font-medium text-[11px] text-slate-400">
                            Dr. <span className="text-white font-semibold">{profName}</span>
                          </span>
                        </div>
                        <span className="text-[9px] font-mono text-slate-500">
                          {quiz.questions.length} Questions
                        </span>
                      </div>

                      {subData.gradedFeedback && (
                        <div className="p-3 bg-indigo-500/5 border border-indigo-500/10 rounded-xl">
                          <span className="text-[8px] font-bold text-indigo-400 uppercase tracking-widest block mb-0.5">Assessor Comment</span>
                          <p className="text-[10px] text-slate-300 italic leading-snug">"{subData.gradedFeedback}"</p>
                        </div>
                      )}
                    </motion.div>
                  );
                })}
            </div>
          )}
        </div>
      </div>

      {/* Access Code verification Modal */}
      {verifyingQuiz && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-slate-900 border border-slate-800 p-10 rounded-3xl max-w-md w-full shadow-2xl"
          >
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-indigo-600/10 border border-indigo-500/20 rounded-2xl">
                  <Lock className="w-6 h-6 text-indigo-400" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-slate-100 tracking-tight">Access Verification</h3>
                  <p className="text-[10px] text-slate-500 uppercase tracking-widest font-black">Security Protocol Active</p>
                </div>
              </div>
            </div>

            {/* Countdown timer feedback */}
            {verifyingQuiz.deployedAt && (
              <div className="flex items-center justify-between border border-slate-800 bg-slate-950/50 p-4 rounded-2xl mb-6">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-indigo-400 animate-spin-slow" />
                  <span className="text-[10px] text-slate-500 uppercase tracking-wider font-bold">Key Rotation Countdown</span>
                </div>
                <div className="font-mono text-sm font-black">
                  {(() => {
                    const elapsed = currentTime - (verifyingQuiz.deployedAt || 0);
                    const secondsRemaining = 60 - Math.floor((elapsed % 60000) / 1000);
                    return (
                      <span className="text-emerald-400">00:{secondsRemaining < 10 ? `0${secondsRemaining}` : secondsRemaining}</span>
                    );
                  })()}
                </div>
              </div>
            )}

            <p className="text-slate-400 text-sm mb-6 leading-relaxed">
              This session is restricted. Please enter the <span className="text-indigo-400 font-bold">Assign Key</span> provided by your professor to initiate the assessment.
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
                  className={`w-full bg-slate-950 px-6 py-5 rounded-2xl border transition-all text-center font-mono text-lg tracking-[0.3em] font-black outline-none placeholder:text-slate-800 placeholder:tracking-normal placeholder:font-bold ${
                    accessError 
                      ? 'border-red-500/50 text-red-400 shadow-lg shadow-red-500/10' 
                      : 'border-slate-800 text-slate-100 focus:border-indigo-500'
                  } ${verifyingQuizLoading ? 'opacity-50 cursor-not-allowed' : ''}`}
                />
                {accessError && (
                  <p className="text-[10px] text-red-400 font-extrabold uppercase tracking-wider mt-3 text-center leading-normal max-w-sm mx-auto">
                    {accessErrorMessage || "Invalid Security Key"}
                  </p>
                )}
              </div>

              <div className="flex gap-4">
                <button
                  disabled={verifyingQuizLoading}
                  onClick={() => setVerifyingQuiz(null)}
                  className="flex-grow py-4 rounded-xl text-xs font-black uppercase tracking-widest bg-slate-800 border border-slate-700 text-slate-500 hover:bg-slate-755 transition-all font-mono disabled:opacity-50"
                >
                  Abort
                </button>
                <button
                  disabled={verifyingQuizLoading}
                  onClick={confirmAccessCode}
                  className="flex-grow py-4 rounded-xl text-xs font-black uppercase tracking-widest bg-indigo-600 text-white hover:bg-indigo-500 transition-all shadow-xl shadow-indigo-600/10 border border-indigo-500/30 font-mono flex items-center justify-center gap-2 min-w-[120px] disabled:opacity-50"
                >
                  {verifyingQuizLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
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