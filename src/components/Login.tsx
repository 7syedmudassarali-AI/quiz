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
import { Mail, Loader2, Lock, ArrowRight, AlertTriangle } from "lucide-react";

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
    <div className="min-h-screen w-screen overflow-y-auto md:overflow-hidden flex flex-col md:flex-row items-center justify-between bg-slate-950 p-6 sm:p-10 md:pl-20 md:pr-14 lg:pl-24 lg:pr-24 font-sans relative">
      {/* Background Video */}
      <div className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none z-0">
        <video
          autoPlay
          loop
          muted
          playsInline
          poster="/videos/particles-fog-poster.jpg"
          className="absolute inset-0 w-full h-full object-cover scale-105"
        >
          <source src="/videos/particles-fog.mp4" type="video/mp4" />
          <source src="https://cdn.pixabay.com/video/2023/10/01/183140-870151796_medium.mp4" type="video/mp4" />
        </video>
        {/* Subtle dark overlays to ensure high contrast and text readability */}
        <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-[1px]"></div>
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-slate-950/80"></div>
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/85 via-slate-950/40 to-slate-950/85"></div>
      </div>

      {/* Top Left Corner / Mobile Centered: UET Logo */}
      <motion.div
        initial={{ opacity: 0, y: -15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="absolute top-5 left-1/2 -translate-x-1/2 sm:top-8 md:top-8 md:left-20 lg:left-24 md:translate-x-0 z-20 flex justify-center"
      >
        <div className="relative">
          <div className="absolute -inset-3 rounded-full bg-gradient-to-tr from-amber-500/10 via-indigo-500/15 to-transparent blur-xl"></div>
          <img
            src="https://lh3.googleusercontent.com/a/ACg8ocLYBgnKRXcgGVhrwhymVlJD15MOSsLKAG_3fYaT7HxysYIq2Jw=s432-c-no"
            alt="UET Logo"
            className="relative w-16 h-16 sm:w-20 sm:h-20 md:w-24 md:h-24 lg:w-28 lg:h-28 object-contain rounded-full shadow-2xl drop-shadow-[0_10px_25px_rgba(0,0,0,0.8)] mx-auto md:mx-0"
          />
        </div>
      </motion.div>

      {/* Left side Hero: Big bold professional university typography */}
      <motion.div
        initial={{ opacity: 0, x: -25 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.5, delay: 0.1 }}
        className="w-full md:w-1/2 flex flex-col justify-center items-center md:items-start text-center md:text-left z-10 pt-28 sm:pt-32 md:pt-40 lg:pt-44 pb-6 md:pb-10 md:pr-8 lg:pr-12"
      >
        <div className="max-w-xl">
          <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-extrabold text-white tracking-tight leading-[1.12]">
            University of Engineering &amp; Technology, <span className="text-amber-400">Lahore</span>
          </h1>

          <div className="mt-3.5 sm:mt-5">
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-indigo-300 via-indigo-200 to-slate-200">
              Quiz Platform
            </h2>
          </div>

          <p className="text-slate-400 text-xs sm:text-sm md:text-base mt-4 max-w-lg leading-relaxed font-normal">
            Institutional examination environment with automated evaluation, secure integrity controls, and academic analytics.
          </p>
        </div>
      </motion.div>

      {/* Right side: Login Card */}
      <motion.div 
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.4, delay: 0.15 }}
        className="max-w-xs sm:max-w-[340px] md:max-w-[350px] w-full bg-slate-900 rounded-2xl md:rounded-[1.75rem] shadow-[0_40px_80px_-15px_rgba(0,0,0,0.8)] border border-slate-800 flex flex-col overflow-hidden relative my-auto z-10 shrink-0 -translate-y-4 sm:-translate-y-6 md:-translate-y-8"
      >
        {/* Identity Verification */}
        <div className="w-full px-5 py-5 sm:px-6 sm:py-7 md:px-7 md:py-9 min-h-0 md:min-h-[480px] flex flex-col justify-center relative bg-slate-900">
          <div className="w-full mx-auto">
            <header className="mb-3.5 sm:mb-6 md:mb-8 text-center">
              <h2 className="text-xl sm:text-2xl md:text-3xl font-bold text-slate-100 tracking-tight">
                {isLogin ? "Sign In" : "Register"}
              </h2>
              <p className="text-slate-500 text-[9px] sm:text-[10px] md:text-xs mt-1 sm:mt-1.5 md:mt-2 uppercase tracking-[0.12em] font-bold">
                {isLogin ? "Enter your details to sign in" : "Create a new account to begin"}
              </p>
            </header>

            <form onSubmit={handleAuth} className="space-y-3 sm:space-y-4 md:space-y-5">
              <div className="space-y-2.5 sm:space-y-3.5 md:space-y-4.5">
                <div className="text-left">
                  <label className="text-[9px] sm:text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1 mb-1 block">Email Address</label>
                  <div className="relative group">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-focus-within:text-indigo-400 transition-colors" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@student.uet.edu.pk"
                      required
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2 sm:py-2.5 md:py-3.5 pl-10 pr-3.5 text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500 transition-all font-medium text-xs sm:text-sm"
                    />
                  </div>
                </div>

                <div className="text-left">
                  <div className="flex items-center justify-between ml-1 mb-1">
                    <label className="text-[9px] sm:text-[10px] font-bold text-slate-400 uppercase tracking-widest">Password</label>
                    <button type="button" onClick={handleResetPassword} className="text-[8px] sm:text-[9px] font-bold text-indigo-400 hover:text-indigo-300 uppercase tracking-widest transition-colors font-mono">Forgot Password?</button>
                  </div>
                  <div className="relative group">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-focus-within:text-indigo-400 transition-colors" />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      required
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2 sm:py-2.5 md:py-3.5 pl-10 pr-3.5 text-slate-100 focus:outline-none focus:border-indigo-500 transition-all font-mono text-xs sm:text-sm"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || !email || !password}
                className="w-full bg-indigo-600 text-white font-bold py-2 sm:py-2.5 md:py-3.5 px-5 rounded-xl hover:bg-indigo-500 transition-all disabled:opacity-50 flex items-center justify-center gap-2.5 shadow-xl shadow-indigo-600/20 border border-indigo-500/30 group mt-3 md:mt-5 cursor-pointer"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : (
                  <>
                    <span className="tracking-[0.18em] uppercase text-[10px] sm:text-[11px] md:text-xs">
                      {isLogin ? "Sign In" : "Sign Up"}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                  </>
                )}
              </button>
            </form>

            <AnimatePresence>
              {resetSent && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-3.5 p-2.5 bg-emerald-500/5 text-emerald-400 text-[9px] rounded-lg border border-emerald-500/20 font-bold uppercase text-center tracking-widest">
                  Password reset email sent!
                </motion.div>
              )}
            </AnimatePresence>

            {error && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-3.5 p-3 bg-red-500/5 text-red-400 text-[9px] rounded-lg border border-red-500/20 font-bold flex items-center gap-2.5 uppercase tracking-tighter">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{error}</span>
              </motion.div>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}