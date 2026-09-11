import { useState, useEffect } from "react";
import { api } from "../lib/api";
import { UserProfile, Section } from "../types";
import { 
  Users, 
  GraduationCap, 
  Briefcase, 
  ShieldCheck, 
  RefreshCw, 
  Loader2, 
  Layers, 
  CheckCircle2,
  PieChart,
  BarChart2,
  BookOpen,
  Search,
  X,
  Copy,
  Check,
  ChevronRight,
  UserCheck,
  Mail,
  Hash,
  AlertCircle,
  AlertTriangle,
  Send,
  Eye,
  Info,
  Sparkles,
  ExternalLink
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface AccountsViewProps {
  currentUser: UserProfile;
}

export default function AccountsView({ currentUser }: AccountsViewProps) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSectionForStudents, setSelectedSectionForStudents] = useState<Section | null>(null);
  const [searchStudentQuery, setSearchStudentQuery] = useState("");
  const [copiedEmail, setCopiedEmail] = useState<string | null>(null);

  // --- Direct Webmail & Email Dispatch States (Sending using your own email) ---
  const [openedGmailMap, setOpenedGmailMap] = useState<Record<string, boolean>>({});
  const [globalBanner, setGlobalBanner] = useState<{ type: "success" | "info" | "warning"; text: string } | null>(null);
  const [previewEmailStudent, setPreviewEmailStudent] = useState<UserProfile | null>(null);

  const getWelcomeEmailContent = (student: UserProfile) => {
    const studentName = student.displayName || "Student Candidate";
    const sectionName = selectedSectionForStudents?.name || "Assigned Section";
    const subject = `Welcome to UET Quiz Portal - [Section ${sectionName}] Academic Assessment Account`;
    const plainText = `Dear ${studentName},

Welcome to the University of Engineering and Technology (UET) Lahore Official Quiz & Academic Assessment Portal.

Your academic profile has been registered for section ${sectionName}.

PORTAL ACCESS DETAILS:
- Portal URL: ${typeof window !== "undefined" ? window.location.origin : "https://uet.edu.pk"}
- Registered Email: ${student.email}
- Password: Your official assigned university registration number (or password set during orientation)
- Department: Department of Computer Science & Engineering

IMPORTANT GUIDELINES:
1. Log into the portal before your scheduled assessment to confirm your credentials.
2. Quizzes are secured with real-time dynamic access codes and proctoring integrity.
3. For support or queries, contact your course instructor or department coordinator.

Best regards,
Department of Computer Science & Engineering
University of Engineering and Technology, Lahore`;

    return { subject, plainText };
  };

  const handleOpenDirectGmail = (student: UserProfile) => {
    const email = student.email?.trim();
    if (!email) return;
    const { subject, plainText } = getWelcomeEmailContent(student);
    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(email)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(plainText)}`;
    window.open(gmailUrl, "_blank", "noopener,noreferrer");
    setOpenedGmailMap(prev => ({ ...prev, [email]: true }));
    setGlobalBanner({
      type: "success",
      text: `Opened Gmail compose for ${email}. You can review and click Send directly from your own email!`
    });
    setTimeout(() => {
      setOpenedGmailMap(prev => ({ ...prev, [email]: false }));
    }, 5000);
  };

  const handleOpenDirectMailto = (student: UserProfile) => {
    const email = student.email?.trim();
    if (!email) return;
    const { subject, plainText } = getWelcomeEmailContent(student);
    const mailtoUrl = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(plainText)}`;
    window.location.href = mailtoUrl;
    setGlobalBanner({
      type: "info",
      text: `Opened default mail client for ${email} with pre-filled academic credentials.`
    });
  };

  const handleOpenGmailForAll = (studentsList: UserProfile[]) => {
    const validEmails = studentsList.map(s => s.email?.trim()).filter(Boolean) as string[];
    if (!validEmails.length) return;
    const sectionName = selectedSectionForStudents?.name || "Assigned Section";
    const subject = `Welcome to UET Quiz Portal - [Section ${sectionName}] Academic Assessment Accounts`;
    const plainText = `Dear Students,

Welcome to the University of Engineering and Technology (UET) Lahore Official Quiz & Academic Assessment Portal.

Your academic profiles have been registered for section ${sectionName}.

PORTAL ACCESS DETAILS:
- Portal URL: ${typeof window !== "undefined" ? window.location.origin : "https://uet.edu.pk"}
- Registered Email: Use your registered university student email address
- Password: Your official university registration number (or password set during orientation)
- Department: Department of Computer Science & Engineering

IMPORTANT GUIDELINES:
1. Log into the portal before your scheduled assessment to confirm your credentials.
2. Quizzes are secured with real-time synchronized dynamic access codes and proctoring integrity.
3. For support or queries, contact your course instructor or department coordinator.

Best regards,
Department of Computer Science & Engineering
University of Engineering and Technology, Lahore`;

    const bccList = validEmails.join(",");
    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&bcc=${encodeURIComponent(bccList)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(plainText)}`;
    window.open(gmailUrl, "_blank", "noopener,noreferrer");
    setGlobalBanner({
      type: "success",
      text: `Opened Gmail compose with all ${validEmails.length} students in BCC. You can review and send using your own email!`
    });
  };

  const handleCopyEmail = (email: string) => {
    navigator.clipboard.writeText(email);
    setCopiedEmail(email);
    setTimeout(() => setCopiedEmail(null), 2000);
  };

  const isProfessor = currentUser.role === "professor";
  const isAdmin = currentUser.role === "admin";
  const isSuperAdmin = 
    currentUser.email.trim().toLowerCase() === "7syedmudassarali@gmail.com" ||
    currentUser.email.trim().toLowerCase() === "syed.mudassaralishah13@gmail.com";

  const loadData = async () => {
    try {
      setLoading(true);
      const [uList, sList] = await Promise.all([
        api.getUsers(),
        api.getSections()
      ]);
      setUsers(uList);
      setSections(sList);
    } catch (err) {
      console.error("AccountsView: Failed to load user headcount:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const profSectionSet = new Set([
    ...(currentUser.assignedSections || []).map(s => s.trim().toLowerCase()),
    ...(currentUser.sections || []).map(s => s.trim().toLowerCase())
  ]);

  // Filter sections based on Super Admin vs Standard Admin vs Professor
  const visibleSections = isSuperAdmin
    ? sections
    : isProfessor
    ? sections.filter(s => profSectionSet.has(s.id.trim().toLowerCase()) || profSectionSet.has(s.name.trim().toLowerCase()))
    : sections.filter(s => s.adminUid === currentUser.uid);

  const visibleSectionIds = new Set(visibleSections.map(s => s.id));
  const visibleSectionNames = new Set(visibleSections.map(s => s.name.trim().toLowerCase()));

  // Filter users based on Super Admin vs Standard Admin vs Professor
  const relevantUsers = isSuperAdmin
    ? users
    : isProfessor
    ? users.filter(u => {
        if (u.role !== "student") return false;
        return (u.sections || []).some(sec => 
          profSectionSet.has(sec.trim().toLowerCase()) || 
          visibleSectionIds.has(sec) || 
          visibleSectionNames.has(sec.trim().toLowerCase())
        );
      })
    : users.filter(u => {
        // Standard admin only sees students and professors they created or manage in their sections
        if (u.role !== "student" && u.role !== "professor") return false;
        
        const isDirectlyCreated = (u.allowedAdminUids || []).includes(currentUser.uid);
        const isInMySection = u.role === "student"
          ? (u.sections || []).some(sec => visibleSectionIds.has(sec) || visibleSectionNames.has(sec.trim().toLowerCase()))
          : (u.assignedSections || []).some(sec => visibleSectionIds.has(sec) || visibleSectionNames.has(sec.trim().toLowerCase()));

        return isDirectlyCreated || isInMySection;
      });

  const totalStudents = relevantUsers.filter(u => u.role === "student").length;
  const totalProfessors = isProfessor ? 1 : relevantUsers.filter(u => u.role === "professor").length;
  const totalAdmins = isSuperAdmin ? users.filter(u => u.role === "admin").length : 0;
  const totalAccounts = isSuperAdmin ? users.length : isProfessor ? totalStudents : (totalStudents + totalProfessors);

  const studentPct = totalAccounts > 0 ? Math.round((totalStudents / totalAccounts) * 100) : 0;
  const profPct = (!isProfessor && totalAccounts > 0) ? Math.round((totalProfessors / totalAccounts) * 100) : 0;
  const adminPct = (isSuperAdmin && totalAccounts > 0) ? Math.round((totalAdmins / totalAccounts) * 100) : 0;

  // Compute section-wise student and professor headcounts
  const sectionHeadcounts = visibleSections.map(section => {
    const studentCount = relevantUsers.filter(u => 
      u.role === "student" && (u.sections || []).some(s => s === section.id || s.trim().toLowerCase() === section.name.trim().toLowerCase())
    ).length;

    const professorCount = users.filter(u => 
      u.role === "professor" && (u.assignedSections || []).some(s => s === section.id || s.trim().toLowerCase() === section.name.trim().toLowerCase())
    ).length;

    return {
      section,
      studentCount,
      professorCount,
      total: studentCount + professorCount
    };
  });

  return (
    <div className="space-y-8 animate-in fade-in duration-300 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-indigo-600/20 text-indigo-400 rounded-2xl border border-indigo-500/30 shadow-lg shadow-indigo-950/50">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-2xl font-black tracking-tight text-slate-100 uppercase">
              Account <span className="text-indigo-400">Totals</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {isSuperAdmin
                ? "Institutional headcount statistics across students, faculty professors, and administrators"
                : isProfessor
                ? "Headcount statistics for students enrolled in your assigned sections"
                : "Headcount statistics for students and faculty professors created by you"}
            </p>
          </div>
        </div>

        <button
          onClick={loadData}
          disabled={loading}
          className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white rounded-xl border border-slate-800 transition-all text-xs font-bold flex items-center gap-2 self-start sm:self-auto cursor-pointer shadow-sm disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 text-indigo-400 ${loading ? "animate-spin" : ""}`} />
          <span>{loading ? "Updating..." : "Refresh Numbers"}</span>
        </button>
      </div>

      {loading ? (
        <div className="py-20 text-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-indigo-500" />
          <p className="text-xs text-slate-400 font-mono">Loading real-time account metrics...</p>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Main Headcount KPI Cards */}
          <div className={`grid grid-cols-1 sm:grid-cols-2 ${isSuperAdmin ? "lg:grid-cols-4" : isProfessor ? "lg:grid-cols-2" : "lg:grid-cols-3"} gap-4`}>
            {/* Total Accounts */}
            <div className="bg-slate-900/70 border border-slate-800 rounded-3xl p-6 shadow-xl backdrop-blur-md space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  {isSuperAdmin ? "Total Institutional Accounts" : isProfessor ? "Students in Your Sections" : "Your Created Accounts"}
                </span>
                <div className="p-2 rounded-xl bg-slate-800 text-slate-300 border border-slate-700">
                  <Users className="w-4 h-4" />
                </div>
              </div>
              <div>
                <p className="text-4xl font-black text-slate-100 tracking-tight">{isProfessor ? totalStudents : totalAccounts}</p>
                <div className="flex items-center gap-2 mt-2">
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-400 bg-slate-800/80 px-2 py-0.5 rounded-full border border-slate-700">
                    <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                    {isSuperAdmin ? "All Active Records" : isProfessor ? `${visibleSections.length} Assigned Sections` : "Created / Managed by You"}
                  </span>
                </div>
              </div>
            </div>

            {/* Students / Assigned Sections */}
            {isProfessor ? (
              <div className="bg-indigo-950/20 border border-indigo-500/20 rounded-3xl p-6 shadow-xl backdrop-blur-md space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-indigo-400 uppercase tracking-wider">Your Assigned Sections</span>
                  <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/30">
                    <Layers className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <p className="text-4xl font-black text-indigo-300 tracking-tight">{visibleSections.length}</p>
                  <div className="flex items-center gap-2 mt-2">
                    <span className="text-[11px] text-indigo-400/80 font-medium">
                      Managed Sections Assigned by Admin
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-emerald-950/20 border border-emerald-500/20 rounded-3xl p-6 shadow-xl backdrop-blur-md space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider">Students</span>
                  <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                    <GraduationCap className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <p className="text-4xl font-black text-emerald-300 tracking-tight">{totalStudents}</p>
                  <div className="flex items-center gap-2 mt-2">
                    <span className="text-[11px] text-emerald-400/80 font-medium">
                      {isSuperAdmin ? "Enrolled Candidates" : "Your Enrolled Candidates"}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Professors (Admin view only) */}
            {!isProfessor && (
              <div className="bg-amber-950/20 border border-amber-500/20 rounded-3xl p-6 shadow-xl backdrop-blur-md space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-400 uppercase tracking-wider">Professors</span>
                  <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/30">
                    <Briefcase className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <p className="text-4xl font-black text-amber-300 tracking-tight">{totalProfessors}</p>
                  <div className="flex items-center gap-2 mt-2">
                    <span className="text-[11px] text-amber-400/80 font-medium">
                      {isSuperAdmin ? "Faculty Leads" : "Your Appointed Faculty"}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Admins (Visible ONLY for Super Admin) */}
            {isSuperAdmin && (
              <div className="bg-indigo-950/20 border border-indigo-500/20 rounded-3xl p-6 shadow-xl backdrop-blur-md space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-indigo-400 uppercase tracking-wider">Admins</span>
                  <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/30">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <p className="text-4xl font-black text-indigo-300 tracking-tight">{totalAdmins}</p>
                  <div className="flex items-center gap-2 mt-2">
                    <span className="text-[11px] text-indigo-400/80 font-medium">System Admins</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Composition & Role Ratio Visualizer */}
          <div className="bg-slate-900/60 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <PieChart className="w-5 h-5 text-indigo-400" />
                <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wider">
                  Role Distribution Breakdown
                </h3>
              </div>
              <span className="text-xs text-slate-500 font-mono">
                {totalAccounts} {isSuperAdmin ? "Total Registered" : "Total Created Accounts"}
              </span>
            </div>

            {/* Proportional Segment Bar */}
            <div className="space-y-2">
              <div className="h-4 w-full bg-slate-950 rounded-full overflow-hidden flex border border-slate-800 p-0.5">
                {studentPct > 0 && (
                  <div 
                    style={{ width: `${studentPct}%` }}
                    className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                    title={`Students: ${totalStudents} (${studentPct}%)`}
                  />
                )}
                {profPct > 0 && (
                  <div 
                    style={{ width: `${profPct}%` }}
                    className="bg-amber-500 h-full rounded-full transition-all duration-500 ml-0.5"
                    title={`Professors: ${totalProfessors} (${profPct}%)`}
                  />
                )}
                {isSuperAdmin && adminPct > 0 && (
                  <div 
                    style={{ width: `${adminPct}%` }}
                    className="bg-indigo-500 h-full rounded-full transition-all duration-500 ml-0.5"
                    title={`Admins: ${totalAdmins} (${adminPct}%)`}
                  />
                )}
              </div>

              {/* Legend with Counts */}
              <div className="flex flex-wrap items-center justify-between gap-4 pt-3 text-xs">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-emerald-500" />
                  <span className="text-slate-300 font-bold">Students:</span>
                  <span className="text-emerald-400 font-mono font-black">{totalStudents}</span>
                  <span className="text-slate-500">({studentPct}%)</span>
                </div>

                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-amber-500" />
                  <span className="text-slate-300 font-bold">Professors:</span>
                  <span className="text-amber-400 font-mono font-black">{totalProfessors}</span>
                  <span className="text-slate-500">({profPct}%)</span>
                </div>

                {isSuperAdmin && (
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full bg-indigo-500" />
                    <span className="text-slate-300 font-bold">Admins:</span>
                    <span className="text-indigo-400 font-mono font-black">{totalAdmins}</span>
                    <span className="text-slate-500">({adminPct}%)</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Section-Wise Student & Faculty Totals */}
          {visibleSections.length > 0 ? (
            <div className="bg-slate-900/60 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Layers className="w-5 h-5 text-indigo-400" />
                  <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wider">
                    {isSuperAdmin ? "Section Enrollment Totals" : isProfessor ? "Your Assigned Sections Enrollment" : "Your Sections Enrollment"}
                  </h3>
                </div>
                <span className="text-xs text-slate-500 font-mono">
                  {visibleSections.length} {isSuperAdmin ? "Registered Sections" : isProfessor ? "Assigned Sections" : "Created Sections"}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {sectionHeadcounts.map(({ section, studentCount, professorCount, total }) => (
                  <div 
                    key={section.id} 
                    className="bg-slate-950/60 border border-slate-800/90 rounded-2xl p-5 space-y-3 hover:border-slate-700 transition-all shadow-sm"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <BookOpen className="w-4 h-4 text-indigo-400" />
                        <h4 className="text-sm font-bold text-slate-100">{section.name}</h4>
                      </div>
                      <span className="text-[10px] font-mono font-bold bg-slate-800 text-slate-300 px-2 py-0.5 rounded-md border border-slate-700">
                        {isProfessor ? `${studentCount} Students` : `${total} Total`}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800/80">
                      <div className="bg-emerald-950/20 border border-emerald-500/10 rounded-xl p-2.5 text-center">
                        <p className="text-[10px] font-bold text-emerald-400 uppercase">Students</p>
                        <p className="text-lg font-black text-emerald-300 font-mono mt-0.5">{studentCount}</p>
                      </div>

                      <div className="bg-amber-950/20 border border-amber-500/10 rounded-xl p-2.5 text-center">
                        <p className="text-[10px] font-bold text-amber-400 uppercase">{isProfessor ? "Instructor" : "Faculty"}</p>
                        <p className="text-lg font-black text-amber-300 font-mono mt-0.5">{isProfessor ? 1 : professorCount}</p>
                      </div>
                    </div>

                    <button
                      onClick={() => {
                        setSelectedSectionForStudents(section);
                        setSearchStudentQuery("");
                      }}
                      className="w-full mt-1 py-2.5 px-3 bg-indigo-950/40 hover:bg-indigo-600 text-indigo-300 hover:text-white border border-indigo-500/30 hover:border-indigo-400 rounded-xl text-xs font-bold transition-all flex items-center justify-between cursor-pointer group shadow-sm"
                      title={`View all enrolled students in ${section.name}`}
                    >
                      <span className="flex items-center gap-2">
                        <Users className="w-3.5 h-3.5 text-indigo-400 group-hover:text-white transition-colors" />
                        <span>View Enrolled Students</span>
                      </span>
                      <span className="text-[11px] font-mono bg-indigo-900/60 group-hover:bg-indigo-700 text-indigo-200 group-hover:text-white px-2 py-0.5 rounded-md border border-indigo-500/30 font-bold">
                        {studentCount}
                      </span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : !isSuperAdmin && (
            <div className="bg-slate-900/40 border border-slate-800/80 p-8 rounded-3xl text-center space-y-2">
              <p className="text-sm font-bold text-slate-300">
                {isProfessor ? "No Academic Sections Assigned Yet" : "No Academic Sections Created Yet"}
              </p>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                {isProfessor 
                  ? "An administrator has not assigned you to any academic sections yet. Once assigned, your enrolled students will appear here."
                  : "Create sections in the Overview tab to organize and assign your students and faculty leads."}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Enrolled Students Modal */}
      <AnimatePresence>
        {selectedSectionForStudents && (() => {
          // Get all students enrolled in this section
          const enrolledStudents = users.filter(u => {
            if (u.role !== "student" && u.role !== undefined) return false;
            return (u.sections || []).some(s => 
              s === selectedSectionForStudents.id || 
              s.trim().toLowerCase() === selectedSectionForStudents.name.trim().toLowerCase()
            );
          });

          // Filter by search query
          const filteredStudents = enrolledStudents.filter(u => {
            if (!searchStudentQuery.trim()) return true;
            const q = searchStudentQuery.trim().toLowerCase();
            const name = (u.displayName || "").toLowerCase();
            const email = (u.email || "").toLowerCase();
            const uid = (u.uid || "").toLowerCase();
            return name.includes(q) || email.includes(q) || uid.includes(q);
          });

          return (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-3xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden"
              >
                {/* Modal Header */}
                <div className="p-6 border-b border-slate-800 flex items-center justify-between bg-slate-950/50">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-2xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/30">
                      <BookOpen className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-lg font-bold text-slate-100">{selectedSectionForStudents.name}</h3>
                        <span className="text-[10px] font-mono font-bold bg-indigo-500/20 text-indigo-300 px-2 py-0.5 rounded-full border border-indigo-500/30">
                          {enrolledStudents.length} Enrolled
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Enrolled student candidate directory and profile roster
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => setSelectedSectionForStudents(null)}
                    className="p-2 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded-xl transition-all cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Search & Filter Bar */}
                <div className="p-4 sm:p-6 border-b border-slate-800/80 bg-slate-900/40 space-y-3">
                  <div className="relative">
                    <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                    <input
                      type="text"
                      value={searchStudentQuery}
                      onChange={(e) => setSearchStudentQuery(e.target.value)}
                      placeholder="Search student by name, email, or registration ID..."
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-10 py-2.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-all font-mono"
                    />
                    {searchStudentQuery && (
                      <button
                        onClick={() => setSearchStudentQuery("")}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-300"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-slate-400 font-mono">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-indigo-400" />
                        Showing <strong className="text-slate-200">{filteredStudents.length}</strong> of <strong className="text-slate-400">{enrolledStudents.length}</strong> students
                      </span>
                      {searchStudentQuery && (
                        <span className="text-[11px] text-amber-400/90 font-sans">
                          Filtered by &quot;{searchStudentQuery}&quot;
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                      <button
                        onClick={() => setPreviewEmailStudent(filteredStudents[0] || null)}
                        disabled={filteredStudents.length === 0}
                        className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 hover:border-slate-700 rounded-lg text-xs font-sans transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        title="Preview official UET Welcome Email template"
                      >
                        <Eye className="w-3.5 h-3.5 text-slate-400" />
                        <span>Preview Template</span>
                      </button>

                      <button
                        onClick={() => handleOpenGmailForAll(filteredStudents)}
                        disabled={filteredStudents.length === 0}
                        className="px-3 py-1.5 bg-gradient-to-r from-red-500/20 via-rose-500/20 to-red-600/25 hover:from-red-500/30 hover:to-rose-500/30 text-red-200 border border-red-500/40 hover:border-red-400/70 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-sm shadow-red-950/30 active:scale-[0.98]"
                        title="Open a pre-filled Gmail compose tab with all students in BCC so you can email the whole section at once using your own email"
                      >
                        <Mail className="w-3.5 h-3.5 text-red-400" />
                        <span>Email Section via Gmail ({filteredStudents.length})</span>
                      </button>
                    </div>
                  </div>

                  {/* Integration Status & Feedback Banner */}
                  {globalBanner && (
                    <motion.div
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`p-3 rounded-xl text-xs flex items-start justify-between gap-2 border ${
                        globalBanner.type === "success"
                          ? "bg-emerald-950/40 border-emerald-500/40 text-emerald-200"
                          : globalBanner.type === "warning"
                          ? "bg-amber-950/40 border-amber-500/40 text-amber-200"
                          : "bg-indigo-950/40 border-indigo-500/40 text-indigo-200"
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        {globalBanner.type === "success" ? (
                          <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        ) : globalBanner.type === "warning" ? (
                          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                        ) : (
                          <Info className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                        )}
                        <div>
                          <p className="font-medium leading-relaxed">{globalBanner.text}</p>
                          <p className="text-[10px] text-slate-400 mt-1 font-mono">
                            Dispatch Mode: Gmail Web &bull; Direct from your own email
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={() => setGlobalBanner(null)}
                        className="p-1 text-slate-400 hover:text-slate-200 rounded"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </motion.div>
                  )}
                </div>

                {/* Student List Body */}
                <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-2.5">
                  {filteredStudents.length === 0 ? (
                    <div className="py-12 text-center bg-slate-950/40 border border-dashed border-slate-800 rounded-2xl space-y-3">
                      <GraduationCap className="w-10 h-10 text-slate-700 mx-auto" />
                      <div className="space-y-1">
                        <p className="text-sm font-bold text-slate-300">
                          {searchStudentQuery ? "No matching students found" : "No students currently enrolled in this section"}
                        </p>
                        <p className="text-xs text-slate-500 max-w-sm mx-auto">
                          {searchStudentQuery 
                            ? "Try checking your search spelling or search with a different keyword." 
                            : "Students assigned to this section will appear here automatically."}
                        </p>
                      </div>
                      {searchStudentQuery && (
                        <button
                          onClick={() => setSearchStudentQuery("")}
                          className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 rounded-lg transition-all"
                        >
                          Clear Search
                        </button>
                      )}
                    </div>
                  ) : (
                    filteredStudents.map((student, idx) => {
                      const initial = (student.displayName || student.email || "S").charAt(0).toUpperCase();
                      const email = student.email;
                      const isOpened = openedGmailMap[email];

                      return (
                        <div
                          key={student.uid}
                          className="bg-slate-950/70 border border-slate-800/80 hover:border-slate-700/80 p-3.5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500/20 to-emerald-500/20 border border-indigo-500/30 flex items-center justify-center font-bold text-indigo-300 shrink-0 text-sm">
                              {initial}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="text-sm font-bold text-slate-200 truncate">
                                  {student.displayName || "Student Candidate"}
                                </p>
                              </div>
                              <div className="flex items-center gap-2 mt-0.5">
                                <span className="text-xs text-slate-400 font-mono truncate">{student.email}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                            {/* Primary Button: Open in Gmail Web (Send via your own email) */}
                            <button
                              onClick={() => handleOpenDirectGmail(student)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm ${
                                isOpened
                                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/50 shadow-emerald-950/30"
                                  : "bg-gradient-to-r from-red-500/25 via-rose-500/20 to-red-600/25 hover:from-red-500/35 hover:to-rose-500/30 text-red-200 border border-red-500/40 hover:border-red-400/70 shadow-red-950/40 active:scale-[0.98]"
                              }`}
                              title="Open pre-filled welcome email directly in Gmail Web so you can send from your own email account"
                            >
                              {isOpened ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  <span className="text-[11px]">Opened in Gmail</span>
                                </>
                              ) : (
                                <>
                                  <Mail className="w-3.5 h-3.5 text-red-400" />
                                  <span className="text-[11px]">Send via Gmail</span>
                                </>
                              )}
                            </button>

                            {/* Direct Webmail Quick Send Option / Mail Client */}
                            <button
                              onClick={() => handleOpenDirectMailto(student)}
                              className="p-1.5 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-800 hover:border-slate-700 rounded-lg text-xs transition-all cursor-pointer"
                              title="Open in default mail client (Outlook / Apple Mail / Thunderbird)"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>

                            {/* Copy Email icon button */}
                            <button
                              onClick={() => handleCopyEmail(student.email)}
                              className="p-1.5 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-800 rounded-lg text-xs transition-all cursor-pointer"
                              title={copiedEmail === student.email ? "Copied!" : "Copy student email address"}
                            >
                              {copiedEmail === student.email ? (
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>

                            {/* Preview Template icon button */}
                            <button
                              onClick={() => setPreviewEmailStudent(student)}
                              className="p-1.5 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-800 rounded-lg text-xs transition-all cursor-pointer"
                              title="Preview customized Welcome Email template"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Modal Footer */}
                <div className="p-4 border-t border-slate-800 bg-slate-950/60 flex items-center justify-between text-xs text-slate-500 font-mono">
                  <span>Section ID: {selectedSectionForStudents.id}</span>
                  <button
                    onClick={() => setSelectedSectionForStudents(null)}
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold transition-all cursor-pointer"
                  >
                    Close Roster
                  </button>
                </div>
              </motion.div>
            </div>
          );
        })()}
      </AnimatePresence>

      {/* --- Official Welcome Email Template Preview Modal --- */}
      <AnimatePresence>
        {previewEmailStudent && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden"
            >
              {/* Header */}
              <div className="p-4 sm:p-5 border-b border-slate-800 bg-slate-950/70 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-400">
                    <Mail className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
                      Welcome Email Template
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-red-500/15 text-red-300 border border-red-500/30">
                        Direct from your Email
                      </span>
                    </h3>
                    <p className="text-xs text-slate-400">
                      Welcome to UET Quiz Portal &bull; Official Dispatch Preview
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setPreviewEmailStudent(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded-xl transition-all cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Envelope Metadata */}
              <div className="px-5 py-3 bg-slate-950/40 border-b border-slate-800 text-xs font-mono space-y-1 text-slate-400">
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 w-16">From:</span>
                  <span className="text-slate-300">Your Connected Gmail / University Account</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 w-16">To:</span>
                  <span className="text-amber-300">{previewEmailStudent.displayName || "Student Candidate"} &lt;{previewEmailStudent.email}&gt;</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 w-16">Subject:</span>
                  <span className="text-slate-200">Welcome to UET Quiz Portal - [{selectedSectionForStudents?.name || "Assigned Section"}] Academic Assessment Account</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 w-16">Delivery:</span>
                  <span className="text-emerald-400">Direct Gmail Web &bull; Full Delivery Control</span>
                </div>
              </div>

              {/* Email Body Preview (Visual Canvas) */}
              <div className="p-5 overflow-y-auto flex-1 bg-slate-950/60">
                <div className="bg-[#0f172a] border border-slate-800 rounded-xl p-6 text-slate-200 shadow-inner space-y-5">
                  {/* University Badge Header */}
                  <div className="border-b border-slate-800 pb-4 flex items-center justify-between">
                    <div>
                      <h4 className="text-lg font-bold text-amber-400 tracking-wide">
                        UNIVERSITY OF ENGINEERING AND TECHNOLOGY
                      </h4>
                      <p className="text-xs text-slate-400 uppercase tracking-wider font-mono mt-0.5">
                        Central Academic Examination & Assessment Authority
                      </p>
                    </div>
                    <div className="w-10 h-10 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center font-bold text-amber-400">
                      UET
                    </div>
                  </div>

                  {/* Greeting & Headline */}
                  <div className="space-y-2">
                    <p className="text-sm font-semibold text-slate-300">
                      Dear {previewEmailStudent.displayName || "Student Candidate"},
                    </p>
                    <h5 className="text-xl font-bold text-white">
                      Welcome to the UET Quiz Assessment Portal
                    </h5>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Your official student candidate profile has been enrolled into the University Examination & Quiz Assessment Portal for Department of Computer Science & Engineering.
                    </p>
                  </div>

                  {/* Account Summary Card */}
                  <div className="bg-slate-900/90 border border-slate-700/80 rounded-xl p-4 space-y-2">
                    <p className="text-xs font-bold text-amber-400 uppercase font-mono tracking-wider">
                      Student Enrollment Details
                    </p>
                    <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                      <div>
                        <span className="text-slate-500">Candidate:</span>{" "}
                        <span className="text-slate-200">{previewEmailStudent.displayName || "Candidate"}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">Section:</span>{" "}
                        <span className="text-emerald-400 font-bold">{selectedSectionForStudents?.name || "General Section"}</span>
                      </div>
                      <div className="col-span-2">
                        <span className="text-slate-500">Registered Email:</span>{" "}
                        <span className="text-indigo-300">{previewEmailStudent.email}</span>
                      </div>
                      <div className="col-span-2">
                        <span className="text-slate-500">Portal Mode:</span>{" "}
                        <span className="text-slate-300">AI-Monitored Academic Assessments</span>
                      </div>
                    </div>
                  </div>

                  {/* Assessment Instructions */}
                  <div className="space-y-2 text-xs text-slate-400 leading-relaxed">
                    <p className="font-bold text-slate-300">Assessment Guidelines & Code of Conduct:</p>
                    <ul className="list-disc pl-5 space-y-1 text-slate-400">
                      <li>Each examination requires a real-time synchronized dynamic access code provided during active invigilation.</li>
                      <li>Automated AI Proctoring monitors tab switches, audio disturbance, and face visibility throughout tests.</li>
                      <li>Ensure your internet connection is reliable before clicking &quot;Start Assessment&quot;.</li>
                    </ul>
                  </div>

                  {/* Call to action button preview */}
                  <div className="text-center pt-2">
                    <div className="inline-block px-6 py-2.5 bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold text-xs rounded-xl shadow-lg">
                      Log In to UET Quiz Portal &rarr;
                    </div>
                  </div>

                  {/* Footer */}
                  <div className="border-t border-slate-800/80 pt-4 text-[11px] text-slate-500 text-center font-mono">
                    Official Academic Communication &bull; University of Engineering and Technology, Lahore
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="p-4 border-t border-slate-800 bg-slate-950/70 flex items-center justify-between">
                <button
                  onClick={() => setPreviewEmailStudent(null)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded-xl transition-all cursor-pointer"
                >
                  Close Preview
                </button>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      handleOpenDirectMailto(previewEmailStudent);
                      setPreviewEmailStudent(null);
                    }}
                    className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open in Mail App</span>
                  </button>

                  <button
                    onClick={() => {
                      handleOpenDirectGmail(previewEmailStudent);
                      setPreviewEmailStudent(null);
                    }}
                    className="px-4 py-2 bg-gradient-to-r from-red-500 via-rose-500 to-red-600 hover:from-red-400 hover:to-rose-400 text-white text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shadow-md shadow-red-950/40 active:scale-[0.98]"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Open &amp; Send in Gmail Web &rarr;</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
