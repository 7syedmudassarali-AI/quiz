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
    "average-cheating": "Average & Cheating Analytics",
    "accounts": "Account Totals & Role Headcount",
    "access": "Access Management & Protocol Matrix",
    "logs": "System Audit & Security Logs",
    "monthly-records": "Monthly Quizzes Taken Record Check",
    "complaints": "Complaints & Support Resolution Center",
    "faqs": "Frequently Asked Questions & Platform Help"
  };

  return (
    <nav className="h-20 border-b border-slate-800 bg-slate-900/60 backdrop-blur-2xl flex items-center justify-between px-4 sm:px-8 sticky top-0 z-20">
      <div className="flex items-center gap-3">
        {onOpenMobileMenu && (
          <button
            onClick={onOpenMobileMenu}
            className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl border border-slate-700 md:hidden"
            aria-label="Open Navigation Menu"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}

        <div className="flex items-center gap-3">
          <div className="sm:hidden w-8 h-8 bg-[#0a182d] rounded-lg flex items-center justify-center font-bold text-amber-400 border border-amber-500/40 shrink-0">
            <GraduationCap className="w-4 h-4 text-amber-400" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight text-slate-100 uppercase leading-none truncate">
              {currentTab ? tabTitles[currentTab] : "Management Core"}
            </h1>
            <p className="text-[9px] text-indigo-400 font-mono tracking-wider mt-1 leading-none">
              UET Assessment Enterprise Platform
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-4 sm:gap-6">
        <div className="hidden md:flex items-center gap-2.5 px-3 py-1.5 bg-slate-950/60 rounded-full border border-slate-800 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
          <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]"></div>
          Cloudflare D1 SQL Online
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right hidden sm:block">
            <p className="text-xs font-bold text-slate-100 uppercase tracking-tight">{user.displayName}</p>
            <p className="text-[10px] text-indigo-400 font-mono lowercase tracking-normal leading-none mt-0.5">
              {user.email}
            </p>
          </div>
          <div className="relative group">
            {user.photoURL ? (
              <img src={user.photoURL} alt={user.displayName} className="w-9 h-9 rounded-xl border border-slate-700 object-cover" referrerPolicy="no-referrer" />
            ) : (
              <div className="w-9 h-9 rounded-xl bg-slate-800 flex items-center justify-center text-xs text-slate-300 border border-slate-700 font-bold">
                {user.displayName?.substring(0, 2).toUpperCase() || <UserCircle className="w-5 h-5" />}
              </div>
            )}
          </div>
        </div>

        <button
          onClick={() => auth.signOut()}
          className="p-2 sm:p-2.5 bg-slate-800 hover:bg-red-500/10 text-slate-400 hover:text-red-400 rounded-xl border border-slate-700 hover:border-red-500/30 transition-all"
          title="Sign Out"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </nav>
  );
}
