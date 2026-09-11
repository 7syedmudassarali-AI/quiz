import React, { useState } from "react";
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
  HelpCircle,
  Award,
  BookOpen,
  Download,
  Loader2,
  Check
} from "lucide-react";
import { UserProfile, NavTab } from "../types";
import { auth } from "../lib/firebase";
import { DocumentationModal } from "./DocumentationModal";
import { exportDocumentationPDF, exportDocumentationWord, exportDocumentationLegacyDoc } from "../lib/documentationExport";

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
  const [isDocsOpen, setIsDocsOpen] = useState(false);
  const [isExportingWord, setIsExportingWord] = useState(false);
  const [isExportingPDF, setIsExportingPDF] = useState(false);
  const [wordExportSuccess, setWordExportSuccess] = useState(false);
  const [pdfExportSuccess, setPdfExportSuccess] = useState(false);

  const handleQuickDownloadPDF = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isExportingPDF) return;
    setIsExportingPDF(true);
    setTimeout(() => {
      try {
        exportDocumentationPDF();
        setPdfExportSuccess(true);
        setTimeout(() => setPdfExportSuccess(false), 2500);
      } finally {
        setIsExportingPDF(false);
      }
    }, 100);
  };

  const handleQuickDownloadWord = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isExportingWord) return;
    setIsExportingWord(true);
    try {
      const ok = await exportDocumentationWord();
      if (ok) {
        setWordExportSuccess(true);
        setTimeout(() => setWordExportSuccess(false), 2500);
      }
    } finally {
      setIsExportingWord(false);
    }
  };

  const isOwner = user.email === "7syedmudassarali@gmail.com" || user.email === "syed.mudassaralishah13@gmail.com";
  const isSuperAdmin = isOwner || user.role === "admin";

  const navItems: {
    id: NavTab;
    label: string;
    description: string;
    icon: typeof LayoutDashboard;
    roles: ("admin" | "professor" | "student")[];
  }[] = [
    {
      id: "overview",
      label: user.role === "admin" ? "Admin Control" : user.role === "professor" ? "Quizzes & Tests" : "My Assessments",
      description: "Primary assessment dashboard",
      icon: LayoutDashboard,
      roles: ["admin", "professor", "student"]
    },
    {
      id: "gradebook",
      label: "Gradebook & Analytics",
      description: "My grades & performance analytics",
      icon: Award,
      roles: ["student"]
    },
    {
      id: "average-cheating",
      label: "Average and Cheating",
      description: "Section stats & proctoring breaches",
      icon: ShieldAlert,
      roles: ["admin", "professor"]
    },
    {
      id: "accounts",
      label: "Account Totals",
      description: "Total students, professors & admins count",
      icon: Users,
      roles: ["admin", "professor"]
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
      roles: ["admin"]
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
      label: user.role === "student" ? "Support & Grievances" : "Student Complaints",
      description: user.role === "student" ? "Track status of complaints submitted by professor" : "Review & resolve complaints",
      icon: MessageSquareWarning,
      roles: ["admin", "professor", "student"]
    },
    {
      id: "faqs",
      label: "FAQs & Guides",
      description: "Questions, answers & platform help",
      icon: HelpCircle,
      roles: ["professor", "student"]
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
      <div className={`flex-1 overflow-y-auto no-scrollbar py-4 space-y-1.5 ${isCollapsed && !isOpenMobile ? "px-2" : "px-3"}`}>
        <div className={`pb-2 text-[10px] font-bold uppercase tracking-widest text-slate-500 ${isCollapsed && !isOpenMobile ? "text-center" : "px-3"}`}>
          {(!isCollapsed || isOpenMobile) ? "Navigation Modules" : "•••"}
        </div>
        {filteredNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentTab === item.id;
          return (
            <button
              key={item.id}
              id={`nav-item-${item.id}`}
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
                  <span className={`text-xs font-bold tracking-tight truncate block ${isActive ? "text-slate-100" : "text-slate-300"}`}>
                    {item.label}
                  </span>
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

        {/* Super Admin Documentation Module */}
        {isSuperAdmin && (
          <div className="pt-3 mt-3 border-t border-slate-800/80">
            {(!isCollapsed || isOpenMobile) && (
              <div className="px-3 pb-2 flex items-center justify-between text-[9px] font-black uppercase tracking-widest text-amber-400">
                <span>System Governance</span>
                <span className="px-1.5 py-0.5 rounded bg-amber-400/10 text-amber-300 border border-amber-400/20 text-[8px] font-bold">
                  SUPER ADMIN
                </span>
              </div>
            )}
            
            <div className="space-y-2 p-2 rounded-2xl bg-gradient-to-b from-amber-500/15 via-slate-900/70 to-slate-900/95 border border-amber-500/30 shadow-xl shadow-amber-950/40 ring-1 ring-amber-400/10">
              <button
                id="btn-super-admin-docs"
                onClick={() => setIsDocsOpen(true)}
                className={`w-full group flex items-center rounded-xl font-medium transition-all text-left relative ${
                  isCollapsed && !isOpenMobile ? "justify-center p-2.5" : "gap-3 px-3 py-2.5"
                } bg-gradient-to-r from-amber-500/20 via-amber-500/10 to-amber-500/5 hover:from-amber-500/30 hover:via-amber-500/20 hover:to-amber-500/10 border border-amber-500/40 hover:border-amber-400/70 shadow-sm cursor-pointer`}
                title={isCollapsed ? "Portal Documentation (Word Manual • Max 6 Pages)" : undefined}
              >
                <div className="p-2 rounded-lg bg-amber-400 text-slate-950 font-black shadow-sm group-hover:scale-105 group-hover:bg-amber-300 transition-all shrink-0 flex items-center justify-center">
                  <BookOpen className="w-4 h-4" />
                </div>

                {(!isCollapsed || isOpenMobile) && (
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-black text-amber-200 tracking-tight truncate">
                        Portal Documentation
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider bg-blue-500/20 text-blue-300 border border-blue-500/40 shadow-xs">
                        WORD (.DOCX)
                      </span>
                    </div>
                    <p className="text-[10px] text-amber-300/80 truncate mt-0.5 font-medium">
                      Dept. of Electrical Engg. • 6 Pages
                    </p>
                  </div>
                )}
              </button>

              {(!isCollapsed || isOpenMobile) && (
                <div className="space-y-1.5 px-0.5 pt-0.5">
                  {/* Primary Action: Word Document (.docx) - Max 6 Pages with Important Points */}
                  <button
                    id="btn-quick-download-word"
                    onClick={handleQuickDownloadWord}
                    disabled={isExportingWord}
                    className="w-full flex items-center justify-center gap-2 py-2 px-2.5 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-500 hover:via-indigo-500 hover:to-blue-600 text-white border border-blue-400/60 hover:border-blue-300 text-[11px] font-bold transition-all cursor-pointer hover:scale-[1.02] active:scale-[0.98] shadow-md shadow-blue-950/50 disabled:opacity-50 group"
                    title="Download Official 6-Page Word Manual (.docx) with all Important Points"
                  >
                    {isExportingWord ? (
                      <Loader2 className="w-3.5 h-3.5 text-blue-200 animate-spin" />
                    ) : wordExportSuccess ? (
                      <Check className="w-3.5 h-3.5 text-emerald-300" />
                    ) : (
                      <FileText className="w-3.5 h-3.5 text-blue-200 group-hover:scale-110 transition-transform" />
                    )}
                    <span className="truncate">
                      {isExportingWord ? "Building Manual..." : wordExportSuccess ? "Saved Word File!" : "Download Word (6 Pages)"}
                    </span>
                  </button>

                  <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                    <button
                      id="btn-quick-download-pdf"
                      onClick={handleQuickDownloadPDF}
                      disabled={isExportingPDF}
                      className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-slate-800/80 hover:bg-slate-700/80 text-slate-300 hover:text-white border border-slate-700 hover:border-slate-600 text-[9.5px] font-semibold transition-all cursor-pointer hover:scale-[1.02] active:scale-[0.98] shadow-xs disabled:opacity-50"
                      title="Export 6-page manual to PDF"
                    >
                      {isExportingPDF ? (
                        <Loader2 className="w-2.5 h-2.5 text-rose-400 animate-spin" />
                      ) : pdfExportSuccess ? (
                        <Check className="w-2.5 h-2.5 text-emerald-400" />
                      ) : (
                        <Download className="w-2.5 h-2.5 text-rose-400" />
                      )}
                      <span>{isExportingPDF ? "Building..." : pdfExportSuccess ? "Saved PDF!" : "PDF (6 Pgs)"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        exportDocumentationLegacyDoc();
                      }}
                      className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-slate-800/80 hover:bg-slate-700/80 text-slate-300 hover:text-white border border-slate-700 hover:border-slate-600 text-[9.5px] font-semibold transition-all cursor-pointer hover:scale-[1.02] active:scale-[0.98] shadow-xs"
                      title="Download legacy Word (.doc) format if needed"
                    >
                      <FileText className="w-2.5 h-2.5 text-blue-400" />
                      <span>Legacy .doc</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between px-1 pt-0.5 text-[8.5px] text-slate-400 font-medium">
                    <span className="text-amber-400/90 font-bold tracking-tight">★ Important Points Emphasized</span>
                    <span className="text-slate-500 font-semibold">Max 6 Pgs</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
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

      {/* Super Admin Documentation Modal */}
      <DocumentationModal
        isOpen={isDocsOpen}
        onClose={() => setIsDocsOpen(false)}
        userEmail={user.email}
      />
    </>
  );
}
