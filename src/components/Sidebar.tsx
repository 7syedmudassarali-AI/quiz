import React, { useState, useEffect } from "react";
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
  Check,
  UserPlus
} from "lucide-react";
import { UserProfile, NavTab } from "../types";
import { auth } from "../lib/firebase";
import { api } from "../lib/api";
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
  const [hasApprovedApplication, setHasApprovedApplication] = useState(false);

  useEffect(() => {
    let active = true;
    if (user.role === "student") {
      api.getStudentApplications(user.uid)
        .then((apps) => {
          if (active) {
            setHasApprovedApplication(apps.some((a) => a.status === "approved"));
          }
        })
        .catch(() => {});
    } else {
      setHasApprovedApplication(false);
    }
    return () => {
      active = false;
    };
  }, [user.uid, user.role, currentTab]);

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
      id: "apply",
      label: hasApprovedApplication ? "Course & Section" : "Apply",
      description: hasApprovedApplication
        ? "Outline, section mates & online meeting"
        : "Apply as Section Leader or Learner",
      icon: hasApprovedApplication ? BookOpen : UserPlus,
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
      roles: ["admin"]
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
      roles: ["admin"]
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
    admin: { bg: "bg-white/10", text: "text-white", border: "border-white/20", label: "ADMIN" },
    professor: { bg: "bg-white/10", text: "text-white", border: "border-white/20", label: "FACULTY" },
    student: { bg: "bg-white/10", text: "text-white", border: "border-white/20", label: "STUDENT" }
  };

  const currentRoleStyle = roleColors[user.role] || roleColors.student;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-black/95 backdrop-blur-2xl border-r border-neutral-800 text-neutral-200 select-none">
      {/* Header / Logo */}
      <div className={`h-20 border-b border-neutral-800 flex items-center transition-all ${
        isCollapsed && !isOpenMobile ? "px-2 justify-center" : "px-5 justify-between"
      }`}>
        <div className="flex items-center gap-3 min-w-0 overflow-hidden">
          <button
            onClick={isCollapsed && !isOpenMobile ? onToggleCollapse : undefined}
            className="w-10 h-10 min-w-10 bg-neutral-900 rounded-xl flex items-center justify-center font-bold text-white shadow-lg border border-neutral-700 hover:scale-105 active:scale-95 transition-transform cursor-pointer"
            title={isCollapsed ? "Click to expand sidebar" : "UET Portal"}
          >
            <GraduationCap className="w-5 h-5 text-white" />
          </button>
          {(!isCollapsed || isOpenMobile) && (
            <div className="min-w-0 flex-1">
              <h1 className="text-sm font-black tracking-tight text-white uppercase leading-none truncate">
                UET <span className="text-neutral-400">Portal</span>
              </h1>
              <p className="text-[9px] text-neutral-500 font-bold uppercase tracking-[0.2em] mt-1 truncate">
                Assessment System
              </p>
            </div>
          )}
        </div>

        {/* Mobile close or desktop collapse */}
        {isOpenMobile ? (
          <button
            onClick={onCloseMobile}
            className="p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors md:hidden shrink-0"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        ) : !isCollapsed ? (
          <button
            onClick={onToggleCollapse}
            className="hidden md:flex p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors border border-neutral-800 shrink-0 ml-2"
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
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-white"></span>
            </span>
          </div>
        </div>
      )}

      {/* Navigation List */}
      <div className={`flex-1 overflow-y-auto no-scrollbar py-4 space-y-1.5 ${isCollapsed && !isOpenMobile ? "px-2" : "px-3"}`}>
        <div className={`pb-2 text-[10px] font-bold uppercase tracking-widest text-neutral-500 ${isCollapsed && !isOpenMobile ? "text-center" : "px-3"}`}>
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
                  ? "bg-white text-black font-bold border border-white shadow-lg"
                  : "text-neutral-400 hover:text-white hover:bg-neutral-900 border border-transparent"
              }`}
              title={isCollapsed ? `${item.label} - ${item.description}` : undefined}
            >
              <div
                className={`p-2 rounded-lg transition-colors shrink-0 relative ${
                  isActive
                    ? "bg-black text-white"
                    : "bg-neutral-900 text-neutral-400 group-hover:text-white group-hover:bg-neutral-800"
                }`}
              >
                <Icon className="w-4 h-4" />
              </div>

              {(!isCollapsed || isOpenMobile) && (
                <div className="flex-1 min-w-0 truncate">
                  <div className="flex items-center justify-between gap-1">
                    <span className={`text-xs font-bold tracking-tight truncate block ${isActive ? "text-black" : "text-neutral-200"}`}>
                      {item.label}
                    </span>
                  </div>
                  <p className={`text-[10px] truncate mt-0.5 ${isActive ? "text-neutral-700 font-medium" : "text-neutral-500"}`}>
                    {item.description}
                  </p>
                </div>
              )}

              {isActive && (
                <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1.5 h-6 bg-black rounded-r-full"></div>
              )}
            </button>
          );
        })}

        {/* Super Admin Documentation Module */}
        {isSuperAdmin && (
          <div className="pt-3 mt-3 border-t border-neutral-800">
            {(!isCollapsed || isOpenMobile) && (
              <div className="px-3 pb-2 flex items-center justify-between text-[9px] font-black uppercase tracking-widest text-neutral-400">
                <span>System Governance</span>
                <span className="px-1.5 py-0.5 rounded bg-white/10 text-white border border-white/20 text-[8px] font-bold">
                  SUPER ADMIN
                </span>
              </div>
            )}
            
            <div className="space-y-2 p-2 rounded-2xl bg-neutral-950 border border-neutral-800 shadow-xl">
              <button
                id="btn-super-admin-docs"
                onClick={() => setIsDocsOpen(true)}
                className={`w-full group flex items-center rounded-xl font-medium transition-all text-left relative ${
                  isCollapsed && !isOpenMobile ? "justify-center p-2.5" : "gap-3 px-3 py-2.5"
                } bg-neutral-900 hover:bg-neutral-850 border border-neutral-800 hover:border-neutral-600 shadow-sm cursor-pointer`}
                title={isCollapsed ? "Portal Documentation (Word Manual • Max 6 Pages)" : undefined}
              >
                <div className="p-2 rounded-lg bg-white text-black font-black shadow-sm group-hover:scale-105 group-hover:bg-neutral-200 transition-all shrink-0 flex items-center justify-center">
                  <BookOpen className="w-4 h-4" />
                </div>

                {(!isCollapsed || isOpenMobile) && (
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-black text-white tracking-tight truncate">
                        Portal Documentation
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider bg-white/10 text-white border border-white/20 shadow-xs">
                        WORD (.DOCX)
                      </span>
                    </div>
                    <p className="text-[10px] text-neutral-400 truncate mt-0.5 font-medium">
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
                    className="w-full flex items-center justify-center gap-2 py-2 px-2.5 rounded-xl bg-white hover:bg-neutral-200 text-black border border-white text-[11px] font-bold transition-all cursor-pointer hover:scale-[1.02] active:scale-[0.98] shadow-md disabled:opacity-50 group"
                    title="Download Official 6-Page Word Manual (.docx) with all Important Points"
                  >
                    {isExportingWord ? (
                      <Loader2 className="w-3.5 h-3.5 text-black animate-spin" />
                    ) : wordExportSuccess ? (
                      <Check className="w-3.5 h-3.5 text-black" />
                    ) : (
                      <FileText className="w-3.5 h-3.5 text-black group-hover:scale-110 transition-transform" />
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
                      className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-800 hover:border-neutral-600 text-[9.5px] font-semibold transition-all cursor-pointer hover:scale-[1.02] active:scale-[0.98] shadow-xs disabled:opacity-50"
                      title="Export 6-page manual to PDF"
                    >
                      {isExportingPDF ? (
                        <Loader2 className="w-2.5 h-2.5 text-neutral-400 animate-spin" />
                      ) : pdfExportSuccess ? (
                        <Check className="w-2.5 h-2.5 text-white" />
                      ) : (
                        <Download className="w-2.5 h-2.5 text-neutral-300" />
                      )}
                      <span>{isExportingPDF ? "Building..." : pdfExportSuccess ? "Saved PDF!" : "PDF (6 Pgs)"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        exportDocumentationLegacyDoc();
                      }}
                      className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-800 hover:border-neutral-600 text-[9.5px] font-semibold transition-all cursor-pointer hover:scale-[1.02] active:scale-[0.98] shadow-xs"
                      title="Download legacy Word (.doc) format if needed"
                    >
                      <FileText className="w-2.5 h-2.5 text-neutral-300" />
                      <span>Legacy .doc</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between px-1 pt-0.5 text-[8.5px] text-neutral-400 font-medium">
                    <span className="text-white font-bold tracking-tight">★ Important Points Emphasized</span>
                    <span className="text-neutral-500 font-semibold">Max 6 Pgs</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* User Footer Profile */}
      <div className="p-3 border-t border-neutral-800 bg-black/60">
        <div className={`flex items-center ${isCollapsed && !isOpenMobile ? "justify-center" : "gap-3"}`}>
          <div className="relative">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName}
                className="w-9 h-9 rounded-xl border border-neutral-700 object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="w-9 h-9 rounded-xl bg-neutral-800 border border-neutral-700 flex items-center justify-center text-xs font-bold text-white">
                {user.displayName?.substring(0, 2).toUpperCase() || "U"}
              </div>
            )}
            <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-white border-2 border-black rounded-full"></span>
          </div>

          {(!isCollapsed || isOpenMobile) && (
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-white truncate leading-tight">
                {user.displayName || "Portal User"}
              </p>
              <p className="text-[10px] text-neutral-400 font-mono truncate">
                {user.email}
              </p>
            </div>
          )}

          {(!isCollapsed || isOpenMobile) && (
            <button
              onClick={() => auth.signOut()}
              className="p-2 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors border border-transparent hover:border-neutral-700"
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
