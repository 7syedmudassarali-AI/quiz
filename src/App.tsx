/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from "react";
import { auth } from "./lib/firebase";
import { onAuthStateChanged } from "firebase/auth";
import { api, isSuperAdminEmail } from "./lib/api";
import { clearDriveAccessToken } from "./lib/googleDrive";
import { UserProfile, UserRole, NavTab } from "./types";
import Login from "./components/Login";
import Navbar from "./components/Navbar";
import Sidebar from "./components/Sidebar";
import AccountsView from "./components/AccountsView";
import AccessManagementView from "./components/AccessManagementView";
import ImageVerificationView from "./components/ImageVerificationView";
import LogsView from "./components/LogsView";
import MonthlyRecordsView from "./components/MonthlyRecordsView";
import ComplaintsView from "./components/ComplaintsView";
import AverageCheatingView from "./components/AverageCheatingView";
import FaqsView from "./components/FaqsView";
import GradebookView from "./components/GradebookView";
import ProfessorDash from "./components/ProfessorDash";
import StudentDash from "./components/StudentDash";
import QuizTaking from "./components/QuizTaking";
import { motion, AnimatePresence } from "motion/react";
import { Loader2, Ban, LogOut } from "lucide-react";

import AdminDash from "./components/AdminDash";
import BroadcastPopupModal from "./components/BroadcastPopupModal";
import DeveloperFooter from "./components/DeveloperFooter";
import RoleSelection from "./components/RoleSelection";

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [blockedAccountEmail, setBlockedAccountEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingRoleUser, setPendingRoleUser] = useState<{
    uid: string;
    email: string;
    displayName: string;
    photoURL?: string;
  } | null>(null);
  const [view, setView] = useState<"dash" | "quiz">("dash");
  const [activeQuizId, setActiveQuizId] = useState<string | null>(null);

  // Tab & Layout state
  const [currentTab, setCurrentTab] = useState<NavTab>("overview");
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false);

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
              const isAdminEmail = emailLower === "7syedmudassarali@gmail.com" || emailLower === "syed.mudassaralishah13@gmail.com";
              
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
                // New user without role record: Let them choose their role (Professor or Student)
                setPendingRoleUser({
                  uid: firebaseUser.uid,
                  email: emailLower,
                  displayName: firebaseUser.displayName || emailLower.split("@")[0] || "User",
                  photoURL: firebaseUser.photoURL || ""
                });
                setLoading(false);
                return;
              }
            }
          }
          const blocked = !isSuperAdminEmail(profile.email) && await api.isUserBlocked(profile.uid, profile.email);
          if (blocked) {
            setBlockedAccountEmail(profile.email);
            setUser(null);
            setPendingRoleUser(null);
            setLoading(false);
            return;
          }
          setBlockedAccountEmail(null);
          setUser(profile);
        } catch (err) {
          console.error("Critical: Error retrieving or creating user profile:", err);
          setUser(null);
        }
        setLoading(false);
      } else {
        clearDriveAccessToken();
        setUser(null);
        setBlockedAccountEmail(null);
        setPendingRoleUser(null);
        setLoading(false);
      }
    });

    return () => unsubscribeAuth();
  }, []);

  useEffect(() => {
    if (user && user.role !== "student" && currentTab === "gradebook") {
      setCurrentTab("overview");
    }
    if (user && user.role !== "admin" && (currentTab === "accounts" || currentTab === "monthly-records" || currentTab === "access" || currentTab === "image-verification" || currentTab === "logs")) {
      setCurrentTab("overview");
    }
  }, [user, currentTab]);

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
      <div className="h-screen w-screen flex items-center justify-center bg-black">
        <Loader2 className="w-8 h-8 animate-spin text-white" />
      </div>
    );
  }

  if (pendingRoleUser) {
    return (
      <RoleSelection
        pendingUser={pendingRoleUser}
        onComplete={async (role) => {
          const newProfile: UserProfile = {
            uid: pendingRoleUser.uid,
            email: pendingRoleUser.email,
            displayName: pendingRoleUser.displayName || pendingRoleUser.email.split("@")[0],
            photoURL: pendingRoleUser.photoURL || "",
            role: role,
            sections: [],
            assignedSections: [],
            createdAt: Date.now()
          };
          await api.saveUser(newProfile);
          setUser(newProfile);
          setPendingRoleUser(null);
        }}
        onCancel={async () => {
          await auth.signOut();
          setPendingRoleUser(null);
          setUser(null);
        }}
      />
    );
  }

  if (blockedAccountEmail) {
    return (
      <div className="min-h-screen w-screen bg-black text-neutral-200 flex items-center justify-center p-6 font-sans">
        <div className="max-w-md w-full bg-neutral-950 border border-neutral-800 rounded-2xl p-8 text-center space-y-5 shadow-2xl">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-red-500/15 border border-red-500/40 flex items-center justify-center text-red-400">
            <Ban className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-bold text-white">Account Blocked</h1>
            <p className="text-sm text-neutral-400 leading-relaxed">
              Your account (<span className="text-neutral-200 font-medium">{blockedAccountEmail}</span>) has been blocked by the Super Administrator. Please contact your administrator to restore access.
            </p>
          </div>
          <button
            type="button"
            onClick={async () => {
              await auth.signOut();
              setBlockedAccountEmail(null);
              setUser(null);
            }}
            className="w-full py-2.5 px-4 bg-white hover:bg-neutral-200 text-black rounded-xl text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Login />;
  }

  return (
    <div className="min-h-screen bg-black text-neutral-200 flex flex-col font-sans">
      <BroadcastPopupModal user={user} />
      {view === "dash" && (
        <Sidebar
          user={user}
          currentTab={currentTab}
          onSelectTab={setCurrentTab}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
          isOpenMobile={isMobileSidebarOpen}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
        />
      )}

      <div
        className={`flex-1 flex flex-col transition-all duration-300 ${
          view === "dash" ? (isSidebarCollapsed ? "md:pl-20" : "md:pl-64") : ""
        }`}
      >
        {view === "dash" && (
          <Navbar 
            user={user} 
            currentTab={currentTab}
            onOpenMobileMenu={() => setIsMobileSidebarOpen(true)}
          />
        )}
        
        <main className="flex-grow">
          <AnimatePresence mode="wait">
            {view === "dash" ? (
              <motion.div
                key={`${currentTab}_${user.uid}`}
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.2 }}
                className="relative w-full px-3.5 py-4 sm:px-6 sm:py-6 md:p-8 lg:p-10 overflow-x-hidden min-h-[calc(100vh-4rem)] sm:min-h-[calc(100vh-5rem)]"
              >
                <div className="max-w-7xl mx-auto">
                  {currentTab === "overview" && (
                    user.role === "admin" ? (
                      <AdminDash user={user} />
                    ) : user.role === "professor" ? (
                      <ProfessorDash user={user} onNavigateTab={setCurrentTab} />
                    ) : (
                      <StudentDash user={user} onStartQuiz={startQuiz} onNavigateTab={setCurrentTab} />
                    )
                  )}

                  {currentTab === "gradebook" && user.role === "student" && (
                    <GradebookView currentUser={user} onNavigateTab={setCurrentTab} />
                  )}

                  {currentTab === "accounts" && user.role === "admin" && (
                    <AccountsView currentUser={user} />
                  )}

                  {currentTab === "average-cheating" && (
                    <AverageCheatingView currentUser={user} />
                  )}

                  {currentTab === "access" && (
                    <AccessManagementView currentUser={user} />
                  )}

                  {currentTab === "image-verification" && user.role === "admin" && (
                    <ImageVerificationView currentUser={user} />
                  )}

                  {currentTab === "logs" && (
                    <LogsView currentUser={user} />
                  )}

                  {currentTab === "monthly-records" && user.role === "admin" && (
                    <MonthlyRecordsView currentUser={user} />
                  )}

                  {currentTab === "complaints" && (
                    <ComplaintsView currentUser={user} />
                  )}

                  {currentTab === "faqs" && (
                    <FaqsView currentUser={user} onNavigateTab={setCurrentTab} />
                  )}
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="quiz"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="h-screen w-screen fixed inset-0 z-50 bg-black overflow-y-auto"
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

        {view === "dash" && (
          <DeveloperFooter userEmail={user.email} variant="dashboard" />
        )}
      </div>
    </div>
  );
}
