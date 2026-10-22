import React, { useState } from "react";
import { GraduationCap, Users, ArrowRight, Loader2, LogOut, CheckCircle2 } from "lucide-react";
import { motion } from "motion/react";
import DeveloperFooter from "./DeveloperFooter";

interface Props {
  pendingUser: {
    uid: string;
    email: string;
    displayName: string;
    photoURL?: string;
  };
  onComplete: (role: "professor" | "student") => Promise<void>;
  onCancel: () => Promise<void>;
}

export default function RoleSelection({ pendingUser, onComplete, onCancel }: Props) {
  const [selectedRole, setSelectedRole] = useState<"professor" | "student">("student");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleConfirm = async () => {
    try {
      setLoading(true);
      setError(null);
      await onComplete(selectedRole);
    } catch (err: any) {
      console.error("Failed to set role:", err);
      setError(err?.message || "Failed to initialize account. Please try again.");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-screen overflow-y-auto flex flex-col items-center justify-center bg-slate-950 p-4 sm:p-6 md:p-10 font-sans relative selection:bg-white selection:text-black">
      {/* Background Video and Overlays */}
      <div className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none z-0">
        <video
          autoPlay
          loop
          muted
          playsInline
          poster="/videos/particles-fog-poster.jpg"
          className="absolute inset-0 w-full h-full object-cover scale-105 opacity-40"
        >
          <source src="/videos/particles-fog.mp4" type="video/mp4" />
          <source src="https://cdn.pixabay.com/video/2023/10/01/183140-870151796_medium.mp4" type="video/mp4" />
        </video>
        <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-[2px]"></div>
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-slate-950/80"></div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="w-full max-w-xl bg-black/40 backdrop-blur-xl border border-white/30 rounded-3xl p-6 sm:p-8 shadow-2xl relative z-10 my-auto flex flex-col space-y-6"
      >
        {/* Header with UET Branding */}
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-white/30 shadow-xl bg-black/60 p-1 flex items-center justify-center mb-1">
            <img
              src="https://lh3.googleusercontent.com/a/ACg8ocLYBgnKRXcgGVhrwhymVlJD15MOSsLKAG_3fYaT7HxysYIq2Jw=s432-c-no"
              alt="UET Logo"
              className="w-full h-full object-contain rounded-full"
            />
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight uppercase">
            Choose Your Account Role
          </h2>
          <p className="text-xs text-neutral-400 max-w-sm">
            You have signed in with Google. Select how you will be participating in the UET Quiz Platform.
          </p>
        </div>

        {/* Authenticated Google Account Info Card */}
        <div className="flex items-center gap-3 p-3 bg-neutral-900/80 border border-neutral-800 rounded-2xl">
          {pendingUser.photoURL ? (
            <img
              src={pendingUser.photoURL}
              alt={pendingUser.displayName}
              className="w-10 h-10 rounded-xl object-cover border border-white/20 shrink-0"
            />
          ) : (
            <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center font-bold text-white shrink-0">
              {pendingUser.displayName?.[0] || pendingUser.email[0].toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-white truncate">{pendingUser.displayName || "Google User"}</p>
            <p className="text-[11px] text-neutral-400 font-mono truncate">{pendingUser.email}</p>
          </div>
          <span className="px-2 py-0.5 rounded text-[9px] font-mono font-bold bg-white/10 text-white border border-white/20 shrink-0">
            Google Verified
          </span>
        </div>

        {/* Role Selection Options */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* Professor Card */}
          <div
            onClick={() => setSelectedRole("professor")}
            className={`p-4 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between relative group ${
              selectedRole === "professor"
                ? "bg-white/10 border-white shadow-[0_0_25px_rgba(255,255,255,0.2)]"
                : "bg-neutral-900/40 border-neutral-800 hover:border-neutral-600 hover:bg-neutral-900/60"
            }`}
          >
            {selectedRole === "professor" && (
              <div className="absolute top-3 right-3 text-white">
                <CheckCircle2 className="w-4 h-4 text-white" />
              </div>
            )}
            <div>
              <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center text-white mb-3 group-hover:scale-105 transition-transform">
                <GraduationCap className="w-5 h-5 text-white" />
              </div>
              <h3 className="text-sm font-bold text-white uppercase tracking-tight">Professor / Faculty</h3>
              <p className="text-[11px] text-neutral-300 mt-1 leading-relaxed">
                Create quizzes, manage academic sections, monitor live assessments, and evaluate student marks.
              </p>
            </div>
            <div className="pt-3 mt-3 border-t border-white/10">
              <span className="text-[10px] font-mono font-semibold text-neutral-400">
                Course Instructor Access
              </span>
            </div>
          </div>

          {/* Student Card */}
          <div
            onClick={() => setSelectedRole("student")}
            className={`p-4 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between relative group ${
              selectedRole === "student"
                ? "bg-white/10 border-white shadow-[0_0_25px_rgba(255,255,255,0.2)]"
                : "bg-neutral-900/40 border-neutral-800 hover:border-neutral-600 hover:bg-neutral-900/60"
            }`}
          >
            {selectedRole === "student" && (
              <div className="absolute top-3 right-3 text-white">
                <CheckCircle2 className="w-4 h-4 text-white" />
              </div>
            )}
            <div>
              <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center text-white mb-3 group-hover:scale-105 transition-transform">
                <Users className="w-5 h-5 text-white" />
              </div>
              <h3 className="text-sm font-bold text-white uppercase tracking-tight">Student / Candidate</h3>
              <p className="text-[11px] text-neutral-300 mt-1 leading-relaxed">
                Take assessments in secure lockdown mode, submit responses, track grades, and receive feedback.
              </p>
            </div>
            <div className="pt-3 mt-3 border-t border-white/10">
              <span className="text-[10px] font-mono font-semibold text-neutral-400">
                Exam Candidate Access
              </span>
            </div>
          </div>
        </div>

        {error && (
          <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-400 rounded-xl text-xs font-medium">
            {error}
          </div>
        )}

        {/* Action Buttons */}
        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={handleConfirm}
            disabled={loading}
            className="w-full bg-white hover:bg-neutral-200 text-black font-black py-3 px-5 rounded-xl transition-all shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 text-xs uppercase tracking-wider"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-black" />
                <span>Configuring Profile...</span>
              </>
            ) : (
              <>
                <span>Continue as {selectedRole === "professor" ? "Professor" : "Student"}</span>
                <ArrowRight className="w-4 h-4 text-black" />
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="w-full bg-transparent hover:bg-neutral-900 text-neutral-400 hover:text-white font-medium py-2 px-4 rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer text-xs"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Cancel & Sign Out</span>
          </button>
        </div>

        <DeveloperFooter variant="login" />
      </motion.div>
    </div>
  );
}
