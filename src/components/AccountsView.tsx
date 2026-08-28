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
  Hash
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

                  <div className="flex items-center justify-between text-xs text-slate-400 font-mono">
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
                            <button
                              onClick={() => handleCopyEmail(student.email)}
                              className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 rounded-lg text-xs font-mono transition-all flex items-center gap-1.5 cursor-pointer"
                              title="Copy student email"
                            >
                              {copiedEmail === student.email ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-400" />
                                  <span className="text-emerald-400 text-[11px]">Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3 text-slate-400" />
                                  <span className="text-[11px]">Copy Email</span>
                                </>
                              )}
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
    </div>
  );
}
