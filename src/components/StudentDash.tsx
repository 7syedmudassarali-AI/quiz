import { useState, useEffect, useRef } from "react";
import { api, getDynamicAccessCode, calculateEarnedQuizScore } from "../lib/api";
import { offlineStorage } from "../lib/offlineStorage";
import { UserProfile, Quiz, Section, Submission, NavTab } from "../types";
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
  ArrowRight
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
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<{
    syncing: boolean;
    message: string | null;
    type: "success" | "error" | "info" | null;
  }>({ syncing: false, message: null, type: null });
  const [currentTime, setCurrentTime] = useState(Date.now());
  const userRef = useRef(user);
  userRef.current = user;
  const isPollingQuizzesRef = useRef(false);
  const knownQuizDeploymentsRef = useRef<Map<string, number | undefined>>(new Map());
  const autoStandDownInFlightRef = useRef<Set<string>>(new Set());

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
      let resolvedScore = s.score;
      let resolvedTotal = s.totalMCQs;
      const realViolations = (s.violations || []).filter(
        v => v.type !== "audio-voice-activity" && v.type !== "audio-activity" && v.type !== "AUDIO_ACTIVITY"
      );
      if (realViolations.length === 0 && (resolvedScore === 0 || resolvedScore === undefined) && s.gradedScore === undefined) {
        const quiz = quizMap.get(s.quizId);
        if (quiz) {
          const { score: earnedScore, totalMarks } = calculateEarnedQuizScore(quiz, s.answers);
          if (earnedScore > 0) {
            resolvedScore = earnedScore;
            resolvedTotal = totalMarks > 0 ? totalMarks : resolvedTotal;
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
    const timer = setInterval(async () => {
      const now = Date.now();
      setCurrentTime(now);

      for (const quiz of quizzes) {
        if (quiz.isActive && quiz.deployedAt) {
          const elapsed = now - quiz.deployedAt;
          if (elapsed >= 5 * 60 * 1000 && !autoStandDownInFlightRef.current.has(quiz.id)) {
            autoStandDownInFlightRef.current.add(quiz.id);
            try {
              const updatedQuiz = { ...quiz, isActive: false };
              setQuizzes(prev => prev.map(q => q.id === quiz.id ? updatedQuiz : q));
              await api.saveQuiz(updatedQuiz);
            } catch (err) {
              console.error("Auto stand-down failed:", err);
            } finally {
              autoStandDownInFlightRef.current.delete(quiz.id);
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

    // 1. Lightweight Quiz Availability Check (runs every 15 seconds)
    // Does NOT re-download all submissions on every tick; only checks active quizzes relevant to the student.
    const checkQuizAvailability = async () => {
      if (isPollingQuizzesRef.current) return;
      isPollingQuizzesRef.current = true;
      try {
        const availableQuizzes = await api.getAvailableQuizzesForStudent(userRef.current.sections);
        if (!isMounted) return;

        // Detect if a quiz was newly started or re-deployed
        let hasNewlyDeployedQuiz = false;
        const nextDeployments = new Map<string, number | undefined>();
        for (const q of availableQuizzes) {
          nextDeployments.set(q.id, q.deployedAt);
          if (
            !knownQuizDeploymentsRef.current.has(q.id) ||
            knownQuizDeploymentsRef.current.get(q.id) !== q.deployedAt
          ) {
            hasNewlyDeployedQuiz = true;
          }
        }
        knownQuizDeploymentsRef.current = nextDeployments;

        setQuizzes(availableQuizzes);

        // Only refresh student submissions if a quiz was newly deployed/re-deployed
        if (hasNewlyDeployedQuiz) {
          const subData = await api.getSubmissions({ studentId: user.uid });
          if (isMounted) {
            applyStudentSubmissions(subData, availableQuizzes);
          }
        }
      } catch (err) {
        console.error("StudentDash quiz availability polling error:", err);
      } finally {
        isPollingQuizzesRef.current = false;
      }
    };

    // 2. Initial Data Fetch on Mount (fetches available quizzes, cached sections/professors, and current student's submissions)
    const fetchInitialData = async () => {
      try {
        const [qData, sList, subData] = await Promise.all([
          api.getAvailableQuizzesForStudent(userRef.current.sections),
          api.getSections(),
          api.getSubmissions({ studentId: user.uid }),
        ]);

        if (!isMounted) return;

        const initialDeployments = new Map<string, number | undefined>();
        qData.forEach(q => initialDeployments.set(q.id, q.deployedAt));
        knownQuizDeploymentsRef.current = initialDeployments;

        let uList: UserProfile[] = [];
        try {
          const retrievedProfs = await api.getProfessors();
          if (retrievedProfs && isMounted) uList = retrievedProfs;
        } catch (err) {
          console.warn("StudentDash: getProfessors list query limited or unauthorized: ", err);
        }

        if (!isMounted) return;

        setQuizzes(qData);
        setSections(sList);
        setAllUsers(uList);
        setAllSubmissions([]);
        applyStudentSubmissions(subData, qData);
      } catch (err) {
        console.error("StudentDash initial data load error:", err);
      }
    };

    fetchInitialData();

    // Poll for quiz availability and status changes every 15 seconds
    const pollInterval = setInterval(() => {
      checkQuizAvailability();
    }, 15000);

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
        const isWithinFiveMinWindow = (now - latestQuiz.deployedAt) < 5 * 60 * 1000;
        const codeCurrent = getDynamicAccessCode(latestQuiz.id, latestQuiz.deployedAt, now);
        
        if (isWithinFiveMinWindow && entered === codeCurrent) {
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
          className="bg-neutral-900 border border-neutral-700 p-5 rounded-2xl flex items-start gap-4 text-white"
        >
          <WifiOff className="w-6 h-6 shrink-0 mt-0.5 text-white" />
          <div className="flex-1">
            <h4 className="font-bold text-sm tracking-tight text-white">Offline Access Restricted</h4>
            <p className="text-xs text-neutral-300 mt-1 leading-relaxed">{onlineError}</p>
          </div>
          <button 
            onClick={() => setOnlineError(null)}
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
      </div>

      <div className="space-y-6">
        <div className="flex items-center justify-between mb-4 border-b border-neutral-800 pb-3">
          <h3 className="text-xl font-bold text-white tracking-tight">Active Assessments</h3>
          <span className="px-2.5 py-1 bg-white/10 text-white border border-white/20 text-[10px] font-bold uppercase rounded-full">
            Live Runs
          </span>
        </div>

        {quizzes.filter(q => q.isActive && isQuizAccessible(q)).length === 0 ? (
          <div className="bg-neutral-900/50 border-2 border-dashed border-neutral-800 rounded-3xl p-16 text-center">
            <AlertCircle className="w-12 h-12 text-neutral-700 mx-auto mb-4" />
            <h3 className="text-xl font-bold text-neutral-400 tracking-tight">No Active Protocols</h3>
            <p className="text-neutral-500 text-sm mt-1">Contact your professor to release assessment signals.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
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
                        {quiz.isActive && quiz.deployedAt && !hasSubmitted && (
                          <div className="flex flex-col items-end gap-1">
                            <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-neutral-900 text-white text-[10px] font-mono font-bold uppercase tracking-wider rounded-lg border border-neutral-700 shadow-md">
                              <Lock className="w-3.5 h-3.5 text-white" />
                              Requires Key
                            </div>
                          </div>
                        )}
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
                              <div className="bg-neutral-900 px-3 py-1 rounded-lg border border-neutral-700 flex items-center gap-2">
                                <span className="text-[9px] font-bold text-neutral-400 uppercase">Score:</span>
                                <span className="text-xs font-black text-white">{subData.score}/{subData.total}</span>
                              </div>
                            ) : null}
                          </>
                        )}
                      </div>
                    </div>

                    <h3 className="text-xl font-semibold text-white mb-2 line-clamp-1 group-hover:text-neutral-300 transition-colors relative z-10">{quiz.title}</h3>
                    <p className="text-sm text-neutral-400 line-clamp-2 mb-8 h-10 leading-relaxed text-[13px] relative z-10">{quiz.description}</p>

                    <div className="mt-auto space-y-6 relative z-10">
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

                        {quiz.deployedAt && !hasSubmitted && (
                          <span className="text-[11px] font-mono text-white font-bold flex items-center gap-1.5 bg-white/10 px-2.5 py-1 rounded-lg border border-white/20 whitespace-nowrap shrink-0">
                            <Clock className="w-3.5 h-3.5 text-white animate-pulse shrink-0" />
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
                            ? "bg-neutral-900 text-neutral-500 border-neutral-800 cursor-not-allowed" 
                            : "bg-white text-black hover:bg-neutral-200 border-white shadow-xl cursor-pointer active:scale-[0.98]"
                        }`}
                      >
                        {hasSubmitted ? "EXAM COMPLETED" : (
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

            {/* Countdown timer feedback */}
            {verifyingQuiz.deployedAt && (
              <div className="flex items-center justify-between border border-neutral-800 bg-neutral-900 p-4 rounded-2xl mb-6">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-white animate-spin-slow" />
                  <span className="text-[10px] text-neutral-400 uppercase tracking-wider font-bold">Key Validity Countdown (5m Auto-Off)</span>
                </div>
                <div className="font-mono text-sm font-black">
                  {(() => {
                    const remaining = Math.max(0, 5 * 60 * 1000 - (currentTime - (verifyingQuiz.deployedAt || 0)));
                    const mins = Math.floor(remaining / 60000);
                    const secs = Math.floor((remaining % 60000) / 1000);
                    return (
                      <span className="text-white">{mins.toString().padStart(2, '0')}:{secs.toString().padStart(2, '0')}</span>
                    );
                  })()}
                </div>
              </div>
            )}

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