import { useState, useEffect, useMemo } from "react";
import {
  UserProfile,
  StudentApplication,
  ProgramWorkspaceConfig,
  SectionMate,
  NavTab,
  AttendanceStatus,
  SectionAttendanceRecord
} from "../types";
import {
  api,
  DEFAULT_PROGRAM_WORKSPACE_CONFIG,
  buildSectionMeetingUrl,
  resolveAttendanceSectionKey
} from "../lib/api";
import {
  CheckCircle2,
  BookOpen,
  Users,
  Video,
  Calendar,
  Clock,
  Building2,
  ExternalLink,
  Copy,
  Check,
  Search,
  ShieldCheck,
  GraduationCap,
  ArrowLeft,
  Loader2,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Mail,
  Sparkles,
  FileCheck2,
  ClipboardCheck,
  Save,
  CheckCheck,
  AlertCircle
} from "lucide-react";

const getTodayIsoDate = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const ATTENDANCE_STATUS_OPTIONS: {
  id: AttendanceStatus;
  label: string;
  activeClass: string;
  badgeClass: string;
}[] = [
  {
    id: "present",
    label: "Present",
    activeClass: "bg-emerald-500 text-black border-emerald-400 font-extrabold",
    badgeClass: "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
  },
  {
    id: "late",
    label: "Late",
    activeClass: "bg-amber-400 text-black border-amber-300 font-extrabold",
    badgeClass: "bg-amber-500/15 border-amber-500/40 text-amber-300"
  },
  {
    id: "absent",
    label: "Absent",
    activeClass: "bg-red-500 text-white border-red-400 font-extrabold",
    badgeClass: "bg-red-500/15 border-red-500/40 text-red-300"
  },
  {
    id: "excused",
    label: "Excused",
    activeClass: "bg-sky-400 text-black border-sky-300 font-extrabold",
    badgeClass: "bg-sky-500/15 border-sky-500/40 text-sky-300"
  }
];

interface Props {
  application: StudentApplication;
  currentUser: UserProfile;
  onNavigateTab?: (tab: NavTab) => void;
}

export default function ApprovedCourseWorkspace({ application, currentUser, onNavigateTab }: Props) {
  const [config, setConfig] = useState<ProgramWorkspaceConfig>(DEFAULT_PROGRAM_WORKSPACE_CONFIG);
  const [mates, setMates] = useState<SectionMate[]>([]);
  const [allApproved, setAllApproved] = useState<SectionMate[]>([]);
  const [matchBasis, setMatchBasis] = useState<"section" | "schedule" | "cohort">("cohort");
  const [cohortLabel, setCohortLabel] = useState<string>("Approved Program Cohort");
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  const [activeView, setActiveView] = useState<"all" | "outline" | "mates" | "meeting" | "attendance">("all");
  const [showAllCohortMates, setShowAllCohortMates] = useState<boolean>(false);
  const [mateSearch, setMateSearch] = useState<string>("");
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [expandedWeek, setExpandedWeek] = useState<number | null>(1);

  // Attendance state
  const [attendanceRecords, setAttendanceRecords] = useState<SectionAttendanceRecord[]>([]);
  const [attendanceDate, setAttendanceDate] = useState<string>(getTodayIsoDate());
  const [attendanceWeek, setAttendanceWeek] = useState<number>(1);
  const [attendanceDraft, setAttendanceDraft] = useState<Record<string, { status: AttendanceStatus; note: string }>>({});
  const [attendanceSearch, setAttendanceSearch] = useState<string>("");
  const [includeCohortLearners, setIncludeCohortLearners] = useState<boolean>(false);
  const [hasUnsavedAttendance, setHasUnsavedAttendance] = useState<boolean>(false);
  const [savingAttendance, setSavingAttendance] = useState<boolean>(false);
  const [attendanceNotice, setAttendanceNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const isLeader = application.appliedRole === "section_leader";
  const canMarkAttendance = isLeader || currentUser.role === "admin" || currentUser.role === "professor";

  const loadWorkspace = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);
    try {
      const [workspaceConfig, matesRes] = await Promise.all([
        api.getProgramWorkspaceConfig(),
        api.getApprovedSectionMates(application)
      ]);
      setConfig(workspaceConfig);
      setMates(matesRes.mates);
      setAllApproved(matesRes.allApproved);
      setMatchBasis(matesRes.matchBasis);
      setCohortLabel(matesRes.cohortLabel);

      const groupLeader = matesRes.mates.find(
        m => m.appliedRole === "section_leader" && m.preferredDay && m.preferredTime
      );
      const effDay = isLeader ? application.preferredDay : groupLeader?.preferredDay || application.preferredDay;
      const effTime = isLeader ? application.preferredTime : groupLeader?.preferredTime || application.preferredTime;
      const resolvedSecKey = resolveAttendanceSectionKey(application, matesRes.cohortLabel, effDay, effTime);
      const records = await api.getSectionAttendance(
        resolvedSecKey,
        canMarkAttendance ? undefined : currentUser.uid
      );
      setAttendanceRecords(records);
    } catch (err) {
      console.error("Failed to load approved course workspace:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadWorkspace(false);
  }, [application.id, application.sectionName, application.preferredDay, application.preferredTime]);

  const sectionLeadersInGroup = useMemo(
    () => mates.filter(m => m.appliedRole === "section_leader"),
    [mates]
  );

  const effectiveSchedule = useMemo(() => {
    if (isLeader) {
      return {
        day: application.preferredDay,
        time: application.preferredTime
      };
    }
    const groupLeader = sectionLeadersInGroup.find(l => l.preferredDay && l.preferredTime);
    return {
      day: groupLeader?.preferredDay || application.preferredDay,
      time: groupLeader?.preferredTime || application.preferredTime
    };
  }, [isLeader, application.preferredDay, application.preferredTime, sectionLeadersInGroup]);

  const attendanceSectionKey = useMemo(
    () =>
      resolveAttendanceSectionKey(
        application,
        cohortLabel,
        effectiveSchedule.day,
        effectiveSchedule.time
      ),
    [application, cohortLabel, effectiveSchedule.day, effectiveSchedule.time]
  );

  // Sync draft state whenever active date, week, or loaded attendance records change
  useEffect(() => {
    const nextDraft: Record<string, { status: AttendanceStatus; note: string }> = {};
    attendanceRecords.forEach((rec) => {
      const sameDate = rec.sessionDate === attendanceDate;
      const sameWeek = (rec.weekNumber ?? 0) === attendanceWeek;
      if (sameDate && sameWeek) {
        const key = (rec.studentId || rec.studentEmail).trim();
        nextDraft[key] = {
          status: rec.status,
          note: rec.note || ""
        };
      }
    });
    setAttendanceDraft(nextDraft);
    setHasUnsavedAttendance(false);
  }, [attendanceDate, attendanceWeek, attendanceRecords]);

  const sectionLearnerStudents = useMemo(
    () => mates.filter(m => m.appliedRole === "learner"),
    [mates]
  );

  const allCohortLearnerStudents = useMemo(
    () => allApproved.filter(m => m.appliedRole === "learner"),
    [allApproved]
  );

  const attendanceRoster = useMemo(() => {
    const base =
      includeCohortLearners && allCohortLearnerStudents.length > 0
        ? allCohortLearnerStudents
        : sectionLearnerStudents;
    const q = attendanceSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      s =>
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        (s.institutionName || "").toLowerCase().includes(q)
    );
  }, [includeCohortLearners, allCohortLearnerStudents, sectionLearnerStudents, attendanceSearch]);

  const studentCumulativeStats = useMemo(() => {
    const map: Record<string, { total: number; presentOrLate: number }> = {};
    attendanceRecords.forEach((rec) => {
      const key = (rec.studentId || rec.studentEmail).trim();
      if (!map[key]) map[key] = { total: 0, presentOrLate: 0 };
      map[key].total += 1;
      if (rec.status === "present" || rec.status === "late") {
        map[key].presentOrLate += 1;
      }
    });
    return map;
  }, [attendanceRecords]);

  const savedSessionSummaries = useMemo(() => {
    const groups = new Map<
      string,
      { sessionDate: string; weekNumber: number; sessionTitle?: string; presentCount: number; totalCount: number }
    >();
    attendanceRecords.forEach((rec) => {
      const wk = rec.weekNumber ?? 1;
      const key = `${rec.sessionDate}__w${wk}`;
      const existing = groups.get(key) || {
        sessionDate: rec.sessionDate,
        weekNumber: wk,
        sessionTitle: rec.sessionTitle,
        presentCount: 0,
        totalCount: 0
      };
      existing.totalCount += 1;
      if (rec.status === "present" || rec.status === "late") {
        existing.presentCount += 1;
      }
      groups.set(key, existing);
    });
    return Array.from(groups.values()).sort((a, b) =>
      b.sessionDate.localeCompare(a.sessionDate) || b.weekNumber - a.weekNumber
    );
  }, [attendanceRecords]);

  const myPersonalAttendance = useMemo(() => {
    const myEmail = (currentUser.email || application.studentEmail || "").trim().toLowerCase();
    return attendanceRecords.filter(
      rec => rec.studentId === currentUser.uid || rec.studentEmail.trim().toLowerCase() === myEmail
    );
  }, [attendanceRecords, currentUser.uid, currentUser.email, application.studentEmail]);

  const handleSetStudentStatus = (studentKey: string, status: AttendanceStatus) => {
    setAttendanceNotice(null);
    setAttendanceDraft(prev => ({
      ...prev,
      [studentKey]: {
        status,
        note: prev[studentKey]?.note || ""
      }
    }));
    setHasUnsavedAttendance(true);
  };

  const handleSetStudentNote = (studentKey: string, note: string) => {
    setAttendanceNotice(null);
    setAttendanceDraft(prev => ({
      ...prev,
      [studentKey]: {
        status: prev[studentKey]?.status || "present",
        note
      }
    }));
    setHasUnsavedAttendance(true);
  };

  const handleMarkAllPresent = () => {
    if (attendanceRoster.length === 0) return;
    setAttendanceNotice(null);
    setAttendanceDraft(prev => {
      const next = { ...prev };
      attendanceRoster.forEach((st) => {
        const key = (st.studentId || st.email).trim();
        next[key] = {
          status: "present",
          note: prev[key]?.note || ""
        };
      });
      return next;
    });
    setHasUnsavedAttendance(true);
  };

  const handleSaveAttendance = async () => {
    if (!attendanceDate) {
      setAttendanceNotice({ type: "error", text: "Please select a session date before saving." });
      return;
    }
    const entriesToSave = attendanceRoster
      .map((st) => {
        const key = (st.studentId || st.email).trim();
        const draft = attendanceDraft[key];
        if (!draft?.status) return null;
        const wkModule = config.weeks.find(w => w.week === attendanceWeek);
        return {
          sectionKey: attendanceSectionKey,
          sectionName: application.sectionName || cohortLabel,
          sessionDate: attendanceDate,
          weekNumber: attendanceWeek,
          sessionTitle: wkModule ? `Week ${wkModule.week}: ${wkModule.title}` : `Week ${attendanceWeek}`,
          studentId: st.studentId || st.email,
          studentName: st.name,
          studentEmail: st.email,
          status: draft.status,
          note: draft.note,
          markedById: currentUser.uid,
          markedByName: currentUser.displayName || application.studentName || currentUser.email
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    if (entriesToSave.length === 0) {
      setAttendanceNotice({
        type: "error",
        text: "Mark at least one student (Present, Late, Absent, or Excused) before saving."
      });
      return;
    }

    setSavingAttendance(true);
    setAttendanceNotice(null);
    try {
      await api.saveSectionAttendanceBatch(entriesToSave);
      const freshRecords = await api.getSectionAttendance(attendanceSectionKey);
      setAttendanceRecords(freshRecords);
      setHasUnsavedAttendance(false);
      setAttendanceNotice({
        type: "success",
        text: `Attendance saved for ${entriesToSave.length} student${entriesToSave.length === 1 ? "" : "s"} (${attendanceDate} • Week ${attendanceWeek}).`
      });
    } catch (err: any) {
      setAttendanceNotice({
        type: "error",
        text: err?.message || "Failed to save attendance. Please try again."
      });
    } finally {
      setSavingAttendance(false);
    }
  };

  const resolvedMeetingUrl = useMemo(() => {
    const sectionKey = (application.sectionName || application.sectionId || "").trim();
    if (sectionKey && config.sectionMeetingLinks && config.sectionMeetingLinks[sectionKey]) {
      return config.sectionMeetingLinks[sectionKey];
    }
    const configuredUrl = (config.meeting.meetingUrl || "").trim();
    const isDefaultOrJitsi =
      !configuredUrl ||
      configuredUrl.includes("meet.jit.si/UET-Lahore-Python-Section-Session") ||
      configuredUrl.includes("meet.jit.si/uet-lahore-python-session") ||
      configuredUrl === DEFAULT_PROGRAM_WORKSPACE_CONFIG.meeting.meetingUrl;

    if (isDefaultOrJitsi) {
      return buildSectionMeetingUrl(effectiveSchedule.day, effectiveSchedule.time);
    }
    return configuredUrl;
  }, [application.sectionId, application.sectionName, config, effectiveSchedule]);

  const displayedMates = useMemo(() => {
    const baseList = showAllCohortMates ? allApproved : mates;
    const q = mateSearch.trim().toLowerCase();
    if (!q) return baseList;
    return baseList.filter(
      m =>
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        (m.institutionName || "").toLowerCase().includes(q) ||
        (m.sectionName || "").toLowerCase().includes(q) ||
        (m.preferredDay || "").toLowerCase().includes(q)
    );
  }, [showAllCohortMates, allApproved, mates, mateSearch]);

  const handleCopyMeetingLink = async () => {
    try {
      await navigator.clipboard.writeText(resolvedMeetingUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8 px-1 sm:px-2">
      {/* Approved Welcome Banner */}
      <div className="rounded-3xl bg-neutral-950 border border-emerald-500/35 p-6 sm:p-8 shadow-2xl relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[11px] font-extrabold uppercase tracking-wider">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Application Approved
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-white text-[11px] font-bold uppercase tracking-wider">
                {isLeader ? (
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-300" />
                ) : (
                  <GraduationCap className="w-3.5 h-3.5 text-indigo-300" />
                )}
                {isLeader ? "Section Leader" : "Learner"}
              </span>
              <span className="px-3 py-1 rounded-full bg-neutral-900 border border-neutral-800 text-[11px] font-mono text-neutral-300">
                {cohortLabel}
              </span>
            </div>

            <div>
              <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                {config.programTitle}
              </h2>
              <p className="text-xs sm:text-sm text-neutral-400 mt-1 max-w-2xl leading-relaxed">
                Welcome, <span className="text-white font-semibold">{currentUser.displayName || application.studentName}</span>. Your spot is confirmed — view your weekly course outline, connect with your section mates, and join your live online meeting below.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-neutral-300 pt-1">
              {application.institutionName && (
                <span className="inline-flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-neutral-500" />
                  {application.institutionName}
                </span>
              )}
              {application.preferredDay && application.preferredTime && (
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-neutral-500" />
                  {application.preferredDay} • {application.preferredTime}
                </span>
              )}
              {application.reviewNote && (
                <span className="inline-flex items-center gap-1.5 text-emerald-300">
                  <Sparkles className="w-3.5 h-3.5" />
                  Note: {application.reviewNote}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => loadWorkspace(true)}
              disabled={refreshing || loading}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 hover:border-neutral-600 text-neutral-200 text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
            {onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab("overview")}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 hover:border-neutral-600 text-neutral-300 hover:text-white text-xs font-mono transition-all cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Assessments</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Section Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 bg-neutral-950 border border-neutral-800 rounded-2xl w-fit">
        {[
          { id: "all", label: "All Workspace", icon: Sparkles },
          { id: "meeting", label: "Online Meeting", icon: Video },
          { id: "outline", label: "Course Outline", icon: BookOpen },
          { id: "mates", label: `Section Mates (${mates.length})`, icon: Users },
          { id: "attendance", label: "Attendance", icon: ClipboardCheck }
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveView(tab.id as any)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                active
                  ? "bg-white text-black shadow-md"
                  : "text-neutral-400 hover:text-white hover:bg-neutral-900"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3 text-neutral-400">
          <Loader2 className="w-7 h-7 animate-spin text-white" />
          <p className="text-xs font-mono uppercase tracking-widest">Loading Course Workspace...</p>
        </div>
      ) : (
        <div className="space-y-8">
          {/* 1. ONLINE MEETING */}
          {(activeView === "all" || activeView === "meeting") && (
            <section className="rounded-3xl bg-neutral-950 border border-neutral-800 p-6 sm:p-7 space-y-5 shadow-xl">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-neutral-800">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                    <Video className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-white tracking-tight">Online Meeting Room</h3>
                    <p className="text-xs text-neutral-400">
                      Live weekly interactive session for <span className="text-white font-semibold">{cohortLabel}</span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleCopyMeetingLink}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-bold text-neutral-200 transition-all cursor-pointer"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span className="text-emerald-300">Copied Link</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Meeting Link</span>
                      </>
                    )}
                  </button>

                  <a
                    href={resolvedMeetingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    id="btn-join-online-meeting"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-extrabold uppercase tracking-wider transition-all shadow-lg"
                  >
                    <Video className="w-4 h-4" />
                    <span>Join Online Meeting</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <div className="p-4 rounded-2xl bg-black/60 border border-neutral-800 space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">Platform</p>
                  <p className="text-sm font-bold text-white">{config.meeting.platform}</p>
                </div>

                <div className="p-4 rounded-2xl bg-black/60 border border-neutral-800 space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">Scheduled Day &amp; Time</p>
                  <p className="text-sm font-bold text-white flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                    <span>
                      {effectiveSchedule.day && effectiveSchedule.time
                        ? `${effectiveSchedule.day}, ${effectiveSchedule.time}`
                        : "Assigned Weekly Slot"}
                    </span>
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-black/60 border border-neutral-800 space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">Session Host / Leader</p>
                  <p className="text-sm font-bold text-white truncate">
                    {sectionLeadersInGroup.length > 0
                      ? sectionLeadersInGroup.map(l => l.name).join(", ")
                      : config.meeting.hostName || "Section Leader"}
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* 2. COURSE OUTLINE & 3. SECTION MATES */}
          <div className={`grid grid-cols-1 ${activeView === "all" ? "lg:grid-cols-12" : ""} gap-6 items-start`}>
            {/* COURSE OUTLINE */}
            {(activeView === "all" || activeView === "outline") && (
              <section
                className={`${
                  activeView === "all" ? "lg:col-span-7" : ""
                } rounded-3xl bg-neutral-950 border border-neutral-800 p-6 sm:p-7 space-y-5 shadow-xl`}
              >
                <div className="flex items-start justify-between gap-4 pb-4 border-b border-neutral-800">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-white/10 border border-white/20 text-white">
                      <BookOpen className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-white tracking-tight">Course Outline</h3>
                      <p className="text-xs text-neutral-400">{config.programSubtitle}</p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-neutral-900 border border-neutral-800 text-[10px] font-bold uppercase tracking-wider text-neutral-300 shrink-0">
                    {config.weeks.length} Weeks
                  </span>
                </div>

                {/* Role-specific guidance */}
                <div className="p-4 rounded-2xl bg-black/60 border border-neutral-800 text-xs text-neutral-300 leading-relaxed">
                  <span className="font-bold text-white uppercase tracking-wider text-[10px] block mb-1">
                    Your Role Expectations — {isLeader ? "Section Leader" : "Learner"}
                  </span>
                  {isLeader
                    ? "Facilitate weekly section sessions, guide learners through weekly labs and debugging exercises, take attendance, and coordinate peer code reviews in Week 6."
                    : "Attend your weekly live section session on time, complete each week's hands-on practice exercises, and collaborate with your Section Leader and section mates."}
                </div>

                <div className="space-y-3">
                  {config.weeks.map((mod) => {
                    const isOpen = expandedWeek === mod.week || activeView === "outline";
                    return (
                      <div
                        key={mod.week}
                        className="rounded-2xl bg-black/60 border border-neutral-800 overflow-hidden transition-colors hover:border-neutral-700"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedWeek(prev => (prev === mod.week ? null : mod.week))
                          }
                          className="w-full p-4 flex items-center justify-between gap-3 text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="px-2.5 py-1 rounded-lg bg-white text-black font-black text-[11px] uppercase tracking-wider shrink-0">
                              Week {mod.week}
                            </span>
                            <div className="min-w-0">
                              <h4 className="text-sm font-bold text-white truncate">{mod.title}</h4>
                              <p className="text-xs text-neutral-400 truncate mt-0.5">{mod.summary}</p>
                            </div>
                          </div>
                          {activeView !== "outline" && (
                            <span className="text-neutral-500 shrink-0">
                              {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                            </span>
                          )}
                        </button>

                        {isOpen && (
                          <div className="px-4 pb-4 pt-1 border-t border-neutral-800/80 space-y-3">
                            <p className="text-xs text-neutral-300 leading-relaxed">{mod.summary}</p>
                            {mod.topics && mod.topics.length > 0 && (
                              <ul className="space-y-1.5">
                                {mod.topics.map((topic, idx) => (
                                  <li key={idx} className="flex items-start gap-2 text-xs text-neutral-300">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5 shrink-0" />
                                    <span>{topic}</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                            {mod.deliverable && (
                              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-neutral-900 border border-neutral-800 text-xs text-neutral-200">
                                <FileCheck2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                <span>
                                  <strong className="text-white">Deliverable:</strong> {mod.deliverable}
                                </span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* SECTION MATES */}
            {(activeView === "all" || activeView === "mates") && (
              <section
                className={`${
                  activeView === "all" ? "lg:col-span-5" : ""
                } rounded-3xl bg-neutral-950 border border-neutral-800 p-6 sm:p-7 space-y-5 shadow-xl`}
              >
                <div className="flex items-start justify-between gap-3 pb-4 border-b border-neutral-800">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-300">
                      <Users className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-white tracking-tight">Section Mates</h3>
                      <p className="text-xs text-neutral-400">
                        {matchBasis === "section"
                          ? `Assigned Section: ${cohortLabel}`
                          : matchBasis === "schedule"
                          ? `Matched Slot: ${cohortLabel}`
                          : "Approved Program Cohort"}
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-neutral-900 border border-neutral-800 text-[10px] font-bold font-mono text-neutral-300 shrink-0">
                    {displayedMates.length} {displayedMates.length === 1 ? "Member" : "Members"}
                  </span>
                </div>

                <div className="space-y-3">
                  <div className="relative">
                    <Search className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={mateSearch}
                      onChange={(e) => setMateSearch(e.target.value)}
                      placeholder="Search section mates by name or university..."
                      className="w-full bg-black border border-neutral-800 focus:border-white rounded-xl py-2 pl-10 pr-3.5 text-xs text-white placeholder:text-neutral-500 outline-none transition-colors"
                    />
                  </div>

                  {allApproved.length > mates.length && (
                    <div className="flex items-center justify-between gap-2 text-[11px] bg-black/50 border border-neutral-800 rounded-xl px-3 py-2">
                      <span className="text-neutral-400">
                        {showAllCohortMates
                          ? `Showing all ${allApproved.length} approved members`
                          : `Showing ${mates.length} in your section`}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowAllCohortMates(v => !v)}
                        className="text-white font-bold hover:underline cursor-pointer"
                      >
                        {showAllCohortMates ? "Show My Section Only" : `View All (${allApproved.length})`}
                      </button>
                    </div>
                  )}
                </div>

                {displayedMates.length === 0 ? (
                  <div className="p-8 rounded-2xl bg-black/50 border border-dashed border-neutral-800 text-center space-y-1.5">
                    <Users className="w-7 h-7 text-neutral-600 mx-auto" />
                    <p className="text-sm font-semibold text-neutral-300">No section mates found</p>
                    <p className="text-xs text-neutral-500">
                      Approved learners and section leaders assigned to your group will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                    {displayedMates.map((mate) => {
                      const mateIsLeader = mate.appliedRole === "section_leader";
                      return (
                        <div
                          key={mate.id}
                          className={`p-4 rounded-2xl border transition-colors ${
                            mate.isCurrentUser
                              ? "bg-white/5 border-white/30"
                              : "bg-black/60 border-neutral-800 hover:border-neutral-700"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <div
                                className={`w-9 h-9 rounded-xl flex items-center justify-center text-xs font-black shrink-0 border ${
                                  mateIsLeader
                                    ? "bg-amber-500/15 border-amber-500/40 text-amber-300"
                                    : "bg-neutral-900 border-neutral-800 text-white"
                                }`}
                              >
                                {mate.name.substring(0, 2).toUpperCase()}
                              </div>
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-sm font-bold text-white truncate">
                                    {mate.name}
                                  </span>
                                  {mate.isCurrentUser && (
                                    <span className="px-1.5 py-0.5 rounded bg-white text-black text-[9px] font-black uppercase">
                                      You
                                    </span>
                                  )}
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider border ${
                                      mateIsLeader
                                        ? "bg-amber-500/10 border-amber-500/35 text-amber-300"
                                        : "bg-indigo-500/10 border-indigo-500/35 text-indigo-300"
                                    }`}
                                  >
                                    {mateIsLeader ? "Section Leader" : "Learner"}
                                  </span>
                                </div>

                                {mate.institutionName && (
                                  <p className="text-[11px] text-neutral-400 flex items-center gap-1.5 truncate">
                                    <Building2 className="w-3 h-3 text-neutral-500 shrink-0" />
                                    <span className="truncate">{mate.institutionName}</span>
                                  </p>
                                )}

                                {mate.preferredDay && mate.preferredTime && (
                                  <p className="text-[11px] text-neutral-500 flex items-center gap-1.5">
                                    <Calendar className="w-3 h-3 shrink-0" />
                                    <span>
                                      {mate.preferredDay} • {mate.preferredTime}
                                    </span>
                                  </p>
                                )}
                              </div>
                            </div>

                            {mate.email && (
                              <a
                                href={`mailto:${mate.email}`}
                                title={`Email ${mate.name}`}
                                className="p-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-400 hover:text-white transition-colors shrink-0"
                              >
                                <Mail className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
          </div>

          {/* 4. SECTION ATTENDANCE */}
          {(activeView === "all" || activeView === "attendance") && (
            <section className="rounded-3xl bg-neutral-950 border border-neutral-800 p-6 sm:p-7 space-y-5 shadow-xl">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-neutral-800">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                    <ClipboardCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-white tracking-tight">
                      {canMarkAttendance ? "Student Attendance Register" : "My Section Attendance"}
                    </h3>
                    <p className="text-xs text-neutral-400">
                      {canMarkAttendance
                        ? `Mark Present, Late, Absent, or Excused for each student in ${cohortLabel}.`
                        : `Your recorded attendance history for ${cohortLabel}.`}
                    </p>
                  </div>
                </div>

                {canMarkAttendance && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleMarkAllPresent}
                      disabled={attendanceRoster.length === 0 || savingAttendance}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-bold text-neutral-200 transition-all cursor-pointer disabled:opacity-40"
                    >
                      <CheckCheck className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Mark All Present</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveAttendance}
                      disabled={savingAttendance || attendanceRoster.length === 0}
                      className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50 ${
                        hasUnsavedAttendance
                          ? "bg-emerald-500 hover:bg-emerald-400 text-black shadow-lg"
                          : "bg-white hover:bg-neutral-200 text-black"
                      }`}
                    >
                      {savingAttendance ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Save className="w-3.5 h-3.5" />
                      )}
                      <span>{savingAttendance ? "Saving..." : "Save Attendance"}</span>
                    </button>
                  </div>
                )}
              </div>

              {canMarkAttendance ? (
                <div className="space-y-5">
                  {/* Session Date, Week & Search Controls */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="space-y-1.5">
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-neutral-400">
                        Week / Session Module
                      </label>
                      <select
                        value={attendanceWeek}
                        onChange={(e) => setAttendanceWeek(Number(e.target.value))}
                        className="w-full bg-black border border-neutral-800 focus:border-white rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
                      >
                        {config.weeks.map((wk) => (
                          <option key={wk.week} value={wk.week}>
                            Week {wk.week}: {wk.title}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-neutral-400">
                        Session Date
                      </label>
                      <input
                        type="date"
                        value={attendanceDate}
                        onChange={(e) => setAttendanceDate(e.target.value)}
                        className="w-full bg-black border border-neutral-800 focus:border-white rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-neutral-400">
                        Find Student
                      </label>
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={attendanceSearch}
                          onChange={(e) => setAttendanceSearch(e.target.value)}
                          placeholder="Search student name or email..."
                          className="w-full bg-black border border-neutral-800 focus:border-white rounded-xl py-2.5 pl-9 pr-3.5 text-xs text-white placeholder:text-neutral-600 outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Scope switcher if cohort has additional learners */}
                  {allCohortLearnerStudents.length > sectionLearnerStudents.length && (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-black/60 border border-neutral-800 text-xs">
                      <span className="text-neutral-400">
                        {includeCohortLearners
                          ? `Showing all ${allCohortLearnerStudents.length} approved learners across cohort`
                          : `Showing ${sectionLearnerStudents.length} learner${sectionLearnerStudents.length === 1 ? "" : "s"} in ${cohortLabel}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => setIncludeCohortLearners(v => !v)}
                        className="text-white font-bold hover:underline cursor-pointer"
                      >
                        {includeCohortLearners
                          ? "Show My Section Students Only"
                          : `Show All Learners (${allCohortLearnerStudents.length})`}
                      </button>
                    </div>
                  )}

                  {/* Saved Sessions History Quick Switcher */}
                  {savedSessionSummaries.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">
                        Recorded Sessions ({savedSessionSummaries.length})
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {savedSessionSummaries.map((sess) => {
                          const isCurrent =
                            sess.sessionDate === attendanceDate && sess.weekNumber === attendanceWeek;
                          return (
                            <button
                              key={`${sess.sessionDate}_w${sess.weekNumber}`}
                              type="button"
                              onClick={() => {
                                setAttendanceDate(sess.sessionDate);
                                setAttendanceWeek(sess.weekNumber);
                                setAttendanceNotice(null);
                              }}
                              className={`px-3 py-1.5 rounded-xl border text-[11px] font-mono transition-all cursor-pointer ${
                                isCurrent
                                  ? "bg-white text-black border-white font-bold"
                                  : "bg-black/60 text-neutral-300 border-neutral-800 hover:border-neutral-600"
                              }`}
                            >
                              W{sess.weekNumber} • {sess.sessionDate} ({sess.presentCount}/{sess.totalCount})
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Live Session Counts */}
                  {attendanceRoster.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                      {(() => {
                        let present = 0;
                        let late = 0;
                        let absent = 0;
                        let excused = 0;
                        let unmarked = 0;
                        attendanceRoster.forEach((st) => {
                          const key = (st.studentId || st.email).trim();
                          const status = attendanceDraft[key]?.status;
                          if (status === "present") present += 1;
                          else if (status === "late") late += 1;
                          else if (status === "absent") absent += 1;
                          else if (status === "excused") excused += 1;
                          else unmarked += 1;
                        });
                        return [
                          { label: "Present", val: present, cls: "text-emerald-300 border-emerald-500/25" },
                          { label: "Late", val: late, cls: "text-amber-300 border-amber-500/25" },
                          { label: "Absent", val: absent, cls: "text-red-300 border-red-500/25" },
                          { label: "Excused", val: excused, cls: "text-sky-300 border-sky-500/25" },
                          { label: "Unmarked", val: unmarked, cls: "text-neutral-300 border-neutral-800" }
                        ].map(stat => (
                          <div key={stat.label} className={`p-3 rounded-xl bg-black/60 border ${stat.cls}`}>
                            <p className="text-[10px] font-bold uppercase tracking-wider opacity-80">{stat.label}</p>
                            <p className="text-lg font-black mt-0.5">{stat.val}</p>
                          </div>
                        ));
                      })()}
                    </div>
                  )}

                  {attendanceNotice && (
                    <div
                      className={`p-3.5 rounded-xl border text-xs flex items-center gap-2.5 ${
                        attendanceNotice.type === "success"
                          ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                          : "bg-red-500/10 border-red-500/30 text-red-300"
                      }`}
                    >
                      {attendanceNotice.type === "success" ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                      ) : (
                        <AlertCircle className="w-4 h-4 shrink-0" />
                      )}
                      <span>{attendanceNotice.text}</span>
                    </div>
                  )}

                  {/* Per-Student Attendance Rows */}
                  {attendanceRoster.length === 0 ? (
                    <div className="p-8 rounded-2xl bg-black/50 border border-dashed border-neutral-800 text-center space-y-2">
                      <Users className="w-7 h-7 text-neutral-600 mx-auto" />
                      <p className="text-sm font-semibold text-neutral-300">No students found in this section</p>
                      <p className="text-xs text-neutral-500">
                        Approved learners assigned to {cohortLabel} will appear here so you can mark their attendance.
                      </p>
                      {allCohortLearnerStudents.length > 0 && !includeCohortLearners && (
                        <button
                          type="button"
                          onClick={() => setIncludeCohortLearners(true)}
                          className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-black text-xs font-bold cursor-pointer"
                        >
                          Show All {allCohortLearnerStudents.length} Cohort Learners
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {attendanceRoster.map((student) => {
                        const studentKey = (student.studentId || student.email).trim();
                        const currentEntry = attendanceDraft[studentKey];
                        const overall = studentCumulativeStats[studentKey];
                        const overallPct =
                          overall && overall.total > 0
                            ? Math.round((overall.presentOrLate / overall.total) * 100)
                            : null;

                        return (
                          <div
                            key={student.id}
                            className="p-4 rounded-2xl bg-black/60 border border-neutral-800 hover:border-neutral-700 transition-colors space-y-3"
                          >
                            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                              <div className="flex items-start gap-3 min-w-0">
                                <div className="w-9 h-9 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-center text-xs font-black text-white shrink-0">
                                  {student.name.substring(0, 2).toUpperCase()}
                                </div>
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-sm font-bold text-white truncate">
                                      {student.name}
                                    </span>
                                    {overallPct !== null && (
                                      <span className="px-2 py-0.5 rounded-md bg-neutral-900 border border-neutral-700 text-[10px] font-mono text-neutral-300">
                                        {overall.presentOrLate}/{overall.total} sessions ({overallPct}%)
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] font-mono text-neutral-400 truncate">
                                    {student.email}
                                    {student.institutionName ? ` • ${student.institutionName}` : ""}
                                  </p>
                                </div>
                              </div>

                              {/* Status Toggle Buttons */}
                              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                {ATTENDANCE_STATUS_OPTIONS.map((opt) => {
                                  const isSelected = currentEntry?.status === opt.id;
                                  return (
                                    <button
                                      key={opt.id}
                                      type="button"
                                      onClick={() => handleSetStudentStatus(studentKey, opt.id)}
                                      className={`px-3 py-1.5 rounded-xl border text-xs transition-all cursor-pointer ${
                                        isSelected
                                          ? opt.activeClass
                                          : "bg-neutral-900 border-neutral-800 text-neutral-300 hover:text-white hover:border-neutral-600 font-semibold"
                                      }`}
                                    >
                                      {opt.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            <input
                              type="text"
                              value={currentEntry?.note || ""}
                              onChange={(e) => handleSetStudentNote(studentKey, e.target.value)}
                              placeholder="Optional attendance note (e.g. joined late, excused leave)..."
                              maxLength={200}
                              className="w-full bg-neutral-950 border border-neutral-800/80 focus:border-white rounded-xl px-3 py-1.5 text-xs text-white placeholder:text-neutral-600 outline-none"
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                /* Learner Read-Only Attendance View */
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {(() => {
                      const total = myPersonalAttendance.length;
                      const present = myPersonalAttendance.filter(r => r.status === "present").length;
                      const late = myPersonalAttendance.filter(r => r.status === "late").length;
                      const absent = myPersonalAttendance.filter(r => r.status === "absent").length;
                      const rate = total > 0 ? Math.round(((present + late) / total) * 100) : 0;
                      return [
                        { label: "Sessions Recorded", val: String(total), cls: "text-white border-neutral-800" },
                        { label: "Present", val: String(present), cls: "text-emerald-300 border-emerald-500/25" },
                        { label: "Absent", val: String(absent), cls: "text-red-300 border-red-500/25" },
                        { label: "Attendance Rate", val: total > 0 ? `${rate}%` : "N/A", cls: "text-indigo-300 border-indigo-500/25" }
                      ].map(card => (
                        <div key={card.label} className={`p-3.5 rounded-2xl bg-black/60 border ${card.cls}`}>
                          <p className="text-[10px] font-bold uppercase tracking-wider opacity-80">{card.label}</p>
                          <p className="text-xl font-black mt-1">{card.val}</p>
                        </div>
                      ));
                    })()}
                  </div>

                  {myPersonalAttendance.length === 0 ? (
                    <div className="p-8 rounded-2xl bg-black/50 border border-dashed border-neutral-800 text-center space-y-1.5">
                      <ClipboardCheck className="w-7 h-7 text-neutral-600 mx-auto" />
                      <p className="text-sm font-semibold text-neutral-300">No attendance recorded yet</p>
                      <p className="text-xs text-neutral-500">
                        Your Section Leader will mark your attendance during your weekly live sessions.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {myPersonalAttendance.map((rec) => {
                        const opt =
                          ATTENDANCE_STATUS_OPTIONS.find(o => o.id === rec.status) ||
                          ATTENDANCE_STATUS_OPTIONS[0];
                        return (
                          <div
                            key={rec.id}
                            className="p-4 rounded-2xl bg-black/60 border border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="space-y-0.5">
                              <p className="text-sm font-bold text-white">
                                {rec.sessionTitle || `Week ${rec.weekNumber ?? 1}`}
                              </p>
                              <p className="text-xs text-neutral-400 font-mono">
                                {rec.sessionDate}
                                {rec.markedByName ? ` • Marked by ${rec.markedByName}` : ""}
                              </p>
                              {rec.note && (
                                <p className="text-xs text-neutral-300 pt-1">Note: {rec.note}</p>
                              )}
                            </div>
                            <span
                              className={`px-3 py-1 rounded-full border text-[11px] font-bold uppercase tracking-wider self-start sm:self-auto ${opt.badgeClass}`}
                            >
                              {opt.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
