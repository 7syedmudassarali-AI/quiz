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
  BookOpen
} from "lucide-react";

interface AccountsViewProps {
  currentUser: UserProfile;
}

export default function AccountsView({ currentUser }: AccountsViewProps) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [loading, setLoading] = useState(true);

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

  const totalAccounts = users.length;
  const totalStudents = users.filter(u => u.role === "student").length;
  const totalProfessors = users.filter(u => u.role === "professor").length;
  const totalAdmins = users.filter(u => u.role === "admin").length;

  const studentPct = totalAccounts > 0 ? Math.round((totalStudents / totalAccounts) * 100) : 0;
  const profPct = totalAccounts > 0 ? Math.round((totalProfessors / totalAccounts) * 100) : 0;
  const adminPct = totalAccounts > 0 ? Math.round((totalAdmins / totalAccounts) * 100) : 0;

  // Compute section-wise student and professor headcounts
  const sectionHeadcounts = sections.map(section => {
    const studentCount = users.filter(u => 
      u.role === "student" && (u.sections || []).includes(section.id)
    ).length;

    const professorCount = users.filter(u => 
      u.role === "professor" && (u.assignedSections || []).includes(section.id)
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
              Aggregate headcount statistics across students, faculty professors, and administrators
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Total Accounts */}
            <div className="bg-slate-900/70 border border-slate-800 rounded-3xl p-6 shadow-xl backdrop-blur-md space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Accounts</span>
                <div className="p-2 rounded-xl bg-slate-800 text-slate-300 border border-slate-700">
                  <Users className="w-4 h-4" />
                </div>
              </div>
              <div>
                <p className="text-4xl font-black text-slate-100 tracking-tight">{totalAccounts}</p>
                <div className="flex items-center gap-2 mt-2">
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-400 bg-slate-800/80 px-2 py-0.5 rounded-full border border-slate-700">
                    <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                    All Active Records
                  </span>
                </div>
              </div>
            </div>

            {/* Students */}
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
                  <span className="text-[11px] font-bold text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20 font-mono">
                    {studentPct}% of total
                  </span>
                  <span className="text-[10px] text-emerald-500/70 truncate">Enrolled Candidates</span>
                </div>
              </div>
            </div>

            {/* Professors */}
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
                  <span className="text-[11px] font-bold text-amber-400 bg-amber-500/10 px-2.5 py-0.5 rounded-full border border-amber-500/20 font-mono">
                    {profPct}% of total
                  </span>
                  <span className="text-[10px] text-amber-500/70 truncate">Faculty Leads</span>
                </div>
              </div>
            </div>

            {/* Admins */}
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
                  <span className="text-[11px] font-bold text-indigo-400 bg-indigo-500/10 px-2.5 py-0.5 rounded-full border border-indigo-500/20 font-mono">
                    {adminPct}% of total
                  </span>
                  <span className="text-[10px] text-indigo-500/70 truncate">System Admins</span>
                </div>
              </div>
            </div>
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
                {totalAccounts} Total Registered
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
                {adminPct > 0 && (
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

                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-indigo-500" />
                  <span className="text-slate-300 font-bold">Admins:</span>
                  <span className="text-indigo-400 font-mono font-black">{totalAdmins}</span>
                  <span className="text-slate-500">({adminPct}%)</span>
                </div>
              </div>
            </div>
          </div>

          {/* Section-Wise Student & Faculty Totals */}
          {sections.length > 0 && (
            <div className="bg-slate-900/60 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Layers className="w-5 h-5 text-indigo-400" />
                  <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wider">
                    Section Enrollment Totals
                  </h3>
                </div>
                <span className="text-xs text-slate-500 font-mono">
                  {sections.length} Registered Sections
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
                        {total} Total
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800/80">
                      <div className="bg-emerald-950/20 border border-emerald-500/10 rounded-xl p-2.5 text-center">
                        <p className="text-[10px] font-bold text-emerald-400 uppercase">Students</p>
                        <p className="text-lg font-black text-emerald-300 font-mono mt-0.5">{studentCount}</p>
                      </div>

                      <div className="bg-amber-950/20 border border-amber-500/10 rounded-xl p-2.5 text-center">
                        <p className="text-[10px] font-bold text-amber-400 uppercase">Faculty</p>
                        <p className="text-lg font-black text-amber-300 font-mono mt-0.5">{professorCount}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
