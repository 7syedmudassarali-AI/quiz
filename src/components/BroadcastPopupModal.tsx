import React, { useState, useEffect } from "react";
import { BroadcastNotification, UserProfile } from "../types";
import { api } from "../lib/api";
import { 
  Bell, 
  AlertTriangle, 
  Info, 
  ShieldAlert, 
  GraduationCap, 
  Sparkles, 
  X, 
  CheckCircle, 
  ChevronRight,
  ChevronLeft
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { format } from "date-fns";

interface BroadcastPopupModalProps {
  user: UserProfile;
}

export default function BroadcastPopupModal({ user }: BroadcastPopupModalProps) {
  const [popups, setPopups] = useState<BroadcastNotification[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const fetchPopups = async () => {
      try {
        const notifs = await api.getBroadcastNotifications(user.role);
        // Filter for active notifications with showAsPopup = true
        // Appears every time user logs in / session loads
        const activePopups = notifs.filter(n => n.isActive && n.showAsPopup);

        if (isMounted && activePopups.length > 0) {
          setPopups(activePopups);
          setCurrentIndex(0);
          setIsOpen(true);
        }
      } catch (err) {
        console.error("Failed to load broadcast login popups:", err);
      }
    };

    fetchPopups();
    return () => {
      isMounted = false;
    };
  }, [user.uid, user.role]);

  const handleDismissCurrent = () => {
    if (popups.length === 0) {
      setIsOpen(false);
      return;
    }

    if (currentIndex < popups.length - 1) {
      setCurrentIndex(prev => prev + 1);
    } else {
      setIsOpen(false);
    }
  };

  const handleDismissAll = () => {
    setIsOpen(false);
  };

  if (!isOpen || popups.length === 0) return null;

  const current = popups[currentIndex];
  if (!current) return null;

  const severityConfig = {
    info: {
      border: "border-sky-500/40",
      bg: "bg-sky-950/40",
      badgeBg: "bg-sky-500/20 text-sky-300 border-sky-500/30",
      icon: Info,
      iconColor: "text-sky-400",
      buttonBg: "bg-sky-600 hover:bg-sky-500 text-white shadow-sky-600/20",
      title: "Information Notice"
    },
    warning: {
      border: "border-amber-500/40",
      bg: "bg-amber-950/40",
      badgeBg: "bg-amber-500/20 text-amber-300 border-amber-500/30",
      icon: AlertTriangle,
      iconColor: "text-amber-400",
      buttonBg: "bg-amber-600 hover:bg-amber-500 text-white shadow-amber-600/20",
      title: "System Warning"
    },
    urgent: {
      border: "border-rose-500/40",
      bg: "bg-rose-950/40",
      badgeBg: "bg-rose-500/20 text-rose-300 border-rose-500/30",
      icon: ShieldAlert,
      iconColor: "text-rose-400",
      buttonBg: "bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/20",
      title: "Urgent Priority Broadcast"
    },
    exam: {
      border: "border-indigo-500/40",
      bg: "bg-indigo-950/40",
      badgeBg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30",
      icon: Sparkles,
      iconColor: "text-indigo-400",
      buttonBg: "bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-600/20",
      title: "Academic & Exam Notice"
    }
  };

  const config = severityConfig[current.severity] || severityConfig.info;
  const IconComponent = config.icon;

  const audienceLabel = {
    all: "All Users (Global)",
    student: "Students Only",
    professor: "Professors & Faculty"
  }[current.audience] || "All Users";

  return (
    <AnimatePresence>
      <div 
        id="login-broadcast-modal-backdrop" 
        className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md"
      >
        <motion.div
          id="login-broadcast-modal-card"
          initial={{ opacity: 0, scale: 0.92, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.92, y: 20 }}
          transition={{ type: "spring", duration: 0.4, bounce: 0.15 }}
          className={`w-full max-w-xl bg-slate-900 border ${config.border} rounded-2xl shadow-2xl overflow-hidden flex flex-col`}
        >
          {/* Header Banner */}
          <div className={`p-6 border-b border-slate-800/80 ${config.bg} flex items-start justify-between gap-4`}>
            <div className="flex items-center gap-3.5">
              <div className={`w-12 h-12 rounded-xl bg-slate-900/90 border border-slate-700/80 flex items-center justify-center flex-shrink-0 shadow-inner`}>
                <IconComponent className={`w-6 h-6 ${config.iconColor}`} />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${config.badgeBg}`}>
                    {config.title}
                  </span>
                  <span className="text-[10px] font-semibold text-slate-400 bg-slate-800/80 px-2 py-0.5 rounded-full border border-slate-700">
                    For: {audienceLabel}
                  </span>
                  {popups.length > 1 && (
                    <span className="text-[10px] font-mono text-indigo-400 bg-indigo-500/10 px-2 py-0.5 rounded-full border border-indigo-500/20">
                      {currentIndex + 1} of {popups.length}
                    </span>
                  )}
                </div>
                <h3 className="text-xl font-bold text-slate-100 mt-1.5 leading-tight">
                  {current.title}
                </h3>
              </div>
            </div>

            <button
              id="broadcast-popup-close-btn"
              onClick={handleDismissCurrent}
              className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition-colors flex-shrink-0"
              title="Close notice"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body Content */}
          <div className="p-6 md:p-8 space-y-4 max-h-[60vh] overflow-y-auto">
            <div className="text-slate-300 text-sm md:text-base leading-relaxed whitespace-pre-wrap">
              {current.message}
            </div>

            <div className="pt-4 border-t border-slate-800/60 flex items-center justify-between text-xs text-slate-500">
              <span>
                Posted {format(new Date(current.createdAt), "MMM d, yyyy • h:mm a")}
              </span>
              {current.createdBy && (
                <span>By: {current.createdBy}</span>
              )}
            </div>
          </div>

          {/* Footer Controls */}
          <div className="p-4 md:p-6 bg-slate-950/70 border-t border-slate-800 flex items-center justify-between gap-3">
            {popups.length > 1 ? (
              <button
                id="broadcast-popup-dismiss-all-btn"
                onClick={handleDismissAll}
                className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-slate-200 transition-colors"
              >
                Acknowledge All ({popups.length})
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              {popups.length > 1 && currentIndex > 0 && (
                <button
                  id="broadcast-popup-prev-btn"
                  onClick={() => setCurrentIndex(prev => Math.max(0, prev - 1))}
                  className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-semibold flex items-center gap-1 border border-slate-700 transition-all"
                >
                  <ChevronLeft className="w-4 h-4" /> Prev
                </button>
              )}

              <button
                id="broadcast-popup-acknowledge-btn"
                onClick={handleDismissCurrent}
                className={`px-6 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 shadow-lg ${config.buttonBg}`}
              >
                <CheckCircle className="w-4 h-4" />
                {currentIndex < popups.length - 1 ? "Next Notice" : "I Understand / Continue"}
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
