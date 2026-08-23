import React, { useState, useEffect, FormEvent } from "react";
import { api } from "../lib/api";
import { 
  UserProfile, 
  AccessPermissions, 
  BroadcastNotification, 
  NotificationAudience, 
  NotificationSeverity 
} from "../types";
import { 
  ShieldCheck, 
  Lock, 
  Unlock, 
  FileCheck, 
  Download, 
  Bell, 
  Plus, 
  Trash2, 
  AlertTriangle, 
  Info, 
  ShieldAlert, 
  Sparkles, 
  Eye, 
  CheckCircle2, 
  X, 
  Loader2, 
  RefreshCw, 
  Users, 
  GraduationCap, 
  Briefcase,
  ToggleLeft,
  ToggleRight,
  Send,
  MessageSquare
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { format } from "date-fns";

interface AccessManagementViewProps {
  currentUser: UserProfile;
}

export default function AccessManagementView({ currentUser }: AccessManagementViewProps) {
  const isAdmin = currentUser.role === "admin";
  const isSuperAdmin = 
    currentUser.email.trim().toLowerCase() === "7syedmudassarali@gmail.com" ||
    currentUser.email.trim().toLowerCase() === "syed.mudassaralishah13@gmail.com";
  const [loading, setLoading] = useState(true);
  const [permissions, setPermissions] = useState<AccessPermissions>({
    allowProfessorAnswerKeyDownload: true,
    allowProfessorReportPDFDownload: true
  });
  const [isUpdatingPerms, setIsUpdatingPerms] = useState<string | null>(null);

  // Broadcast Notifications State
  const [notifications, setNotifications] = useState<BroadcastNotification[]>([]);
  const [isCreatingNotif, setIsCreatingNotif] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [notificationToDelete, setNotificationToDelete] = useState<string | null>(null);
  const [previewNotification, setPreviewNotification] = useState<BroadcastNotification | null>(null);
  const [activeAudienceFilter, setActiveAudienceFilter] = useState<"all" | "student" | "professor">("all");

  // Form State for new Notification
  const [notifTitle, setNotifTitle] = useState("");
  const [notifMessage, setNotifMessage] = useState("");
  const [notifAudience, setNotifAudience] = useState<NotificationAudience>("all");
  const [notifSeverity, setNotifSeverity] = useState<NotificationSeverity>("info");
  const [notifShowAsPopup, setNotifShowAsPopup] = useState(true);
  const [notifIsActive, setNotifIsActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  // Feedback Toast
  const [toastMessage, setToastMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const showToast = (text: string, type: "success" | "error" = "success") => {
    setToastMessage({ text, type });
    setTimeout(() => {
      setToastMessage(null);
    }, 4000);
  };

  const loadData = async () => {
    try {
      setLoading(true);
      const [perms, notifs] = await Promise.all([
        api.getAccessPermissions(),
        api.getBroadcastNotifications()
      ]);
      setPermissions(perms);
      setNotifications(notifs);
    } catch (err) {
      console.error("Failed to load access management data:", err);
      showToast("Failed to load access permissions and notifications", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleTogglePermission = async (key: keyof AccessPermissions) => {
    if (!isSuperAdmin) return;
    try {
      setIsUpdatingPerms(key);
      const newValue = !permissions[key];
      const updated = await api.updateAccessPermissions(
        { [key]: newValue },
        currentUser.email
      );
      setPermissions(updated);
      showToast(
        key === "allowProfessorAnswerKeyDownload"
          ? `Professor Answer Key Download is now ${newValue ? "UNLOCKED" : "LOCKED"}`
          : `Professor Student PDF Report Download is now ${newValue ? "UNLOCKED" : "LOCKED"}`
      );
    } catch (err) {
      console.error("Failed to update access permission:", err);
      showToast("Error updating permission setting", "error");
    } finally {
      setIsUpdatingPerms(null);
    }
  };

  const handleCreateNotification = async (e: FormEvent) => {
    e.preventDefault();
    if (!notifTitle.trim()) {
      setFormError("Please provide a notification title.");
      return;
    }
    if (!notifMessage.trim()) {
      setFormError("Please provide the notification message content.");
      return;
    }

    setFormError(null);
    try {
      setIsPublishing(true);
      const created = await api.saveBroadcastNotification({
        title: notifTitle.trim(),
        message: notifMessage.trim(),
        audience: notifAudience,
        severity: notifSeverity,
        showAsPopup: notifShowAsPopup,
        isActive: notifIsActive,
        createdBy: currentUser.email || currentUser.displayName || "Admin"
      });

      setNotifications(prev => [created, ...prev]);
      setIsCreatingNotif(false);
      // Reset form
      setNotifTitle("");
      setNotifMessage("");
      setNotifAudience("all");
      setNotifSeverity("info");
      setNotifShowAsPopup(true);
      setNotifIsActive(true);

      showToast(`Notification broadcast published successfully for ${notifAudience.toUpperCase()}`);
    } catch (err) {
      console.error("Failed to publish notification:", err);
      setFormError("Failed to save broadcast notification.");
    } finally {
      setIsPublishing(false);
    }
  };

  const handleToggleNotificationActive = async (notif: BroadcastNotification) => {
    if (!isAdmin) return;
    const newStatus = !notif.isActive;
    try {
      await api.toggleNotificationStatus(notif.id, newStatus, currentUser.email);
      setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, isActive: newStatus } : n));
      showToast(`Notification is now ${newStatus ? "ACTIVE" : "INACTIVE"}`);
    } catch (err) {
      console.error("Failed to toggle notification status:", err);
      showToast("Failed to update notification state", "error");
    }
  };

  const handleDeleteNotification = async (id: string) => {
    if (!isAdmin) return;
    try {
      await api.deleteBroadcastNotification(id, currentUser.email);
      setNotifications(prev => prev.filter(n => n.id !== id));
      setNotificationToDelete(null);
      showToast("Notification deleted successfully");
    } catch (err) {
      console.error("Failed to delete notification:", err);
      showToast("Failed to delete notification", "error");
    }
  };

  const filteredNotifications = notifications.filter(n => {
    if (activeAudienceFilter === "all") return true;
    return n.audience === activeAudienceFilter;
  });

  const getSeverityBadge = (severity: NotificationSeverity) => {
    switch (severity) {
      case "urgent":
        return {
          bg: "bg-rose-500/10 text-rose-400 border-rose-500/20",
          icon: ShieldAlert,
          label: "Urgent Alert"
        };
      case "warning":
        return {
          bg: "bg-amber-500/10 text-amber-400 border-amber-500/20",
          icon: AlertTriangle,
          label: "Warning"
        };
      case "exam":
        return {
          bg: "bg-indigo-500/10 text-indigo-400 border-indigo-500/20",
          icon: Sparkles,
          label: "Exam Notice"
        };
      case "info":
      default:
        return {
          bg: "bg-sky-500/10 text-sky-400 border-sky-500/20",
          icon: Info,
          label: "Info"
        };
    }
  };

  const getAudienceBadge = (audience: NotificationAudience) => {
    switch (audience) {
      case "student":
        return {
          bg: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
          icon: GraduationCap,
          label: "Students Only"
        };
      case "professor":
        return {
          bg: "bg-purple-500/10 text-purple-400 border-purple-500/20",
          icon: Briefcase,
          label: "Professors Only"
        };
      case "all":
      default:
        return {
          bg: "bg-blue-500/10 text-blue-400 border-blue-500/20",
          icon: Users,
          label: "All Users"
        };
    }
  };

  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4 p-8 text-center bg-slate-900/60 border border-slate-800 rounded-2xl">
        <div className="p-4 bg-rose-500/10 text-rose-400 rounded-2xl border border-rose-500/20">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h3 className="text-lg font-bold text-slate-100">Access Restricted</h3>
        <p className="text-xs text-slate-400 max-w-md">
          Access Management & Login Broadcast configurations are strictly restricted to System Administrators.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
        <p className="text-slate-400 text-sm font-medium">Loading Access Management & Notification Controls...</p>
      </div>
    );
  }

  return (
    <div id="access-management-container" className="space-y-8 max-w-7xl mx-auto">
      {/* Toast Notification Banner */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className={`fixed top-6 right-6 z-50 px-5 py-3.5 rounded-xl border shadow-xl flex items-center gap-3 ${
              toastMessage.type === "success"
                ? "bg-slate-900 border-emerald-500/30 text-emerald-300"
                : "bg-slate-900 border-rose-500/30 text-rose-300"
            }`}
          >
            {toastMessage.type === "success" ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-rose-400 flex-shrink-0" />
            )}
            <span className="text-xs font-semibold">{toastMessage.text}</span>
            <button onClick={() => setToastMessage(null)} className="ml-2 text-slate-500 hover:text-slate-300">
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800/80 pb-6">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-100 tracking-tight">
                Access Management & Login Broadcasts
              </h1>
              <p className="text-slate-400 text-xs mt-0.5">
                {isSuperAdmin
                  ? "Lock/unlock professor PDF exports and broadcast targeted login pop-up announcements"
                  : "Create and manage targeted login pop-up announcements for students and faculty"}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            id="refresh-access-mgmt-btn"
            onClick={loadData}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all"
            title="Refresh settings"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          {isAdmin && (
            <button
              id="new-broadcast-btn"
              onClick={() => setIsCreatingNotif(true)}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-indigo-600/20 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              New Login Broadcast
            </button>
          )}
        </div>
      </div>

      {/* SECTION 1: Professor PDF & Answer Key Security Locks (Visible ONLY to Super Admin) */}
      {isSuperAdmin && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-indigo-400" />
              <h2 className="text-base font-bold text-slate-200 uppercase tracking-wider">
                Professor PDF Export Security Controls
              </h2>
            </div>
            <span className="text-[11px] text-slate-500">
              Click toggles to lock or unlock access instantly
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Card 1: Download Answer Key (PDF) */}
            <div
              id="card-lock-answer-key"
              className={`p-6 rounded-2xl border transition-all duration-300 flex flex-col justify-between ${
                permissions.allowProfessorAnswerKeyDownload
                  ? "bg-slate-900/90 border-emerald-500/20 hover:border-emerald-500/40"
                  : "bg-slate-900/90 border-rose-500/30 hover:border-rose-500/50"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-12 h-12 rounded-xl border flex items-center justify-center ${
                        permissions.allowProfessorAnswerKeyDownload
                          ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
                          : "bg-rose-500/10 border-rose-500/20 text-rose-400"
                      }`}
                    >
                      <FileCheck className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-100">
                        Download Answer Key (PDF)
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Professor quiz solutions and master answer keys
                      </p>
                    </div>
                  </div>

                  {/* Status Badge */}
                  <span
                    className={`text-[10px] font-black uppercase tracking-wider px-3 py-1 rounded-full border ${
                      permissions.allowProfessorAnswerKeyDownload
                        ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                        : "bg-rose-500/10 text-rose-400 border-rose-500/20"
                    }`}
                  >
                    {permissions.allowProfessorAnswerKeyDownload ? "UNLOCKED" : "LOCKED"}
                  </span>
                </div>

                <div className="mt-4 p-3.5 bg-slate-950/60 rounded-xl border border-slate-800/80 text-xs text-slate-400 leading-relaxed">
                  {permissions.allowProfessorAnswerKeyDownload ? (
                    <div className="flex items-center gap-2 text-emerald-400/90">
                      <Unlock className="w-4 h-4 flex-shrink-0" />
                      <span>Faculty can generate and download official PDF answer keys for all deployed quizzes.</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-rose-400/90">
                      <Lock className="w-4 h-4 flex-shrink-0" />
                      <span>Answer key PDF downloads are restricted. Professors cannot export quiz solutions.</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-800/80 flex items-center justify-between">
                <span className="text-[10px] text-slate-500">
                  {permissions.updatedAt ? `Last modified: ${format(new Date(permissions.updatedAt), "MMM d, h:mm a")}` : "Default setting"}
                </span>

                <button
                  id="toggle-answer-key-lock-btn"
                  onClick={() => handleTogglePermission("allowProfessorAnswerKeyDownload")}
                  disabled={isUpdatingPerms === "allowProfessorAnswerKeyDownload"}
                  className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer ${
                    permissions.allowProfessorAnswerKeyDownload
                      ? "bg-rose-600/90 hover:bg-rose-500 text-white border border-rose-500/30"
                      : "bg-emerald-600/90 hover:bg-emerald-500 text-white border border-emerald-500/30"
                  } disabled:opacity-50`}
                >
                  {isUpdatingPerms === "allowProfessorAnswerKeyDownload" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : permissions.allowProfessorAnswerKeyDownload ? (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      Lock Answer Keys
                    </>
                  ) : (
                    <>
                      <Unlock className="w-3.5 h-3.5" />
                      Unlock Answer Keys
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Card 2: Download Report (PDF) */}
            <div
              id="card-lock-report-pdf"
              className={`p-6 rounded-2xl border transition-all duration-300 flex flex-col justify-between ${
                permissions.allowProfessorReportPDFDownload
                  ? "bg-slate-900/90 border-emerald-500/20 hover:border-emerald-500/40"
                  : "bg-slate-900/90 border-rose-500/30 hover:border-rose-500/50"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-12 h-12 rounded-xl border flex items-center justify-center ${
                        permissions.allowProfessorReportPDFDownload
                          ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
                          : "bg-rose-500/10 border-rose-500/20 text-rose-400"
                      }`}
                    >
                      <Download className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-100">
                        Download Student Report (PDF)
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Student exam results & academic performance reports
                      </p>
                    </div>
                  </div>

                  {/* Status Badge */}
                  <span
                    className={`text-[10px] font-black uppercase tracking-wider px-3 py-1 rounded-full border ${
                      permissions.allowProfessorReportPDFDownload
                        ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                        : "bg-rose-500/10 text-rose-400 border-rose-500/20"
                    }`}
                  >
                    {permissions.allowProfessorReportPDFDownload ? "UNLOCKED" : "LOCKED"}
                  </span>
                </div>

                <div className="mt-4 p-3.5 bg-slate-950/60 rounded-xl border border-slate-800/80 text-xs text-slate-400 leading-relaxed">
                  {permissions.allowProfessorReportPDFDownload ? (
                    <div className="flex items-center gap-2 text-emerald-400/90">
                      <Unlock className="w-4 h-4 flex-shrink-0" />
                      <span>Faculty can compile and export detailed student score & integrity PDF reports.</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-rose-400/90">
                      <Lock className="w-4 h-4 flex-shrink-0" />
                      <span>Report PDF downloads are restricted. Professors cannot export student score summaries.</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-800/80 flex items-center justify-between">
                <span className="text-[10px] text-slate-500">
                  {permissions.updatedAt ? `Last modified: ${format(new Date(permissions.updatedAt), "MMM d, h:mm a")}` : "Default setting"}
                </span>

                <button
                  id="toggle-report-pdf-lock-btn"
                  onClick={() => handleTogglePermission("allowProfessorReportPDFDownload")}
                  disabled={isUpdatingPerms === "allowProfessorReportPDFDownload"}
                  className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer ${
                    permissions.allowProfessorReportPDFDownload
                      ? "bg-rose-600/90 hover:bg-rose-500 text-white border border-rose-500/30"
                      : "bg-emerald-600/90 hover:bg-emerald-500 text-white border border-emerald-500/30"
                  } disabled:opacity-50`}
                >
                  {isUpdatingPerms === "allowProfessorReportPDFDownload" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : permissions.allowProfessorReportPDFDownload ? (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      Lock PDF Reports
                    </>
                  ) : (
                    <>
                      <Unlock className="w-3.5 h-3.5" />
                      Unlock PDF Reports
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: Role-Based Broadcast Login Notifications Manager */}
      <div className="space-y-4 pt-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-indigo-400" />
            <h2 className="text-base font-bold text-slate-200 uppercase tracking-wider">
              Login Broadcast Notifications & Announcements
            </h2>
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-1.5 p-1 bg-slate-900 border border-slate-800 rounded-xl">
            <button
              id="filter-all-notifs-btn"
              onClick={() => setActiveAudienceFilter("all")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeAudienceFilter === "all"
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/20"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              id="filter-student-notifs-btn"
              onClick={() => setActiveAudienceFilter("student")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                activeAudienceFilter === "student"
                  ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/20"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5" />
              Students ({notifications.filter(n => n.audience === "student").length})
            </button>
            <button
              id="filter-professor-notifs-btn"
              onClick={() => setActiveAudienceFilter("professor")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                activeAudienceFilter === "professor"
                  ? "bg-purple-600 text-white shadow-md shadow-purple-600/20"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Briefcase className="w-3.5 h-3.5" />
              Professors ({notifications.filter(n => n.audience === "professor").length})
            </button>
          </div>
        </div>

        {/* Notifications List */}
        {filteredNotifications.length === 0 ? (
          <div className="p-12 text-center bg-slate-900/60 rounded-2xl border border-slate-800/80 space-y-3">
            <div className="w-12 h-12 rounded-xl bg-slate-800/80 border border-slate-700 flex items-center justify-center mx-auto text-slate-500">
              <Bell className="w-6 h-6" />
            </div>
            <p className="text-slate-300 font-semibold text-sm">No Broadcast Notifications Found</p>
            <p className="text-slate-500 text-xs max-w-md mx-auto">
              Create separate login pop-up messages targeted for Students, Professors, or All Users.
            </p>
            {isAdmin && (
              <button
                id="empty-create-broadcast-btn"
                onClick={() => setIsCreatingNotif(true)}
                className="mt-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold uppercase tracking-wider rounded-xl inline-flex items-center gap-2 shadow-lg shadow-indigo-600/20"
              >
                <Plus className="w-4 h-4" />
                Create First Notification
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredNotifications.map(notif => {
              const severity = getSeverityBadge(notif.severity);
              const audience = getAudienceBadge(notif.audience);
              const SeverityIcon = severity.icon;
              const AudienceIcon = audience.icon;

              return (
                <div
                  key={notif.id}
                  id={`broadcast-item-${notif.id}`}
                  className={`p-5 rounded-2xl border bg-slate-900/90 transition-all flex flex-col justify-between ${
                    notif.isActive
                      ? "border-slate-800 hover:border-slate-700 shadow-lg"
                      : "border-slate-800/50 opacity-60 bg-slate-950/40"
                  }`}
                >
                  <div className="space-y-3">
                    {/* Header Badges */}
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border flex items-center gap-1.5 ${audience.bg}`}>
                          <AudienceIcon className="w-3 h-3" />
                          {audience.label}
                        </span>
                        <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border flex items-center gap-1.5 ${severity.bg}`}>
                          <SeverityIcon className="w-3 h-3" />
                          {severity.label}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {notif.showAsPopup && (
                          <span className="text-[10px] font-bold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-full flex items-center gap-1">
                            <Sparkles className="w-3 h-3" />
                            Pop-up on Every Login
                          </span>
                        )}
                        <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full border ${
                          notif.isActive
                            ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                            : "bg-slate-800 text-slate-500 border-slate-700"
                        }`}>
                          {notif.isActive ? "ACTIVE" : "INACTIVE"}
                        </span>
                      </div>
                    </div>

                    {/* Title & Preview Content */}
                    <div>
                      <h3 className="text-base font-bold text-slate-100 leading-snug">
                        {notif.title}
                      </h3>
                      <p className="text-xs text-slate-400 mt-1 line-clamp-3 leading-relaxed whitespace-pre-wrap">
                        {notif.message}
                      </p>
                    </div>
                  </div>

                  {/* Footer metadata & actions */}
                  <div className="mt-5 pt-3.5 border-t border-slate-800/80 flex items-center justify-between gap-2">
                    <span className="text-[10px] text-slate-500">
                      {format(new Date(notif.createdAt), "MMM d, yyyy • h:mm a")}
                    </span>

                    <div className="flex items-center gap-1.5">
                      {/* Preview Button */}
                      <button
                        id={`preview-notif-${notif.id}`}
                        onClick={() => setPreviewNotification(notif)}
                        className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all"
                        title="Preview Login Popup Dialog"
                      >
                        <Eye className="w-3.5 h-3.5 text-indigo-400" />
                        Preview
                      </button>

                      {isAdmin && (
                        <>
                          {/* Toggle Active Button */}
                          <button
                            id={`toggle-notif-${notif.id}`}
                            onClick={() => handleToggleNotificationActive(notif)}
                            className={`p-1.5 rounded-lg border text-xs font-semibold transition-all ${
                              notif.isActive
                                ? "bg-slate-800 border-slate-700 text-slate-400 hover:text-amber-400"
                                : "bg-emerald-500/10 border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/20"
                            }`}
                            title={notif.isActive ? "Deactivate notification" : "Activate notification"}
                          >
                            {notif.isActive ? (
                              <ToggleRight className="w-4 h-4 text-emerald-400" />
                            ) : (
                              <ToggleLeft className="w-4 h-4 text-slate-500" />
                            )}
                          </button>

                          {/* Delete Button */}
                          <button
                            id={`delete-notif-${notif.id}`}
                            onClick={() => setNotificationToDelete(notif.id)}
                            className="p-1.5 bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 border border-slate-700 hover:border-rose-500/30 rounded-lg transition-all"
                            title="Delete notification"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* CREATE NOTIFICATION MODAL */}
      <AnimatePresence>
        {isCreatingNotif && (
          <div
            id="create-broadcast-modal"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm overflow-y-auto"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-2xl p-6 md:p-8 shadow-2xl overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-4 mb-6">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
                    <Send className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-slate-100">
                      Create Login Broadcast Announcement
                    </h2>
                    <p className="text-xs text-slate-400">
                      Target specific roles with mandatory login pop-up messages
                    </p>
                  </div>
                </div>
                <button
                  id="close-create-modal-btn"
                  onClick={() => setIsCreatingNotif(false)}
                  className="p-2 text-slate-500 hover:text-slate-300 hover:bg-slate-800 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {formError && (
                <div className="mb-5 p-3.5 bg-rose-500/10 border border-rose-500/20 rounded-xl text-xs text-rose-400 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <form onSubmit={handleCreateNotification} className="space-y-5">
                {/* Target Audience Selector */}
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-2">
                    Target Audience *
                  </label>
                  <div className="grid grid-cols-3 gap-3">
                    <button
                      type="button"
                      id="select-audience-all"
                      onClick={() => setNotifAudience("all")}
                      className={`p-3 rounded-xl border text-xs font-bold flex flex-col items-center gap-1.5 transition-all ${
                        notifAudience === "all"
                          ? "bg-blue-600/20 border-blue-500 text-blue-300 shadow-md shadow-blue-600/10"
                          : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700"
                      }`}
                    >
                      <Users className="w-4 h-4" />
                      All Users (Global)
                    </button>
                    <button
                      type="button"
                      id="select-audience-student"
                      onClick={() => setNotifAudience("student")}
                      className={`p-3 rounded-xl border text-xs font-bold flex flex-col items-center gap-1.5 transition-all ${
                        notifAudience === "student"
                          ? "bg-emerald-600/20 border-emerald-500 text-emerald-300 shadow-md shadow-emerald-600/10"
                          : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700"
                      }`}
                    >
                      <GraduationCap className="w-4 h-4" />
                      Students Only
                    </button>
                    <button
                      type="button"
                      id="select-audience-professor"
                      onClick={() => setNotifAudience("professor")}
                      className={`p-3 rounded-xl border text-xs font-bold flex flex-col items-center gap-1.5 transition-all ${
                        notifAudience === "professor"
                          ? "bg-purple-600/20 border-purple-500 text-purple-300 shadow-md shadow-purple-600/10"
                          : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700"
                      }`}
                    >
                      <Briefcase className="w-4 h-4" />
                      Professors Only
                    </button>
                  </div>
                </div>

                {/* Severity & Type Selector */}
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-2">
                    Notification Type & Priority
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {[
                      { id: "info", label: "Information", icon: Info, color: "sky" },
                      { id: "exam", label: "Exam Notice", icon: Sparkles, color: "indigo" },
                      { id: "warning", label: "Warning", icon: AlertTriangle, color: "amber" },
                      { id: "urgent", label: "Urgent Alert", icon: ShieldAlert, color: "rose" }
                    ].map(item => {
                      const Icon = item.icon;
                      const isSelected = notifSeverity === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          id={`select-severity-${item.id}`}
                          onClick={() => setNotifSeverity(item.id as NotificationSeverity)}
                          className={`p-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                            isSelected
                              ? "bg-indigo-600/20 border-indigo-500 text-indigo-300"
                              : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700"
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Title */}
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-2">
                    Notification Headline / Title *
                  </label>
                  <input
                    type="text"
                    id="notif-title-input"
                    value={notifTitle}
                    onChange={e => setNotifTitle(e.target.value)}
                    placeholder="e.g., Mandatory Assessment Protocols & Answer Key Access"
                    className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-slate-200 text-sm focus:border-indigo-500 outline-none transition-all"
                  />
                </div>

                {/* Message */}
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-2">
                    Announcement Body Message *
                  </label>
                  <textarea
                    id="notif-message-input"
                    rows={4}
                    value={notifMessage}
                    onChange={e => setNotifMessage(e.target.value)}
                    placeholder="Enter the complete notification text that will appear in the pop-up modal upon user login..."
                    className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-slate-200 text-sm focus:border-indigo-500 outline-none transition-all resize-none"
                  />
                </div>

                {/* Toggle Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-slate-950/70 rounded-2xl border border-slate-800/80">
                  <label className="flex items-center justify-between cursor-pointer">
                    <div>
                      <span className="text-xs font-bold text-slate-200 block">Pop-up on Every Login</span>
                      <span className="text-[11px] text-slate-500">Displays this modal dialog every time the user logs in</span>
                    </div>
                    <input
                      type="checkbox"
                      id="notif-popup-toggle"
                      checked={notifShowAsPopup}
                      onChange={e => setNotifShowAsPopup(e.target.checked)}
                      className="w-4 h-4 accent-indigo-600 rounded cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between cursor-pointer">
                    <div>
                      <span className="text-xs font-bold text-slate-200 block">Active Immediately</span>
                      <span className="text-[11px] text-slate-500">Publish live to portal users right now</span>
                    </div>
                    <input
                      type="checkbox"
                      id="notif-active-toggle"
                      checked={notifIsActive}
                      onChange={e => setNotifIsActive(e.target.checked)}
                      className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
                    />
                  </label>
                </div>

                {/* Modal Footer */}
                <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => setIsCreatingNotif(false)}
                    className="px-4 py-2.5 text-xs font-semibold text-slate-400 hover:text-slate-200 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    id="submit-broadcast-btn"
                    disabled={isPublishing}
                    className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-indigo-600/20 disabled:opacity-50 transition-all cursor-pointer"
                  >
                    {isPublishing ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    Publish Notification
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* DELETE CONFIRMATION MODAL */}
      <AnimatePresence>
        {notificationToDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center gap-3 text-rose-400">
                <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-100">Delete Notification Broadcast</h3>
                  <p className="text-xs text-slate-400">This action will remove the notification immediately</p>
                </div>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                Are you sure you want to permanently delete this broadcast announcement? Users will no longer receive this popup.
              </p>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  onClick={() => setNotificationToDelete(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  id="confirm-delete-broadcast-btn"
                  onClick={() => handleDeleteNotification(notificationToDelete)}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold uppercase tracking-wider transition-all"
                >
                  Confirm Delete
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* PREVIEW MODAL */}
      <AnimatePresence>
        {previewNotification && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.92 }}
              className="bg-slate-900 border border-indigo-500/40 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden flex flex-col"
            >
              <div className="p-6 bg-slate-950/60 border-b border-slate-800 flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
                    <Sparkles className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                        {previewNotification.severity.toUpperCase()} PREVIEW
                      </span>
                      <span className="text-[10px] font-semibold text-slate-400 bg-slate-800 px-2 py-0.5 rounded-full border border-slate-700">
                        Audience: {previewNotification.audience.toUpperCase()}
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-slate-100 mt-1">
                      {previewNotification.title}
                    </h3>
                  </div>
                </div>

                <button
                  onClick={() => setPreviewNotification(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 md:p-8 space-y-4 max-h-[60vh] overflow-y-auto">
                <div className="text-slate-300 text-sm leading-relaxed whitespace-pre-wrap">
                  {previewNotification.message}
                </div>
                <div className="pt-4 border-t border-slate-800/60 flex items-center justify-between text-xs text-slate-500">
                  <span>Simulated User Login View</span>
                  <span>Target: {previewNotification.audience}</span>
                </div>
              </div>

              <div className="p-4 bg-slate-950/70 border-t border-slate-800 flex items-center justify-end">
                <button
                  onClick={() => setPreviewNotification(null)}
                  className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold uppercase tracking-wider"
                >
                  Close Preview
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
