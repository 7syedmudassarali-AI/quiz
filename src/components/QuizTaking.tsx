import { useState, useEffect, useRef } from "react";
import { api } from "../lib/api";
import { offlineStorage } from "../lib/offlineStorage";
import { UserProfile, Quiz, Submission } from "../types";
import { audioActivityDetector, AudioMonitoringState } from "../lib/audioMonitoring";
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
  ShieldAlert,
  RefreshCw,
  CloudUpload,
  Mic,
  MicOff,
  Volume2,
  Lock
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
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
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

  // Audio Monitoring State (Informational Only - Normal conversation is NOT cheating)
  const [audioState, setAudioState] = useState<AudioMonitoringState>("idle");
  const [liveVolume, setLiveVolume] = useState<number>(0);
  const [micPermissionNotice, setMicPermissionNotice] = useState<string | null>(null);
  const [isStartingWithAudio, setIsStartingWithAudio] = useState(false);
  const lastAudioActivityLogRef = useRef<number>(0);

  // Audio monitoring is active only when required by quiz configuration
  const isAudioMonitoringRequired = quiz?.enableAudioMonitoring !== false;
  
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
          const rawQuestions = Array.isArray(data.questions) ? data.questions : [];
          const shuffledQuestions = [...rawQuestions];
          for (let i = shuffledQuestions.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffledQuestions[i], shuffledQuestions[j]] = [shuffledQuestions[j], shuffledQuestions[i]];
          }

          shuffledQuestions.forEach(q => {
            if (q.type === 'mcq' && Array.isArray(q.options) && q.correctOption !== undefined) {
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
          setTimeRemaining((data.durationMinutes || 10) * 60);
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

  const isStartedRef = useRef(isStarted);
  const hasSubmittedRef = useRef(hasSubmitted);

  useEffect(() => {
    isStartedRef.current = isStarted;
  }, [isStarted]);

  useEffect(() => {
    hasSubmittedRef.current = hasSubmitted;
  }, [hasSubmitted]);

  // Security breach detection:
  // Breaches are ONLY detected when student exits from full screen or uses Ctrl+Alt+Delete.
  // Other keys (Windows key, Esc, etc.) do NOT count or trigger breaches.
  useEffect(() => {
    const handleFullscreenChange = () => {
      const inFullscreen = !!document.fullscreenElement;
      setIsFullscreen(inFullscreen);

      if (!inFullscreen && isStartedRef.current && !hasSubmittedRef.current && !isSubmittingRef.current) {
        logViolation("Full Screen Exit", "Student exited full screen mode during active assessment session");
        setKeyBlockedWarning("Security Breach: Full screen exit detected and recorded.");
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isStartedRef.current || hasSubmittedRef.current || isSubmittingRef.current) return;

      // Breaches are ONLY detected when using Ctrl+Alt+Delete
      // Do NOT count or log breaches on Windows, Esc, or any other keys
      const isDelete = e.key === "Delete" || e.code === "Delete";
      if (e.ctrlKey && e.altKey && isDelete) {
        e.preventDefault();
        logViolation("Ctrl+Alt+Delete Pressed", "Attempted system interrupt shortcut (Ctrl+Alt+Delete) during assessment");
        setKeyBlockedWarning("Security Breach: Ctrl+Alt+Delete shortcut detected and recorded.");
        return;
      }
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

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

  // Ensure audio streams and contexts are cleanly stopped when component unmounts
  useEffect(() => {
    return () => {
      audioActivityDetector.stop();
    };
  }, []);

  // Throttled logging for informational audio activity events (NOT a cheating violation)
  const logAudioActivity = (averageVolume: number) => {
    const now = Date.now();
    // Cooldown/throttle: at most once every 60 seconds to prevent excessive Cloudflare D1 writes
    if (now - lastAudioActivityLogRef.current < 60000) {
      return;
    }
    lastAudioActivityLogRef.current = now;

    // Normal audio/conversation is NOT a cheating violation.
    // Record as low-severity informational event in activity logs ONLY.
    // Does NOT alter violations state, does NOT affect score, does NOT show cheating alarms.
    api.logActivity({
      type: "quiz",
      action: "AUDIO_ACTIVITY",
      details: `Microphone audio activity detected during quiz '${quiz?.title || quizId}' (informational indicator only; normal conversation and ambient sounds are not classified as cheating)`,
      userEmail: user.email,
      userRole: "student",
      quizId,
      severity: "info",
      timestamp: now,
      metadata: {
        type: "AUDIO_ACTIVITY",
        severity: "INFO",
        averageVolume
      }
    }).catch(err => console.warn("Background audio activity log error:", err));
  };

  const logViolation = (type: string, customDetails?: string) => {
    const timestamp = Date.now();
    setViolations(prev => [...prev, { type, timestamp }]);
    api.logActivity({
      type: "violation",
      action: type === "mic-permission-denied"
        ? "Microphone Permission Denied"
        : "Lockdown Violation Event",
      details: customDetails || `Proctor integrity event: ${type} during quiz '${quiz?.title || quizId}'`,
      userEmail: user.email,
      userRole: "student",
      quizId,
      severity: "warning",
      timestamp,
      metadata: { type }
    }).catch(err => console.warn("Background activity log error:", err));
  };

  const handleAutoSubmit = () => {
    if (!hasSubmitted) submitQuiz();
  };

  const submitQuiz = async () => {
    if (isSubmitting || hasSubmitted) return;
    setIsSubmitting(true);
    isSubmittingRef.current = true;
    try {
      // Immediately stop audio monitoring and release microphone hardware tracks
      audioActivityDetector.stop();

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

      const violations = violationsRef.current;
      const isBreached = violations.length > 0;
      const finalScore = isBreached ? 0 : score;

      setCalculatedScore({ score: finalScore, total: totalMarks });

      const submissionId = `${quizId}_${user.uid}`;
      const submission: Submission = {
        id: submissionId,
        quizId,
        professorId: quiz?.professorId || "",
        studentId: user.uid,
        studentEmail: user.email,
        answers: answersRef.current,
        submittedAt: Date.now(),
        violations: violations,
        score: finalScore,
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

  const startQuiz = async () => {
    if (isAudioMonitoringRequired) {
      setIsStartingWithAudio(true);
      try {
        await audioActivityDetector.start({
          onAudioActivity: ({ averageVolume }) => {
            // Normal human conversation / audio activity != cheating.
            // Do NOT record as cheating violation.
            // Record as low-severity informational event in activity logs ONLY.
            logAudioActivity(averageVolume);
          },
          onPermissionDenied: (err) => {
            console.warn("Microphone access denied:", err);
            setMicPermissionNotice("Microphone permission was denied. Audio monitoring will remain inactive.");
            setTimeout(() => {
              setMicPermissionNotice(null);
            }, 6000);
          },
          onStateChange: (newState) => {
            setAudioState(newState);
          },
          onVolumeChange: (vol) => {
            setLiveVolume(vol);
          }
        });
      } catch (err) {
        console.error("Audio monitoring setup error:", err);
      } finally {
        setIsStartingWithAudio(false);
      }
    }

    requestFullscreen();
    setIsStarted(true);
  };

  const handleFinish = () => {
    audioActivityDetector.stop();
    onFinish();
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
      <div ref={containerRef} className="h-screen w-screen overflow-hidden flex flex-col items-center justify-center bg-black">
        <Loader2 className="w-12 h-12 animate-spin text-white mb-6" />
        <p className="text-[10px] text-neutral-500 font-bold uppercase tracking-[0.4em]">Initialising Secure Protocol Alpha...</p>
        <div className="mt-12 h-1 w-48 bg-neutral-900 rounded-full overflow-hidden">
           <motion.div 
            initial={{ x: "-100%" }}
            animate={{ x: "100%" }}
            transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
            className="h-full w-1/2 bg-white"
           />
        </div>
      </div>
    );
  }

  if (error || !quiz) {
    return (
      <div ref={containerRef} className="h-screen w-screen overflow-hidden flex flex-col items-center justify-center bg-black p-6">
        <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="bg-neutral-950 p-12 rounded-[2.5rem] shadow-2xl text-center max-w-lg border border-neutral-800">
          <div className="bg-white/10 p-5 rounded-3xl w-24 h-24 flex items-center justify-center mx-auto mb-8 border border-white/20">
            <AlertTriangle className="w-12 h-12 text-white" />
          </div>
          <h2 className="text-3xl font-bold text-white mb-4 tracking-tight">Protocol Sync Failure</h2>
          <p className="text-neutral-400 mb-10 text-sm font-medium leading-relaxed px-6">
            {error || "The requested assessment protocol cannot be retrieved. It may have been de-authorised or the session window has closed."}
          </p>
          <button 
            onClick={handleFinish}
            className="w-full bg-neutral-900 text-white font-bold py-5 rounded-2xl hover:bg-neutral-800 transition-all border border-neutral-700 uppercase tracking-[0.2em] text-[11px] cursor-pointer"
          >
            Abort and Return
          </button>
        </motion.div>
      </div>
    );
  }

  if (hasSubmitted) {
    return (
      <div ref={containerRef} className="min-h-screen w-screen overflow-y-auto flex flex-col items-center justify-center bg-black p-6 py-12">
        <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="bg-neutral-950 p-12 rounded-[3rem] shadow-2xl text-center max-w-md border border-neutral-800">
          <div className="bg-white/10 p-6 rounded-full w-24 h-24 flex items-center justify-center mx-auto mb-8 border border-white/20 shadow-lg shadow-white/5">
            <CheckCircle className="w-12 h-12 text-white" />
          </div>
          <h2 className="text-4xl font-bold text-white mb-2 tracking-tight">Assessment Logged</h2>
          <p className="text-neutral-400 mb-8 text-[11px] uppercase tracking-[0.2em] font-bold px-4">
            {isOffline 
              ? "Saved to local encrypted storage. Pending network sync." 
              : "Secure enterprise-grade submission successful."}
          </p>
          
          {isSyncingOnScreen && (
            <div className="mb-8 p-5 bg-neutral-900 border border-neutral-700 rounded-2xl flex items-center gap-3 text-white text-[11px] font-bold uppercase tracking-wider justify-center">
              <RefreshCw className="w-5 h-5 animate-spin shrink-0 text-white" />
              <span>Internet Connected — Syncing Data to Cloud...</span>
            </div>
          )}

          {!isSyncingOnScreen && isOffline && (
            <div className="mb-8 p-5 bg-neutral-900 border border-neutral-700 rounded-2xl flex items-center gap-3 text-neutral-300 text-[10px] font-bold uppercase tracking-widest justify-center">
              <WifiOff className="w-5 h-5 shrink-0 text-white" />
              <span>OFFLINE: Will auto-submit as soon as internet connects</span>
            </div>
          )}

          {screenSyncSuccess && !isOffline && (
            <div className="mb-8 p-5 bg-neutral-900 border border-white/30 rounded-2xl flex items-center gap-3 text-white text-[11px] font-bold uppercase tracking-wider justify-center">
              <CloudUpload className="w-5 h-5 shrink-0 text-white animate-bounce" />
              <span>Network Restored — Data Uploaded to Cloud Server!</span>
            </div>
          )}
          
          {calculatedScore && (
            <div className="mb-10 p-8 bg-black rounded-[2rem] border border-neutral-800 shadow-inner">
              <p className="text-[10px] text-neutral-500 uppercase font-bold tracking-[0.3em] mb-4">MCQ Performance Metric</p>
              <div className="flex items-center justify-center gap-4">
                <span className="text-6xl font-bold text-white">{calculatedScore.score}</span>
                <span className="text-neutral-700 text-3xl font-light">/</span>
                <span className="text-neutral-400 text-4xl font-bold">{calculatedScore.total}</span>
              </div>
              {violationsRef.current.length > 0 ? (
                <div className="mt-4 p-3 bg-red-950/40 border border-red-500/30 rounded-xl flex items-center justify-center gap-2 text-red-300 text-xs font-semibold">
                  <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
                  <span>Proctoring Breaches Logged ({violationsRef.current.length}) — Marks penalized to 0 until instructor review.</span>
                </div>
              ) : (
                <p className="text-[10px] text-neutral-500 mt-5 italic font-medium uppercase tracking-widest">* Algorithmic & Subjective Review Pending</p>
              )}
            </div>
          )}

          <button 
            onClick={handleFinish}
            className="w-full bg-white text-black font-bold py-5 rounded-2xl hover:bg-neutral-200 transition-all shadow-xl border border-white uppercase tracking-[0.2em] text-[11px] cursor-pointer"
          >
            Return to Command Center
          </button>
        </motion.div>
      </div>
    );
  }

  if (!isStarted) {
    return (
      <div ref={containerRef} className="min-h-screen w-screen overflow-y-auto flex flex-col items-center justify-center bg-black p-4 sm:p-6 py-8 sm:py-12">
        <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="bg-neutral-950 p-6 sm:p-10 rounded-2xl sm:rounded-[3rem] shadow-[0_30px_70px_-15px_rgba(0,0,0,0.5)] text-center max-w-xl border border-neutral-800 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2"></div>
          
          <div className="bg-white/10 p-4 sm:p-5 rounded-2xl w-16 h-16 sm:w-20 sm:h-20 flex items-center justify-center mx-auto mb-4 sm:mb-6 border border-white/20 relative z-10">
            <ShieldCheck className="w-8 h-8 sm:w-10 sm:h-10 text-white" />
          </div>

          <h2 className="text-2xl sm:text-3.5xl font-bold text-white mb-2 sm:mb-3 tracking-tight relative z-10">{quiz.title}</h2>
          <p className="text-neutral-500 text-[10px] font-bold uppercase tracking-[0.25em] mb-6 sm:mb-8 z-10 relative">ID: {quizId}</p>

          <div className="space-y-4 mb-6 sm:mb-8 text-left bg-black p-5 sm:p-7 rounded-xl sm:rounded-[2rem] border border-neutral-800 shadow-inner relative z-10">
            <div className="flex items-start gap-3">
              <div className="w-2 h-2 rounded-full bg-white mt-1.5 shadow-[0_0_10px_rgba(255,255,255,0.5)]"></div>
              <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed"><strong className="text-white uppercase text-[9px] sm:text-[10px] tracking-widest mr-2">Lockdown Mode:</strong> Mandatory fullscreen execution. Any terminal exit or window refocus will be flagged as an integrity breach.</p>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-2 h-2 rounded-full bg-white mt-1.5 shadow-[0_0_10px_rgba(255,255,255,0.5)]"></div>
              <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed"><strong className="text-white uppercase text-[9px] sm:text-[10px] tracking-widest mr-2">Temporal Window:</strong> Precise {quiz.durationMinutes} minute allocation for technical responses.</p>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-2 h-2 rounded-full bg-white mt-1.5 shadow-[0_0_10px_rgba(255,255,255,0.5)]"></div>
              <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed"><strong className="text-white uppercase text-[9px] sm:text-[10px] tracking-widest mr-2">Signal Tracking:</strong> Multi-point visibility monitoring is active for this session.</p>
            </div>
          </div>

          {isAudioMonitoringRequired && (
            <div className="mb-6 sm:mb-8 text-left bg-neutral-900 border border-neutral-700 p-5 rounded-2xl relative z-10 space-y-2">
              <div className="flex items-center gap-2.5 text-white">
                <Mic className="w-4 h-4 text-white shrink-0" />
                <h4 className="text-xs font-bold uppercase tracking-wider">Audio Monitoring Active</h4>
              </div>
              <p className="text-xs text-neutral-200 leading-relaxed font-sans">
                Audio monitoring is enabled for this quiz. The system may detect voice/audio activity during the assessment. Audio is used for activity detection and is not stored as a recording.
              </p>
              <div className="pt-1.5 border-t border-neutral-800 text-[10px] text-neutral-400 italic leading-relaxed flex items-start gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-neutral-400 shrink-0 mt-0.5" />
                <span>
                  Normal conversation and ambient environmental sounds are not classified as cheating. Microphone audio is processed locally in your browser and is never recorded or uploaded.
                </span>
              </div>
            </div>
          )}

          <button 
            onClick={startQuiz}
            disabled={isStartingWithAudio}
            className="w-full bg-white text-black font-bold py-4 sm:py-5 rounded-xl hover:bg-neutral-200 transition-all shadow-xl border border-white uppercase tracking-[0.2em] text-xs sm:text-sm relative z-10 cursor-pointer flex items-center justify-center gap-3 active:scale-[0.98] disabled:opacity-50"
          >
            {isStartingWithAudio ? (
              <>
                <Loader2 className="w-5 h-5 text-black animate-spin" />
                INITIALISING AUDIO MONITOR...
              </>
            ) : (
              <>
                <ShieldCheck className="w-5 h-5 text-black" />
                START QUIZ / INITIATE TERMINAL
              </>
            )}
          </button>
        </motion.div>
      </div>
    );
  }

  const currentQuestion = quiz.questions[currentQuestionIndex];
  const currentAnswer = currentQuestion ? answers[currentQuestion.id] : undefined;
  const hasAnsweredCurrent = currentAnswer !== undefined && currentAnswer !== null && String(currentAnswer).trim() !== "";

  return (
    <div ref={containerRef} className="h-full w-full flex flex-col bg-black overflow-hidden select-none text-neutral-200 font-sans">
      <AnimatePresence>
        {keyBlockedWarning && (
          <motion.div
            initial={{ opacity: 0, y: -50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className="fixed top-24 left-1/2 -translate-x-1/2 z-50 bg-neutral-900 border border-neutral-700 px-6 py-4 rounded-2xl shadow-2xl flex items-center gap-4 max-w-md pointer-events-none"
          >
            <div className="bg-white/10 p-2.5 rounded-xl border border-white/20 text-white">
              <AlertTriangle className="w-5 h-5 animate-bounce" />
            </div>
            <div>
              <h4 className="text-[11px] font-bold text-white uppercase tracking-widest font-mono">Security Override Active</h4>
              <p className="text-xs text-neutral-300 font-medium mt-0.5 leading-relaxed">{keyBlockedWarning}</p>
            </div>
          </motion.div>
        )}

        {micPermissionNotice && (
          <motion.div
            initial={{ opacity: 0, y: -50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className="fixed top-24 left-1/2 -translate-x-1/2 z-50 bg-neutral-900 border border-neutral-700 px-6 py-4 rounded-2xl shadow-2xl flex items-center gap-4 max-w-lg pointer-events-none"
          >
            <div className="bg-white/10 p-2.5 rounded-xl border border-white/20 text-white shrink-0">
              <MicOff className="w-5 h-5 text-white" />
            </div>
            <div>
              <h4 className="text-[11px] font-bold text-white uppercase tracking-widest font-mono">Microphone Inactive</h4>
              <p className="text-xs text-neutral-300 font-medium mt-0.5 leading-relaxed">{micPermissionNotice}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <header className="h-20 bg-black/90 backdrop-blur-xl border-b border-neutral-800 px-6 sm:px-10 flex items-center justify-between shrink-0 z-20">
        <div className="flex items-center gap-4 sm:gap-6">
          <div className="w-10 h-10 sm:w-12 sm:h-12 bg-white text-black rounded-2xl flex items-center justify-center shadow-lg border border-white shrink-0">
             <AlertCircle className="w-6 h-6 sm:w-7 sm:h-7 text-black" />
          </div>
          <div>
            <h1 className="text-xs font-bold tracking-[0.2em] text-white uppercase truncate max-w-[200px] sm:max-w-xs">{quiz.title}</h1>
            <div className="flex items-center gap-3 mt-1.5">
               <span className="w-2 h-2 rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.8)]"></span>
               <p className="text-[10px] text-white font-bold uppercase tracking-[0.15em] hidden sm:block">Lockdown Active</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 sm:gap-8">
           {/* Audio Proctoring Status Badge */}
           {isAudioMonitoringRequired && (
             <div 
               className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-neutral-900 border border-neutral-700 text-xs select-none"
               title="Audio Proctoring Active: Real-time local Web Audio activity detection. No recordings stored. Indicator only (may produce false positives)."
             >
               {audioState === "active" ? (
                 <>
                   <div className="relative flex items-center justify-center">
                     <Mic className="w-3.5 h-3.5 text-white" />
                     <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 bg-white rounded-full animate-ping" />
                   </div>
                   <span className="text-[10px] text-white font-bold tracking-wider uppercase hidden sm:inline">Audio Monitored</span>
                   <div className="w-10 h-1.5 bg-neutral-800 rounded-full overflow-hidden hidden md:block">
                     <div 
                       className="h-full bg-white transition-all duration-150"
                       style={{ width: `${Math.min(100, liveVolume * 2.5)}%` }}
                     />
                   </div>
                 </>
               ) : audioState === "denied" ? (
                 <>
                   <MicOff className="w-3.5 h-3.5 text-neutral-400" />
                   <span className="text-[10px] text-neutral-400 font-bold tracking-wider uppercase">Mic Denied</span>
                 </>
               ) : (
                 <>
                   <Mic className="w-3.5 h-3.5 text-neutral-500" />
                   <span className="text-[10px] text-neutral-400 font-bold tracking-wider uppercase">Audio Standby</span>
                 </>
               )}
             </div>
           )}

           <div className="h-10 w-px bg-neutral-800 hidden sm:block"></div>
           <div className="flex flex-col items-end">
              <span className="text-[9px] text-neutral-500 uppercase tracking-[0.2em] font-bold mb-1.5 italic hidden sm:block">Session Expiry Counter</span>
              <div className="font-mono font-bold text-xl sm:text-2xl leading-none flex items-center gap-2 sm:gap-3 text-white">
                <Clock className={`w-4 h-4 sm:w-5 sm:h-5 ${timeRemaining < 300 ? 'animate-pulse' : ''}`} />
                {formatTime(timeRemaining)}
              </div>
           </div>
           
           {!isFullscreen && (
             <button 
              onClick={requestFullscreen}
              className="hidden lg:flex items-center gap-3 text-[10px] bg-white/10 text-white px-6 py-3 rounded-xl font-bold uppercase tracking-widest border border-white/20 hover:bg-white/20 transition-all font-mono cursor-pointer"
             >
               <Maximize className="w-4 h-4" /> RE-ENGAGE LOCKDOWN
             </button>
           )}
        </div>
      </header>

      {/* Main Content Area */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left: Sidebar (Linear Progress with no backtracking) */}
        <aside className="w-64 bg-neutral-950 border-r border-neutral-800 p-5 flex flex-col overflow-hidden hidden md:flex">
           <div className="mb-6">
             <div className="flex items-center justify-between mb-2 border-b border-neutral-800 pb-2">
               <h3 className="text-[9px] font-bold text-neutral-400 uppercase tracking-[0.2em]">Linear Progress</h3>
               <span className="text-[9px] font-mono font-bold text-neutral-400">Step {currentQuestionIndex + 1}/{quiz.questions.length}</span>
             </div>
             <p className="text-[10px] text-neutral-400 mb-3.5 leading-relaxed font-sans">
               Sequential assessment. You must select an option to advance, and previous questions cannot be revisited.
             </p>
             <div className="grid grid-cols-4 gap-2">
                {quiz.questions.map((_, idx) => {
                  const isCurrent = currentQuestionIndex === idx;
                  const isCompleted = idx < currentQuestionIndex;
                  const isUpcoming = idx > currentQuestionIndex;

                  return (
                    <div
                      key={idx}
                      className={`aspect-square rounded-lg border font-mono text-[11px] font-bold transition-all flex flex-col items-center justify-center select-none ${
                        isCurrent 
                          ? "bg-white border-white text-black shadow-lg scale-105 z-10" 
                          : isCompleted
                            ? "bg-neutral-900 border-neutral-700 text-neutral-300"
                            : "bg-transparent border-neutral-800/80 text-neutral-600"
                      }`}
                      title={
                        isCurrent
                          ? `Question ${idx + 1} (Current • Selection required)`
                          : isCompleted
                            ? `Question ${idx + 1} completed & locked (Cannot return)`
                            : `Question ${idx + 1} upcoming (Locked)`
                      }
                    >
                      <span>{idx < 9 ? `0${idx + 1}` : idx + 1}</span>
                      {isCompleted && (
                        <span className="text-[8px] text-emerald-400 font-sans leading-none mt-0.5 font-bold">✓</span>
                      )}
                      {isUpcoming && (
                        <Lock className="w-2.5 h-2.5 text-neutral-600 mt-0.5" />
                      )}
                    </div>
                  );
                })}
              </div>
           </div>

           <div className="mt-auto p-3.5 rounded-xl bg-neutral-900/60 border border-neutral-800 text-[10px] text-neutral-400 leading-relaxed space-y-1">
             <div className="flex items-center gap-1.5 font-bold text-white uppercase text-[9px] tracking-wider">
               <Lock className="w-3 h-3 text-amber-400" />
               No Backtracking
             </div>
             <p>
               Once you advance to the next step, your answer is sealed and you cannot return to previous questions.
             </p>
           </div>
        </aside>

        {/* Right Content */}
        <section className="flex-1 flex flex-col bg-black overflow-hidden relative">
          <div className="flex-1 overflow-y-auto p-6 md:p-8 relative z-10">
            <div className="max-w-4xl w-full mx-auto">
              <div className="mb-6">
                 <div className="flex items-center gap-3 mb-4 flex-wrap">
                    <span className="px-2.5 py-1 bg-white/10 text-white text-[8px] font-bold rounded-full border border-white/20 uppercase tracking-[0.2em]">
                       {currentQuestion.type === 'code' ? 'Algorithmic Sequence' : currentQuestion.type === 'mcq' ? 'Selective Choice' : 'Analytical Text Response'}
                    </span>
                    <span className="text-neutral-500 text-[9px] font-bold uppercase tracking-[0.2em]">Step {currentQuestionIndex + 1} • {quiz.questions.length}</span>
                    <span className="px-2 py-0.5 bg-neutral-900 text-amber-400 border border-amber-500/30 text-[9px] font-bold rounded uppercase tracking-wider flex items-center gap-1 font-mono">
                       <Lock className="w-2.5 h-2.5 text-amber-400" />
                       No Backtracking
                    </span>
                    <span className="px-2.5 py-1 bg-white/10 text-white text-[9px] font-bold rounded-full border border-white/20 uppercase tracking-widest ml-auto font-mono">
                       {currentQuestion.type === 'mcq' ? '1 Mark' : `${currentQuestion.marks ?? 2} Marks`}
                    </span>
                 </div>
                 
                 {currentQuestion.imageUrl && (
                   <div className="mb-6 rounded-xl border border-neutral-800 bg-neutral-950 p-2 max-w-xl overflow-hidden flex justify-start items-center">
                     <img 
                       src={currentQuestion.imageUrl} 
                       alt="Question reference" 
                       className="max-h-72 w-auto rounded-lg object-contain shadow-2xl border border-neutral-800" 
                       referrerPolicy="no-referrer"
                     />
                   </div>
                 )}
                 <h2 className="text-2xl font-bold text-white tracking-tight leading-normal mb-8">
                   {currentQuestion.text}
                 </h2>
                 
                 <div className="mt-6">
                   {currentQuestion.type === "mcq" && (
                     <div className="grid grid-cols-1 gap-3 max-w-3xl">
                       {currentQuestion.options?.map((opt, oIdx) => (
                         <button
                           key={oIdx}
                           onClick={() => setAnswers(prev => ({ ...prev, [currentQuestion.id]: opt }))}
                           className={`group w-full p-4 px-5 rounded-xl border transition-all flex items-center gap-4 text-left relative overflow-hidden cursor-pointer ${
                             answers[currentQuestion.id] === opt
                               ? "border-white bg-white/10 shadow-lg text-white font-bold"
                               : "border-neutral-800 bg-neutral-950 hover:border-neutral-700 hover:bg-neutral-900 text-neutral-300"
                           }`}
                         >
                           <div className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-all ${
                             answers[currentQuestion.id] === opt ? "border-white bg-white shadow-[0_0_8px_rgba(255,255,255,0.5)]" : "border-neutral-700 bg-black"
                           }`}>
                             {answers[currentQuestion.id] === opt && <div className="w-1.5 h-1.5 bg-black rounded-full" />}
                           </div>
                           <span className={`font-semibold text-sm tracking-tight transition-colors ${answers[currentQuestion.id] === opt ? "text-white" : "text-neutral-300 group-hover:text-white"}`}>{opt}</span>
                         </button>
                       ))}
                     </div>
                   )}

                   {currentQuestion.type === "text" && (
                     <textarea
                       value={answers[currentQuestion.id] || ""}
                       onChange={e => setAnswers(prev => ({ ...prev, [currentQuestion.id]: e.target.value }))}
                       className="w-full h-64 bg-black p-5 rounded-xl border border-neutral-800 focus:border-white outline-none transition-all font-sans text-sm text-white shadow-inner placeholder:text-neutral-700 leading-relaxed"
                       placeholder="Synthesize textual response sequence..."
                     />
                   )}

                   {currentQuestion.type === "code" && (
                     <div className="rounded-xl border border-neutral-800 overflow-hidden shadow-xl bg-black">
                       <div className="h-10 bg-neutral-950 border-b border-neutral-800 flex items-center px-5 justify-between">
                          <div className="flex items-center gap-3">
                             <div className="flex gap-1.5">
                                <div className="w-2.5 h-2.5 rounded-full bg-neutral-700"></div>
                                <div className="w-2.5 h-2.5 rounded-full bg-neutral-700"></div>
                                <div className="w-2.5 h-2.5 rounded-full bg-neutral-700"></div>
                             </div>
                             <span className="text-[9px] text-neutral-500 font-mono tracking-widest uppercase italic font-bold">Secure_Shell.io</span>
                          </div>
                          <div className="flex items-center gap-2">
                             <span className="text-[9px] text-white font-mono uppercase font-bold tracking-widest">Environment: {currentQuestion.language}</span>
                             <div className="h-3 w-px bg-neutral-800 mx-1"></div>
                             <span className="w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_6px_rgba(255,255,255,0.8)]"></span>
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
                            backgroundColor: '#000000',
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
          <footer className="h-16 bg-neutral-950 border-t border-neutral-800 px-6 flex items-center justify-between shrink-0 z-10 shadow-[0_-5px_15px_rgba(0,0,0,0.5)]">
             <div className="flex items-center gap-3">
               <div className="w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.8)] animate-pulse"></div>
               <span className="text-[9px] text-neutral-500 uppercase tracking-[0.2em] font-bold hidden sm:inline">Cloud Sync Static • Secure Encrypted Data Tunnel</span>
             </div>

             <div className="flex items-center gap-4">
                <div className="flex items-center gap-3">
                   {!hasAnsweredCurrent && (
                     <span className="text-[11px] text-amber-400 font-semibold font-sans hidden sm:inline-flex items-center gap-1.5 bg-amber-500/10 border border-amber-500/20 px-3 py-1.5 rounded-lg">
                       <AlertCircle className="w-3.5 h-3.5 text-amber-400" />
                       Please select an option to continue
                     </span>
                   )}

                   {currentQuestionIndex === quiz.questions.length - 1 ? (
                     <button
                       onClick={() => setShowSubmitConfirm(true)}
                       disabled={isSubmitting || !hasAnsweredCurrent}
                       className="px-6 py-2.5 rounded-lg font-bold text-[10px] uppercase tracking-[0.2em] bg-white text-black hover:bg-neutral-200 transition-all shadow-md border border-white flex items-center gap-2 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                       title={!hasAnsweredCurrent ? "Please select an option before submitting" : "Submit assessment"}
                     >
                       {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin text-black" /> : "Submit"}
                     </button>
                   ) : (
                     <button
                       onClick={() => {
                         if (hasAnsweredCurrent) {
                           setCurrentQuestionIndex(i => i + 1);
                         }
                       }}
                       disabled={!hasAnsweredCurrent}
                       className="px-6 py-2.5 rounded-lg font-bold text-[10px] uppercase tracking-[0.2em] bg-white text-black hover:bg-neutral-200 transition-all shadow-md border border-white flex items-center gap-2 group cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                       title={!hasAnsweredCurrent ? "Please select an option before proceeding" : "Confirm answer and advance to next question (Cannot return)"}
                     >
                       Next <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                     </button>
                   )}
                </div>
             </div>
          </footer>
        </section>
      </div>

      {/* Submit Record Confirmation Modal */}
      <AnimatePresence>
        {showSubmitConfirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-neutral-950 border border-neutral-800 p-8 sm:p-10 rounded-3xl max-w-md w-full shadow-2xl text-left"
            >
              <div className="flex items-center gap-4 mb-6">
                <div className="p-3 bg-white/10 border border-white/20 rounded-2xl shrink-0">
                  <ShieldCheck className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-white tracking-tight">Confirm Submission</h3>
                  <p className="text-[10px] text-neutral-400 uppercase tracking-widest font-black mt-0.5">Finalize Assessment Record</p>
                </div>
              </div>

              <p className="text-neutral-300 text-sm mb-6 leading-relaxed">
                Please confirm that you want to submit your record. Once submitted, your responses will be locked and cannot be modified.
              </p>

              <div className="border border-neutral-800 bg-neutral-900/70 p-4 rounded-2xl mb-6 flex items-center justify-between">
                <span className="text-[10px] text-neutral-400 uppercase tracking-wider font-bold">Questions Answered</span>
                <span className="font-mono text-xs font-black text-white">
                  {quiz.questions.filter(q => {
                    const ans = answers[q.id];
                    return ans !== undefined && ans !== null && String(ans).trim() !== "";
                  }).length} / {quiz.questions.length}
                </span>
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setShowSubmitConfirm(false)}
                  className="flex-1 py-3.5 rounded-xl text-[11px] font-black uppercase tracking-widest bg-neutral-900 border border-neutral-800 text-neutral-300 hover:text-white hover:bg-neutral-800 transition-all font-mono disabled:opacity-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    setShowSubmitConfirm(false);
                    submitQuiz();
                  }}
                  className="flex-1 py-3.5 rounded-xl text-[11px] font-black uppercase tracking-widest bg-white text-black hover:bg-neutral-200 transition-all shadow-xl border border-white font-mono flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin text-black" />
                  ) : (
                    "Confirm Submit"
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}