import { auth } from "../lib/firebase";
import { UserProfile, NavTab } from "../types";
import { LogOut, GraduationCap, UserCircle, Menu } from "lucide-react";

interface Props {
  user: UserProfile;
  currentTab?: NavTab;
  onOpenMobileMenu?: () => void;
}

export default function Navbar({ user, currentTab, onOpenMobileMenu }: Props) {
  const tabTitles: Record<NavTab, string> = {
    "overview": user.role === "admin" ? "Admin Control Hub" : user.role === "professor" ? "Faculty Assessment Console" : "Student Testing Portal",
    "gradebook": "Gradebook & Performance Analytics",
    "apply": "Course Workspace & Applications",
    "applications": "Applications • Learners & Section Leaders",
    "average-cheating": "Average & Cheating Analytics",
    "accounts": "Account Totals & Role Headcount",
    "access": "Access Management & Protocol Matrix",
    "logs": "System Audit & Security Logs",
    "monthly-records": "Monthly Quizzes Taken Record Check",
    "complaints": "Complaints & Support Resolution Center",
    "faqs": "Frequently Asked Questions & Platform Help"
  };

  return (
    <nav className="h-16 sm:h-20 border-b border-neutral-800 bg-black/90 backdrop-blur-2xl flex items-center justify-between px-3.5 sm:px-6 md:px-8 sticky top-0 z-20 transition-all">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        {onOpenMobileMenu && (
          <button
            onClick={onOpenMobileMenu}
            className="p-2 bg-neutral-900 active:bg-neutral-800 text-neutral-300 hover:text-white rounded-xl border border-neutral-800 md:hidden shrink-0 transition-colors"
            aria-label="Open Navigation Menu"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}

        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="sm:hidden w-7 h-7 bg-neutral-900 rounded-lg flex items-center justify-center font-bold text-white border border-neutral-700 shrink-0">
            <GraduationCap className="w-3.5 h-3.5 text-white" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xs sm:text-sm font-bold tracking-tight text-white uppercase leading-tight truncate">
              {currentTab ? tabTitles[currentTab] : "Management Core"}
            </h1>
            <p className="text-[8px] sm:text-[9px] text-neutral-400 font-mono tracking-wider mt-0.5 sm:mt-1 leading-none truncate">
              UET Assessment Enterprise Platform
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-4 md:gap-6 shrink-0">
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="text-right hidden sm:block">
            <p className="text-xs font-bold text-white uppercase tracking-tight">{user.displayName}</p>
            <p className="text-[10px] text-neutral-400 font-mono lowercase tracking-normal leading-none mt-0.5">
              {user.email}
            </p>
          </div>
          <div className="relative group">
            {user.photoURL ? (
              <img src={user.photoURL} alt={user.displayName} className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl border border-neutral-700 object-cover" referrerPolicy="no-referrer" />
            ) : (
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-neutral-900 flex items-center justify-center text-xs text-white border border-neutral-700 font-bold">
                {user.displayName?.substring(0, 2).toUpperCase() || <UserCircle className="w-4 h-4 sm:w-5 sm:h-5" />}
              </div>
            )}
          </div>
        </div>

        <button
          onClick={() => auth.signOut()}
          className="p-2 sm:p-2.5 bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-white rounded-xl border border-neutral-800 hover:border-neutral-600 transition-all"
          title="Sign Out"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </nav>
  );
}
