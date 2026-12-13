import { useState, useEffect, FormEvent } from "react";
import {
  UserProfile,
  StudentApplication,
  ApplicationRoleType,
  NavTab
} from "../types";
import { api } from "../lib/api";
import {
  UserPlus,
  BookOpen,
  Award,
  CheckCircle2,
  Clock,
  XCircle,
  Loader2,
  Send,
  Trash2,
  ArrowLeft,
  Layers,
  AlertCircle
} from "lucide-react";
import { motion } from "motion/react";
import ApprovedCourseWorkspace from "./ApprovedCourseWorkspace";

const DAYS_OF_WEEK = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday"
];

const formatHour12 = (hour24: number): string => {
  const h = hour24 % 24;
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, "0")}:00 ${period}`;
};

const TIME_SLOTS = Array.from({ length: 24 }, (_, hour) => {
  return `${formatHour12(hour)} – ${formatHour12(hour + 1)}`;
});

interface Props {
  currentUser: UserProfile;
  onNavigateTab?: (tab: NavTab) => void;
}

export default function ApplyView({ currentUser, onNavigateTab }: Props) {
  const [appliedRole, setAppliedRole] = useState<ApplicationRoleType>("section_leader");
  const [preferredDay, setPreferredDay] = useState<string>(DAYS_OF_WEEK[0]);
  const [preferredTime, setPreferredTime] = useState<string>(TIME_SLOTS[18]);
  const [institutionName, setInstitutionName] = useState<string>("");
  const [motivation, setMotivation] = useState<string>("");
  const [experience, setExperience] = useState<string>("");

  const [applications, setApplications] = useState<StudentApplication[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [withdrawingId, setWithdrawingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const appList = await api.getStudentApplications(currentUser.uid);
      setApplications(appList);
    } catch (err) {
      console.error("ApplyView load error:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [currentUser.uid]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (applications.length > 0) {
      setError("You have already submitted an application. Each student can apply only once.");
      return;
    }

    if (!preferredDay || !preferredTime) {
      setError("Please select your preferred day and time slot.");
      return;
    }

    if (!institutionName.trim()) {
      setError("Please enter your University / College name.");
      return;
    }

    if (!motivation.trim() || motivation.trim().length < 15) {
      setError("Please write a brief statement of at least 15 characters explaining why you are applying.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await api.submitStudentApplication({
        studentId: currentUser.uid,
        studentName: currentUser.displayName || currentUser.email.split("@")[0],
        studentEmail: currentUser.email,
        appliedRole,
        preferredDay,
        preferredTime,
        institutionName: institutionName.trim(),
        motivation: motivation.trim(),
        experience: experience.trim() || undefined
      });

      setApplications(prev => [created, ...prev]);
      setMotivation("");
      setExperience("");
      setSuccessMsg(
        `Your application as ${
          appliedRole === "section_leader" ? "Section Leader" : "Learner"
        } has been submitted successfully.`
      );
    } catch (err: any) {
      setError(err?.message || "Failed to submit application. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdraw = async (id: string) => {
    setWithdrawingId(id);
    setError(null);
    try {
      await api.withdrawStudentApplication(id, currentUser.uid);
      setApplications(prev => prev.filter(a => a.id !== id));
    } catch (err: any) {
      setError(err?.message || "Could not withdraw application.");
    } finally {
      setWithdrawingId(null);
    }
  };

  const getStatusBadge = (status: StudentApplication["status"]) => {
    if (status === "approved") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold uppercase tracking-wider">
          <CheckCircle2 className="w-3 h-3" />
          Approved
        </span>
      );
    }
    if (status === "rejected") {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-500/10 border border-red-500/30 text-red-300 text-[10px] font-bold uppercase tracking-wider">
          <XCircle className="w-3 h-3" />
          Declined
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-white/20 text-white text-[10px] font-bold uppercase tracking-wider">
        <Clock className="w-3 h-3" />
        Pending Review
      </span>
    );
  };

  const approvedApplication = applications.find((a) => a.status === "approved");

  if (!loading && approvedApplication) {
    return (
      <ApprovedCourseWorkspace
        application={approvedApplication}
        currentUser={currentUser}
        onNavigateTab={onNavigateTab}
      />
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-10 px-1 sm:px-2">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-neutral-800">
        <div>
          <h2 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
            Apply for Role
          </h2>
          <p className="text-neutral-400 text-xs sm:text-sm mt-1.5">
            Submit an application to join as a <span className="text-white font-semibold">Section Leader</span> or <span className="text-white font-semibold">Learner</span>.
          </p>
        </div>

        {onNavigateTab && (
          <button
            type="button"
            onClick={() => onNavigateTab("overview")}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 hover:border-neutral-600 text-neutral-300 hover:text-white text-xs font-mono transition-all cursor-pointer self-start sm:self-auto"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Assessments</span>
          </button>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {!loading && applications.length === 0 && (
        <>
          {/* Role Picker Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <button
              type="button"
              id="role-option-section-leader"
              onClick={() => setAppliedRole("section_leader")}
              className={`text-left p-6 rounded-2xl border transition-all cursor-pointer relative overflow-hidden ${
                appliedRole === "section_leader"
                  ? "bg-white text-black border-white shadow-xl"
                  : "bg-neutral-950 text-neutral-200 border-neutral-800 hover:border-neutral-600"
              }`}
            >
              <div className="flex items-start justify-between gap-3 mb-3">
                <div
                  className={`p-3 rounded-xl border ${
                    appliedRole === "section_leader"
                      ? "bg-black text-white border-black"
                      : "bg-neutral-900 text-white border-neutral-800"
                  }`}
                >
                  <Award className="w-5 h-5" />
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border ${
                    appliedRole === "section_leader"
                      ? "bg-black text-white border-black"
                      : "bg-neutral-900 text-neutral-400 border-neutral-800"
                  }`}
                >
                  {appliedRole === "section_leader" ? "Selected" : "Leadership"}
                </span>
              </div>
              <h3 className="text-lg font-bold tracking-tight">Section Leader</h3>
              <p
                className={`text-xs mt-1.5 leading-relaxed ${
                  appliedRole === "section_leader" ? "text-neutral-700" : "text-neutral-400"
                }`}
              >
                Guide peers in your academic section, assist with study sessions, and coordinate section-level learning activities.
              </p>
            </button>

            <button
              type="button"
              id="role-option-learner"
              onClick={() => setAppliedRole("learner")}
              className={`text-left p-6 rounded-2xl border transition-all cursor-pointer relative overflow-hidden ${
                appliedRole === "learner"
                  ? "bg-white text-black border-white shadow-xl"
                  : "bg-neutral-950 text-neutral-200 border-neutral-800 hover:border-neutral-600"
              }`}
            >
              <div className="flex items-start justify-between gap-3 mb-3">
                <div
                  className={`p-3 rounded-xl border ${
                    appliedRole === "learner"
                      ? "bg-black text-white border-black"
                      : "bg-neutral-900 text-white border-neutral-800"
                  }`}
                >
                  <BookOpen className="w-5 h-5" />
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border ${
                    appliedRole === "learner"
                      ? "bg-black text-white border-black"
                      : "bg-neutral-900 text-neutral-400 border-neutral-800"
                  }`}
                >
                  {appliedRole === "learner" ? "Selected" : "Participant"}
                </span>
              </div>
              <h3 className="text-lg font-bold tracking-tight">Learner</h3>
              <p
                className={`text-xs mt-1.5 leading-relaxed ${
                  appliedRole === "learner" ? "text-neutral-700" : "text-neutral-400"
                }`}
              >
                Enroll as an active learner in a guided section group to sharpen core concepts, practice quizzes, and collaborate.
              </p>
            </button>
          </div>

          {/* Application Form */}
          <motion.form
            onSubmit={handleSubmit}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-neutral-950 border border-neutral-800 rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl"
          >
            <div className="flex items-center gap-3 pb-4 border-b border-neutral-800">
              <div className="p-2.5 rounded-xl bg-white/10 border border-white/20">
                <UserPlus className="w-5 h-5 text-white" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white tracking-tight">
                  Application Details — {appliedRole === "section_leader" ? "Section Leader" : "Learner"}
                </h3>
                <p className="text-xs text-neutral-400">
                  Applicant: {currentUser.displayName || "Student"} ({currentUser.email})
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-widest text-neutral-400 mb-2">
                  Preferred Day *
                </label>
                <select
                  value={preferredDay}
                  onChange={(e) => setPreferredDay(e.target.value)}
                  required
                  className="w-full bg-black border border-neutral-800 focus:border-white rounded-xl px-3.5 py-3 text-xs text-white outline-none transition-colors"
                >
                  {DAYS_OF_WEEK.map((day) => (
                    <option key={day} value={day}>
                      {day}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-widest text-neutral-400 mb-2">
                  Preferred Time *
                </label>
                <select
                  value={preferredTime}
                  onChange={(e) => setPreferredTime(e.target.value)}
                  required
                  className="w-full bg-black border border-neutral-800 focus:border-white rounded-xl px-3.5 py-3 text-xs text-white outline-none transition-colors"
                >
                  {TIME_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-widest text-neutral-400 mb-2">
                  University / College Name *
                </label>
                <input
                  type="text"
                  required
                  value={institutionName}
                  onChange={(e) => setInstitutionName(e.target.value)}
                  placeholder="e.g. UET Lahore"
                  className="w-full bg-black border border-neutral-800 focus:border-white rounded-xl px-3.5 py-3 text-xs text-white placeholder:text-neutral-600 outline-none transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-widest text-neutral-400 mb-2">
                {appliedRole === "section_leader"
                  ? "Why do you want to be a Section Leader? *"
                  : "What are your learning goals as a Learner? *"}
              </label>
              <textarea
                rows={4}
                required
                value={motivation}
                onChange={(e) => setMotivation(e.target.value)}
                placeholder={
                  appliedRole === "section_leader"
                    ? "Describe your leadership approach, subject strengths, and how you plan to support your section..."
                    : "Describe what topics you want to focus on, your availability, and how you hope to grow..."
                }
                className="w-full bg-black border border-neutral-800 focus:border-white rounded-2xl p-4 text-xs sm:text-sm text-white placeholder:text-neutral-600 outline-none transition-colors resize-y"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-widest text-neutral-400 mb-2">
                {appliedRole === "section_leader"
                  ? "Prior Mentoring / Leadership Experience (Optional)"
                  : "Current Skill Level / Relevant Background (Optional)"}
              </label>
              <input
                type="text"
                value={experience}
                onChange={(e) => setExperience(e.target.value)}
                placeholder={
                  appliedRole === "section_leader"
                    ? "e.g. Peer tutor for Circuit Analysis, lab assistant..."
                    : "e.g. Completed foundational quizzes, looking for practice..."
                }
                className="w-full bg-black border border-neutral-800 focus:border-white rounded-xl px-3.5 py-3 text-xs text-white placeholder:text-neutral-600 outline-none transition-colors"
              />
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={submitting}
                id="btn-submit-role-application"
                className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl bg-white hover:bg-neutral-200 text-black font-bold text-xs uppercase tracking-[0.16em] transition-all shadow-lg cursor-pointer disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Submitting...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>
                      Apply as {appliedRole === "section_leader" ? "Section Leader" : "Learner"}
                    </span>
                  </>
                )}
              </button>
            </div>
          </motion.form>
        </>
      )}

      {/* Submitted Applications History */}
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
          <h3 className="text-lg font-bold text-white tracking-tight">My Applications</h3>
          <span className="text-xs font-mono text-neutral-400">
            {applications.length} {applications.length === 1 ? "Record" : "Records"}
          </span>
        </div>

        {loading ? (
          <div className="py-12 flex items-center justify-center text-neutral-400 gap-2 text-xs font-mono">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading applications...</span>
          </div>
        ) : applications.length === 0 ? (
          <div className="bg-neutral-950/60 border border-dashed border-neutral-800 rounded-2xl p-10 text-center">
            <Layers className="w-8 h-8 text-neutral-700 mx-auto mb-3" />
            <p className="text-sm font-semibold text-neutral-400">No applications submitted yet</p>
            <p className="text-xs text-neutral-600 mt-1">
              Select Section Leader or Learner above and submit your application.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {applications.map((app) => (
              <div
                key={app.id}
                className="bg-neutral-950 border border-neutral-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-white">
                      {app.appliedRole === "section_leader" ? "Section Leader" : "Learner"}
                    </span>
                    {app.institutionName && (
                      <span className="px-2 py-0.5 rounded bg-neutral-900 border border-neutral-800 text-[10px] font-mono text-neutral-300">
                        {app.institutionName}
                      </span>
                    )}
                    {app.preferredDay && app.preferredTime && (
                      <span className="px-2 py-0.5 rounded bg-neutral-900 border border-neutral-800 text-[10px] font-mono text-neutral-300">
                        {app.preferredDay} • {app.preferredTime}
                      </span>
                    )}
                    {getStatusBadge(app.status)}
                  </div>
                  <p className="text-xs text-neutral-400 line-clamp-2 leading-relaxed">
                    {app.motivation}
                  </p>
                  <p className="text-[10px] font-mono text-neutral-500">
                    Submitted {new Date(app.createdAt).toLocaleString()}
                  </p>
                  {app.reviewNote && (
                    <p className="text-xs text-neutral-300 bg-neutral-900 border border-neutral-800 rounded-lg px-3 py-2 mt-2">
                      Review Note: {app.reviewNote}
                    </p>
                  )}
                </div>

                {app.status === "pending" && (
                  <button
                    type="button"
                    disabled={withdrawingId === app.id}
                    onClick={() => handleWithdraw(app.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 hover:border-red-500/40 text-neutral-400 hover:text-red-300 text-xs font-medium transition-colors cursor-pointer shrink-0 self-start sm:self-center disabled:opacity-50"
                  >
                    {withdrawingId === app.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    <span>Withdraw</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
