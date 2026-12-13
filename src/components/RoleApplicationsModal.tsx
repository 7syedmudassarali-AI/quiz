import React, { useState, useEffect, useCallback } from "react";
import { api } from "../lib/api";
import { RoleApplication, UserProfile } from "../types";
import {
  X,
  CheckCircle2,
  XCircle,
  Clock,
  Users,
  ShieldCheck,
  GraduationCap,
  Loader2,
  RefreshCw
} from "lucide-react";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserProfile;
  onApplicationReviewed?: () => void;
}

export default function RoleApplicationsModal({
  isOpen,
  onClose,
  currentUser,
  onApplicationReviewed
}: Props) {
  const [applications, setApplications] = useState<RoleApplication[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");
  const [roleFilter, setRoleFilter] = useState<"all" | "section_leader" | "learner">("all");
  const [reviewerNoteMap, setReviewerNoteMap] = useState<Record<string, string>>({});
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadApplications = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await api.getRoleApplications(
        { requesterId: currentUser.uid },
        forceRefresh
      );
      setApplications(list);
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to load role applications.");
    } finally {
      setLoading(false);
    }
  }, [currentUser.uid]);

  useEffect(() => {
    if (isOpen) {
      loadApplications(true);
    }
  }, [isOpen, loadApplications]);

  if (!isOpen) return null;

  const handleReview = async (app: RoleApplication, decision: "approved" | "rejected") => {
    setProcessingId(app.id);
    setErrorMsg(null);
    try {
      const updated = await api.reviewRoleApplication(app.id, {
        status: decision,
        reviewerId: currentUser.uid,
        reviewedBy: currentUser.displayName || currentUser.email,
        reviewerNote: (reviewerNoteMap[app.id] || "").trim() || undefined
      });
      setApplications(prev => prev.map(item => (item.id === app.id ? updated : item)));
      if (onApplicationReviewed) onApplicationReviewed();
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to update application status.");
    } finally {
      setProcessingId(null);
    }
  };

  const filtered = applications.filter(app => {
    if (statusFilter !== "all" && app.status !== statusFilter) return false;
    if (roleFilter !== "all" && app.appliedRole !== roleFilter) return false;
    return true;
  });

  const pendingCount = applications.filter(a => a.status === "pending").length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
      <div className="bg-neutral-950 border border-neutral-800 rounded-3xl max-w-3xl w-full max-h-[88vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="p-6 border-b border-neutral-800 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 bg-white/10 border border-white/20 rounded-2xl shrink-0">
              <Users className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-white tracking-tight">
                Student Role Applications
              </h3>
              <p className="text-xs text-neutral-400 mt-0.5">
                Review Section Leader and Learner requests ({pendingCount} pending)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => loadApplications(true)}
              disabled={loading}
              className="p-2 rounded-xl bg-neutral-900 border border-neutral-800 text-neutral-300 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
              title="Refresh applications"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-neutral-900 transition-colors cursor-pointer"
              aria-label="Close role applications modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="px-6 py-3.5 border-b border-neutral-800/80 flex flex-wrap items-center justify-between gap-3 bg-neutral-900/40">
          <div className="flex items-center gap-1 p-1 bg-neutral-900 rounded-xl border border-neutral-800">
            {(["all", "pending", "approved", "rejected"] as const).map(st => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors capitalize cursor-pointer whitespace-nowrap shrink-0 ${
                  statusFilter === st
                    ? "bg-white text-black"
                    : "text-neutral-400 hover:text-white"
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 bg-neutral-900 rounded-xl border border-neutral-800">
            <button
              type="button"
              onClick={() => setRoleFilter("all")}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                roleFilter === "all" ? "bg-white text-black" : "text-neutral-400 hover:text-white"
              }`}
            >
              All Roles
            </button>
            <button
              type="button"
              onClick={() => setRoleFilter("section_leader")}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                roleFilter === "section_leader" ? "bg-white text-black" : "text-neutral-400 hover:text-white"
              }`}
            >
              Section Leader
            </button>
            <button
              type="button"
              onClick={() => setRoleFilter("learner")}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                roleFilter === "learner" ? "bg-white text-black" : "text-neutral-400 hover:text-white"
              }`}
            >
              Learner
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
              {errorMsg}
            </div>
          )}

          {loading && applications.length === 0 ? (
            <div className="py-14 flex flex-col items-center justify-center text-neutral-400 gap-3">
              <Loader2 className="w-6 h-6 animate-spin text-white" />
              <span className="text-xs font-mono">Loading applications...</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-14 text-center border border-dashed border-neutral-800 rounded-2xl">
              <p className="text-sm font-semibold text-neutral-300">No applications found</p>
              <p className="text-xs text-neutral-500 mt-1">
                Student Section Leader and Learner applications will appear here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-neutral-800">
              {filtered.map(app => {
                const isLeader = app.appliedRole === "section_leader";
                const formattedDate = new Intl.DateTimeFormat("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric"
                }).format(new Date(app.createdAt));

                return (
                  <div key={app.id} className="py-4 first:pt-0 last:pb-0 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <span className="font-bold text-white">{app.studentName}</span>
                          <span className="text-neutral-600" aria-hidden="true">&middot;</span>
                          <span className="text-xs text-neutral-400 font-mono truncate">{app.studentEmail}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-neutral-300">
                          <span className="inline-flex items-center gap-1 font-semibold text-white">
                            {isLeader ? (
                              <ShieldCheck className="w-3.5 h-3.5 text-amber-300" />
                            ) : (
                              <GraduationCap className="w-3.5 h-3.5 text-indigo-300" />
                            )}
                            {isLeader ? "Section Leader" : "Learner"}
                          </span>
                          <span className="text-neutral-600" aria-hidden="true">&middot;</span>
                          <span>
                            {app.institutionName
                              ? app.institutionName
                              : app.sectionName
                              ? `Section: ${app.sectionName}`
                              : "General"}
                          </span>
                          {app.preferredDay && app.preferredTime && (
                            <>
                              <span className="text-neutral-600" aria-hidden="true">&middot;</span>
                              <span>{app.preferredDay} ({app.preferredTime})</span>
                            </>
                          )}
                          <span className="text-neutral-600" aria-hidden="true">&middot;</span>
                          <span className="font-mono text-neutral-500 tabular-nums">{formattedDate}</span>
                        </div>
                        {app.motivation && (
                          <p className="text-xs text-neutral-300 leading-relaxed pt-1">
                            "{app.motivation}"
                          </p>
                        )}
                        {app.reviewerNote && (
                          <p className="text-xs text-neutral-400 pt-0.5">
                            Note: {app.reviewerNote}
                          </p>
                        )}
                      </div>

                      <div className="shrink-0">
                        {app.status === "approved" ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                            <CheckCircle2 className="w-4 h-4" />
                            Approved
                          </span>
                        ) : app.status === "rejected" ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-400">
                            <XCircle className="w-4 h-4" />
                            Declined
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                            <Clock className="w-4 h-4" />
                            Pending Review
                          </span>
                        )}
                      </div>
                    </div>

                    {app.status === "pending" && (
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
                        <input
                          type="text"
                          value={reviewerNoteMap[app.id] || ""}
                          onChange={(e) =>
                            setReviewerNoteMap(prev => ({ ...prev, [app.id]: e.target.value }))
                          }
                          placeholder="Optional feedback note..."
                          maxLength={300}
                          className="flex-1 bg-neutral-900 border border-neutral-800 focus:border-neutral-600 rounded-xl px-3 py-2 text-xs text-white placeholder:text-neutral-500 outline-none"
                        />
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={processingId === app.id}
                            onClick={() => handleReview(app, "rejected")}
                            className="px-3.5 py-2 rounded-xl border border-neutral-700 hover:border-red-500/50 text-xs font-semibold text-neutral-300 hover:text-red-300 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            Decline
                          </button>
                          <button
                            type="button"
                            disabled={processingId === app.id}
                            onClick={() => handleReview(app, "approved")}
                            className="px-4 py-2 rounded-xl bg-white text-black hover:bg-neutral-200 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
                          >
                            {processingId === app.id && (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            )}
                            Approve
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
