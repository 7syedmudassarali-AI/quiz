import { useState, useEffect, useMemo, useCallback } from "react";
import { api, DEFAULT_PROGRAM_WORKSPACE_CONFIG } from "../lib/api";
import { RoleApplication, UserProfile, ProgramWorkspaceConfig, Section } from "../types";
import {
  Users,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldCheck,
  GraduationCap,
  Search,
  RefreshCw,
  Loader2,
  Building2,
  Calendar,
  Mail,
  RotateCcw,
  AlertCircle,
  BookOpen,
  X,
  Save,
  Plus,
  Trash2,
  Layers
} from "lucide-react";
import { format } from "date-fns";

interface Props {
  currentUser: UserProfile;
}

export default function ApplicationsReviewView({ currentUser }: Props) {
  const [applications, setApplications] = useState<RoleApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");
  const [roleFilter, setRoleFilter] = useState<"all" | "section_leader" | "learner">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [noteMap, setNoteMap] = useState<Record<string, string>>({});
  const [sectionMap, setSectionMap] = useState<Record<string, string>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<{ type: "success" | "warning"; text: string } | null>(null);

  const [sections, setSections] = useState<Section[]>([]);
  const [acceptModalApp, setAcceptModalApp] = useState<RoleApplication | null>(null);
  const [sectionChoiceMode, setSectionChoiceMode] = useState<"existing" | "new">("existing");
  const [selectedExistingSection, setSelectedExistingSection] = useState<string>("");
  const [newSectionInput, setNewSectionInput] = useState<string>("");
  const [acceptNoteInput, setAcceptNoteInput] = useState<string>("");
  const [acceptError, setAcceptError] = useState<string | null>(null);

  const [showSetupModal, setShowSetupModal] = useState(false);
  const [workspaceConfig, setWorkspaceConfig] = useState<ProgramWorkspaceConfig>(DEFAULT_PROGRAM_WORKSPACE_CONFIG);
  const [savingConfig, setSavingConfig] = useState(false);

  const loadApplications = useCallback(async (isManual = false) => {
    if (isManual) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setErrorMsg(null);
    try {
      const [list, secList] = await Promise.all([
        api.getRoleApplications({ requesterId: currentUser.uid }, true),
        api.getSections(true).catch(() => [] as Section[])
      ]);
      setApplications(list);
      setSections(secList);
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to load applications.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [currentUser.uid]);

  useEffect(() => {
    loadApplications(false);
  }, [loadApplications]);

  const availableSectionNames = useMemo(() => {
    const names = new Set<string>();
    sections.forEach(s => {
      if (s.name?.trim()) names.add(s.name.trim());
    });
    applications.forEach(a => {
      if (a.status === "approved" && a.sectionName?.trim()) {
        names.add(a.sectionName.trim());
      }
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [sections, applications]);

  const sectionMemberCounts = useMemo(() => {
    const counts: Record<string, { leaders: number; learners: number }> = {};
    applications.forEach(a => {
      if (a.status === "approved" && a.sectionName?.trim()) {
        const key = a.sectionName.trim();
        if (!counts[key]) counts[key] = { leaders: 0, learners: 0 };
        if (a.appliedRole === "section_leader") counts[key].leaders += 1;
        else counts[key].learners += 1;
      }
    });
    return counts;
  }, [applications]);

  const openAcceptModal = (app: RoleApplication) => {
    setAcceptError(null);
    const prefilled = (sectionMap[app.id] ?? app.sectionName ?? "").trim();
    const suggestedNew =
      app.preferredDay && app.preferredTime
        ? `Python ${app.preferredDay} ${app.preferredTime.split("–")[0]?.trim() || ""}`.trim()
        : `Section ${availableSectionNames.length + 1}`;

    if (prefilled && availableSectionNames.includes(prefilled)) {
      setSectionChoiceMode("existing");
      setSelectedExistingSection(prefilled);
      setNewSectionInput(suggestedNew);
    } else if (prefilled) {
      setSectionChoiceMode("new");
      setNewSectionInput(prefilled);
      setSelectedExistingSection(availableSectionNames[0] || "");
    } else if (availableSectionNames.length > 0) {
      setSectionChoiceMode("existing");
      setSelectedExistingSection(availableSectionNames[0]);
      setNewSectionInput(suggestedNew);
    } else {
      setSectionChoiceMode("new");
      setNewSectionInput(suggestedNew);
      setSelectedExistingSection("");
    }

    setAcceptNoteInput((noteMap[app.id] ?? app.reviewerNote ?? "").trim());
    setAcceptModalApp(app);
  };

  const handleConfirmAcceptWithSection = async () => {
    if (!acceptModalApp) return;
    const chosenSection =
      sectionChoiceMode === "existing"
        ? selectedExistingSection.trim()
        : newSectionInput.trim();

    if (!chosenSection) {
      setAcceptError(
        sectionChoiceMode === "existing"
          ? "Please select an existing section or switch to Create New Section."
          : "Please enter a name for the new section."
      );
      return;
    }

    setAcceptError(null);
    setProcessingId(acceptModalApp.id);
    setErrorMsg(null);
    setStatusNotice(null);

    try {
      // Create the section in academic_sections if it doesn't exist yet
      const alreadyExists = sections.some(
        s => s.name.trim().toLowerCase() === chosenSection.toLowerCase()
      );
      if (!alreadyExists) {
        const newSection: Section = {
          id: chosenSection,
          name: chosenSection,
          adminUid: currentUser.uid,
          createdAt: Date.now()
        };
        await api.saveSection(newSection);
        setSections(prev => [newSection, ...prev]);
      }

      const noteText = acceptNoteInput.trim() || undefined;
      const updated = await api.reviewRoleApplication(acceptModalApp.id, {
        status: "approved",
        reviewerId: currentUser.uid,
        reviewedBy: currentUser.displayName || currentUser.email,
        reviewerNote: noteText,
        sectionName: chosenSection
      });

      const { emailNotification, ...cleanApp } = updated;
      setApplications(prev => prev.map(item => (item.id === acceptModalApp.id ? cleanApp : item)));
      setSectionMap(prev => ({ ...prev, [acceptModalApp.id]: chosenSection }));
      if (noteText !== undefined) {
        setNoteMap(prev => ({ ...prev, [acceptModalApp.id]: noteText }));
      }
      setAcceptModalApp(null);

      if (emailNotification?.sent) {
        setStatusNotice({
          type: "success",
          text: `Application accepted into "${chosenSection}" and notification email sent via Brevo to ${emailNotification.recipient}.`
        });
      } else if (emailNotification) {
        setStatusNotice({
          type: "warning",
          text: `Application accepted into "${chosenSection}", but Brevo email to ${emailNotification.recipient} failed: ${emailNotification.error || "Check Brevo settings"}`
        });
      } else {
        setStatusNotice({
          type: "success",
          text: `Application accepted and assigned to section "${chosenSection}".`
        });
      }
    } catch (err: any) {
      setAcceptError(err?.message || "Failed to accept application and assign section.");
    } finally {
      setProcessingId(null);
    }
  };

  const handleDecision = async (app: RoleApplication, decision: "approved" | "rejected" | "pending") => {
    setProcessingId(app.id);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const noteText =
        decision === "pending"
          ? undefined
          : (noteMap[app.id] ?? app.reviewerNote ?? "").trim() || undefined;
      const assignedSection =
        sectionMap[app.id] !== undefined
          ? sectionMap[app.id].trim()
          : (app.sectionName || "");
      const updated = await api.reviewRoleApplication(app.id, {
        status: decision,
        reviewerId: currentUser.uid,
        reviewedBy: currentUser.displayName || currentUser.email,
        reviewerNote: noteText,
        sectionName: assignedSection
      });
      const { emailNotification, ...cleanApp } = updated;
      setApplications(prev => prev.map(item => (item.id === app.id ? cleanApp : item)));
      if (decision === "approved" || decision === "rejected") {
        const label = decision === "approved" ? "accepted" : "rejected";
        if (emailNotification?.sent) {
          setStatusNotice({
            type: "success",
            text: `Application ${label} and notification email sent via Brevo to ${emailNotification.recipient}.`
          });
        } else if (emailNotification) {
          setStatusNotice({
            type: "warning",
            text: `Application ${label}, but Brevo email to ${emailNotification.recipient} failed: ${emailNotification.error || "Check Brevo settings"}`
          });
        }
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to update application status.");
    } finally {
      setProcessingId(null);
    }
  };

  const stats = useMemo(() => {
    return {
      total: applications.length,
      pending: applications.filter(a => a.status === "pending").length,
      approved: applications.filter(a => a.status === "approved").length,
      rejected: applications.filter(a => a.status === "rejected").length,
      sectionLeaders: applications.filter(a => a.appliedRole === "section_leader").length,
      learners: applications.filter(a => a.appliedRole === "learner").length
    };
  }, [applications]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return applications.filter(app => {
      if (statusFilter !== "all" && app.status !== statusFilter) return false;
      if (roleFilter !== "all" && app.appliedRole !== roleFilter) return false;
      if (!q) return true;
      return (
        app.studentName.toLowerCase().includes(q) ||
        app.studentEmail.toLowerCase().includes(q) ||
        (app.institutionName || "").toLowerCase().includes(q) ||
        (app.preferredDay || "").toLowerCase().includes(q) ||
        (app.preferredTime || "").toLowerCase().includes(q) ||
        (app.sectionName || "").toLowerCase().includes(q) ||
        app.motivation.toLowerCase().includes(q)
      );
    });
  }, [applications, statusFilter, roleFilter, searchQuery]);

  return (
    <div className="max-w-6xl mx-auto space-y-6 px-1 sm:px-2">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-neutral-800">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Student &amp; Section Leader Applications
          </h2>
          <p className="text-xs sm:text-sm text-neutral-400 mt-1">
            Review submissions from learners and section leader candidates, and accept or reject them.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={async () => {
              const cfg = await api.getProgramWorkspaceConfig();
              setWorkspaceConfig(cfg);
              setShowSetupModal(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-extrabold transition-all cursor-pointer shadow-md"
          >
            <BookOpen className="w-4 h-4" />
            <span>Course &amp; Meeting Setup</span>
          </button>

          <button
            type="button"
            onClick={() => loadApplications(true)}
            disabled={refreshing || loading}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 hover:border-neutral-600 text-xs font-bold text-white transition-all cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
            <span>{refreshing ? "Refreshing..." : "Refresh"}</span>
          </button>
        </div>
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
          <p className="text-2xl font-black text-emerald-300 mt-1">{stats.approved}</p>
        </div>
        <div className="p-4 rounded-2xl bg-neutral-950 border border-red-500/30">
          <p className="text-[10px] font-bold uppercase tracking-wider text-red-300">Rejected</p>
          <p className="text-2xl font-black text-red-300 mt-1">{stats.rejected}</p>
        </div>
        <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800">
          <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">Section Leaders</p>
          <p className="text-2xl font-black text-amber-200 mt-1">{stats.sectionLeaders}</p>
        </div>
        <div className="p-4 rounded-2xl bg-neutral-950 border border-neutral-800">
          <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">Learners</p>
          <p className="text-2xl font-black text-indigo-300 mt-1">{stats.learners}</p>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between p-4 rounded-2xl bg-neutral-950 border border-neutral-800">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-neutral-900 rounded-xl border border-neutral-800">
            {[
              { id: "all", label: "All Roles" },
              { id: "section_leader", label: "Section Leaders" },
              { id: "learner", label: "Learners" }
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRoleFilter(tab.id as any)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  roleFilter === tab.id
                    ? "bg-white text-black shadow-sm"
                    : "text-neutral-400 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 bg-neutral-900 rounded-xl border border-neutral-800">
            {[
              { id: "all", label: "All Status" },
              { id: "pending", label: "Pending" },
              { id: "approved", label: "Accepted" },
              { id: "rejected", label: "Rejected" }
            ].map(tab => (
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
            placeholder="Search student, university, day..."
            className="w-full bg-black border border-neutral-800 focus:border-white rounded-xl py-2 pl-10 pr-3.5 text-xs text-white placeholder:text-neutral-500 focus:outline-none transition-colors"
          />
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusNotice && (
        <div
          className={`p-4 rounded-xl border text-xs flex items-center gap-2.5 ${
            statusNotice.type === "success"
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
              : "bg-amber-500/10 border-amber-500/30 text-amber-300"
          }`}
        >
          {statusNotice.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{statusNotice.text}</span>
        </div>
      )}

      {/* Applications List */}
      {loading ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3 text-neutral-400">
          <Loader2 className="w-7 h-7 animate-spin text-white" />
          <p className="text-xs font-mono uppercase tracking-widest">Loading applications...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-12 rounded-2xl bg-neutral-950 border border-dashed border-neutral-800 text-center space-y-2">
          <Users className="w-8 h-8 text-neutral-600 mx-auto" />
          <h3 className="text-base font-bold text-white">No applications found</h3>
          <p className="text-xs text-neutral-400">
            {applications.length === 0
              ? "No submissions from students or section leaders yet."
              : "Try adjusting your filters or search query."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map(app => {
            const isLeader = app.appliedRole === "section_leader";
            const isBusy = processingId === app.id;

            return (
              <div
                key={app.id}
                className="p-5 sm:p-6 rounded-2xl bg-neutral-950 border border-neutral-800 hover:border-neutral-700 transition-colors space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-4 border-b border-neutral-800/80">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-bold">
                        {isLeader ? (
                          <ShieldCheck className="w-4 h-4 text-amber-300" />
                        ) : (
                          <GraduationCap className="w-4 h-4 text-indigo-300" />
                        )}
                        <span className={isLeader ? "text-amber-300" : "text-indigo-300"}>
                          {isLeader ? "Section Leader" : "Learner (Student)"}
                        </span>
                      </span>

                      <span className="text-neutral-600">·</span>

                      {app.status === "approved" ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-bold uppercase tracking-wider text-[11px]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Accepted
                        </span>
                      ) : app.status === "rejected" ? (
                        <span className="inline-flex items-center gap-1 text-red-400 font-bold uppercase tracking-wider text-[11px]">
                          <XCircle className="w-3.5 h-3.5" />
                          Rejected
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-300 font-bold uppercase tracking-wider text-[11px]">
                          <Clock className="w-3.5 h-3.5" />
                          Pending Review
                        </span>
                      )}

                      <span className="text-neutral-600">·</span>

                      <span className="text-[11px] font-mono text-neutral-500">
                        {app.createdAt ? format(new Date(app.createdAt), "MMM d, yyyy 'at' h:mm a") : "N/A"}
                      </span>
                    </div>

                    <h3 className="text-lg font-bold text-white tracking-tight truncate">
                      {app.studentName}
                    </h3>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-400">
                      <span className="inline-flex items-center gap-1.5 font-mono">
                        <Mail className="w-3.5 h-3.5 text-neutral-500" />
                        {app.studentEmail}
                      </span>
                      {app.institutionName && (
                        <span className="inline-flex items-center gap-1.5 text-neutral-300">
                          <Building2 className="w-3.5 h-3.5 text-neutral-500" />
                          {app.institutionName}
                        </span>
                      )}
                      {app.preferredDay && app.preferredTime && (
                        <span className="inline-flex items-center gap-1.5 text-neutral-300">
                          <Calendar className="w-3.5 h-3.5 text-neutral-500" />
                          {app.preferredDay} • {app.preferredTime}
                        </span>
                      )}
                      {app.sectionName && (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white/10 border border-white/15 text-white font-mono text-[11px]">
                          <Layers className="w-3 h-3 text-emerald-300" />
                          {app.sectionName}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Accept / Reject Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {app.status !== "approved" && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openAcceptModal(app)}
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
                        onClick={() => handleDecision(app, "rejected")}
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
                        onClick={() => handleDecision(app, "pending")}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-700 text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Set Pending</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Written Statement & Prior Experience */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className={`p-3.5 rounded-xl bg-black/60 border border-neutral-800 ${app.experience ? "" : "md:col-span-2"}`}>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
                      {isLeader ? "Motivation & Leadership Approach" : "Learning Goals"}
                    </p>
                    <p className="text-xs text-neutral-200 leading-relaxed whitespace-pre-wrap">
                      {app.motivation || "No statement provided."}
                    </p>
                  </div>

                  {app.experience && (
                    <div className="p-3.5 rounded-xl bg-black/60 border border-neutral-800">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-1">
                        {isLeader ? "Prior Mentoring / Experience" : "Skill Level / Background"}
                      </p>
                      <p className="text-xs text-neutral-200 leading-relaxed whitespace-pre-wrap">
                        {app.experience}
                      </p>
                    </div>
                  )}
                </div>

                {/* Section Assignment & Reviewer Note Input */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
                  <input
                    type="text"
                    value={sectionMap[app.id] ?? app.sectionName ?? ""}
                    onChange={(e) => setSectionMap(prev => ({ ...prev, [app.id]: e.target.value }))}
                    placeholder="Section / Cohort (e.g. Section A)"
                    maxLength={80}
                    className="md:w-56 bg-black border border-neutral-800 focus:border-white rounded-xl px-3.5 py-2 text-xs text-white placeholder:text-neutral-600 outline-none transition-colors"
                  />
                  <input
                    type="text"
                    value={noteMap[app.id] ?? app.reviewerNote ?? ""}
                    onChange={(e) => setNoteMap(prev => ({ ...prev, [app.id]: e.target.value }))}
                    placeholder="Optional feedback note for applicant (saved on Accept / Reject)..."
                    maxLength={300}
                    className="flex-1 bg-black border border-neutral-800 focus:border-white rounded-xl px-3.5 py-2 text-xs text-white placeholder:text-neutral-600 outline-none transition-colors"
                  />
                  {app.reviewedBy && (
                    <span className="text-[11px] font-mono text-neutral-500 shrink-0">
                      Reviewed by {app.reviewedBy}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Course Outline & Online Meeting Configuration Modal */}
      {showSetupModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-neutral-950 border border-neutral-800 rounded-3xl max-w-3xl w-full max-h-[88vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-6 border-b border-neutral-800 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-xl font-bold text-white tracking-tight">
                  Course Outline &amp; Online Meeting Setup
                </h3>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Configure the curriculum and meeting room shown to approved learners and section leaders.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSetupModal(false)}
                className="p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-neutral-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Program Info */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-widest text-neutral-400">
                  Program Details
                </h4>
                <div className="grid grid-cols-1 gap-3">
                  <input
                    type="text"
                    value={workspaceConfig.programTitle}
                    onChange={(e) =>
                      setWorkspaceConfig(prev => ({ ...prev, programTitle: e.target.value }))
                    }
                    placeholder="Program Title"
                    className="w-full bg-black border border-neutral-800 focus:border-white rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
                  />
                  <input
                    type="text"
                    value={workspaceConfig.programSubtitle}
                    onChange={(e) =>
                      setWorkspaceConfig(prev => ({ ...prev, programSubtitle: e.target.value }))
                    }
                    placeholder="Program Subtitle"
                    className="w-full bg-black border border-neutral-800 focus:border-white rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
                  />
                </div>
              </div>

              {/* Online Meeting Details */}
              <div className="space-y-3 pt-2 border-t border-neutral-800">
                <h4 className="text-xs font-bold uppercase tracking-widest text-neutral-400">
                  Online Meeting Settings
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={workspaceConfig.meeting.platform}
                    onChange={(e) =>
                      setWorkspaceConfig(prev => ({
                        ...prev,
                        meeting: { ...prev.meeting, platform: e.target.value }
                      }))
                    }
                    placeholder="Platform (e.g. Google Meet, Zoom)"
                    className="w-full bg-black border border-neutral-800 focus:border-white rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
                  />
                  <input
                    type="url"
                    value={workspaceConfig.meeting.meetingUrl}
                    onChange={(e) =>
                      setWorkspaceConfig(prev => ({
                        ...prev,
                        meeting: { ...prev.meeting, meetingUrl: e.target.value }
                      }))
                    }
                    placeholder="https://meet.google.com/..."
                    className="w-full bg-black border border-neutral-800 focus:border-white rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
                  />
                  <input
                    type="text"
                    value={workspaceConfig.meeting.meetingId || ""}
                    onChange={(e) =>
                      setWorkspaceConfig(prev => ({
                        ...prev,
                        meeting: { ...prev.meeting, meetingId: e.target.value }
                      }))
                    }
                    placeholder="Meeting ID / Room Code"
                    className="w-full bg-black border border-neutral-800 focus:border-white rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
                  />
                  <input
                    type="text"
                    value={workspaceConfig.meeting.passcode || ""}
                    onChange={(e) =>
                      setWorkspaceConfig(prev => ({
                        ...prev,
                        meeting: { ...prev.meeting, passcode: e.target.value }
                      }))
                    }
                    placeholder="Passcode (Optional)"
                    className="w-full bg-black border border-neutral-800 focus:border-white rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
                  />
                  <input
                    type="text"
                    value={workspaceConfig.meeting.hostName || ""}
                    onChange={(e) =>
                      setWorkspaceConfig(prev => ({
                        ...prev,
                        meeting: { ...prev.meeting, hostName: e.target.value }
                      }))
                    }
                    placeholder="Default Host Name"
                    className="w-full bg-black border border-neutral-800 focus:border-white rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
                  />
                  <input
                    type="text"
                    value={workspaceConfig.meeting.scheduleNote || ""}
                    onChange={(e) =>
                      setWorkspaceConfig(prev => ({
                        ...prev,
                        meeting: { ...prev.meeting, scheduleNote: e.target.value }
                      }))
                    }
                    placeholder="Schedule Note"
                    className="w-full bg-black border border-neutral-800 focus:border-white rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
                  />
                </div>
              </div>

              {/* Weekly Course Outline */}
              <div className="space-y-3 pt-2 border-t border-neutral-800">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-widest text-neutral-400">
                    Course Outline Modules ({workspaceConfig.weeks.length})
                  </h4>
                  <button
                    type="button"
                    onClick={() =>
                      setWorkspaceConfig(prev => ({
                        ...prev,
                        weeks: [
                          ...prev.weeks,
                          {
                            week: prev.weeks.length + 1,
                            title: `Week ${prev.weeks.length + 1} Module`,
                            summary: "",
                            topics: [],
                            deliverable: ""
                          }
                        ]
                      }))
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-bold text-white cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Week</span>
                  </button>
                </div>

                <div className="space-y-3">
                  {workspaceConfig.weeks.map((wk, idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded-2xl bg-black/60 border border-neutral-800 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black uppercase text-white">
                          Week {wk.week}
                        </span>
                        {workspaceConfig.weeks.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setWorkspaceConfig(prev => ({
                                ...prev,
                                weeks: prev.weeks
                                  .filter((_, i) => i !== idx)
                                  .map((item, i) => ({ ...item, week: i + 1 }))
                              }))
                            }
                            className="p-1.5 rounded-lg text-neutral-500 hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        value={wk.title}
                        onChange={(e) =>
                          setWorkspaceConfig(prev => ({
                            ...prev,
                            weeks: prev.weeks.map((item, i) =>
                              i === idx ? { ...item, title: e.target.value } : item
                            )
                          }))
                        }
                        placeholder="Week Title"
                        className="w-full bg-neutral-950 border border-neutral-800 focus:border-white rounded-xl px-3 py-2 text-xs text-white outline-none"
                      />
                      <input
                        type="text"
                        value={wk.summary}
                        onChange={(e) =>
                          setWorkspaceConfig(prev => ({
                            ...prev,
                            weeks: prev.weeks.map((item, i) =>
                              i === idx ? { ...item, summary: e.target.value } : item
                            )
                          }))
                        }
                        placeholder="Module Summary"
                        className="w-full bg-neutral-950 border border-neutral-800 focus:border-white rounded-xl px-3 py-2 text-xs text-white outline-none"
                      />
                      <input
                        type="text"
                        value={wk.topics.join(" | ")}
                        onChange={(e) =>
                          setWorkspaceConfig(prev => ({
                            ...prev,
                            weeks: prev.weeks.map((item, i) =>
                              i === idx
                                ? {
                                    ...item,
                                    topics: e.target.value
                                      .split("|")
                                      .map(t => t.trim())
                                      .filter(Boolean)
                                  }
                                : item
                            )
                          }))
                        }
                        placeholder="Topics separated by | (pipe)"
                        className="w-full bg-neutral-950 border border-neutral-800 focus:border-white rounded-xl px-3 py-2 text-xs text-white outline-none"
                      />
                      <input
                        type="text"
                        value={wk.deliverable || ""}
                        onChange={(e) =>
                          setWorkspaceConfig(prev => ({
                            ...prev,
                            weeks: prev.weeks.map((item, i) =>
                              i === idx ? { ...item, deliverable: e.target.value } : item
                            )
                          }))
                        }
                        placeholder="Weekly Deliverable (Optional)"
                        className="w-full bg-neutral-950 border border-neutral-800 focus:border-white rounded-xl px-3 py-2 text-xs text-white outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="p-5 border-t border-neutral-800 flex items-center justify-end gap-3 bg-neutral-950">
              <button
                type="button"
                onClick={() => setShowSetupModal(false)}
                className="px-4 py-2.5 rounded-xl bg-neutral-900 border border-neutral-800 text-xs font-bold text-neutral-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingConfig}
                onClick={async () => {
                  setSavingConfig(true);
                  try {
                    const saved = await api.saveProgramWorkspaceConfig(
                      workspaceConfig,
                      currentUser.displayName || currentUser.email
                    );
                    setWorkspaceConfig(saved);
                    setShowSetupModal(false);
                    setStatusNotice({
                      type: "success",
                      text: "Course outline and online meeting settings saved successfully."
                    });
                  } catch (err: any) {
                    setErrorMsg(err?.message || "Failed to save program workspace settings.");
                  } finally {
                    setSavingConfig(false);
                  }
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-extrabold uppercase tracking-wider cursor-pointer disabled:opacity-50"
              >
                {savingConfig ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>Save Settings</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Assign or Create Section Modal on Accept */}
      {acceptModalApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-neutral-950 border border-neutral-800 rounded-2xl sm:rounded-3xl max-w-lg w-full max-h-[calc(100dvh-1.5rem)] sm:max-h-[88vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-neutral-800 flex items-start justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 shrink-0">
                  <Layers className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-bold text-white tracking-tight">
                    Assign Section &amp; Accept
                  </h3>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    Give <span className="text-white font-semibold">{acceptModalApp.studentName}</span> ({acceptModalApp.appliedRole === "section_leader" ? "Section Leader" : "Learner"}) an existing section or create a new one.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAcceptModalApp(null)}
                className="p-1.5 sm:p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-neutral-900 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
              {/* Applicant Summary */}
              <div className="p-3 rounded-xl bg-black/60 border border-neutral-800 text-xs text-neutral-300 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                  <span className="font-bold text-white truncate">{acceptModalApp.studentName}</span>
                  <span className="font-mono text-neutral-400 break-all text-[11px]">{acceptModalApp.studentEmail}</span>
                </div>
                {(acceptModalApp.preferredDay || acceptModalApp.institutionName) && (
                  <p className="text-neutral-400 text-[11px]">
                    {acceptModalApp.institutionName ? `${acceptModalApp.institutionName} · ` : ""}
                    {acceptModalApp.preferredDay && acceptModalApp.preferredTime
                      ? `${acceptModalApp.preferredDay} • ${acceptModalApp.preferredTime}`
                      : ""}
                  </p>
                )}
              </div>

              {/* Mode Switcher: Existing Section vs Create New Section */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-neutral-900 rounded-xl border border-neutral-800">
                <button
                  type="button"
                  onClick={() => {
                    setSectionChoiceMode("existing");
                    setAcceptError(null);
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    sectionChoiceMode === "existing"
                      ? "bg-white text-black shadow-sm"
                      : "text-neutral-400 hover:text-white"
                  }`}
                >
                  Existing Section ({availableSectionNames.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSectionChoiceMode("new");
                    setAcceptError(null);
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    sectionChoiceMode === "new"
                      ? "bg-white text-black shadow-sm"
                      : "text-neutral-400 hover:text-white"
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create New Section</span>
                </button>
              </div>

              {sectionChoiceMode === "existing" ? (
                <div className="space-y-2">
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-neutral-400">
                    Select Existing Section
                  </label>
                  {availableSectionNames.length === 0 ? (
                    <div className="p-3.5 rounded-xl bg-black/60 border border-dashed border-neutral-800 text-center space-y-1.5">
                      <p className="text-xs text-neutral-400">No sections exist yet.</p>
                      <button
                        type="button"
                        onClick={() => setSectionChoiceMode("new")}
                        className="text-xs font-bold text-emerald-300 hover:underline cursor-pointer"
                      >
                        Create a new section instead
                      </button>
                    </div>
                  ) : (
                    <div className="max-h-36 sm:max-h-44 overflow-y-auto space-y-1.5 pr-1">
                      {availableSectionNames.map((secName) => {
                        const counts = sectionMemberCounts[secName];
                        const selected = selectedExistingSection === secName;
                        return (
                          <button
                            key={secName}
                            type="button"
                            onClick={() => setSelectedExistingSection(secName)}
                            className={`w-full px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 transition-all cursor-pointer ${
                              selected
                                ? "bg-white text-black border-white font-bold"
                                : "bg-black/60 text-neutral-200 border-neutral-800 hover:border-neutral-600"
                            }`}
                          >
                            <span className="text-xs truncate">{secName}</span>
                            <span
                              className={`text-[10px] font-mono shrink-0 ${
                                selected ? "text-neutral-700" : "text-neutral-500"
                              }`}
                            >
                              {counts
                                ? `${counts.leaders} Leader · ${counts.learners} Learner${counts.learners === 1 ? "" : "s"}`
                                : "Empty"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-neutral-400">
                    New Section Name
                  </label>
                  <input
                    type="text"
                    value={newSectionInput}
                    onChange={(e) => setNewSectionInput(e.target.value)}
                    placeholder="e.g. Section A, Python Friday 6PM"
                    maxLength={80}
                    autoFocus
                    className="w-full bg-black border border-neutral-800 focus:border-white rounded-xl px-3.5 py-2 text-xs text-white placeholder:text-neutral-600 outline-none"
                  />
                  <p className="text-[11px] text-neutral-500">
                    This creates the section and assigns the applicant to it immediately.
                  </p>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-[10px] font-bold uppercase tracking-widest text-neutral-400">
                  Optional Feedback Note
                </label>
                <input
                  type="text"
                  value={acceptNoteInput}
                  onChange={(e) => setAcceptNoteInput(e.target.value)}
                  placeholder="Welcome message or instructions for applicant..."
                  maxLength={300}
                  className="w-full bg-black border border-neutral-800 focus:border-white rounded-xl px-3.5 py-2 text-xs text-white placeholder:text-neutral-600 outline-none"
                />
              </div>

              {acceptError && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{acceptError}</span>
                </div>
              )}
            </div>

            <div className="p-4 sm:p-5 border-t border-neutral-800 flex items-center justify-end gap-2.5 bg-neutral-950 shrink-0">
              <button
                type="button"
                disabled={processingId === acceptModalApp.id}
                onClick={() => setAcceptModalApp(null)}
                className="px-4 py-2 rounded-xl bg-neutral-900 border border-neutral-800 text-xs font-bold text-neutral-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={processingId === acceptModalApp.id}
                onClick={handleConfirmAcceptWithSection}
                className="inline-flex items-center gap-2 px-4 sm:px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-extrabold uppercase tracking-wider cursor-pointer disabled:opacity-50"
              >
                {processingId === acceptModalApp.id ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>
                  {sectionChoiceMode === "new" ? "Create Section & Accept" : "Assign Section & Accept"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
