import { useState, useEffect, useRef } from "react";
import { api } from "../lib/api";
import { offlineStorage } from "../lib/offlineStorage";
import { UserProfile, Quiz, Submission } from "../types";
import { 
  Loader2, 
  Clock, 
  AlertTriangle, 
  CheckCircle, 
  ChevronRight,
  Maximize,
  AlertCircle,
  WifiOff,
  ShieldCheck,
  RefreshCw,
  CloudUpload,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface Props {
  quizId: string;
  user: UserProfile;
  onFinish: () => void;
}

const Editor = ({ value, onChange, defaultLanguage }: { value: string, onChange: (val: string) => void, defaultLanguage?: string, [key: string]: any }) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lineNumbersRef = useRef<HTMLDivElement>(null);

  const syncScroll = () => {
    if (textareaRef.current && lineNumbersRef.current) {
      lineNumbersRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  return (
    <div className="flex h-full bg-slate-950 font-mono text-sm relative">
      {/* Code editor line numbers gutter */}
      <div 
        ref={lineNumbersRef}
        className="w-12 bg-slate-950 text-slate-600 select-none text-right pr-3 py-4 border-r border-slate-800 overflow-hidden text-xs leading-6"
      >
        {Array.from({ length: Math.max((value || "").split("\n").length, 30) }).map((_, idx) => (
          <div key={idx} className="h-6 flex items-center justify-end">{idx + 1}</div>
        ))}
      </div>

      {/* Code editor textarea input with scroll synchronization */}
      <div className="flex-1 relative h-full bg-slate-950">
        <textarea
          ref={textareaRef}
          onScroll={syncScroll}
          className="w-full h-full bg-transparent text-slate-100 font-mono p-4 outline-none resize-none leading-6 overflow-y-auto whitespace-pre focus:ring-0 focus:outline-none"
          style={{ tabSize: 4, MozTabSize: 4 }}
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder={`// Write your ${defaultLanguage || 'code'} solution here...`}
          spellCheck={false}
        />
      </div>
    </div>
  );
};

export default function QuizTaking({ quizId, user, onFinish }: Props) {
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [violations, setViolations] = useState<{type: string, timestamp: number}[]>([]);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSubmittingRef = useRef(false);
  const editorTextareaRef = useRef<HTMLTextAreaElement>(null);
  const editorLineNumbersRef = useRef<HTMLDivElement>(null);

  const syncEditorScroll = () => {
    if (editorTextareaRef.current && editorLineNumbersRef.current) {
      editorLineNumbersRef.current.scrollTop = editorTextareaRef.current.scrollTop;
    }
  };
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [keyBlockedWarning, setKeyBlockedWarning] = useState<string | null>(null);
  const [isSyncingOnScreen, setIsSyncingOnScreen] = useState(false);
  const [screenSyncSuccess, setScreenSyncSuccess] = useState(false);
  
  // Track online/offline status
  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // Auto-sync offline submission as soon as internet connection is available on the completion screen
  useEffect(() => {
    if (!hasSubmitted) return;

    let syncInProgress = false;

    const attemptAutoSyncOnScreen = async () => {
      if (syncInProgress) return;
      if (!offlineStorage.hasOfflineSubmissions()) return;

      if (navigator.onLine) {
        syncInProgress = true;
        setIsSyncingOnScreen(true);
        try {
          const res = await offlineStorage.syncOfflineSubmissions(async (sub) => {
            await api.saveSubmission(sub);
          });
          if (res.successCount > 0) {
            setIsOffline(false);
            setScreenSyncSuccess(true);
          }
        } catch (err) {
          console.error("Auto-sync failed on completion screen:", err);
        } finally {
          setIsSyncingOnScreen(false);
          syncInProgress = false;
        }
      }
    };

    // Run immediately when completion screen renders
    attemptAutoSyncOnScreen();

    const handleOnlineSync = () => {
      setIsOffline(false);
      attemptAutoSyncOnScreen();
    };

    window.addEventListener("online", handleOnlineSync);

    // Fast interval check every 1.5 seconds while on this completion screen
    const interval = setInterval(() => {
      if (navigator.onLine && offlineStorage.hasOfflineSubmissions()) {
        attemptAutoSyncOnScreen();
      }
    }, 1500);

    return () => {
      window.removeEventListener("online", handleOnlineSync);
      clearInterval(interval);
    };
  }, [hasSubmitted]);

  useEffect(() => {
    if (keyBlockedWarning) {
      const timer = setTimeout(() => {
        setKeyBlockedWarning(null);
      }, 3500);
      return () => clearTimeout(timer);
    }
  }, [keyBlockedWarning]);
  
  useEffect(() => {
    isSubmittingRef.current = isSubmitting;
  }, [isSubmitting]);

  const [isStarted, setIsStarted] = useState(false);
  const [calculatedScore, setCalculatedScore] = useState<{score: number, total: number} | null>(null);
  
  const containerRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const answersRef = useRef(answers);
  const violationsRef = useRef(violations);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    violationsRef.current = violations;
  }, [violations]);

  useEffect(() => {
    const fetchQuiz = async () => {
      try {
        setError(null);
        setLoading(true);
        const data = await api.getQuiz(quizId);
        if (data) {
          // Shuffle questions
          const shuffledQuestions = [...data.questions];
          for (let i = shuffledQuestions.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffledQuestions[i], shuffledQuestions[j]] = [shuffledQuestions[j], shuffledQuestions[i]];
          }

          shuffledQuestions.forEach(q => {
            if (q.type === 'mcq' && q.options && q.correctOption !== undefined) {
              const correctValue = q.options[q.correctOption];
              const shuffledOptions = [...q.options];
              for (let i = shuffledOptions.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [shuffledOptions[i], shuffledOptions[j]] = [shuffledOptions[j], shuffledOptions[i]];
              }
              q.options = shuffledOptions;
              q.correctOption = shuffledOptions.indexOf(correctValue);
            }
          });

          data.questions = shuffledQuestions;
          setQuiz(data);
          setTimeRemaining(data.durationMinutes * 60);
        } else {
          setError("Protocol Not Found.");
        }
      } catch (err: any) {
        console.error("Fetch quiz error:", err);
        setError("Access Denied.");
      } finally {
        setLoading(false);
      }
    };
    fetchQuiz();
  }, [quizId]);

  // Anti-cheat Listeners
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden" && !isSubmittingRef.current && !hasSubmitted) {
        logViolation("visibility-hidden");
      }
    };
    const handleBlur = () => {
      if (!isSubmittingRef.current && !hasSubmitted) {
        logViolation("window-blur");
      }
    };
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
      if (!document.fullscreenElement && !hasSubmitted && !isSubmittingRef.current) {
        logViolation("fullscreen-exit");
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isStarted || hasSubmitted) return;

      // Escape key (Key code 27)
      if (e.key === "Escape" || e.keyCode === 27) {
        e.preventDefault();
        e.stopPropagation();
        setKeyBlockedWarning("Escape Key Blocked: Exiting lockdown mode is restricted.");
        logViolation("key-escape-press");
        return;
      }

      // Windows / Command / Meta key (Key code 91, 92)
      if (e.key === "Meta" || e.keyCode === 91 || e.keyCode === 92) {
        e.preventDefault();
        e.stopPropagation();
        setKeyBlockedWarning("Windows/System Key Blocked: Operating system navigation is restricted.");
        logViolation("key-system-press");
        return;
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (!isStarted || hasSubmitted) return;

      // Windows / Command / Meta key (Key code 91, 92)
      if (e.key === "Meta" || e.keyCode === 91 || e.keyCode === 92) {
        e.preventDefault();
        e.stopPropagation();
        logViolation("key-system-press");
        return;
      }
    };

    window.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleBlur);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("keyup", handleKeyUp, true);

    return () => {
      window.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", handleBlur);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("keyup", handleKeyUp, true);
    };
  }, [hasSubmitted, isStarted]);

  // Timer
  useEffect(() => {
    if (quiz && timeRemaining > 0 && !hasSubmitted) {
      timerRef.current = setInterval(() => {
        setTimeRemaining(t => {
          if (t <= 1) {
            handleAutoSubmit();
            return 0;
          }
          return t - 1;
        });
      }, 1000);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [quiz, hasSubmitted, timeRemaining]);

  const logViolation = (type: string) => {
    setViolations(prev => [...prev, { type, timestamp: Date.now() }]);
  };

  const handleAutoSubmit = () => {
    if (!hasSubmitted) submitQuiz();
  };

  const submitQuiz = async () => {
    if (isSubmitting || hasSubmitted) return;
    setIsSubmitting(true);
    isSubmittingRef.current = true;
    try {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }

      // Calculate score & total quiz marks
      let score = 0;
      let totalMarks = 0;
      
      quiz?.questions.forEach(q => {
        const qMarks = q.type === "mcq" ? 1 : (q.marks ?? 2);
        totalMarks += qMarks;

        if (q.type === "mcq") {
          const studentAnswer = answersRef.current[q.id];
          const correctOptIndex = q.correctOption;
          const correctValue = q.options && correctOptIndex !== undefined ? q.options[correctOptIndex] : null;
          
          if (studentAnswer === correctValue) {
            score += qMarks;
          }
        }
      });

      if (violationsRef.current.length > 0) {
        score = 0;
      }

      setCalculatedScore({ score, total: totalMarks });

      const submissionId = `${quizId}_${user.uid}`;
      const submission: Submission = {
        id: submissionId,
        quizId,
        professorId: quiz?.professorId || "",
        studentId: user.uid,
        studentEmail: user.email,
        answers: answersRef.current,
        submittedAt: Date.now(),
        violations: violationsRef.current,
        score,
        totalMCQs: totalMarks
      };

      let savedOffline = false;
      if (!navigator.onLine) {
        console.warn("Offline detected. Saving submission in encrypted offline storage...");
        offlineStorage.saveOfflineSubmission(submission);
        savedOffline = true;
      } else {
        try {
          await api.saveSubmission(submission);
          console.log("Online submission successful.");
        } catch (apiErr) {
          console.warn("Failed to write to cloud API. Falling back to encrypted offline storage...", apiErr);
          offlineStorage.saveOfflineSubmission(submission);
          savedOffline = true;
        }
      }

      setIsOffline(savedOffline);
      setHasSubmitted(true);
    } catch (err) {
      console.error("Submission logic error:", err);
      setHasSubmitted(true);
    } finally {
      setIsSubmitting(false);
    }
  };

  const startQuiz = () => {
    requestFullscreen();
    setIsStarted(true);
  };

  const requestFullscreen = () => {
    if (containerRef.current?.requestFullscreen) {
      containerRef.current.requestFullscreen().catch(err => {
        console.error("Fullscreen error", err);
      });
    }
  };

  const formatTime = (seconds: number) => {
    const min = Math.floor(seconds / 60);
    const sec = seconds % 60;
    return `${min}:${sec < 10 ? '0' : ''}${sec}`;
  };

  if (loading) {
    return (
      <div ref={containerRef} className="h-screen w-screen overflow-hidden flex flex-col items-center justify-center bg-slate-950">
        <Loader2 className="w-12 h-12 animate-spin text-indigo-400 mb-6" />
        <p className="text-[10px] text-slate-500 font-bold uppercase tracking-[0.4em]">Initialising Secure Protocol Alpha...</p>
        <div className="mt-12 h-1 w-48 bg-slate-900 rounded-full overflow-hidden">
           <motion.div 
            initial={{ x: "-100%" }}
            animate={{ x: "100%" }}
            transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
            className="h-full w-1/2 bg-indigo-500"
           />
        </div>
      </div>
    );
  }

  if (error || !quiz) {
    return (
      <div ref={containerRef} className="h-screen w-screen overflow-hidden flex flex-col items-center justify-center bg-slate-950 p-6">
        <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="bg-slate-900 p-12 rounded-[2.5rem] shadow-2xl text-center max-w-lg border border-slate-800">
          <div className="bg-red-500/10 p-5 rounded-3xl w-24 h-24 flex items-center justify-center mx-auto mb-8 border border-red-500/20">
            <AlertTriangle className="w-12 h-12 text-red-500" />
          </div>
          <h2 className="text-3xl font-bold text-slate-100 mb-4 tracking-tight">Protocol Sync Failure</h2>
          <p className="text-slate-400 mb-10 text-sm font-medium leading-relaxed px-6">
            {error || "The requested assessment protocol cannot be retrieved. It may have been de-authorised or the session window has closed."}
          </p>
          <button 
            onClick={onFinish}
            className="w-full bg-slate-800 text-slate-100 font-bold py-5 rounded-2xl hover:bg-slate-700 transition-all border border-slate-700 uppercase tracking-[0.2em] text-[11px]"
          >
            Abort and Return
          </button>
        </motion.div>
      </div>
    );
  }

  if (hasSubmitted) {
    return (
      <div ref={containerRef} className="min-h-screen w-screen overflow-y-auto flex flex-col items-center justify-center bg-slate-950 p-6 py-12">
        <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="bg-slate-900 p-12 rounded-[3rem] shadow-2xl text-center max-w-md border border-slate-800">
          <div className="bg-emerald-500/10 p-6 rounded-full w-24 h-24 flex items-center justify-center mx-auto mb-8 border border-emerald-500/20 shadow-[0_0_40px_rgba(16,185,129,0.1)]">
            <CheckCircle className="w-12 h-12 text-emerald-500" />
          </div>
          <h2 className="text-4xl font-bold text-slate-100 mb-2 tracking-tight">Assessment Logged</h2>
          <p className="text-slate-500 mb-8 text-[11px] uppercase tracking-[0.2em] font-bold px-4">
            {isOffline 
              ? "Saved to local encrypted storage. Pending network sync." 
              : "Secure enterprise-grade submission successful."}
          </p>
          
          {isSyncingOnScreen && (
            <div className="mb-8 p-5 bg-indigo-500/10 border border-indigo-500/30 rounded-2xl flex items-center gap-3 text-indigo-400 text-[11px] font-bold uppercase tracking-wider justify-center">
              <RefreshCw className="w-5 h-5 animate-spin shrink-0 text-indigo-400" />
              <span>Internet Connected — Syncing Data to Cloud...</span>
            </div>
          )}

          {!isSyncingOnScreen && isOffline && (
            <div className="mb-8 p-5 bg-yellow-500/5 border border-yellow-500/20 rounded-2xl flex items-center gap-3 text-yellow-400 text-[10px] font-bold uppercase tracking-widest justify-center">
              <WifiOff className="w-5 h-5 shrink-0" />
              <span>OFFLINE: Will auto-submit as soon as internet connects</span>
            </div>
          )}

          {screenSyncSuccess && !isOffline && (
            <div className="mb-8 p-5 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl flex items-center gap-3 text-emerald-400 text-[11px] font-bold uppercase tracking-wider justify-center">
              <CloudUpload className="w-5 h-5 shrink-0 text-emerald-400 animate-bounce" />
              <span>Network Restored — Data Uploaded to Cloud Server!</span>
            </div>
          )}
          
          {calculatedScore && (
            <div className="mb-10 p-8 bg-slate-950 rounded-[2rem] border border-slate-800 shadow-inner">
              <p className="text-[10px] text-slate-500 uppercase font-bold tracking-[0.3em] mb-4">MCQ Performance Metric</p>
              <div className="flex items-center justify-center gap-4">
                <span className="text-6xl font-bold text-slate-100">{calculatedScore.score}</span>
                <span className="text-slate-700 text-3xl font-light">/</span>
                <span className="text-slate-400 text-4xl font-bold">{calculatedScore.total}</span>
              </div>
              <p className="text-[10px] text-slate-600 mt-5 italic font-medium uppercase tracking-widest">* Algorithmic & Subjective Review Pending</p>
            </div>
          )}

          <button 
            onClick={onFinish}
            className="w-full bg-indigo-600 text-white font-bold py-5 rounded-2xl hover:bg-indigo-500 transition-all shadow-xl shadow-indigo-600/20 border border-indigo-500/30 uppercase tracking-[0.2em] text-[11px]"
          >
            Return to Command Center
          </button>
        </motion.div>
      </div>
    );
  }

  if (!isStarted) {
    return (
      <div ref={containerRef} className="min-h-screen w-screen overflow-y-auto flex flex-col items-center justify-center bg-slate-950 p-4 sm:p-6 py-8 sm:py-12">
        <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="bg-slate-900 p-6 sm:p-10 rounded-2xl sm:rounded-[3rem] shadow-[0_30px_70px_-15px_rgba(0,0,0,0.5)] text-center max-w-xl border border-slate-800 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-600/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2"></div>
          
          <div className="bg-indigo-500/10 p-4 sm:p-5 rounded-2xl w-16 h-16 sm:w-20 sm:h-20 flex items-center justify-center mx-auto mb-4 sm:mb-6 border border-indigo-500/20 relative z-10">
            <ShieldCheck className="w-8 h-8 sm:w-10 sm:h-10 text-indigo-400" />
          </div>

          <h2 className="text-2xl sm:text-3.5xl font-bold text-slate-100 mb-2 sm:mb-3 tracking-tight relative z-10">{quiz.title}</h2>
          <p className="text-slate-500 text-[10px] font-bold uppercase tracking-[0.25em] mb-6 sm:mb-8 z-10 relative">ID: {quizId}</p>

          <div className="space-y-4 mb-6 sm:mb-8 text-left bg-slate-950 p-5 sm:p-7 rounded-xl sm:rounded-[2rem] border border-slate-800/50 shadow-inner relative z-10">
            <div className="flex items-start gap-3">
              <div className="w-2 h-2 rounded-full bg-indigo-500 mt-1.5 shadow-[0_0_10px_rgba(99,102,241,0.5)]"></div>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed"><strong className="text-slate-200 uppercase text-[9px] sm:text-[10px] tracking-widest mr-2">Lockdown Mode:</strong> Mandatory fullscreen execution. Any terminal exit or window refocus will be flagged as an integrity breach.</p>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-2 h-2 rounded-full bg-indigo-500 mt-1.5 shadow-[0_0_10px_rgba(99,102,241,0.5)]"></div>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed"><strong className="text-slate-200 uppercase text-[9px] sm:text-[10px] tracking-widest mr-2">Temporal Window:</strong> Precise {quiz.durationMinutes} minute allocation for technical responses.</p>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-2 h-2 rounded-full bg-indigo-500 mt-1.5 shadow-[0_0_10px_rgba(99,102,241,0.5)]"></div>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed"><strong className="text-slate-200 uppercase text-[9px] sm:text-[10px] tracking-widest mr-2">Signal Tracking:</strong> Multi-point visibility monitoring is active for this session.</p>
            </div>
          </div>

          <button 
            onClick={startQuiz}
            className="w-full bg-indigo-600 text-white font-bold py-4 sm:py-5 rounded-xl hover:bg-indigo-500 transition-all shadow-xl shadow-indigo-600/30 border border-indigo-500 uppercase tracking-[0.2em] text-xs sm:text-sm relative z-10 cursor-pointer flex items-center justify-center gap-3"
          >
            <ShieldCheck className="w-5 h-5 text-indigo-200" />
            START QUIZ / INITIATE TERMINAL
          </button>
        </motion.div>
      </div>
    );
  }

  const currentQuestion = quiz.questions[currentQuestionIndex];

  return (
    <div ref={containerRef} className="h-full w-full flex flex-col bg-slate-950 overflow-hidden select-none text-slate-200 font-sans">
      <AnimatePresence>
        {keyBlockedWarning && (
          <motion.div
            initial={{ opacity: 0, y: -50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className="fixed top-24 left-1/2 -translate-x-1/2 z-50 bg-red-950/95 backdrop-blur-xl border border-red-500/30 px-6 py-4 rounded-2xl shadow-2xl shadow-red-950/50 flex items-center gap-4 max-w-md pointer-events-none"
          >
            <div className="bg-red-500/20 p-2.5 rounded-xl border border-red-500/30 text-red-400">
              <AlertTriangle className="w-5 h-5 animate-bounce" />
            </div>
            <div>
              <h4 className="text-[11px] font-bold text-red-400 uppercase tracking-widest font-mono">Security Override Active</h4>
              <p className="text-xs text-slate-300 font-medium mt-0.5 leading-relaxed">{keyBlockedWarning}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <header className="h-20 bg-slate-900/50 backdrop-blur-xl border-b border-slate-800 px-10 flex items-center justify-between shrink-0 z-20">
        <div className="flex items-center gap-6">
          <div className="w-12 h-12 bg-indigo-600 rounded-2xl flex items-center justify-center shadow-lg shadow-indigo-600/20 border border-indigo-500/30">
             <AlertCircle className="w-7 h-7 text-white" />
          </div>
          <div>
            <h1 className="text-xs font-bold tracking-[0.2em] text-slate-100 uppercase">{quiz.title}</h1>
            <div className="flex items-center gap-3 mt-1.5">
               <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse shadow-[0_0_8px_rgba(239,68,68,0.5)]"></span>
               <p className="text-[10px] text-red-400 font-bold uppercase tracking-[0.15em]">Lockdown Active</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-10">
           <div className="h-10 w-px bg-slate-800 hidden sm:block"></div>
           <div className="flex flex-col items-end">
              <span className="text-[9px] text-slate-500 uppercase tracking-[0.2em] font-bold mb-1.5 italic">Session Expiry Counter</span>
              <div className={`font-mono font-bold text-2xl leading-none flex items-center gap-3 ${timeRemaining < 300 ? 'text-red-400' : 'text-slate-100'}`}>
                <Clock className={`w-5 h-5 ${timeRemaining < 300 ? 'animate-pulse' : ''}`} />
                {formatTime(timeRemaining)}
              </div>
           </div>
           
           {!isFullscreen && (
             <button 
              onClick={requestFullscreen}
              className="hidden lg:flex items-center gap-3 text-[10px] bg-red-500/10 text-red-400 px-6 py-3 rounded-xl font-bold uppercase tracking-widest border border-red-500/20 hover:bg-red-500/20 transition-all font-mono"
             >
               <Maximize className="w-4 h-4" /> RE-ENGAGE LOCKDOWN
             </button>
           )}
        </div>
      </header>

      {/* Main Content Area */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left: Sidebar */}
        <aside className="w-64 bg-slate-900/30 border-r border-slate-800 p-5 flex flex-col overflow-hidden hidden md:flex">
           <div className="mb-6">
             <h3 className="text-[9px] font-bold text-slate-500 uppercase tracking-[0.2em] mb-4 border-b border-slate-800 pb-2">Terminal Progress</h3>
             <div className="grid grid-cols-4 gap-2">
                {quiz.questions.map((_, idx) => (
                  <button
                    key={idx}
                    onClick={() => setCurrentQuestionIndex(idx)}
                    className={`aspect-square rounded-lg border font-mono text-[11px] font-bold transition-all flex items-center justify-center ${
                      currentQuestionIndex === idx 
                        ? "bg-indigo-600 border-indigo-400 text-white shadow-lg shadow-indigo-600/20 scale-105 z-10" 
                        : answers[quiz.questions[idx].id]
                          ? "bg-slate-800 border-slate-700 text-indigo-400"
                          : "bg-transparent border-slate-800 text-slate-600 hover:border-slate-700 hover:bg-slate-900/50"
                    }`}
                  >
                    {idx < 9 ? `0${idx + 1}` : idx + 1}
                  </button>
                ))}
             </div>
           </div>
           
           {violations.length > 0 && (
             <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mt-auto p-4 bg-red-500/5 rounded-xl border border-red-500/20 shadow-lg relative overflow-hidden">
                <div className="absolute top-0 right-0 w-16 h-16 bg-red-500/10 rounded-full blur-xl -translate-y-1/2 translate-x-1/2"></div>
                <div className="flex items-center gap-2 text-red-500 font-bold text-[9px] mb-2 uppercase tracking-widest">
                  <AlertTriangle className="w-4 h-4" />
                  Security Breach
                </div>
                <p className="text-[10px] text-red-400/80 leading-relaxed font-bold tracking-tight">Violation event {violations.length}/3 recorded. Signal stability compromised.</p>
             </motion.div>
           )}
        </aside>

        {/* Right Content */}
        <section className="flex-1 flex flex-col bg-slate-950 overflow-hidden relative">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(99,102,241,0.05),transparent_70%)] pointer-events-none"></div>
          
          <div className="flex-1 overflow-y-auto p-6 md:p-8 relative z-10">
            <div className="max-w-4xl w-full mx-auto">
              <div className="mb-6">
                 <div className="flex items-center gap-3 mb-4 flex-wrap">
                    <span className="px-2.5 py-1 bg-indigo-500/10 text-indigo-400 text-[8px] font-bold rounded-full border border-indigo-500/20 uppercase tracking-[0.2em]">
                       {currentQuestion.type === 'code' ? 'Algorithmic Sequence' : currentQuestion.type === 'mcq' ? 'Selective Choice' : 'Analytical Text Response'}
                    </span>
                    <span className="text-slate-600 text-[9px] font-bold uppercase tracking-[0.2em]">Step {currentQuestionIndex + 1} • {quiz.questions.length}</span>
                    <span className="px-2.5 py-1 bg-amber-500/10 text-amber-400 text-[9px] font-bold rounded-full border border-amber-500/20 uppercase tracking-widest ml-auto font-mono">
                       {currentQuestion.type === 'mcq' ? '1 Mark' : `${currentQuestion.marks ?? 2} Marks`}
                    </span>
                 </div>
                 
                 {currentQuestion.imageUrl && (
                   <div className="mb-6 rounded-xl border border-slate-800 bg-slate-900/30 p-2 max-w-xl overflow-hidden flex justify-start items-center">
                     <img 
                       src={currentQuestion.imageUrl} 
                       alt="Question reference" 
                       className="max-h-72 w-auto rounded-lg object-contain shadow-2xl border border-slate-800" 
                       referrerPolicy="no-referrer"
                     />
                   </div>
                 )}
                 <h2 className="text-2xl font-bold text-slate-100 tracking-tight leading-normal mb-8">
                   {currentQuestion.text}
                 </h2>
                 
                 <div className="mt-6">
                   {currentQuestion.type === "mcq" && (
                     <div className="grid grid-cols-1 gap-3 max-w-3xl">
                       {currentQuestion.options?.map((opt, oIdx) => (
                         <button
                           key={oIdx}
                           onClick={() => setAnswers(prev => ({ ...prev, [currentQuestion.id]: opt }))}
                           className={`group w-full p-4 px-5 rounded-xl border transition-all flex items-center gap-4 text-left relative overflow-hidden ${
                             answers[currentQuestion.id] === opt
                               ? "border-indigo-500 bg-indigo-500/5 shadow-lg shadow-indigo-600/5"
                               : "border-slate-800 bg-slate-900 hover:border-slate-600 hover:bg-slate-800"
                           }`}
                         >
                           {answers[currentQuestion.id] === opt && (
                             <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-600/10 rounded-full blur-2xl -translate-y-1/2 translate-x-1/2"></div>
                           )}
                           
                           <div className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-all ${
                             answers[currentQuestion.id] === opt ? "border-indigo-400 bg-indigo-500 shadow-[0_0_10px_rgba(99,102,241,0.3)]" : "border-slate-700 bg-slate-950"
                           }`}>
                             {answers[currentQuestion.id] === opt && <div className="w-1.5 h-1.5 bg-white rounded-full" />}
                           </div>
                           <span className={`font-semibold text-sm tracking-tight transition-colors ${answers[currentQuestion.id] === opt ? "text-slate-100" : "text-slate-400 group-hover:text-slate-200"}`}>{opt}</span>
                         </button>
                       ))}
                     </div>
                   )}

                   {currentQuestion.type === "text" && (
                     <textarea
                       value={answers[currentQuestion.id] || ""}
                       onChange={e => setAnswers(prev => ({ ...prev, [currentQuestion.id]: e.target.value }))}
                       className="w-full h-64 bg-slate-950 p-5 rounded-xl border border-slate-800 focus:border-indigo-500 outline-none transition-all font-sans text-sm text-slate-100 shadow-inner placeholder:text-slate-800 leading-relaxed"
                       placeholder="Synthesize textual response sequence..."
                     />
                   )}

                   {currentQuestion.type === "code" && (
                     <div className="rounded-xl border border-slate-800 overflow-hidden shadow-xl bg-slate-950">
                       <div className="h-10 bg-slate-900 border-b border-slate-800 flex items-center px-5 justify-between">
                          <div className="flex items-center gap-3">
                             <div className="flex gap-1.5">
                                <div className="w-2.5 h-2.5 rounded-full bg-slate-700"></div>
                                <div className="w-2.5 h-2.5 rounded-full bg-slate-700"></div>
                                <div className="w-2.5 h-2.5 rounded-full bg-slate-700"></div>
                             </div>
                             <span className="text-[9px] text-slate-500 font-mono tracking-widest uppercase italic font-bold">Secure_Shell.io</span>
                          </div>
                          <div className="flex items-center gap-2">
                             <span className="text-[9px] text-indigo-400 font-mono uppercase font-bold tracking-widest">Environment: {currentQuestion.language}</span>
                             <div className="h-3 w-px bg-slate-800 mx-1"></div>
                             <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.4)]"></span>
                          </div>
                       </div>
                       <div className="h-[380px]" id="code-editor-container-id">
                        <Editor
                          height="100%"
                          defaultLanguage={currentQuestion.language || "javascript"}
                          theme="vs-dark"
                          value={answers[currentQuestion.id] || ""}
                          onChange={(val) => setAnswers(prev => ({ ...prev, [currentQuestion.id]: val }))}
                          options={{
                            minimap: { enabled: false },
                            fontSize: 13,
                            lineNumbers: "on",
                            roundedSelection: true,
                            scrollBeyondLastLine: false,
                            automaticLayout: true,
                            padding: { top: 15 },
                            backgroundColor: '#020617',
                            cursorStyle: 'block',
                            lineHeight: 20,
                          }}
                        />
                       </div>
                     </div>
                   )}
                 </div>
              </div>
            </div>
          </div>

          {/* Sticky Footer */}
          <footer className="h-16 bg-slate-900 border-t border-slate-800 px-6 flex items-center justify-between shrink-0 z-10 shadow-[0_-5px_15px_rgba(0,0,0,0.2)]">
             <div className="flex items-center gap-3">
               <div className="w-1.5 h-1.5 rounded-full bg-indigo-500 shadow-[0_0_8px_rgba(99,102,241,0.5)] animate-pulse"></div>
               <span className="text-[9px] text-slate-500 uppercase tracking-[0.2em] font-bold">Cloud Sync Static • Secure Encrypted Data Tunnel</span>
             </div>

             <div className="flex items-center gap-4">
                <div className="flex gap-3">
                   <button
                     disabled={currentQuestionIndex === 0}
                     onClick={() => setCurrentQuestionIndex(i => i - 1)}
                     className="px-5 py-2.5 rounded-lg font-bold text-[10px] uppercase tracking-widest bg-slate-950 text-slate-400 hover:bg-slate-800 transition-all disabled:opacity-20 border border-slate-800 cursor-pointer"
                   >
                     Previous
                   </button>

                   {currentQuestionIndex === quiz.questions.length - 1 ? (
                     <button
                       onClick={submitQuiz}
                       disabled={isSubmitting}
                       className="px-6 py-2.5 rounded-lg font-bold text-[10px] uppercase tracking-[0.2em] bg-indigo-600 text-white hover:bg-indigo-500 transition-all shadow-md shadow-indigo-600/25 border border-indigo-500/25 flex items-center gap-2 cursor-pointer"
                     >
                       {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Submit"}
                     </button>
                   ) : (
                     <button
                       onClick={() => setCurrentQuestionIndex(i => i + 1)}
                       className="px-6 py-2.5 rounded-lg font-bold text-[10px] uppercase tracking-[0.2em] bg-slate-100 text-slate-900 hover:bg-white transition-all shadow-md border border-white flex items-center gap-2 group cursor-pointer"
                     >
                       Next <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                     </button>
                   )}
                </div>
             </div>
          </footer>
        </section>
      </div>
    </div>
  );
}