import React, { useState } from "react";
import { 
  auth, 
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  googleProvider,
  GoogleAuthProvider,
  signInWithPopup
} from "../lib/firebase";
import { api } from "../lib/api";
import { setDriveAccessToken } from "../lib/googleDrive";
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
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleGoogleSignIn = async () => {
    try {
      setGoogleLoading(true);
      setError(null);
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        setDriveAccessToken(credential.accessToken, result.user?.email || null);
      }
    } catch (err: any) {
      if (err.code === "auth/popup-closed-by-user" || err.code === "auth/cancelled-popup-request") {
        return;
      }
      console.error("Google Sign-In Error:", err);
      setError(err?.message || "Failed to sign in with Google. Please try again.");
    } finally {
      setGoogleLoading(false);
    }
  };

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
      } else {
        const blocked = await api.isUserBlocked(existingProfile.uid, existingProfile.email);
        if (blocked) {
          await auth.signOut();
          throw new Error("Account Blocked: Your account has been blocked by the Super Administrator. Please contact your administrator.");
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
        {/* Subtle dark overlays to ensure high contrast and text readability while keeping video vibrant */}
        <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-[0.5px]"></div>
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-slate-950/50"></div>
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/60 via-transparent to-slate-950/60"></div>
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
        className="w-full md:w-1/2 flex flex-col justify-center items-center md:items-start text-center md:text-left z-10 pt-24 sm:pt-28 md:pt-32 lg:pt-36 pb-4 md:pb-8 md:pr-8 lg:pr-12"
      >
        <div className="max-w-xl">
          <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-black text-white tracking-tight leading-[1.08]">
            University of Engineering &amp; Technology, <span className="text-amber-400">Lahore</span>
          </h1>

          <div className="mt-2.5 sm:mt-3.5">
            <h2 className="text-xl sm:text-2xl md:text-3xl font-extrabold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-indigo-300 via-indigo-200 to-slate-200">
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
        className="max-w-[290px] sm:max-w-[320px] md:max-w-[350px] w-full bg-black/30 backdrop-blur-lg rounded-xl sm:rounded-2xl md:rounded-[1.75rem] shadow-[0_15px_40px_-10px_rgba(0,0,0,0.8),0_0_12px_rgba(255,255,255,0.08)] border border-white/50 sm:border-white/75 md:border-white/90 flex flex-col overflow-hidden relative my-auto z-10 shrink-0 translate-y-2 sm:-translate-y-4 md:-translate-y-8 mb-6 sm:mb-0"
      >
        {/* Identity Verification */}
        <div className="w-full px-4 py-5 sm:px-6 sm:py-5.5 md:px-7 md:py-5.5 min-h-[360px] sm:min-h-[380px] md:min-h-[415px] flex flex-col justify-center relative bg-transparent">
          <div className="w-full mx-auto my-auto flex flex-col justify-center">
            <header className="mb-2.5 sm:mb-3 md:mb-4 text-center">
              <h2 className="text-xl sm:text-2xl md:text-3xl font-bold text-white tracking-tight drop-shadow-sm">
                {isLogin ? "Sign In" : "Register"}
              </h2>
              <p className="text-slate-300 text-[9px] sm:text-[10px] md:text-xs mt-1 sm:mt-1.5 md:mt-2 uppercase tracking-[0.12em] font-bold">
                {isLogin ? "Enter your details to sign in" : "Create a new account to begin"}
              </p>
            </header>

            <form onSubmit={handleAuth} className="space-y-3 sm:space-y-3.5 md:space-y-3.5">
              <div className="space-y-2.5 sm:space-y-3 md:space-y-3">
                <div className="text-left">
                  <label className="text-[9px] sm:text-[10px] font-bold text-slate-300 uppercase tracking-widest ml-1 mb-1 block">Email Address</label>
                  <div className="relative group">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-focus-within:text-white transition-colors" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="registration@student.uet.edu.pk"
                      required
                      className="w-full bg-black/40 border border-white/30 rounded-xl py-2 sm:py-2.5 md:py-3 pl-10 pr-3.5 text-white placeholder:text-slate-400 focus:outline-none focus:border-white transition-all font-medium text-xs sm:text-sm"
                    />
                  </div>
                </div>

                <div className="text-left">
                  <div className="flex items-center justify-between ml-1 mb-1">
                    <label className="text-[9px] sm:text-[10px] font-bold text-slate-300 uppercase tracking-widest">Password</label>
                    <button type="button" onClick={handleResetPassword} className="text-[8px] sm:text-[9px] font-bold text-indigo-300 hover:text-white uppercase tracking-widest transition-colors font-mono">Forgot Password?</button>
                  </div>
                  <div className="relative group">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-focus-within:text-white transition-colors" />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      required
                      className="w-full bg-black/40 border border-white/30 rounded-xl py-2 sm:py-2.5 md:py-3 pl-10 pr-3.5 text-white focus:outline-none focus:border-white transition-all font-mono text-xs sm:text-sm"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || !email || !password}
                className="w-full bg-white text-black font-extrabold py-2 sm:py-2.5 md:py-3 px-5 rounded-xl hover:bg-white hover:brightness-110 transition-all duration-300 disabled:opacity-50 flex items-center justify-center gap-2.5 shadow-md shadow-white/10 hover:shadow-[0_0_28px_rgba(255,255,255,0.75),0_0_50px_rgba(255,255,255,0.4)] border border-white group mt-3 md:mt-3 cursor-pointer"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin text-black" /> : (
                  <>
                    <span className="tracking-[0.18em] uppercase text-[10px] sm:text-[11px] md:text-xs text-black">
                      {isLogin ? "Sign In" : "Sign Up"}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-black group-hover:translate-x-1 transition-transform" />
                  </>
                )}
              </button>
            </form>

            {/* Divider */}
            <div className="relative my-3 sm:my-3.5">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-white/20"></div>
              </div>
              <div className="relative flex justify-center text-[9px] uppercase font-bold tracking-wider">
                <span className="bg-slate-950/80 px-2 text-slate-400">Or continue with</span>
              </div>
            </div>

            {/* Google Sign-in Button */}
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={loading || googleLoading}
              className="w-full bg-slate-900/90 hover:bg-slate-800 text-white font-bold py-2 sm:py-2.5 md:py-3 px-4 rounded-xl border border-white/30 hover:border-white transition-all flex items-center justify-center gap-2.5 shadow-md hover:shadow-lg disabled:opacity-50 cursor-pointer text-xs"
            >
              {googleLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                  <span className="text-[10px] sm:text-[11px] uppercase tracking-wider font-bold">Connecting Google...</span>
                </>
              ) : (
                <>
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                  <span className="text-[10px] sm:text-[11px] uppercase tracking-wider font-extrabold text-white">
                    Sign in with Google
                  </span>
                </>
              )}
            </button>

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