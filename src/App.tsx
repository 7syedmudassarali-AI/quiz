/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from "react";
import { auth } from "./lib/firebase";
import { onAuthStateChanged } from "firebase/auth";
import { api } from "./lib/api";
import { UserProfile, UserRole } from "./types";
import Login from "./components/Login";
import Navbar from "./components/Navbar";
import ProfessorDash from "./components/ProfessorDash";
import StudentDash from "./components/StudentDash";
import QuizTaking from "./components/QuizTaking";
import { motion, AnimatePresence } from "motion/react";
import { Loader2 } from "lucide-react";

import AdminDash from "./components/AdminDash";

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<"dash" | "quiz">("dash");
  const [activeQuizId, setActiveQuizId] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        try {
          let profile = await api.getUser(firebaseUser.uid);
          
          if (!profile) {
            // Attempt email-based lookup to support accounts created via dashboard with synthetic UIDs (already in database, but with mismatching/temporary UID)
            try {
              const emailLower = (firebaseUser.email || "").trim().toLowerCase();
              const matchingEmailProfile = await api.getUserByEmail(emailLower);
              
              if (matchingEmailProfile) {
                console.log("App.tsx: Migrating profile with synthetic UID to real Firebase Auth UID:", firebaseUser.uid);
                // Delete old record with synthetic UID to prevent duplicates or unique index issues
                await api.deleteUser(matchingEmailProfile.uid);
                // Create migrated profile with real UID
                profile = {
                  ...matchingEmailProfile,
                  uid: firebaseUser.uid
                };
                await api.saveUser(profile);
              }
            } catch (emailLookupErr) {
              console.error("App.tsx email lookup fallback failed:", emailLookupErr);
            }
          }

          if (!profile) {
            // New register or quick login might have a transient race condition
            // Retry a few times with a brief delay
            for (let i = 0; i < 3; i++) {
              await new Promise((resolve) => setTimeout(resolve, 500));
              profile = await api.getUser(firebaseUser.uid);
              if (profile) break;
            }

            if (!profile) {
              const emailLower = (firebaseUser.email || "").trim().toLowerCase();
              const isAdminEmail = emailLower === "7syedmudassarali@gmail.com";
              
              if (isAdminEmail) {
                // Auto-register admin if missing
                profile = {
                  uid: firebaseUser.uid,
                  email: emailLower,
                  displayName: firebaseUser.displayName || emailLower.split("@")[0] || "Admin",
                  photoURL: firebaseUser.photoURL || "",
                  role: "admin",
                  sections: [],
                  assignedSections: []
                };
                await api.saveUser(profile);
              } else {
                console.warn("Access Denied: Record for user " + emailLower + " not found or has been deleted.");
                await auth.signOut();
                setUser(null);
                setLoading(false);
                return;
              }
            }
          }
          setUser(profile);
        } catch (err) {
          console.error("Critical: Error retrieving or creating user profile:", err);
          setUser(null);
        }
        setLoading(false);
      } else {
        setUser(null);
        setLoading(false);
      }
    });

    return () => unsubscribeAuth();
  }, []);

  const handleRoleSelection = async (role: UserRole) => {
    if (!auth.currentUser) return;
    const profile: UserProfile = {
      uid: auth.currentUser.uid,
      email: auth.currentUser.email || "",
      displayName: auth.currentUser.displayName || "",
      photoURL: auth.currentUser.photoURL || "",
      role: role,
    };
    await api.saveUser(profile);
    setUser(profile);
  };

  const startQuiz = (quizId: string) => {
    setActiveQuizId(quizId);
    setView("quiz");
  };

  const exitQuiz = () => {
    setActiveQuizId(null);
    setView("dash");
    // Force exit fullscreen if needed
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  };

  if (loading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-slate-950">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
      </div>
    );
  }

  if (!user) {
    return <Login />;
  }

  // If user exists but role is not confirmed in Firestore (shouldn't happen with setDoc)
  // But let's handle the initial "pick role" state if we wanted to.
  // For now, Login handles the role selection before finalizing the profile.

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 flex flex-col font-sans">
      {view === "dash" && <Navbar user={user} />}
      
      <main className="flex-grow">
        <AnimatePresence mode="wait">
          {view === "dash" ? (
            <motion.div
              key="dash"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="p-6 md:p-12 lg:p-16"
            >
              <div className="max-w-7xl mx-auto">
                {user.role === "admin" ? (
                  <AdminDash user={user} />
                ) : user.role === "professor" ? (
                  <ProfessorDash user={user} />
                ) : (
                  <StudentDash user={user} onStartQuiz={startQuiz} />
                )}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="quiz"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="h-screen w-screen fixed inset-0 z-50 bg-slate-950 overflow-y-auto"
            >
              {activeQuizId && (
                <QuizTaking 
                  quizId={activeQuizId} 
                  user={user} 
                  onFinish={exitQuiz} 
                />
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
