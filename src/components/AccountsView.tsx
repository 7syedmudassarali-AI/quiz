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
- Password: Reset your password against your registered student email address
- Department: Department of Electrical Engineering

IMPORTANT GUIDELINES:
1. Log into the portal before your scheduled assessment to confirm your credentials.
2. Quizzes are secured with real-time dynamic access codes and proctoring integrity.
3. For support or queries, contact your course instructor or department coordinator.

Best regards,
Department of Electrical Engineering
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
- Password: Reset your password against your registered student email address
- Department: Department of Electrical Engineering

IMPORTANT GUIDELINES:
1. Log into the portal before your scheduled assessment to confirm your credentials.
2. Quizzes are secured with real-time synchronized dynamic access codes and proctoring integrity.
3. For support or queries, contact your course instructor or department coordinator.

Best regards,
Department of Electrical Engineering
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

  const loadData = async (forceRefresh: boolean = false) => {
    try {
      if (users.length === 0) setLoading(true);
      const [uList, sList] = await Promise.all([
        api.getUsers(forceRefresh),
        api.getSections(forceRefresh)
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
        // Standard admin sees students and professors they created, manage in their sections, or unassigned students needing allocation
        if (u.role !== "student" && u.role !== "professor") return false;
        
        const isDirectlyCreated = (u.allowedAdminUids || []).includes(currentUser.uid);
        const isUnassignedStudent = u.role === "student" && (!u.sections || u.sections.length === 0);
        const isInMySection = u.role === "student"
          ? (u.sections || []).some(sec => visibleSectionIds.has(sec) || visibleSectionNames.has(sec.trim().toLowerCase()))
          : (u.assignedSections || []).some(sec => visibleSectionIds.has(sec) || visibleSectionNames.has(sec.trim().toLowerCase()));

        return isDirectlyCreated || isInMySection || isUnassignedStudent;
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-800 pb-6">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-white/10 text-white rounded-2xl border border-white/20 shadow-lg shadow-white/5">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-2xl font-black tracking-tight text-white uppercase">
              Account <span className="text-neutral-400">Totals</span>
            </h2>
            <p className="text-xs text-neutral-400 mt-0.5">
              {isSuperAdmin
                ? "Institutional headcount statistics across students, faculty professors, and administrators"
                : isProfessor
                ? "Headcount statistics for students enrolled in your assigned sections"
                : "Headcount statistics for students and faculty professors created by you"}
            </p>
          </div>
        </div>

        <button
          onClick={() => loadData(true)}
          disabled={loading}
          className="px-4 py-2.5 bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white rounded-xl border border-neutral-800 transition-all text-xs font-bold flex items-center gap-2 self-start sm:self-auto cursor-pointer shadow-sm disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 text-white ${loading ? "animate-spin" : ""}`} />
          <span>{loading ? "Updating..." : "Refresh Numbers"}</span>
        </button>
      </div>

      {loading ? (
        <div className="py-20 text-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-white" />
          <p className="text-xs text-neutral-400 font-mono">Loading real-time account metrics...</p>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Main Headcount KPI Cards */}
          <div className={`grid grid-cols-1 sm:grid-cols-2 ${isSuperAdmin ? "lg:grid-cols-4" : isProfessor ? "lg:grid-cols-2" : "lg:grid-cols-3"} gap-4`}>
            {/* Total Accounts */}
            <div className="bg-neutral-900/60 border border-neutral-800 rounded-3xl p-6 shadow-xl backdrop-blur-md space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-neutral-400 uppercase tracking-wider">
                  {isSuperAdmin ? "Total Institutional Accounts" : isProfessor ? "Students in Your Sections" : "Your Created Accounts"}
                </span>
                <div className="p-2 rounded-xl bg-neutral-800 text-white border border-neutral-700">
                  <Users className="w-4 h-4" />
                </div>
              </div>
              <div>
                <p className="text-4xl font-black text-white tracking-tight">{isProfessor ? totalStudents : totalAccounts}</p>
                <div className="flex items-center gap-2 mt-2">
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-white bg-white/10 px-2 py-0.5 rounded-full border border-white/20">
                    <CheckCircle2 className="w-3 h-3 text-white" />
                    {isSuperAdmin ? "All Active Records" : isProfessor ? `${visibleSections.length} Assigned Sections` : "Created / Managed by You"}
                  </span>
                </div>
              </div>
            </div>

            {/* Students / Assigned Sections */}
            {isProfessor ? (
              <div className="bg-neutral-900/60 border border-neutral-800 rounded-3xl p-6 shadow-xl backdrop-blur-md space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white uppercase tracking-wider">Your Assigned Sections</span>
                  <div className="p-2 rounded-xl bg-white/10 text-white border border-white/20">
                    <Layers className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <p className="text-4xl font-black text-white tracking-tight">{visibleSections.length}</p>
                  <div className="flex items-center gap-2 mt-2">
                    <span className="text-[11px] text-neutral-400 font-medium">
                      Managed Sections Assigned by Admin
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-neutral-900/60 border border-neutral-800 rounded-3xl p-6 shadow-xl backdrop-blur-md space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white uppercase tracking-wider">Students</span>
                  <div className="p-2 rounded-xl bg-white/10 text-white border border-white/20">
                    <GraduationCap className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <p className="text-4xl font-black text-white tracking-tight">{totalStudents}</p>
                  <div className="flex items-center gap-2 mt-2">
                    <span className="text-[11px] text-neutral-400 font-medium">
                      {isSuperAdmin ? "Enrolled Candidates" : "Your Enrolled Candidates"}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Professors (Admin view only) */}
            {!isProfessor && (
              <div className="bg-neutral-900/60 border border-neutral-800 rounded-3xl p-6 shadow-xl backdrop-blur-md space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white uppercase tracking-wider">Professors</span>
                  <div className="p-2 rounded-xl bg-white/10 text-white border border-white/20">
                    <Briefcase className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <p className="text-4xl font-black text-white tracking-tight">{totalProfessors}</p>
                  <div className="flex items-center gap-2 mt-2">
                    <span className="text-[11px] text-neutral-400 font-medium">
                      {isSuperAdmin ? "Faculty Leads" : "Your Appointed Faculty"}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Admins (Visible ONLY for Super Admin) */}
            {isSuperAdmin && (
              <div className="bg-neutral-900/60 border border-neutral-800 rounded-3xl p-6 shadow-xl backdrop-blur-md space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white uppercase tracking-wider">Admins</span>
                  <div className="p-2 rounded-xl bg-white/10 text-white border border-white/20">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                </div>
                <div>
                  <p className="text-4xl font-black text-white tracking-tight">{totalAdmins}</p>
                  <div className="flex items-center gap-2 mt-2">
                    <span className="text-[11px] text-neutral-400 font-medium">System Admins</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Composition & Role Ratio Visualizer */}
          <div className="bg-neutral-900/60 border border-neutral-800 rounded-3xl p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <PieChart className="w-5 h-5 text-white" />
                <h3 className="text-sm font-bold text-neutral-200 uppercase tracking-wider">
                  Role Distribution Breakdown
                </h3>
              </div>
              <span className="text-xs text-neutral-400 font-mono">
                {totalAccounts} {isSuperAdmin ? "Total Registered" : "Total Created Accounts"}
              </span>
            </div>

            {/* Proportional Segment Bar */}
            <div className="space-y-2">
              <div className="h-4 w-full bg-neutral-950 rounded-full overflow-hidden flex border border-neutral-800 p-0.5">
                {studentPct > 0 && (
                  <div 
                    style={{ width: `${studentPct}%` }}
                    className="bg-white h-full rounded-full transition-all duration-500"
                    title={`Students: ${totalStudents} (${studentPct}%)`}
                  />
                )}
                {profPct > 0 && (
                  <div 
                    style={{ width: `${profPct}%` }}
                    className="bg-neutral-500 h-full rounded-full transition-all duration-500 ml-0.5"
                    title={`Professors: ${totalProfessors} (${profPct}%)`}
                  />
                )}
                {isSuperAdmin && adminPct > 0 && (
                  <div 
                    style={{ width: `${adminPct}%` }}
                    className="bg-neutral-700 h-full rounded-full transition-all duration-500 ml-0.5"
                    title={`Admins: ${totalAdmins} (${adminPct}%)`}
                  />
                )}
              </div>

              {/* Legend with Counts */}
              <div className="flex flex-wrap items-center justify-between gap-4 pt-3 text-xs">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-white" />
                  <span className="text-neutral-300 font-bold">Students:</span>
                  <span className="text-white font-mono font-black">{totalStudents}</span>
                  <span className="text-neutral-500">({studentPct}%)</span>
                </div>

                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-neutral-500" />
                  <span className="text-neutral-300 font-bold">Professors:</span>
                  <span className="text-neutral-300 font-mono font-black">{totalProfessors}</span>
                  <span className="text-neutral-500">({profPct}%)</span>
                </div>

                {isSuperAdmin && (
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full bg-neutral-700" />
                    <span className="text-neutral-300 font-bold">Admins:</span>
                    <span className="text-neutral-400 font-mono font-black">{totalAdmins}</span>
                    <span className="text-neutral-500">({adminPct}%)</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Section-Wise Student & Faculty Totals */}
          {visibleSections.length > 0 ? (
            <div className="bg-neutral-900/60 border border-neutral-800 rounded-3xl p-6 sm:p-8 space-y-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Layers className="w-5 h-5 text-white" />
                  <h3 className="text-sm font-bold text-neutral-200 uppercase tracking-wider">
                    {isSuperAdmin ? "Section Enrollment Totals" : isProfessor ? "Your Assigned Sections Enrollment" : "Your Sections Enrollment"}
                  </h3>
                </div>
                <span className="text-xs text-neutral-400 font-mono">
                  {visibleSections.length} {isSuperAdmin ? "Registered Sections" : isProfessor ? "Assigned Sections" : "Created Sections"}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {sectionHeadcounts.map(({ section, studentCount, professorCount, total }) => (
                  <div 
                    key={section.id} 
                    className="bg-neutral-950/60 border border-neutral-800 rounded-2xl p-5 space-y-3 hover:border-neutral-700 transition-all shadow-sm"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <BookOpen className="w-4 h-4 text-white" />
                        <h4 className="text-sm font-bold text-neutral-100">{section.name}</h4>
                      </div>
                      <span className="text-[10px] font-mono font-bold bg-neutral-800 text-neutral-300 px-2 py-0.5 rounded-md border border-neutral-700">
                        {isProfessor ? `${studentCount} Students` : `${total} Total`}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-neutral-800">
                      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-2.5 text-center">
                        <p className="text-[10px] font-bold text-white uppercase">Students</p>
                        <p className="text-lg font-black text-white font-mono mt-0.5">{studentCount}</p>
                      </div>

                      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-2.5 text-center">
                        <p className="text-[10px] font-bold text-neutral-400 uppercase">{isProfessor ? "Instructor" : "Faculty"}</p>
                        <p className="text-lg font-black text-neutral-300 font-mono mt-0.5">{isProfessor ? 1 : professorCount}</p>
                      </div>
                    </div>

                    <button
                      onClick={() => {
                        setSelectedSectionForStudents(section);
                        setSearchStudentQuery("");
                      }}
                      className="w-full mt-1 py-2.5 px-3 bg-neutral-900 hover:bg-white text-neutral-300 hover:text-black border border-neutral-700 hover:border-white rounded-xl text-xs font-bold transition-all flex items-center justify-between cursor-pointer group shadow-sm"
                      title={`View all enrolled students in ${section.name}`}
                    >
                      <span className="flex items-center gap-2">
                        <Users className="w-3.5 h-3.5" />
                        <span>View Enrolled Students</span>
                      </span>
                      <span className="text-[11px] font-mono bg-neutral-800 group-hover:bg-neutral-200 text-neutral-200 group-hover:text-black px-2 py-0.5 rounded-md border border-neutral-700 font-bold">
                        {studentCount}
                      </span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : !isSuperAdmin && (
            <div className="bg-neutral-900/40 border border-neutral-800 p-8 rounded-3xl text-center space-y-2">
              <p className="text-sm font-bold text-neutral-300">
                {isProfessor ? "No Academic Sections Assigned Yet" : "No Academic Sections Created Yet"}
              </p>
              <p className="text-xs text-neutral-400 max-w-sm mx-auto">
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
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                className="bg-neutral-950 border border-neutral-800 rounded-3xl w-full max-w-3xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden"
              >
                {/* Modal Header */}
                <div className="p-6 border-b border-neutral-800 flex items-center justify-between bg-black/50">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-2xl bg-white/10 text-white border border-white/20">
                      <BookOpen className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-lg font-bold text-white">{selectedSectionForStudents.name}</h3>
                        <span className="text-[10px] font-mono font-bold bg-white/10 text-white px-2 py-0.5 rounded-full border border-white/20">
                          {enrolledStudents.length} Enrolled
                        </span>
                      </div>
                      <p className="text-xs text-neutral-400 mt-0.5">
                        Enrolled student candidate directory and profile roster
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => setSelectedSectionForStudents(null)}
                    className="p-2 text-neutral-400 hover:text-white hover:bg-neutral-900 rounded-xl transition-all cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Search & Filter Bar */}
                <div className="p-4 sm:p-6 border-b border-neutral-800 bg-neutral-900/40 space-y-3">
                  <div className="relative">
                    <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500" />
                    <input
                      type="text"
                      value={searchStudentQuery}
                      onChange={(e) => setSearchStudentQuery(e.target.value)}
                      placeholder="Search student by name, email, or registration ID..."
                      className="w-full bg-black border border-neutral-800 rounded-xl pl-10 pr-10 py-2.5 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-white transition-all font-mono"
                    />
                    {searchStudentQuery && (
                      <button
                        onClick={() => setSearchStudentQuery("")}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-neutral-500 hover:text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-neutral-400 font-mono">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-white" />
                        Showing <strong className="text-white">{filteredStudents.length}</strong> of <strong className="text-neutral-400">{enrolledStudents.length}</strong> students
                      </span>
                      {searchStudentQuery && (
                        <span className="text-[11px] text-neutral-300 font-sans">
                          Filtered by &quot;{searchStudentQuery}&quot;
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                      <button
                        onClick={() => handleOpenGmailForAll(filteredStudents)}
                        disabled={filteredStudents.length === 0}
                        className="px-3 py-1.5 bg-white text-black hover:bg-neutral-200 border border-white rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-sm active:scale-[0.98]"
                        title="Open a pre-filled Gmail compose tab with all students in BCC so you can email the whole section at once using your own email"
                      >
                        <Mail className="w-3.5 h-3.5 text-black" />
                        <span>Email Section via Gmail ({filteredStudents.length})</span>
                      </button>
                    </div>
                  </div>

                  {/* Integration Status & Feedback Banner */}
                  {globalBanner && (
                    <motion.div
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="p-3 rounded-xl text-xs flex items-start justify-between gap-2 border bg-neutral-900 border-neutral-700 text-white"
                    >
                      <div className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-white shrink-0 mt-0.5" />
                        <div>
                          <p className="font-medium leading-relaxed">{globalBanner.text}</p>
                          <p className="text-[10px] text-neutral-400 mt-1 font-mono">
                            Dispatch Mode: Gmail Web &bull; Direct from your own email
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={() => setGlobalBanner(null)}
                        className="p-1 text-neutral-400 hover:text-white rounded"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </motion.div>
                  )}
                </div>

                {/* Student List Body */}
                <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-2.5">
                  {filteredStudents.length === 0 ? (
                    <div className="py-12 text-center bg-neutral-950/40 border border-dashed border-neutral-800 rounded-2xl space-y-3">
                      <GraduationCap className="w-10 h-10 text-neutral-700 mx-auto" />
                      <div className="space-y-1">
                        <p className="text-sm font-bold text-neutral-300">
                          {searchStudentQuery ? "No matching students found" : "No students currently enrolled in this section"}
                        </p>
                        <p className="text-xs text-neutral-500 max-w-sm mx-auto">
                          {searchStudentQuery 
                            ? "Try checking your search spelling or search with a different keyword." 
                            : "Students assigned to this section will appear here automatically."}
                        </p>
                      </div>
                      {searchStudentQuery && (
                        <button
                          onClick={() => setSearchStudentQuery("")}
                          className="px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-xs text-neutral-300 rounded-lg transition-all"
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
                          className="bg-neutral-950/70 border border-neutral-800 hover:border-neutral-700 p-3.5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center font-bold text-white shrink-0 text-sm">
                              {initial}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="text-sm font-bold text-white truncate">
                                  {student.displayName || "Student Candidate"}
                                </p>
                              </div>
                              <div className="flex items-center gap-2 mt-0.5">
                                <span className="text-xs text-neutral-400 font-mono truncate">{student.email}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                            {/* Primary Button: Open in Gmail Web (Send via your own email) */}
                            <button
                              id={`send-gmail-btn-${student.id || student.uid || idx}`}
                              onClick={() => handleOpenDirectGmail(student)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm tracking-wide select-none ${
                                isOpened
                                  ? "bg-white text-black border border-white shadow-sm"
                                  : "bg-neutral-900 hover:bg-white text-neutral-200 hover:text-black border border-neutral-700 hover:border-white active:scale-[0.98]"
                              }`}
                              title="Open pre-filled welcome email directly in Gmail Web so you can send from your own email account"
                            >
                              {isOpened ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-black" />
                                  <span className="text-[11px] font-medium">Opened in Gmail</span>
                                </>
                              ) : (
                                <>
                                  <Mail className="w-3.5 h-3.5 text-white" />
                                  <span className="text-[11px] font-medium">Send via Gmail</span>
                                </>
                              )}
                            </button>

                            {/* Direct Webmail Quick Send Option / Mail Client */}
                            <button
                              onClick={() => handleOpenDirectMailto(student)}
                              className="p-1.5 bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-white border border-neutral-800 hover:border-neutral-700 rounded-lg text-xs transition-all cursor-pointer"
                              title="Open in default mail client (Outlook / Apple Mail / Thunderbird)"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>

                            {/* Copy Email icon button */}
                            <button
                              onClick={() => handleCopyEmail(student.email)}
                              className="p-1.5 bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-white border border-neutral-800 rounded-lg text-xs transition-all cursor-pointer"
                              title={copiedEmail === student.email ? "Copied!" : "Copy student email address"}
                            >
                              {copiedEmail === student.email ? (
                                <Check className="w-3.5 h-3.5 text-white" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Modal Footer */}
                <div className="p-4 border-t border-neutral-800 bg-neutral-950 flex items-center justify-between text-xs text-neutral-500 font-mono">
                  <span>Section ID: {selectedSectionForStudents.id}</span>
                  <button
                    onClick={() => setSelectedSectionForStudents(null)}
                    className="px-4 py-2 bg-neutral-900 hover:bg-neutral-800 text-neutral-200 hover:text-white border border-neutral-800 rounded-xl text-xs font-bold transition-all cursor-pointer"
                  >
                    Close Roster
                  </button>
                </div>
              </motion.div>
            </div>
          );
        })()}
      </AnimatePresence>
    </div>
  );
}
