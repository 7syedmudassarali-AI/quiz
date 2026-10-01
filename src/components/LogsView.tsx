import { useState, useEffect } from "react";
import { api } from "../lib/api";
import { ActivityLog, LogSeverity, UserProfile } from "../types";
import { 
  FileText, 
  Search, 
  Filter, 
  RefreshCw, 
  ShieldAlert, 
  CheckCircle2, 
  AlertTriangle, 
  Info, 
  Trash2, 
  Download, 
  Loader2, 
  Clock, 
  User, 
  FileCheck, 
  Zap, 
  Shield,
  Layers,
  CheckSquare,
  Square,
  X
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface LogsViewProps {
  currentUser: UserProfile;
}

export default function LogsView({ currentUser }: LogsViewProps) {
  // Allow delete permissions for authorized administrators
  const canDelete = currentUser.role === "admin";
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [severityFilter, setSeverityFilter] = useState<string>("all");
  const [isClearing, setIsClearing] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [logToDelete, setLogToDelete] = useState<ActivityLog | null>(null);
  const [isDeletingSingle, setIsDeletingSingle] = useState<string | null>(null);
  
  // Selection state for batch deletion
  const [selectedLogIds, setSelectedLogIds] = useState<Set<string>>(new Set());
  const [isBatchDeleting, setIsBatchDeleting] = useState(false);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const showToast = (text: string, type: "success" | "error" = "success") => {
    setToastMessage({ text, type });
    setTimeout(() => {
      setToastMessage(null);
    }, 4000);
  };

  const loadLogs = async () => {
    try {
      setLoading(true);
      const logList = await api.getLogs(300);
      setLogs(logList);
      setSelectedLogIds(new Set());
    } catch (err) {
      console.error("Failed to load audit logs:", err);
      showToast("Failed to load audit logs", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser.role !== "admin") {
      setLoading(false);
      return;
    }
    loadLogs();
  }, [currentUser.role]);

  if (currentUser.role !== "admin") {
    return (
      <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl p-10 text-center max-w-lg mx-auto my-12">
        <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center mx-auto mb-4">
          <ShieldAlert className="w-6 h-6 text-white" />
        </div>
        <h2 className="text-lg font-bold text-white uppercase">Restricted Access</h2>
        <p className="text-xs text-neutral-400 mt-2">
          System audit and security logs are restricted to System Administrators only.
        </p>
      </div>
    );
  }

  // Clear all logs
  const handleClearLogs = async () => {
    if (!canDelete) return;
    setIsClearing(true);
    try {
      await api.clearLogs();
      setShowClearConfirm(false);
      setSelectedLogIds(new Set());
      setLogs([]);
      showToast("All system audit logs have been deleted successfully");
    } catch (err) {
      console.error("Failed to clear logs:", err);
      showToast("Failed to delete activity logs", "error");
    } finally {
      setIsClearing(false);
    }
  };

  // Delete a single log
  const handleDeleteSingleLog = async (logId: string) => {
    if (!canDelete) return;
    setIsDeletingSingle(logId);
    try {
      await api.deleteLog(logId);
      setLogs(prev => prev.filter(l => l.id !== logId));
      setSelectedLogIds(prev => {
        const next = new Set(prev);
        next.delete(logId);
        return next;
      });
      setLogToDelete(null);
      showToast("Audit log entry deleted successfully");
    } catch (err) {
      console.error("Failed to delete log entry:", err);
      showToast("Failed to delete log entry", "error");
    } finally {
      setIsDeletingSingle(null);
    }
  };

  // Delete selected logs in batch
  const handleBatchDelete = async () => {
    if (!canDelete || selectedLogIds.size === 0) return;
    setIsBatchDeleting(true);
    const count = selectedLogIds.size;
    try {
      const idsToDelete: string[] = Array.from(selectedLogIds);
      await api.deleteLogs(idsToDelete);
      setLogs(prev => prev.filter(l => !selectedLogIds.has(l.id)));
      setSelectedLogIds(new Set());
      setShowBatchDeleteConfirm(false);
      showToast(`Deleted ${count} selected audit log${count > 1 ? "s" : ""}`);
    } catch (err) {
      console.error("Failed to batch delete logs:", err);
      showToast("Failed to delete selected logs", "error");
    } finally {
      setIsBatchDeleting(false);
    }
  };

  const formatLogDetails = (log: ActivityLog): string => {
    let details = log.details || "";
    if (log.type === "complaint" || (log.action && log.action.toLowerCase().includes("complaint"))) {
      // Replace "by <email>" with "by Resolved by Admin"
      details = details.replace(/\bby\s+[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/gi, "by Resolved by Admin");
      // Replace "dispatched to: <emails>" with "dispatched to: candidate & course professor"
      details = details.replace(/dispatched to:\s*[^\]]+/gi, "dispatched to: candidate & course professor");
    }
    return details;
  };

  const formatLogUserEmail = (log: ActivityLog): string | null => {
    if (log.type === "complaint" || (log.action && log.action.toLowerCase().includes("complaint"))) {
      if (log.userRole === "admin" || (log.userEmail && (log.action?.toLowerCase().includes("resolved") || log.action?.toLowerCase().includes("deleted") || log.action?.toLowerCase().includes("batch") || log.action?.toLowerCase().includes("progress")))) {
        return "Resolved by Admin";
      }
    }
    if (log.userEmail === "Resolved by Admin") {
      return "Resolved by Admin";
    }
    return log.userEmail || null;
  };

  const exportLogsAsCSV = () => {
    const headers = ["Timestamp", "Date", "Severity", "Type", "Action", "User_Email", "User_Role", "Quiz_ID", "Details"];
    const rows = filteredLogs.map(l => [
      l.timestamp,
      new Date(l.timestamp).toISOString(),
      l.severity,
      l.type,
      `"${(l.action || "").replace(/"/g, '""')}"`,
      `"${(formatLogUserEmail(l) || "").replace(/"/g, '""')}"`,
      l.userRole || "",
      l.quizId || "",
      `"${(formatLogDetails(l) || "").replace(/"/g, '""')}"`
    ]);

    const csvContent = [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `UET_Audit_Logs_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Filtered logs
  const filteredLogs = logs.filter(log => {
    if (currentUser.role === "student" && log.userEmail && log.userEmail !== currentUser.email) {
      return false;
    }

    const matchesSearch = 
      (log.action || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (formatLogDetails(log) || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (formatLogUserEmail(log) || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (log.quizId || "").toLowerCase().includes(searchQuery.toLowerCase());

    const matchesType = typeFilter === "all" || log.type === typeFilter;
    const matchesSeverity = severityFilter === "all" || log.severity === severityFilter;

    return matchesSearch && matchesType && matchesSeverity;
  });

  // Toggle single item selection
  const toggleSelectLog = (id: string) => {
    setSelectedLogIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  // Toggle select all filtered logs
  const toggleSelectAll = () => {
    if (selectedLogIds.size === filteredLogs.length && filteredLogs.length > 0) {
      setSelectedLogIds(new Set());
    } else {
      setSelectedLogIds(new Set(filteredLogs.map(l => l.id)));
    }
  };

  const totalViolations = logs.filter(l => l.type === "violation" || l.severity === "security" || l.severity === "warning").length;
  const totalSubmissions = logs.filter(l => l.type === "submission").length;
  const totalQuizEvents = logs.filter(l => l.type === "quiz").length;
  const totalAccountEvents = logs.filter(l => l.type === "account").length;

  const getSeverityStyle = (sev: LogSeverity) => {
    switch (sev) {
      case "security":
        return {
          bg: "bg-white/10 text-white border-white/20",
          icon: ShieldAlert,
          dot: "bg-white"
        };
      case "warning":
        return {
          bg: "bg-neutral-800 text-neutral-200 border-neutral-700",
          icon: AlertTriangle,
          dot: "bg-neutral-300"
        };
      case "error":
        return {
          bg: "bg-white/10 text-white border-white/20",
          icon: AlertTriangle,
          dot: "bg-white"
        };
      default:
        return {
          bg: "bg-neutral-900 text-neutral-300 border-neutral-800",
          icon: Info,
          dot: "bg-neutral-400"
        };
    }
  };

  const isAllSelected = filteredLogs.length > 0 && selectedLogIds.size === filteredLogs.length;
  const isPartiallySelected = selectedLogIds.size > 0 && selectedLogIds.size < filteredLogs.length;

  return (
    <div id="logs-view-container" className="space-y-8 animate-in fade-in duration-300">
      {/* Toast Feedback */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-6 right-6 z-50 px-5 py-3.5 rounded-xl border shadow-xl flex items-center gap-3 bg-neutral-900 border-neutral-700 text-white"
          >
            {toastMessage.type === "success" ? (
              <CheckCircle2 className="w-5 h-5 text-white flex-shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-neutral-300 flex-shrink-0" />
            )}
            <span className="text-xs font-semibold">{toastMessage.text}</span>
            <button onClick={() => setToastMessage(null)} className="ml-2 text-neutral-400 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-800 pb-6">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-white/10 text-white rounded-2xl border border-white/20 shadow-lg shadow-white/5">
            <FileText className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-2xl font-black tracking-tight text-white uppercase">
              System <span className="text-neutral-400">Audit & Logs</span>
            </h2>
            <p className="text-xs text-neutral-400 mt-0.5">
              Live event stream, proctoring security anomalies & candidate submission logs
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            id="refresh-logs-btn"
            onClick={loadLogs}
            className="p-2.5 bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white rounded-xl border border-neutral-800 transition-colors"
            title="Refresh logs"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>

          {canDelete && (
            <button
              id="clear-all-logs-btn"
              onClick={() => setShowClearConfirm(true)}
              className="px-4 py-2.5 bg-neutral-900 hover:bg-white text-neutral-300 hover:text-black font-bold rounded-xl border border-neutral-700 hover:border-white transition-all text-xs flex items-center gap-2 cursor-pointer shadow-md"
              title="Delete all activity logs from database"
            >
              <Trash2 className="w-4 h-4" />
              Delete All Logs
            </button>
          )}
        </div>
      </div>

      {/* KPI Metric Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider">Total Stream</p>
            <Layers className="w-4 h-4 text-neutral-400" />
          </div>
          <p className="text-2xl font-black text-white mt-2">{logs.length}</p>
          <p className="text-[10px] text-neutral-500 mt-1">Recorded audit operations</p>
        </div>

        <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-neutral-300 uppercase tracking-wider">Security Alerts</p>
            <ShieldAlert className="w-4 h-4 text-white" />
          </div>
          <p className="text-2xl font-black text-white mt-2">{totalViolations}</p>
          <p className="text-[10px] text-neutral-400 mt-1">Tab switches & anomalies</p>
        </div>

        <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-neutral-300 uppercase tracking-wider">Submissions</p>
            <FileCheck className="w-4 h-4 text-white" />
          </div>
          <p className="text-2xl font-black text-white mt-2">{totalSubmissions}</p>
          <p className="text-[10px] text-neutral-400 mt-1">Candidate answer logs</p>
        </div>

        <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-neutral-300 uppercase tracking-wider">Assessments</p>
            <Zap className="w-4 h-4 text-white" />
          </div>
          <p className="text-2xl font-black text-white mt-2">{totalQuizEvents}</p>
          <p className="text-[10px] text-neutral-400 mt-1">Deployed quiz protocols</p>
        </div>
      </div>

      {/* Filter Toolbar & Batch Delete Controls */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              id="search-logs-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search logs by action, candidate email, details or quiz ID..."
              className="w-full bg-black border border-neutral-800 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-white transition-all font-mono"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <select
              id="filter-log-type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="bg-neutral-900 border border-neutral-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-white font-medium cursor-pointer"
            >
              <option value="all">All Event Types</option>
              <option value="violation">Security Violations</option>
              <option value="submission">Quiz Submissions</option>
              <option value="quiz">Quiz Operations</option>
              <option value="account">Account Events</option>
              <option value="complaint">Complaint Events</option>
              <option value="system">System & Security</option>
            </select>

            <select
              id="filter-log-severity"
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="bg-neutral-900 border border-neutral-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-white font-medium cursor-pointer"
            >
              <option value="all">All Severities</option>
              <option value="info">Info</option>
              <option value="warning">Warning</option>
              <option value="security">Security Breach</option>
            </select>
          </div>
        </div>

        {/* Batch Selection Bar */}
        {canDelete && filteredLogs.length > 0 && (
          <div className="flex items-center justify-between p-2.5 bg-neutral-900 border border-neutral-800 rounded-xl text-xs flex-wrap gap-2">
            <div className="flex items-center gap-3">
              <button
                id="select-all-logs-btn"
                onClick={toggleSelectAll}
                className="flex items-center gap-2 text-neutral-300 hover:text-white font-semibold px-2 py-1 rounded hover:bg-neutral-800 transition-colors cursor-pointer"
              >
                {isAllSelected ? (
                  <CheckSquare className="w-4 h-4 text-white" />
                ) : isPartiallySelected ? (
                  <div className="w-4 h-4 rounded border border-white bg-white/20 flex items-center justify-center">
                    <div className="w-2 h-0.5 bg-white" />
                  </div>
                ) : (
                  <Square className="w-4 h-4 text-neutral-500" />
                )}
                <span>Select All ({filteredLogs.length})</span>
              </button>

              {selectedLogIds.size > 0 && (
                <span className="text-white font-medium bg-white/10 border border-white/20 px-2.5 py-0.5 rounded-full text-[11px]">
                  {selectedLogIds.size} selected
                </span>
              )}
            </div>

            {selectedLogIds.size > 0 && (
              <button
                id="batch-delete-logs-btn"
                onClick={() => setShowBatchDeleteConfirm(true)}
                className="px-3.5 py-1.5 bg-white hover:bg-neutral-200 text-black rounded-lg font-bold text-xs flex items-center gap-1.5 shadow-md transition-all cursor-pointer border border-white"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Selected ({selectedLogIds.size})
              </button>
            )}
          </div>
        )}
      </div>

      {/* Logs Stream List */}
      <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl p-4 shadow-sm">
        {loading ? (
          <div className="py-16 text-center text-neutral-400">
            <Loader2 className="w-6 h-6 animate-spin mx-auto text-white mb-2" />
            Streaming audit logs from Cloudflare D1...
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="py-16 text-center text-neutral-400 text-xs">
            No audit logs match the current search filters.
          </div>
        ) : (
          <div className="divide-y divide-neutral-800/80 space-y-1">
            {filteredLogs.map((log) => {
              const sevStyle = getSeverityStyle(log.severity);
              const SevIcon = sevStyle.icon;
              const isSelected = selectedLogIds.has(log.id);
              const dateStr = new Date(log.timestamp).toLocaleString(undefined, {
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit"
              });

              return (
                <div
                  key={log.id}
                  id={`log-item-${log.id}`}
                  className={`py-3.5 px-3 rounded-xl transition-all flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-xs ${
                    isSelected ? "bg-white/10 border border-white/30" : "hover:bg-neutral-800/40"
                  }`}
                >
                  <div className="flex items-start gap-3 flex-1">
                    {/* Multi-select Checkbox */}
                    {canDelete && (
                      <button
                        id={`select-log-${log.id}`}
                        onClick={() => toggleSelectLog(log.id)}
                        className="mt-1 text-neutral-500 hover:text-white transition-colors flex-shrink-0 cursor-pointer"
                        title={isSelected ? "Deselect log" : "Select log for deletion"}
                      >
                        {isSelected ? (
                          <CheckSquare className="w-4 h-4 text-white" />
                        ) : (
                          <Square className="w-4 h-4 text-neutral-600" />
                        )}
                      </button>
                    )}

                    {/* Severity Badge Icon */}
                    <div className={`p-2 rounded-xl border flex-shrink-0 mt-0.5 ${sevStyle.bg}`}>
                      <SevIcon className="w-4 h-4" />
                    </div>

                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-white text-xs">
                          {log.action}
                        </span>

                        <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full border ${sevStyle.bg}`}>
                          {log.severity}
                        </span>

                        <span className="text-[9px] font-bold uppercase px-2 py-0.5 bg-neutral-800 text-neutral-300 rounded-full border border-neutral-700">
                          {log.type}
                        </span>

                        {log.userRole && (
                          <span className="text-[9px] font-medium text-neutral-400">
                            Role: {log.userRole}
                          </span>
                        )}
                      </div>

                      <p className="text-neutral-300 text-xs leading-relaxed break-words">
                        {formatLogDetails(log)}
                      </p>

                      {/* Metadata tags */}
                      <div className="flex flex-wrap items-center gap-3 pt-1 text-[10px] text-neutral-400 font-mono">
                        {formatLogUserEmail(log) && (
                          <span className="flex items-center gap-1 text-neutral-300">
                            <User className="w-3 h-3 text-white" />
                            {formatLogUserEmail(log)}
                          </span>
                        )}

                        {log.quizId && (
                          <span className="text-neutral-400">
                            Quiz: {log.quizId}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Actions & Timestamp */}
                  <div className="flex items-center gap-3 flex-shrink-0 sm:self-center">
                    <div className="flex items-center gap-1.5 text-[10px] text-neutral-400 font-mono">
                      <Clock className="w-3 h-3 text-neutral-500" />
                      <span>{dateStr}</span>
                    </div>

                    {/* Dedicated Delete Button on Each Row */}
                    {canDelete && (
                      <button
                        id={`delete-single-log-btn-${log.id}`}
                        onClick={() => setLogToDelete(log)}
                        disabled={isDeletingSingle === log.id}
                        className="px-2.5 py-1.5 bg-neutral-900 hover:bg-white text-neutral-300 hover:text-black rounded-lg border border-neutral-700 hover:border-white transition-all text-[11px] font-semibold flex items-center gap-1 cursor-pointer shadow-sm"
                        title="Delete this audit log record"
                      >
                        {isDeletingSingle === log.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* SINGLE LOG DELETE CONFIRMATION MODAL */}
      <AnimatePresence>
        {logToDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-neutral-950 border border-neutral-800 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center gap-3 text-white">
                <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center">
                  <Trash2 className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-base">Delete Audit Log Entry</h3>
                  <p className="text-xs text-neutral-400">Remove recorded log permanently</p>
                </div>
              </div>

              <div className="p-3 bg-black border border-neutral-800 rounded-xl text-xs space-y-1.5">
                <div className="font-bold text-white">{logToDelete.action}</div>
                <div className="text-neutral-400 line-clamp-2">{logToDelete.details}</div>
              </div>

              <p className="text-xs text-neutral-300">
                Are you sure you want to permanently delete this audit log record from Cloudflare D1?
              </p>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  onClick={() => setLogToDelete(null)}
                  className="px-4 py-2 bg-neutral-900 text-neutral-300 font-bold rounded-xl hover:bg-neutral-800 text-xs transition-colors cursor-pointer border border-neutral-800"
                >
                  Cancel
                </button>
                <button
                  id="confirm-single-log-delete-btn"
                  onClick={() => handleDeleteSingleLog(logToDelete.id)}
                  disabled={Boolean(isDeletingSingle)}
                  className="px-5 py-2 bg-white text-black font-bold rounded-xl hover:bg-neutral-200 text-xs flex items-center gap-2 shadow-lg transition-all cursor-pointer border border-white"
                >
                  {isDeletingSingle && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Confirm Delete
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* BATCH DELETE CONFIRMATION MODAL */}
      <AnimatePresence>
        {showBatchDeleteConfirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-neutral-950 border border-neutral-800 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center gap-3 text-white">
                <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center">
                  <Trash2 className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-base">Delete Selected Logs</h3>
                  <p className="text-xs text-neutral-400">Batch removal of {selectedLogIds.size} log records</p>
                </div>
              </div>

              <p className="text-xs text-neutral-300 leading-relaxed">
                Are you sure you want to delete <span className="text-white font-bold">{selectedLogIds.size} selected audit log records</span> from the database?
              </p>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  onClick={() => setShowBatchDeleteConfirm(false)}
                  className="px-4 py-2 bg-neutral-900 text-neutral-300 font-bold rounded-xl hover:bg-neutral-800 text-xs transition-colors cursor-pointer border border-neutral-800"
                >
                  Cancel
                </button>
                <button
                  id="confirm-batch-delete-btn"
                  onClick={handleBatchDelete}
                  disabled={isBatchDeleting}
                  className="px-5 py-2 bg-white text-black font-bold rounded-xl hover:bg-neutral-200 text-xs flex items-center gap-2 shadow-lg transition-all cursor-pointer border border-white"
                >
                  {isBatchDeleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Delete {selectedLogIds.size} Logs
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* CLEAR ALL LOGS CONFIRMATION MODAL */}
      <AnimatePresence>
        {showClearConfirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-neutral-950 border border-neutral-800 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center gap-3 text-white">
                <AlertTriangle className="w-6 h-6 flex-shrink-0 text-white" />
                <h3 className="font-bold text-white text-base uppercase">Clear All Audit Logs</h3>
              </div>

              <p className="text-xs text-neutral-300 leading-relaxed">
                Are you sure you want to flush the Cloudflare D1 activity log history? Historical submission audit trails, security breaches, and activity records will be cleared permanently.
              </p>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  onClick={() => setShowClearConfirm(false)}
                  className="px-4 py-2 bg-neutral-900 text-neutral-300 font-bold rounded-xl hover:bg-neutral-800 text-xs transition-colors cursor-pointer border border-neutral-800"
                >
                  Cancel
                </button>
                <button
                  id="confirm-clear-all-logs-btn"
                  onClick={handleClearLogs}
                  disabled={isClearing}
                  className="px-5 py-2 bg-white text-black font-bold rounded-xl hover:bg-neutral-200 text-xs flex items-center gap-2 shadow-lg transition-all cursor-pointer border border-white"
                >
                  {isClearing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Confirm Delete All
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
