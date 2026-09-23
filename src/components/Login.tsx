import React, { useState } from "react";
import { 
  auth, 
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail
} from "../lib/firebase";
import { api } from "../lib/api";
import { UserProfile } from "../types";
import { motion, AnimatePresence } from "motion/react";
import { GraduationCap, Mail, Loader2, Lock, ArrowRight, AlertTriangle, Key } from "lucide-react";

const ADMIN_EMAIL = "7syedmudassarali@gmail.com";
const ADMIN_INITIAL_PASS = "123456"; 

export default function Login() {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);

  const handleResetPassword = async () => {
    if (!email) {
      setError("Please enter your email address first.");
      return;
    }
    try {
      setLoading(true);
      setError(null);
      await sendPasswordResetEmail(auth, email);
      setResetSent(true);
    } catch (err: any) {
      setError("Reset Failed: " + (err.message || "Account not found or network error."));
    } finally {
      setLoading(false);
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;

    const emailTrimmed = email.trim();

    try {
      setLoading(true);
      setError(null);

      let userCredential;
      if (isLogin) {
        try {
          userCredential = await signInWithEmailAndPassword(auth, emailTrimmed, password);
        } catch (loginErr: any) {
          // AUTO-INITIALIZE ADMIN: If login fails for the owner using the defined initial credentials, 
          // we attempt to create the account automatically for a seamless first-time experience.
          if (
            emailTrimmed.toLowerCase() === ADMIN_EMAIL.toLowerCase() && 
            password === ADMIN_INITIAL_PASS &&
            (loginErr.code === "auth/invalid-credential" || loginErr.code === "auth/user-not-found")
          ) {
            console.log("Initializing root admin...");
            userCredential = await createUserWithEmailAndPassword(auth, emailTrimmed, password);
          } else {
            throw loginErr;
          }
        }
      } else {
        userCredential = await createUserWithEmailAndPassword(auth, emailTrimmed, password);
      }
      
      if (userCredential?.user) {
        await handleUserRouting(userCredential.user.uid, userCredential.user.email || emailTrimmed);
      }
    } catch (err: any) {
      console.error("Auth Error:", err);
      // Improved error messaging for the user
      const msg = err.code === "auth/invalid-credential" 
        ? "Invalid email or access key. Please double check your credentials."
        : (err.message || "Access synchronisation failure.");
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleUserRouting = async (uid: string, userEmail: string) => {
    const emailLower = userEmail.trim().toLowerCase();
    
    try {
      let existingProfile = await api.getUser(uid);

      if (!existingProfile) {
        // Fallback email-based lookup to support accounts created via dashboard with synthetic UIDs (already in database, but with mismatching/temporary UID)
        try {
          const matchingEmailProfile = await api.getUserByEmail(emailLower);
          
          if (matchingEmailProfile) {
            console.log("Migrating profile with synthetic UID to real Firebase Auth UID:", uid);
            // Delete old record with synthetic UID to prevent duplicates or unique index issues
            await api.deleteUser(matchingEmailProfile.uid);
            // Create migrated profile with real UID
            existingProfile = {
              ...matchingEmailProfile,
              uid: uid
            };
            await api.saveUser(existingProfile);
          }
        } catch (emailLookupErr) {
          console.error("Email lookup fallback failed:", emailLookupErr);
        }
      }

      if (!existingProfile) {
        const isAdminEmail = emailLower === ADMIN_EMAIL.toLowerCase();
        
        if (isAdminEmail) {
          const profile: UserProfile = {
            uid,
            email: emailLower,
            displayName: userEmail.split("@")[0],
            photoURL: "",
            role: "admin",
          };
          await api.saveUser(profile);
        } else {
          // Clear Firebase session and deny access
          await auth.signOut();
          throw new Error("Access Denied: Your account record is not found or has been deleted from this portal. Please contact your administrator.");
        }
      }
    } catch (fErr) {
      console.error("Routing error:", fErr);
      throw fErr;
    }
  };

  return (
    <div className="min-h-screen w-screen overflow-y-auto md:overflow-hidden flex items-center justify-center bg-slate-950 p-4 md:p-6 font-sans">
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.4 }}
        className="max-w-md md:max-w-4xl w-full min-h-0 md:h-[520px] bg-slate-900 rounded-2xl md:rounded-[2rem] shadow-[0_40px_80px_-15px_rgba(0,0,0,0.8)] border border-slate-800 flex flex-col md:flex-row overflow-hidden relative my-auto"
      >
        {/* Branding & Logo: Top on mobile, Left on desktop */}
        <div className="w-full md:w-[42%] bg-[#0a182d] p-6 sm:p-8 md:p-12 flex flex-col items-center justify-center text-center relative overflow-hidden shrink-0 border-b md:border-b-0 md:border-r border-[#1a2744]">
          <div className="absolute top-0 right-0 -translate-y-1/2 translate-x-1/2 w-64 h-64 bg-indigo-600/10 rounded-full blur-3xl"></div>
          <div className="absolute bottom-0 left-0 translate-y-1/2 -translate-x-1/2 w-48 h-48 bg-amber-500/10 rounded-full blur-3xl"></div>
          
          {/* UET-style circular golden wreath ring container */}
          <div className="relative mb-3 sm:mb-4 md:mb-8 z-10 p-0.5 sm:p-1 bg-gradient-to-tr from-amber-500 to-amber-300 rounded-full shadow-2xl">
            <div className="bg-slate-900 p-3 sm:p-4 md:p-5 rounded-full backdrop-blur-md border border-slate-950 flex items-center justify-center">
              <GraduationCap className="text-amber-400 w-8 h-8 sm:w-10 sm:h-10 md:w-12 md:h-12" />
            </div>
          </div>
          
          <div className="z-10">
            <h1 className="text-xl sm:text-2xl md:text-3xl font-extrabold text-white tracking-tight mb-1 uppercase leading-none">
              UET <span className="text-amber-400">PORTAL</span>
            </h1>
            <p className="text-slate-400 text-[8px] sm:text-[9px] font-bold uppercase tracking-[0.25em] leading-relaxed max-w-[180px] mx-auto mt-1 md:mt-2">
              University of Engineering & Technology
            </p>
          </div>

          <div className="mt-12 space-y-2 z-10 hidden md:block">
             <div className="h-0.5 w-12 bg-amber-400/30 mx-auto font-bold"></div>
             <p className="text-indigo-400/70 text-[9px] font-mono tracking-widest uppercase">Academic Control v4.1</p>
          </div>
        </div>

        {/* Identity Verification: Down on mobile, Right on desktop */}
        <div className="w-full flex-1 p-6 sm:p-8 md:p-12 flex flex-col justify-center relative bg-slate-900">
          <div className="w-full max-w-sm mx-auto">
            <header className="mb-5 sm:mb-6 md:mb-10 text-center md:text-left">
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-100 tracking-tight">
                {isLogin ? "Sign In" : "Register"}
              </h2>
              <p className="text-slate-500 text-[10px] sm:text-xs mt-1 sm:mt-2 uppercase tracking-[0.1em] font-bold">
                {isLogin ? "Enter your details to sign in" : "Create a new account to begin"}
              </p>
            </header>

            <form onSubmit={handleAuth} className="space-y-4 md:space-y-6">
              <div className="space-y-3.5 sm:space-y-4 md:space-y-5">
                <div className="text-left">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 mb-1.5 md:mb-3 block">Email Address</label>
                  <div className="relative group">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-slate-600 group-focus-within:text-indigo-400 transition-colors" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@student.uet.edu.pk"
                      required
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl py-3 sm:py-3.5 md:py-4.5 pl-11 md:pl-12 pr-4 text-slate-100 placeholder:text-slate-700 focus:outline-none focus:border-indigo-500 transition-all font-medium text-sm"
                    />
                  </div>
                </div>

                <div className="text-left">
                  <div className="flex items-center justify-between ml-1 mb-1.5 md:mb-3">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Password</label>
                    <button type="button" onClick={handleResetPassword} className="text-[9px] font-bold text-indigo-400 hover:text-indigo-300 uppercase tracking-widest transition-colors font-mono">Forgot Password?</button>
                  </div>
                  <div className="relative group">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-slate-600 group-focus-within:text-indigo-400 transition-colors" />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      required
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl py-3 sm:py-3.5 md:py-4.5 pl-11 md:pl-12 pr-4 text-slate-100 focus:outline-none focus:border-indigo-500 transition-all font-mono text-sm"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || !email || !password}
                className="w-full bg-indigo-600 text-white font-bold py-3.5 sm:py-4 md:py-4.5 px-6 rounded-xl hover:bg-indigo-500 transition-all disabled:opacity-50 flex items-center justify-center gap-3 shadow-xl shadow-indigo-600/20 border border-indigo-500/30 group mt-4 md:mt-6"
              >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : (
                  <>
                    <span className="tracking-[0.2em] uppercase text-[11px]">
                      {isLogin ? "Sign In" : "Sign Up"}
                    </span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1.5 transition-transform" />
                  </>
                )}
              </button>
            </form>

            <AnimatePresence>
              {resetSent && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-4 md:mt-6 p-3 bg-emerald-500/5 text-emerald-400 text-[10px] rounded-lg border border-emerald-500/20 font-bold uppercase text-center tracking-widest">
                  Password reset email sent!
                </motion.div>
              )}
            </AnimatePresence>

            {error && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-4 md:mt-6 p-3.5 md:p-4 bg-red-500/5 text-red-400 text-[10px] rounded-lg border border-red-500/20 font-bold flex items-center gap-3 uppercase tracking-tighter">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span className="truncate">{error}</span>
              </motion.div>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}