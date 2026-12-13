import React, { useState, useEffect, useMemo } from "react";
import { UserProfile, PythonClassApplication } from "../types";
import {
  Code2,
  CheckCircle2,
  XCircle,
  Clock,
  Search,
  RefreshCw,
  Loader2,
  Mail,
  Phone,
  Building2,
  Hash,
  Calendar,
  ExternalLink,
  GraduationCap,
  BookOpen,
  RotateCcw,
  AlertTriangle,
  Trash2
} from "lucide-react";
import { format } from "date-fns";

interface PythonApplicationsViewProps {
  currentUser: UserProfile;
}

export default function PythonApplicationsView({ currentUser }: PythonApplicationsViewProps) {
  const [applications, setApplications] = useState<PythonClassApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [positionFilter, setPositionFilter] = useState<"all" | "learner" | "section_leader">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "accepted" | "rejected">("all");
  const [searchQuery, setSearchQuery] = useState("");

  const isAdmin = currentUser.role === "admin";

  const fetchApplications = async (isManualRefresh = false) => {
    try {
      setError(null);
      if (isManualRefresh) {
        setRefreshing(true);
      } else if (applications.length === 0) {
        setLoading(true);
      }

      const res = await fetch("/api/python-applications");
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to fetch Python class applications.");
      }
      setApplications(Array.isArray(data.applications) ? data.applications : []);
    } catch (err: any) {
      setError(err?.message || "Unable to load applications.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      fetchApplications();
    } else {
      setLoading(false);
    }
  }, [isAdmin]);

  const handleUpdateStatus = async (id: string, status: "accepted" | "rejected" | "pending") => {
    try {
      setActionLoadingId(id);
      setError(null);
      const res = await fetch(`/api/python-applications/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          adminUid: currentUser.uid,
          adminEmail: currentUser.email
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to update application status.");
      }

      setApplications((prev) =>
        prev.map((app) => (app.id === id ? { ...app, status } : app))
      );
    } catch (err: any) {
      setError(err?.message || "Failed to update application.");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      setActionLoadingId(id);
      setError(null);
      const res = await fetch(`/api/python-applications/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          adminUid: currentUser.uid,
          adminEmail: currentUser.email
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to delete application.");
      }
      setApplications((prev) => prev.filter((app) => app.id !== id));
      setConfirmDeleteId(null);
    } catch (err: any) {
      setError(err?.message || "Failed to delete application.");
    } finally {
      setActionLoadingId(null);
    }
  };

  const stats = useMemo(() => {
    return {
      total: applications.length,
      pending: applications.filter((a) => a.status === "pending").length,
      accepted: applications.filter((a) => a.status === "accepted").length,
      rejected: applications.filter((a) => a.status === "rejected").length,
      learners: applications.filter((a) => a.position === "learner").length,
      sectionLeaders: applications.filter((a) => a.position === "section_leader").length
    };
  }, [applications]);

  const filteredApplications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return applications.filter((app) => {
      if (positionFilter !== "all" && app.position !== positionFilter) return false;
      if (statusFilter !== "all" && app.status !== statusFilter) return false;
      if (!q) return true;
      return (
        app.fullName.toLowerCase().includes(q) ||
        app.email.toLowerCase().includes(q) ||
        app.department.toLowerCase().includes(q) ||
        (app.rollNumber || "").toLowerCase().includes(q) ||
        app.preferredSchedule.toLowerCase().includes(q) ||
        app.id.toLowerCase().includes(q)
      );
    });
  }, [applications, positionFilter, statusFilter, searchQuery]);

  if (!isAdmin) {
    return (
      <div className="p-8 rounded-2xl bg-neutral-950 border border-neutral-800 text-center">
        <p className="text-sm font-bold text-neutral-300">
          Administrator access is required to review 6-Week Python Class applications.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-neutral-800">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-400">
            6-Week Python Program · Admissions Review
          </p>
          <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight mt-1">
            Python Class Applications
          </h2>
          <p className="text-xs sm:text-sm text-neutral-400 mt-1">
            Review applications submitted by students (Learners) and Section Leaders, and accept or reject candidates.
          </p>
        </div>

        <button
          type="button"
          onClick={() => fetchApplications(true)}
          disabled={refreshing}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-bold text-white transition-all cursor-pointer disabled:opacity-50 self-start sm:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
          <span>{refreshing ? "Refreshing..." : "Refresh"}</span>
        </button>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800">
          <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">Total</p>
          <p className="text-2xl font-black text-white mt-1">{stats.total}</p>
        </div>
        <div className="p-4 rounded-2xl bg-neutral-950 border border-amber-500/30">
          <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">Pending</p>
          <p className="text-2xl font-black text-amber-300 mt-1">{stats.pending}</p>
        </div>
        <div className="p-4 rounded-2xl bg-neutral-950 border border-emerald-500/30">
          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">Accepted</p>
          <p className="text-2xl font-black text-emerald-300 mt-1">{stats.accepted}</p>
        </div>
        <div className="p-4 rounded-2xl bg-neutral-950 border border-red-500/30">
          <p className="text-[10px] font-bold uppercase tracking-wider text-red-300">Rejected</p>
          <p className="text-2xl font-black text-red-300 mt-1">{stats.rejected}</p>
        </div>
        <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800">
          <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">Learners</p>
          <p className="text-2xl font-black text-white mt-1">{stats.learners}</p>
        </div>
        <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800">
          <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">Section Leaders</p>
          <p className="text-2xl font-black text-indigo-300 mt-1">{stats.sectionLeaders}</p>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between p-4 rounded-2xl bg-neutral-950 border border-neutral-800">
        <div className="flex flex-wrap items-center gap-2">
          {/* Position Filter */}
          <div className="flex items-center gap-1 p-1 bg-neutral-900 rounded-xl border border-neutral-800">
            {[
              { id: "all", label: "All Roles" },
              { id: "learner", label: "Learners" },
              { id: "section_leader", label: "Section Leaders" }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPositionFilter(tab.id as any)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  positionFilter === tab.id
                    ? "bg-white text-black shadow-sm"
                    : "text-neutral-400 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Status Filter */}
          <div className="flex items-center gap-1 p-1 bg-neutral-900 rounded-xl border border-neutral-800">
            {[
              { id: "all", label: "All Status" },
              { id: "pending", label: "Pending" },
              { id: "accepted", label: "Accepted" },
              { id: "rejected", label: "Rejected" }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id as any)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  statusFilter === tab.id
                    ? "bg-white text-black shadow-sm"
                    : "text-neutral-400 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, email, schedule..."
            className="w-full bg-black border border-neutral-800 focus:border-white rounded-xl py-2 pl-10 pr-3.5 text-xs text-white placeholder:text-neutral-500 focus:outline-none transition-colors"
          />
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/35 text-red-300 text-xs font-semibold flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Applications List */}
      {loading ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3 text-neutral-400">
          <Loader2 className="w-7 h-7 animate-spin text-white" />
          <p className="text-xs font-bold uppercase tracking-widest">Loading Applications...</p>
        </div>
      ) : filteredApplications.length === 0 ? (
        <div className="p-12 rounded-2xl bg-neutral-950 border border-neutral-800 text-center space-y-2">
          <Code2 className="w-8 h-8 text-neutral-600 mx-auto" />
          <h3 className="text-base font-bold text-white">No applications found</h3>
          <p className="text-xs text-neutral-400">
            {applications.length === 0
              ? "No student or section leader applications have been submitted yet."
              : "Try adjusting your role filter, status filter, or search query."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredApplications.map((app) => {
            const isBusy = actionLoadingId === app.id;
            const isSectionLeader = app.position === "section_leader";

            return (
              <div
                key={app.id}
                className="p-5 sm:p-6 rounded-2xl bg-neutral-950 border border-neutral-800 hover:border-neutral-700 transition-colors space-y-4"
              >
                {/* Top Row: Identity, Role & Status, Action Buttons */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-neutral-800/80">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-bold text-white">
                        {isSectionLeader ? (
                          <BookOpen className="w-4 h-4 text-indigo-400" />
                        ) : (
                          <GraduationCap className="w-4 h-4 text-amber-400" />
                        )}
                        <span className={isSectionLeader ? "text-indigo-300" : "text-amber-300"}>
                          {isSectionLeader ? "Section Leader" : "Learner (Student)"}
                        </span>
                      </span>
                      <span className="text-neutral-600">·</span>
                      <span
                        className={`inline-flex items-center gap-1 font-bold uppercase tracking-wider text-[11px] ${
                          app.status === "accepted"
                            ? "text-emerald-400"
                            : app.status === "rejected"
                            ? "text-red-400"
                            : "text-amber-300"
                        }`}
                      >
                        {app.status === "accepted" ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : app.status === "rejected" ? (
                          <XCircle className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        <span>{app.status}</span>
                      </span>
                      <span className="text-neutral-600">·</span>
                      <span className="font-mono text-[11px] text-neutral-400">{app.id}</span>
                    </div>

                    <h3 className="text-lg sm:text-xl font-black text-white tracking-tight truncate">
                      {app.fullName}
                    </h3>
                    <p className="text-[11px] text-neutral-400">
                      Submitted {app.createdAt ? format(new Date(app.createdAt), "MMM d, yyyy 'at' h:mm a") : "N/A"}
                    </p>
                  </div>

                  {/* Accept / Reject Controls */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {app.status !== "accepted" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleUpdateStatus(app.id, "accepted")}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        <span>Accept</span>
                      </button>
                    )}

                    {app.status !== "rejected" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleUpdateStatus(app.id, "rejected")}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-500/15 hover:bg-red-500 text-red-300 hover:text-white border border-red-500/40 font-extrabold text-xs uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5" />
                        )}
                        <span>Reject</span>
                      </button>
                    )}

                    {app.status !== "pending" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleUpdateStatus(app.id, "pending")}
                        title="Reset to Pending"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-700 text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Set Pending</span>
                      </button>
                    )}

                    {confirmDeleteId === app.id ? (
                      <div className="flex items-center gap-1.5 ml-1">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDelete(app.id)}
                          className="px-3 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-2 rounded-xl bg-neutral-900 text-neutral-300 border border-neutral-700 text-xs font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(app.id)}
                        title="Delete Application"
                        className="p-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-red-400 border border-neutral-800 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Details Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  <div className="flex items-center gap-2.5 text-neutral-300">
                    <Mail className="w-4 h-4 text-neutral-500 shrink-0" />
                    <span className="truncate font-mono">{app.email}</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-neutral-300">
                    <Phone className="w-4 h-4 text-neutral-500 shrink-0" />
                    <span className="font-mono">{app.phone}</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-neutral-300">
                    <Building2 className="w-4 h-4 text-neutral-500 shrink-0" />
                    <span className="truncate">{app.department}</span>
                  </div>
                  {app.rollNumber && (
                    <div className="flex items-center gap-2.5 text-neutral-300">
                      <Hash className="w-4 h-4 text-neutral-500 shrink-0" />
                      <span className="font-mono">{app.rollNumber}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-2.5 text-neutral-300">
                    <Code2 className="w-4 h-4 text-neutral-500 shrink-0" />
                    <span>Experience: <strong className="text-white">{app.experienceLevel}</strong></span>
                  </div>
                  <div className="flex items-start gap-2.5 text-neutral-300 sm:col-span-2 lg:col-span-3">
                    <Calendar className="w-4 h-4 text-neutral-500 shrink-0 mt-0.5" />
                    <span>
                      Schedule: <strong className="text-white">{app.preferredSchedule}</strong>
                    </span>
                  </div>
                </div>

                {/* Written Responses */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                  <div className="p-3.5 rounded-xl bg-black/60 border border-neutral-800/90">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
                      {isSectionLeader ? "Leadership Motivation" : "Learning Goals"}
                    </p>
                    <p className="text-xs text-neutral-200 leading-relaxed whitespace-pre-wrap">
                      {app.motivation}
                    </p>
                  </div>

                  {isSectionLeader && (
                    <div className="p-3.5 rounded-xl bg-black/60 border border-neutral-800/90 space-y-2">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
                          Prior Python &amp; Teaching Experience
                        </p>
                        <p className="text-xs text-neutral-200 leading-relaxed whitespace-pre-wrap">
                          {app.priorExperience || "Not provided"}
                        </p>
                      </div>
                      {app.portfolioUrl && (
                        <a
                          href={app.portfolioUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-300 hover:text-indigo-200"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span className="truncate">{app.portfolioUrl}</span>
                        </a>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
