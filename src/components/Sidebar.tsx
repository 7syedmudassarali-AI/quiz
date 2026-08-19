import { 
  LayoutDashboard, 
  Users, 
  ShieldAlert, 
  FileText, 
  CalendarCheck, 
  ChevronLeft, 
  ChevronRight, 
  GraduationCap, 
  LogOut,
  X,
  Menu,
  ShieldCheck,
  CheckCircle2,
  Clock,
  MessageSquareWarning,
  HelpCircle
} from "lucide-react";
import { UserProfile, NavTab } from "../types";
import { auth } from "../lib/firebase";

interface SidebarProps {
  user: UserProfile;
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

export default function Sidebar({
  user,
  currentTab,
  onSelectTab,
  isCollapsed,
  onToggleCollapse,
  isOpenMobile,
  onCloseMobile
}: SidebarProps) {
  const isOwner = user.email === "7syedmudassarali@gmail.com" || user.email === "syed.mudassaralishah13@gmail.com";

  const navItems: {
    id: NavTab;
    label: string;
    description: string;
    icon: typeof LayoutDashboard;
    roles: ("admin" | "professor" | "student")[];
    badge?: string;
  }[] = [
    {
      id: "overview",
      label: user.role === "admin" ? "Admin Control" : user.role === "professor" ? "Quizzes & Tests" : "My Assessments",
      description: "Primary assessment dashboard",
      icon: LayoutDashboard,
      roles: ["admin", "professor", "student"]
    },
    {
      id: "average-cheating",
      label: "Average and Cheating",
      description: "Section stats & proctoring breaches",
      icon: ShieldAlert,
      roles: ["admin", "professor"],
      badge: "Integrity"
    },
    {
      id: "accounts",
      label: "Account Totals",
      description: "Total students, professors & admins count",
      icon: Users,
      roles: ["admin", "professor"],
      badge: "Headcount"
    },
    {
      id: "access",
      label: "Access Management",
      description: "Security locks & login popups",
      icon: ShieldCheck,
      roles: ["admin"]
    },
    {
      id: "logs",
      label: "Logs & Audit",
      description: "Security violations & activity trail",
      icon: FileText,
      roles: ["admin"],
      badge: "Live"
    },
    {
      id: "monthly-records",
      label: "Monthly Quizzes Record",
      description: "Monthly test analytics & records",
      icon: CalendarCheck,
      roles: ["admin", "professor"]
    },
    {
      id: "complaints",
      label: user.role === "student" ? "Help & Complaints" : "Student Complaints",
      description: user.role === "student" ? "Submit & track support issues" : "Review & resolve complaints",
      icon: MessageSquareWarning,
      roles: ["admin", "professor", "student"],
      badge: user.role === "student" ? undefined : "Support"
    },
    {
      id: "faqs",
      label: "FAQs & Guides",
      description: "Questions, answers & platform help",
      icon: HelpCircle,
      roles: ["professor", "student"],
      badge: "Help"
    }
  ];

  const filteredNavItems = navItems.filter(item => item.roles.includes(user.role));

  const roleColors = {
    admin: { bg: "bg-indigo-500/10", text: "text-indigo-400", border: "border-indigo-500/30", label: "ADMIN" },
    professor: { bg: "bg-amber-500/10", text: "text-amber-400", border: "border-amber-500/30", label: "FACULTY" },
    student: { bg: "bg-emerald-500/10", text: "text-emerald-400", border: "border-emerald-500/30", label: "STUDENT" }
  };

  const currentRoleStyle = roleColors[user.role] || roleColors.student;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-slate-900/90 backdrop-blur-2xl border-r border-slate-800/80 text-slate-200 select-none">
      {/* Header / Logo */}
      <div className={`h-20 border-b border-slate-800/80 flex items-center transition-all ${
        isCollapsed && !isOpenMobile ? "px-2 justify-center" : "px-5 justify-between"
      }`}>
        <div className="flex items-center gap-3 min-w-0 overflow-hidden">
          <button
            onClick={isCollapsed && !isOpenMobile ? onToggleCollapse : undefined}
            className="w-10 h-10 min-w-10 bg-[#0a182d] rounded-xl flex items-center justify-center font-bold text-amber-400 shadow-lg border border-amber-500/40 hover:scale-105 active:scale-95 transition-transform cursor-pointer"
            title={isCollapsed ? "Click to expand sidebar" : "UET Portal"}
          >
            <GraduationCap className="w-5 h-5 text-amber-400" />
          </button>
          {(!isCollapsed || isOpenMobile) && (
            <div className="min-w-0 flex-1">
              <h1 className="text-sm font-black tracking-tight text-slate-100 uppercase leading-none truncate">
                UET <span className="text-amber-400">Portal</span>
              </h1>
              <p className="text-[9px] text-slate-500 font-bold uppercase tracking-[0.2em] mt-1 truncate">
                Assessment System
              </p>
            </div>
          )}
        </div>

        {/* Mobile close or desktop collapse */}
        {isOpenMobile ? (
          <button
            onClick={onCloseMobile}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors md:hidden shrink-0"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        ) : !isCollapsed ? (
          <button
            onClick={onToggleCollapse}
            className="hidden md:flex p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 transition-colors border border-slate-700/40 shrink-0 ml-2"
            title="Collapse sidebar"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        ) : null}
      </div>

      {/* Role Badge Indicator */}
      {(!isCollapsed || isOpenMobile) && (
        <div className="px-4 pt-4 pb-2">
          <div className={`px-3 py-1.5 rounded-xl border flex items-center justify-between ${currentRoleStyle.bg} ${currentRoleStyle.border}`}>
            <span className={`text-[10px] font-black uppercase tracking-widest ${currentRoleStyle.text}`}>
              {currentRoleStyle.label} CONSOLE
            </span>
            <span className="flex h-2 w-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
          </div>
        </div>
      )}

      {/* Navigation List */}
      <div className={`flex-1 overflow-y-auto py-4 space-y-1.5 ${isCollapsed && !isOpenMobile ? "px-2" : "px-3"}`}>
        <div className={`pb-2 text-[10px] font-bold uppercase tracking-widest text-slate-500 ${isCollapsed && !isOpenMobile ? "text-center" : "px-3"}`}>
          {(!isCollapsed || isOpenMobile) ? "Navigation Modules" : "•••"}
        </div>
        {filteredNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                onSelectTab(item.id);
                if (isOpenMobile) onCloseMobile();
              }}
              className={`w-full group flex items-center rounded-xl font-medium transition-all text-left relative ${
                isCollapsed && !isOpenMobile ? "justify-center px-2 py-2.5" : "gap-3.5 px-3.5 py-3"
              } ${
                isActive
                  ? "bg-indigo-600/20 text-indigo-200 border border-indigo-500/40 shadow-lg shadow-indigo-950/40"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 border border-transparent"
              }`}
              title={isCollapsed ? `${item.label} - ${item.description}` : undefined}
            >
              <div
                className={`p-2 rounded-lg transition-colors shrink-0 ${
                  isActive
                    ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/30"
                    : "bg-slate-800/80 text-slate-400 group-hover:text-slate-200 group-hover:bg-slate-800"
                }`}
              >
                <Icon className="w-4 h-4" />
              </div>

              {(!isCollapsed || isOpenMobile) && (
                <div className="flex-1 min-w-0 truncate">
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-bold tracking-tight truncate ${isActive ? "text-slate-100" : "text-slate-300"}`}>
                      {item.label}
                    </span>
                    {item.badge && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-bold uppercase shrink-0 ml-1">
                        {item.badge}
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-500 truncate mt-0.5">
                    {item.description}
                  </p>
                </div>
              )}

              {isActive && (
                <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-indigo-500 rounded-r-full"></div>
              )}
            </button>
          );
        })}
      </div>

      {/* User Footer Profile */}
      <div className="p-3 border-t border-slate-800/80 bg-slate-950/40">
        <div className={`flex items-center ${isCollapsed && !isOpenMobile ? "justify-center" : "gap-3"}`}>
          <div className="relative">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName}
                className="w-9 h-9 rounded-xl border border-slate-700 object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="w-9 h-9 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-xs font-bold text-slate-300">
                {user.displayName?.substring(0, 2).toUpperCase() || "U"}
              </div>
            )}
            <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-500 border-2 border-slate-900 rounded-full"></span>
          </div>

          {(!isCollapsed || isOpenMobile) && (
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-slate-200 truncate leading-tight">
                {user.displayName || "Portal User"}
              </p>
              <p className="text-[10px] text-slate-400 font-mono truncate">
                {user.email}
              </p>
            </div>
          )}

          {(!isCollapsed || isOpenMobile) && (
            <button
              onClick={() => auth.signOut()}
              className="p-2 text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors border border-transparent hover:border-red-500/20"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside
        className={`hidden md:block fixed top-0 left-0 bottom-0 z-30 transition-all duration-300 ${
          isCollapsed ? "w-20" : "w-64"
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {isOpenMobile && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm transition-opacity"
            onClick={onCloseMobile}
          />
          <div className="relative w-72 max-w-[80vw] h-full shadow-2xl z-10 animate-in slide-in-from-left duration-200">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}
