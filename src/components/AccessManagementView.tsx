import React, { useState, useEffect, FormEvent } from "react";
import { api, isSuperAdminEmail } from "../lib/api";
import { 
  UserProfile, 
  AccessPermissions, 
  BlockedUserRecord,
  BroadcastNotification, 
  NotificationAudience, 
  NotificationSeverity,
  Quiz,
  Submission
} from "../types";
import {
  connectGoogleDrive,
  DriveAuthError,
  getDriveAccessToken,
  getDriveConnectedEmail,
  getDriveRootFolderUrl,
  uploadQuizPhotoToDrive
} from "../lib/googleDrive";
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
  MessageSquare,
  Mic,
  MicOff,
  Ban,
  UserCheck,
  Search,
  Camera,
  CloudUpload,
  ExternalLink
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { format } from "date-fns";

interface AccessManagementViewProps {
  currentUser: UserProfile;
}

export default function AccessManagementView({ currentUser }: AccessManagementViewProps) {
  const isAdmin = currentUser.role === "admin";
  const isSuperAdmin = isSuperAdminEmail(currentUser.email);
  const [loading, setLoading] = useState(true);
  const [permissions, setPermissions] = useState<AccessPermissions>({
    allowProfessorAnswerKeyDownload: true,
    allowProfessorReportPDFDownload: true,
    enableAudioMonitoring: true
  });
  const [isUpdatingPerms, setIsUpdatingPerms] = useState<string | null>(null);

  // Account Block / Unblock State (Super Admin Only)
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<Record<string, BlockedUserRecord>>({});
  const [userSearchQuery, setUserSearchQuery] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState<"all" | "student" | "professor" | "admin">("all");
  const [userStatusFilter, setUserStatusFilter] = useState<"all" | "active" | "blocked">("all");
  const [updatingBlockKey, setUpdatingBlockKey] = useState<string | null>(null);

  // Quiz Verification Photos -> Google Drive Sync (Super Admin Only)
  const [photoSubmissions, setPhotoSubmissions] = useState<Submission[]>([]);
  const [quizTitleMap, setQuizTitleMap] = useState<Record<string, string>>({});
  const [isSyncingAllPhotos, setIsSyncingAllPhotos] = useState(false);
  const [driveFolderLink, setDriveFolderLink] = useState<string | null>(getDriveRootFolderUrl());
  const [driveStatusMsg, setDriveStatusMsg] = useState<{ text: string; type: "success" | "error" | "info" } | null>(null);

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
      const [perms, notifs, usersList, blockedMap, quizzesList, subsList] = await Promise.all([
        api.getAccessPermissions(),
        api.getBroadcastNotifications(),
        isSuperAdmin ? api.getUsers(true) : Promise.resolve([]),
        isSuperAdmin ? api.getBlockedUsers() : Promise.resolve({}),
        isSuperAdmin ? api.getQuizzes(undefined, true) : Promise.resolve([] as Quiz[]),
        isSuperAdmin ? api.getSubmissions({}, true) : Promise.resolve([] as Submission[])
      ]);
      setPermissions({
        ...perms,
        enableAudioMonitoring: perms.enableAudioMonitoring ?? true
      });
      setNotifications(notifs);
      if (isSuperAdmin) {
        setAllUsers(usersList);
        setBlockedUsers(blockedMap);
        const titles: Record<string, string> = {};
        quizzesList.forEach(q => {
          titles[q.id] = q.title;
        });
        setQuizTitleMap(titles);
        setPhotoSubmissions(
          subsList.filter(s => Boolean(s.proctoringPhotos?.startPhoto?.dataUrl || s.proctoringPhotos?.submitPhoto?.dataUrl))
        );
      }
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
      const currentValue = key === "enableAudioMonitoring" ? (permissions.enableAudioMonitoring !== false) : Boolean(permissions[key]);
      const newValue = !currentValue;
      const updated = await api.updateAccessPermissions(
        { [key]: newValue },
        currentUser.email
      );
      setPermissions(updated);
      if (key === "allowProfessorAnswerKeyDownload") {
        showToast(`Professor Answer Key Download is now ${newValue ? "UNLOCKED" : "LOCKED"}`);
      } else if (key === "allowProfessorReportPDFDownload") {
        showToast(`Professor Student PDF Report Download is now ${newValue ? "UNLOCKED" : "LOCKED"}`);
      } else if (key === "enableAudioMonitoring") {
        showToast(`Audio Monitoring is now ${newValue ? "AVAILABLE" : "UNAVAILABLE"} for professors`);
      }
    } catch (err) {
      console.error("Failed to update access permission:", err);
      showToast("Error updating permission setting", "error");
    } finally {
      setIsUpdatingPerms(null);
    }
  };

  const isAccountBlocked = (u: UserProfile): boolean => {
    const emailLower = (u.email || "").trim().toLowerCase();
    if (isSuperAdminEmail(emailLower)) return false;
    if (emailLower && blockedUsers[emailLower]) return true;
    return (Object.values(blockedUsers) as BlockedUserRecord[]).some(entry => entry && entry.uid && entry.uid === u.uid);
  };

  const handleToggleUserBlock = async (target: UserProfile) => {
    if (!isSuperAdmin) return;
    const emailLower = (target.email || "").trim().toLowerCase();
    if (!emailLower) {
      showToast("This account is missing an email address.", "error");
      return;
    }
    if (isSuperAdminEmail(emailLower)) {
      showToast("Super Administrator accounts cannot be blocked.", "error");
      return;
    }
    const currentlyBlocked = isAccountBlocked(target);
    const nextBlocked = !currentlyBlocked;
    try {
      setUpdatingBlockKey(emailLower);
      const updatedMap = await api.setUserBlockedStatus(
        {
          uid: target.uid,
          email: emailLower,
          displayName: target.displayName
        },
        nextBlocked,
        currentUser.email
      );
      setBlockedUsers(updatedMap);
      showToast(
        nextBlocked
          ? `${target.displayName || emailLower} has been blocked from accessing the portal.`
          : `${target.displayName || emailLower} has been unblocked and restored.`
      );
    } catch (err: any) {
      console.error("Failed to update account block status:", err);
      showToast(err?.message || "Failed to update account status", "error");
    } finally {
      setUpdatingBlockKey(null);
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

  const filteredManagedUsers = allUsers.filter(u => {
    if (userRoleFilter !== "all" && u.role !== userRoleFilter) return false;
    const blocked = isAccountBlocked(u);
    if (userStatusFilter === "active" && blocked) return false;
    if (userStatusFilter === "blocked" && !blocked) return false;
    const q = userSearchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      (u.displayName || "").toLowerCase().includes(q) ||
      (u.email || "").toLowerCase().includes(q) ||
      (u.role || "").toLowerCase().includes(q)
    );
  });

  const totalBlockedCount = allUsers.filter(u => isAccountBlocked(u)).length;
  const isAudioMonitoringAvailable = permissions.enableAudioMonitoring !== false;

  const getSeverityBadge = (severity: NotificationSeverity) => {
    switch (severity) {
      case "urgent":
        return {
          bg: "bg-white/10 text-white border-white/20",
          icon: ShieldAlert,
          label: "Urgent Alert"
        };
      case "warning":
        return {
          bg: "bg-white/10 text-white border-white/20",
          icon: AlertTriangle,
          label: "Warning"
        };
      case "exam":
        return {
          bg: "bg-white/10 text-white border-white/20",
          icon: Sparkles,
          label: "Exam Notice"
        };
      case "info":
      default:
        return {
          bg: "bg-white/10 text-white border-white/20",
          icon: Info,
          label: "Info"
        };
    }
  };

  const getAudienceBadge = (audience: NotificationAudience) => {
    switch (audience) {
      case "student":
        return {
          bg: "bg-white/10 text-white border-white/20",
          icon: GraduationCap,
          label: "Students Only"
        };
      case "professor":
        return {
          bg: "bg-white/10 text-white border-white/20",
          icon: Briefcase,
          label: "Professors Only"
        };
      case "all":
      default:
        return {
          bg: "bg-white/10 text-white border-white/20",
          icon: Users,
          label: "All Users"
        };
    }
  };

  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4 p-8 text-center bg-neutral-900/60 border border-neutral-800 rounded-2xl">
        <div className="p-4 bg-white/10 text-white rounded-2xl border border-white/20">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h3 className="text-lg font-bold text-white">Access Restricted</h3>
        <p className="text-xs text-neutral-400 max-w-md">
          Access Management & Login Broadcast configurations are strictly restricted to System Administrators.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-white" />
        <p className="text-neutral-400 text-sm font-medium">Loading Access Management & Notification Controls...</p>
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
            className="fixed top-6 right-6 z-50 px-5 py-3.5 rounded-xl border border-neutral-700 bg-neutral-900 text-white shadow-2xl flex items-center gap-3"
          >
            {toastMessage.type === "success" ? (
              <CheckCircle2 className="w-5 h-5 text-white flex-shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-neutral-400 flex-shrink-0" />
            )}
            <span className="text-xs font-semibold">{toastMessage.text}</span>
            <button onClick={() => setToastMessage(null)} className="ml-2 text-neutral-400 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800/80 pb-6">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center text-white">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-100 tracking-tight">
                Access Management & Login Broadcasts
              </h1>
              <p className="text-slate-400 text-xs mt-0.5">
                {isSuperAdmin
                  ? "Control professor PDF exports, audio monitoring availability, account blocks, and login announcements"
                  : "Create and manage targeted login pop-up announcements for students and faculty"}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            id="refresh-access-mgmt-btn"
            onClick={loadData}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer"
            title="Refresh settings"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          {isAdmin && (
            <button
              id="new-broadcast-btn"
              onClick={() => setIsCreatingNotif(true)}
              className="px-4 py-2 bg-white hover:bg-neutral-200 text-black border border-white rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 shadow-lg transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4 text-black" />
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
              <Lock className="w-4 h-4 text-white" />
              <h2 className="text-base font-bold text-slate-200 uppercase tracking-wider">
                Professor Security & Audio Monitoring Controls
              </h2>
            </div>
            <span className="text-[11px] text-slate-500">
              Click toggles to enable or restrict access instantly
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* Card 1: Download Answer Key (PDF) */}
            <div
              id="card-lock-answer-key"
              className="p-6 rounded-2xl border transition-all duration-300 flex flex-col justify-between bg-slate-900/90 border-slate-800 hover:border-slate-700"
            >
              <div>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl border flex items-center justify-center bg-white/10 border-white/20 text-white">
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
                        ? "bg-white text-black border-white"
                        : "bg-neutral-900 text-neutral-400 border-neutral-700"
                    }`}
                  >
                    {permissions.allowProfessorAnswerKeyDownload ? "UNLOCKED" : "LOCKED"}
                  </span>
                </div>

                <div className="mt-4 p-3.5 bg-slate-950/60 rounded-xl border border-slate-800/80 text-xs text-slate-400 leading-relaxed">
                  {permissions.allowProfessorAnswerKeyDownload ? (
                    <div className="flex items-center gap-2 text-white/90">
                      <Unlock className="w-4 h-4 flex-shrink-0" />
                      <span>Faculty can generate and download official PDF answer keys for all deployed quizzes.</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-neutral-400">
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
                      ? "bg-neutral-800 hover:bg-neutral-700 text-white border border-neutral-700"
                      : "bg-white hover:bg-neutral-200 text-black border border-white"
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
              className="p-6 rounded-2xl border transition-all duration-300 flex flex-col justify-between bg-slate-900/90 border-slate-800 hover:border-slate-700"
            >
              <div>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl border flex items-center justify-center bg-white/10 border-white/20 text-white">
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
                        ? "bg-white text-black border-white"
                        : "bg-neutral-900 text-neutral-400 border-neutral-700"
                    }`}
                  >
                    {permissions.allowProfessorReportPDFDownload ? "UNLOCKED" : "LOCKED"}
                  </span>
                </div>

                <div className="mt-4 p-3.5 bg-slate-950/60 rounded-xl border border-slate-800/80 text-xs text-slate-400 leading-relaxed">
                  {permissions.allowProfessorReportPDFDownload ? (
                    <div className="flex items-center gap-2 text-white/90">
                      <Unlock className="w-4 h-4 flex-shrink-0" />
                      <span>Faculty can compile and export detailed student score & integrity PDF reports.</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-neutral-400">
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
                      ? "bg-neutral-800 hover:bg-neutral-700 text-white border border-neutral-700"
                      : "bg-white hover:bg-neutral-200 text-black border border-white"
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

            {/* Card 3: Audio Monitoring Availability */}
            <div
              id="card-lock-audio-monitoring"
              className="p-6 rounded-2xl border transition-all duration-300 flex flex-col justify-between bg-slate-900/90 border-slate-800 hover:border-slate-700"
            >
              <div>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl border flex items-center justify-center bg-white/10 border-white/20 text-white">
                      {isAudioMonitoringAvailable ? (
                        <Mic className="w-6 h-6" />
                      ) : (
                        <MicOff className="w-6 h-6 text-neutral-400" />
                      )}
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-100">
                        Audio Monitoring
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Control whether professors can use audio monitoring
                      </p>
                    </div>
                  </div>

                  {/* Status Badge */}
                  <span
                    className={`text-[10px] font-black uppercase tracking-wider px-3 py-1 rounded-full border whitespace-nowrap ${
                      isAudioMonitoringAvailable
                        ? "bg-white text-black border-white"
                        : "bg-neutral-900 text-neutral-400 border-neutral-700"
                    }`}
                  >
                    {isAudioMonitoringAvailable ? "AVAILABLE" : "UNAVAILABLE"}
                  </span>
                </div>

                <div className="mt-4 p-3.5 bg-slate-950/60 rounded-xl border border-slate-800/80 text-xs text-slate-400 leading-relaxed">
                  {isAudioMonitoringAvailable ? (
                    <div className="flex items-center gap-2 text-white/90">
                      <Mic className="w-4 h-4 flex-shrink-0" />
                      <span>Professors can choose to enable audio monitoring on individual quizzes.</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-neutral-400">
                      <MicOff className="w-4 h-4 flex-shrink-0" />
                      <span>Audio monitoring is unavailable. Professors cannot turn it on or run it in quizzes.</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-800/80 flex items-center justify-between gap-2">
                <span className="text-[10px] text-slate-500">
                  {permissions.updatedAt ? `Last modified: ${format(new Date(permissions.updatedAt), "MMM d, h:mm a")}` : "Default setting"}
                </span>

                <button
                  id="toggle-audio-monitoring-availability-btn"
                  onClick={() => handleTogglePermission("enableAudioMonitoring")}
                  disabled={isUpdatingPerms === "enableAudioMonitoring"}
                  className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
                    isAudioMonitoringAvailable
                      ? "bg-neutral-800 hover:bg-neutral-700 text-white border border-neutral-700"
                      : "bg-white hover:bg-neutral-200 text-black border border-white"
                  } disabled:opacity-50`}
                >
                  {isUpdatingPerms === "enableAudioMonitoring" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : isAudioMonitoringAvailable ? (
                    <>
                      <MicOff className="w-3.5 h-3.5" />
                      Make Unavailable
                    </>
                  ) : (
                    <>
                      <Mic className="w-3.5 h-3.5" />
                      Make Available
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* SECTION 1.25: Quiz Verification Photos -> Google Drive Sync (Super Admin Only) */}
          {(() => {
            const activeDriveEmail = (getDriveConnectedEmail() || currentUser.email || "").trim().toLowerCase();
            const totalCapturedCount = photoSubmissions.reduce(
              (sum, s) =>
                sum +
                (s.proctoringPhotos?.startPhoto?.dataUrl ? 1 : 0) +
                (s.proctoringPhotos?.submitPhoto?.dataUrl ? 1 : 0),
              0
            );
            const pendingCount = photoSubmissions.reduce((sum, s) => {
              const p = s.proctoringPhotos;
              let c = 0;
              if (p?.startPhoto?.dataUrl && !(p.startPhoto.driveFileId && p.startPhoto.driveUploadedBy === activeDriveEmail)) c++;
              if (p?.submitPhoto?.dataUrl && !(p.submitPhoto.driveFileId && p.submitPhoto.driveUploadedBy === activeDriveEmail)) c++;
              return sum + c;
            }, 0);

            const handleSyncAllCapturedToDrive = async () => {
              try {
                setIsSyncingAllPhotos(true);
                setDriveStatusMsg(null);
                const existingToken = getDriveAccessToken();
                const { accessToken, email: driveEmail } = existingToken
                  ? { accessToken: existingToken, email: getDriveConnectedEmail() || activeDriveEmail }
                  : await connectGoogleDrive();

                let uploadedTotal = 0;
                const updatedMap = new Map<string, Submission>();

                for (const sub of photoSubmissions) {
                  const photos = { ...(sub.proctoringPhotos || {}) };
                  let subChanged = false;
                  const quizTitle = quizTitleMap[sub.quizId] || sub.quizId;

                  if (photos.startPhoto?.dataUrl && !(photos.startPhoto.driveFileId && photos.startPhoto.driveUploadedBy === driveEmail)) {
                    const res = await uploadQuizPhotoToDrive({
                      dataUrl: photos.startPhoto.dataUrl,
                      quizTitle,
                      quizId: sub.quizId,
                      studentEmail: sub.studentEmail || sub.studentId,
                      stage: "START",
                      capturedAt: photos.startPhoto.capturedAt,
                      accessToken
                    });
                    photos.startPhoto = {
                      ...photos.startPhoto,
                      driveFileId: res.fileId,
                      driveWebViewLink: res.webViewLink,
                      driveUploadedBy: res.uploadedBy || driveEmail
                    };
                    uploadedTotal++;
                    subChanged = true;
                  }

                  if (photos.submitPhoto?.dataUrl && !(photos.submitPhoto.driveFileId && photos.submitPhoto.driveUploadedBy === driveEmail)) {
                    const res = await uploadQuizPhotoToDrive({
                      dataUrl: photos.submitPhoto.dataUrl,
                      quizTitle,
                      quizId: sub.quizId,
                      studentEmail: sub.studentEmail || sub.studentId,
                      stage: "SUBMIT",
                      capturedAt: photos.submitPhoto.capturedAt,
                      accessToken
                    });
                    photos.submitPhoto = {
                      ...photos.submitPhoto,
                      driveFileId: res.fileId,
                      driveWebViewLink: res.webViewLink,
                      driveUploadedBy: res.uploadedBy || driveEmail
                    };
                    uploadedTotal++;
                    subChanged = true;
                  }

                  if (subChanged) {
                    const updatedSub: Submission = { ...sub, proctoringPhotos: photos };
                    await api.saveSubmission(updatedSub);
                    updatedMap.set(updatedSub.id, updatedSub);
                  }
                }

                if (updatedMap.size > 0) {
                  setPhotoSubmissions(prev => prev.map(s => updatedMap.get(s.id) || s));
                }

                const rootUrl = getDriveRootFolderUrl();
                if (rootUrl) setDriveFolderLink(rootUrl);

                setDriveStatusMsg({
                  text: uploadedTotal > 0
                    ? `Saved ${uploadedTotal} photo${uploadedTotal !== 1 ? "s" : ""} to Google Drive (${driveEmail}) inside "Quiz Verification Photos".`
                    : `All ${totalCapturedCount} captured photo${totalCapturedCount !== 1 ? "s are" : " is"} already saved in Google Drive (${driveEmail}).`,
                  type: "success"
                });
              } catch (err: any) {
                if (err?.code === "auth/popup-closed-by-user" || err?.code === "auth/cancelled-popup-request") {
                  return;
                }
                setDriveStatusMsg({
                  text: err instanceof DriveAuthError
                    ? err.message
                    : (err?.message || "Failed to save photos to Google Drive."),
                  type: "error"
                });
              } finally {
                setIsSyncingAllPhotos(false);
              }
            };

            return (
              <div id="drive-verification-photos-section" className="space-y-4 pt-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Camera className="w-4 h-4 text-white" />
                    <h2 className="text-base font-bold text-slate-200 uppercase tracking-wider">
                      Quiz Verification Photos (Google Drive)
                    </h2>
                    {pendingCount > 0 && (
                      <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        {pendingCount} Pending Upload
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {driveFolderLink && (
                      <a
                        href={driveFolderLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Open Drive Folder
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={handleSyncAllCapturedToDrive}
                      disabled={isSyncingAllPhotos || totalCapturedCount === 0}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-white hover:bg-neutral-200 disabled:bg-slate-800 disabled:text-slate-500 disabled:border-slate-700 text-black border border-white transition-all cursor-pointer disabled:cursor-not-allowed"
                    >
                      {isSyncingAllPhotos ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CloudUpload className="w-3.5 h-3.5" />
                      )}
                      {isSyncingAllPhotos
                        ? "Saving to Drive..."
                        : pendingCount > 0
                          ? `Save All to My Drive (${pendingCount})`
                          : totalCapturedCount > 0
                            ? "All Saved to Drive"
                            : "No Photos Yet"}
                    </button>
                  </div>
                </div>

                {driveStatusMsg && (
                  <div
                    className={`px-4 py-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 ${
                      driveStatusMsg.type === "success"
                        ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                        : driveStatusMsg.type === "error"
                          ? "bg-red-500/10 border-red-500/30 text-red-300"
                          : "bg-slate-800 border-slate-700 text-slate-300"
                    }`}
                  >
                    <span>{driveStatusMsg.text}</span>
                    <button
                      type="button"
                      onClick={() => setDriveStatusMsg(null)}
                      className="opacity-70 hover:opacity-100 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                <div className="p-5 rounded-2xl border bg-slate-900/90 border-slate-800">
                  {photoSubmissions.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-6">
                      No student verification photos have been captured yet. Photos captured when students start and submit quizzes will appear here and save to your Google Drive when synced.
                    </p>
                  ) : (
                    <div className="space-y-4 max-h-[420px] overflow-y-auto pr-1">
                      {photoSubmissions.map(sub => {
                        const startP = sub.proctoringPhotos?.startPhoto;
                        const submitP = sub.proctoringPhotos?.submitPhoto;
                        return (
                          <div
                            key={sub.id}
                            className="p-4 rounded-xl border border-slate-800 bg-slate-950/70 space-y-3"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                              <div>
                                <p className="text-xs font-bold text-slate-100">{sub.studentEmail}</p>
                                <p className="text-[11px] text-slate-400">
                                  Quiz: {quizTitleMap[sub.quizId] || sub.quizId}
                                </p>
                              </div>
                              <span className="text-[10px] font-mono text-slate-500">
                                {format(new Date(sub.submittedAt), "MMM d, yyyy h:mm a")}
                              </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {([
                                { label: "Start Photo", photo: startP },
                                { label: "Submission Photo", photo: submitP }
                              ]).map(({ label, photo }) => (
                                <div key={label} className="border border-slate-800 rounded-lg p-2.5 bg-black/60 space-y-2">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300">{label}</span>
                                    {photo?.driveWebViewLink ? (
                                      <a
                                        href={photo.driveWebViewLink}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-300 hover:text-indigo-200"
                                      >
                                        Open in Drive
                                        <ExternalLink className="w-3 h-3" />
                                      </a>
                                    ) : photo?.dataUrl ? (
                                      <span className="text-[10px] text-amber-300 font-semibold">Pending Sync</span>
                                    ) : (
                                      <span className="text-[10px] text-slate-500">Not captured</span>
                                    )}
                                  </div>
                                  {photo?.dataUrl && (
                                    <img
                                      src={photo.dataUrl}
                                      alt={`${label} for ${sub.studentEmail}`}
                                      className="w-full h-36 object-cover rounded border border-slate-800"
                                    />
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* SECTION 1.5: Super Admin Account Access Control (Block / Unblock) */}
          <div id="account-block-control-section" className="space-y-4 pt-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Ban className="w-4 h-4 text-white" />
                <h2 className="text-base font-bold text-slate-200 uppercase tracking-wider">
                  Account Access Control (Block / Unblock)
                </h2>
                {totalBlockedCount > 0 && (
                  <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full bg-red-500/20 text-red-300 border border-red-500/30">
                    {totalBlockedCount} Blocked
                  </span>
                )}
              </div>
              <span className="text-[11px] text-slate-500">
                Blocked users are signed out and prevented from starting quizzes
              </span>
            </div>

            <div className="p-5 rounded-2xl border bg-slate-900/90 border-slate-800 space-y-4">
              {/* Search & Filters */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="access-user-search-input"
                    type="text"
                    value={userSearchQuery}
                    onChange={(e) => setUserSearchQuery(e.target.value)}
                    placeholder="Search user by name or email..."
                    className="w-full pl-10 pr-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-slate-600"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-xl">
                    {(["all", "student", "professor", "admin"] as const).map(role => (
                      <button
                        key={role}
                        type="button"
                        onClick={() => setUserRoleFilter(role)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize transition-all cursor-pointer ${
                          userRoleFilter === role
                            ? "bg-white text-black font-bold"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        {role === "all" ? "All Roles" : `${role}s`}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-xl">
                    {(["all", "active", "blocked"] as const).map(status => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setUserStatusFilter(status)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize transition-all cursor-pointer ${
                          userStatusFilter === status
                            ? "bg-white text-black font-bold"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Users List */}
              <div className="overflow-x-auto rounded-xl border border-slate-800/80 bg-slate-950/60">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800/80 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <th className="py-3 px-4">Account</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 text-xs">
                    {filteredManagedUsers.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-8 px-4 text-center text-slate-500">
                          No accounts match your current search or filters.
                        </td>
                      </tr>
                    ) : (
                      filteredManagedUsers.map((account) => {
                        const emailLower = (account.email || "").trim().toLowerCase();
                        const accountIsSuperAdmin = isSuperAdminEmail(emailLower);
                        const blocked = isAccountBlocked(account);
                        const isUpdating = updatingBlockKey === emailLower;
                        const blockedRecord = blockedUsers[emailLower];

                        return (
                          <tr
                            key={account.uid || emailLower}
                            className="hover:bg-slate-900/50 transition-colors"
                          >
                            <td className="py-3 px-4">
                              <div className="flex flex-col">
                                <span className="font-semibold text-slate-100">
                                  {account.displayName || emailLower.split("@")[0] || "Unnamed User"}
                                </span>
                                <span className="text-[11px] text-slate-400">{account.email}</span>
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-slate-800 text-slate-300 border border-slate-700">
                                {account.role}
                              </span>
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex flex-col gap-0.5">
                                {accountIsSuperAdmin ? (
                                  <span className="inline-flex w-fit items-center px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-white text-black border border-white">
                                    SUPER ADMIN
                                  </span>
                                ) : blocked ? (
                                  <span className="inline-flex w-fit items-center px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-red-500/15 text-red-300 border border-red-500/40">
                                    BLOCKED
                                  </span>
                                ) : (
                                  <span className="inline-flex w-fit items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                    ACTIVE
                                  </span>
                                )}
                                {blocked && blockedRecord?.blockedAt && (
                                  <span className="text-[10px] text-slate-500">
                                    {format(new Date(blockedRecord.blockedAt), "MMM d, h:mm a")}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right">
                              {accountIsSuperAdmin ? (
                                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                                  Protected
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleToggleUserBlock(account)}
                                  disabled={isUpdating}
                                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50 ${
                                    blocked
                                      ? "bg-white hover:bg-neutral-200 text-black border border-white"
                                      : "bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-500/40"
                                  }`}
                                >
                                  {isUpdating ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : blocked ? (
                                    <>
                                      <UserCheck className="w-3.5 h-3.5" />
                                      Unblock
                                    </>
                                  ) : (
                                    <>
                                      <Ban className="w-3.5 h-3.5" />
                                      Block
                                    </>
                                  )}
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: Role-Based Broadcast Login Notifications Manager */}
      <div className="space-y-4 pt-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-white" />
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
                  ? "bg-white text-black shadow-md font-bold"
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
                  ? "bg-white text-black shadow-md font-bold"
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
                  ? "bg-white text-black shadow-md font-bold"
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
                className="mt-2 px-4 py-2 bg-white hover:bg-neutral-200 text-black text-xs font-bold uppercase tracking-wider rounded-xl inline-flex items-center gap-2 shadow-lg cursor-pointer"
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
                          <span className="text-[10px] font-bold text-white bg-white/10 border border-white/20 px-2 py-0.5 rounded-full flex items-center gap-1">
                            <Sparkles className="w-3 h-3" />
                            Pop-up on Every Login
                          </span>
                        )}
                        <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full border ${
                          notif.isActive
                            ? "bg-white/10 text-white border-white/20"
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
                        className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer"
                        title="Preview Login Popup Dialog"
                      >
                        <Eye className="w-3.5 h-3.5 text-white" />
                        Preview
                      </button>

                      {isAdmin && (
                        <>
                          {/* Toggle Active Button */}
                          <button
                            id={`toggle-notif-${notif.id}`}
                            onClick={() => handleToggleNotificationActive(notif)}
                            className={`p-1.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${
                              notif.isActive
                                ? "bg-white text-black border-white"
                                : "bg-slate-800 border-slate-700 text-slate-400 hover:text-white"
                            }`}
                            title={notif.isActive ? "Deactivate notification" : "Activate notification"}
                          >
                            {notif.isActive ? (
                              <ToggleRight className="w-4 h-4 text-black" />
                            ) : (
                              <ToggleLeft className="w-4 h-4 text-slate-500" />
                            )}
                          </button>

                          {/* Delete Button */}
                          <button
                            id={`delete-notif-${notif.id}`}
                            onClick={() => setNotificationToDelete(notif.id)}
                            className="p-1.5 bg-slate-800 hover:bg-neutral-700 text-slate-400 hover:text-white border border-slate-700 hover:border-slate-500 rounded-lg transition-all cursor-pointer"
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
                  <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center text-white">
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
                  className="p-2 text-slate-500 hover:text-slate-300 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {formError && (
                <div className="mb-5 p-3.5 bg-neutral-900 border border-neutral-700 rounded-xl text-xs text-white flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0 text-white" />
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
                      className={`p-3 rounded-xl border text-xs font-bold flex flex-col items-center gap-1.5 transition-all cursor-pointer ${
                        notifAudience === "all"
                          ? "bg-white text-black border-white shadow-md font-bold"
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
                      className={`p-3 rounded-xl border text-xs font-bold flex flex-col items-center gap-1.5 transition-all cursor-pointer ${
                        notifAudience === "student"
                          ? "bg-white text-black border-white shadow-md font-bold"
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
                      className={`p-3 rounded-xl border text-xs font-bold flex flex-col items-center gap-1.5 transition-all cursor-pointer ${
                        notifAudience === "professor"
                          ? "bg-white text-black border-white shadow-md font-bold"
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
                      { id: "info", label: "Information", icon: Info },
                      { id: "exam", label: "Exam Notice", icon: Sparkles },
                      { id: "warning", label: "Warning", icon: AlertTriangle },
                      { id: "urgent", label: "Urgent Alert", icon: ShieldAlert }
                    ].map(item => {
                      const Icon = item.icon;
                      const isSelected = notifSeverity === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          id={`select-severity-${item.id}`}
                          onClick={() => setNotifSeverity(item.id as NotificationSeverity)}
                          className={`p-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                            isSelected
                              ? "bg-white text-black border-white font-bold"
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
                    className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-slate-200 text-sm focus:border-white outline-none transition-all"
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
                    className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-slate-200 text-sm focus:border-white outline-none transition-all resize-none"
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
                      className="w-4 h-4 accent-white rounded cursor-pointer"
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
                      className="w-4 h-4 accent-white rounded cursor-pointer"
                    />
                  </label>
                </div>

                {/* Modal Footer */}
                <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => setIsCreatingNotif(false)}
                    className="px-4 py-2.5 text-xs font-semibold text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    id="submit-broadcast-btn"
                    disabled={isPublishing}
                    className="px-6 py-2.5 bg-white hover:bg-neutral-200 text-black rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 shadow-lg disabled:opacity-50 transition-all cursor-pointer"
                  >
                    {isPublishing ? (
                      <Loader2 className="w-4 h-4 animate-spin text-black" />
                    ) : (
                      <Send className="w-4 h-4 text-black" />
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
              <div className="flex items-center gap-3 text-white">
                <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center">
                  <Trash2 className="w-5 h-5 text-white" />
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
                  className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  id="confirm-delete-broadcast-btn"
                  onClick={() => handleDeleteNotification(notificationToDelete)}
                  className="px-4 py-2 bg-white hover:bg-neutral-200 text-black rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer"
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
              className="bg-slate-900 border border-neutral-700 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden flex flex-col"
            >
              <div className="p-6 bg-slate-950/60 border-b border-slate-800 flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center text-white">
                    <Sparkles className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/10 text-white border border-white/20">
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
                  className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg cursor-pointer"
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
                  className="px-6 py-2.5 bg-white hover:bg-neutral-200 text-black rounded-xl text-xs font-bold uppercase tracking-wider cursor-pointer"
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
