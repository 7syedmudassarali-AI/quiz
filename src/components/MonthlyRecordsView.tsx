import { useState, useEffect } from "react";
import * as XLSX from "xlsx";
import { api } from "../lib/api";
import { Quiz, Submission, UserProfile, Section } from "../types";
import { 
  CalendarCheck, 
  Search, 
  Download, 
  RefreshCw, 
  ShieldAlert, 
  CheckCircle2, 
  TrendingUp, 
  Users, 
  Loader2, 
  X,
  ChevronDown,
  ChevronUp,
  Layers,
  GraduationCap
} from "lucide-react";

interface MonthlyRecordsViewProps {
  currentUser: UserProfile;
}

export default function MonthlyRecordsView({ currentUser }: MonthlyRecordsViewProps) {
  const currentDate = new Date();
  const [selectedYear, setSelectedYear] = useState<number>(currentDate.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(currentDate.getMonth()); // 0 = Jan, 11 = Dec

  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [loading, setLoading] = useState(true);

  // View Mode: 'sections' | 'students'
  const [activeTab, setActiveTab] = useState<"sections" | "students">("sections");

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSectionFilter, setSelectedSectionFilter] = useState<string>("all");
  const [expandedSectionId, setExpandedSectionId] = useState<string | null>(null);

  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  const years = [2024, 2025, 2026, 2027];

  const loadData = async () => {
    try {
      setLoading(true);
      const [qList, sList, uList, secList] = await Promise.all([
        api.getQuizzes(),
        api.getSubmissions(),
        api.getUsers(),
        api.getSections()
      ]);
      setQuizzes(qList);
      setSubmissions(sList);
      setUsers(uList);
      setSections(secList);
    } catch (err) {
      console.error("MonthlyRecordsView: Failed to load data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser.role === "student") {
      setLoading(false);
      return;
    }
    loadData();
  }, [currentUser.role]);

  if (currentUser.role === "student") {
    return (
      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-10 text-center max-w-lg mx-auto my-12">
        <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto mb-4">
          <ShieldAlert className="w-6 h-6 text-amber-400" />
        </div>
        <h2 className="text-lg font-bold text-slate-100 uppercase">Restricted Access</h2>
        <p className="text-xs text-slate-400 mt-2">
          Monthly Quizzes Record is restricted to faculty professors and administrative personnel only.
        </p>
      </div>
    );
  }

  // Filter submissions by selected Month and Year
  const monthlySubmissions = submissions.filter((sub) => {
    const subDate = new Date(sub.submittedAt);
    const inMonth = subDate.getFullYear() === selectedYear && subDate.getMonth() === selectedMonth;
    if (!inMonth) return false;

    if (currentUser.role === "student" && sub.studentEmail.toLowerCase() !== currentUser.email.toLowerCase()) {
      return false;
    }

    return true;
  });

  // Calculate Monthly KPIs
  const totalSubmissionsCount = monthlySubmissions.length;
  const uniqueStudents = new Set(monthlySubmissions.map(s => s.studentEmail.toLowerCase())).size;
  const flaggedCount = monthlySubmissions.filter(s => s.violations && s.violations.length > 0).length;
  const totalBreachesCount = monthlySubmissions.reduce((acc, s) => acc + (s.violations ? s.violations.length : 0), 0);

  let totalScoreSum = 0;
  let totalMaxSum = 0;
  monthlySubmissions.forEach(s => {
    const sScore = s.gradedScore ?? s.score ?? 0;
    const sMax = s.total ?? s.totalMCQs ?? 100;
    totalScoreSum += sScore;
    totalMaxSum += sMax;
  });
  const monthlyAvgPct = totalMaxSum > 0 ? Math.round((totalScoreSum / totalMaxSum) * 100) : 0;

  // Filter all student users
  const studentUsers = users.filter(u => u.role === "student" || !u.role);

  // 1. Calculate Section Performance Matrix
  const sectionMetrics = sections.map((sec) => {
    // Enrolled students in this section
    const enrolledStudents = studentUsers.filter(u => 
      u.sections?.includes(sec.id) || u.sections?.includes(sec.name)
    );
    const enrolledUids = new Set(enrolledStudents.map(u => u.uid));
    const enrolledEmails = new Set(enrolledStudents.map(u => u.email.trim().toLowerCase()));

    // Submissions for this section in the selected month
    const secSubs = monthlySubmissions.filter(sub => {
      const targetUser = users.find(u => u.email.trim().toLowerCase() === sub.studentEmail.trim().toLowerCase() || u.uid === sub.studentId);
      const isUserEnrolled = enrolledUids.has(sub.studentId) || enrolledEmails.has(sub.studentEmail.trim().toLowerCase()) ||
        targetUser?.sections?.includes(sec.id) || targetUser?.sections?.includes(sec.name);
      
      const targetQuiz = quizzes.find(q => q.id === sub.quizId);
      const isQuizTargeted = targetQuiz?.targetSections?.includes(sec.id) || targetQuiz?.targetSections?.includes(sec.name) ||
        targetQuiz?.targetSection === sec.name || targetQuiz?.targetSection === sec.id;

      return isUserEnrolled || isQuizTargeted;
    });

    let secScoreSum = 0;
    let secMaxSum = 0;
    let secBreachesCount = 0;
    let secFlaggedSubs = 0;

    secSubs.forEach(sub => {
      const sScore = sub.gradedScore ?? sub.score ?? 0;
      const sMax = sub.total ?? sub.totalMCQs ?? 100;
      secScoreSum += sScore;
      secMaxSum += sMax;
      const vCount = sub.violations ? sub.violations.length : 0;
      secBreachesCount += vCount;
      if (vCount > 0) secFlaggedSubs += 1;
    });

    const avgScorePct = secMaxSum > 0 ? Math.round((secScoreSum / secMaxSum) * 100) : 0;

    // Student breakdown for this section
    const studentsWithStats = enrolledStudents.map(stu => {
      const stuSubs = secSubs.filter(s => 
        s.studentId === stu.uid || s.studentEmail.trim().toLowerCase() === stu.email.trim().toLowerCase()
      );
      let stuScoreSum = 0;
      let stuMaxSum = 0;
      let stuBreaches = 0;
      stuSubs.forEach(s => {
        stuScoreSum += s.gradedScore ?? s.score ?? 0;
        stuMaxSum += s.total ?? s.totalMCQs ?? 100;
        stuBreaches += s.violations ? s.violations.length : 0;
      });
      const stuAvgPct = stuMaxSum > 0 ? Math.round((stuScoreSum / stuMaxSum) * 100) : (stuSubs.length > 0 ? 0 : null);

      return {
        ...stu,
        submissionsCount: stuSubs.length,
        avgScorePct: stuAvgPct,
        breachesCount: stuBreaches
      };
    });

    return {
      sectionId: sec.id,
      sectionName: sec.name,
      enrolledCount: enrolledStudents.length,
      totalSubmissions: secSubs.length,
      averageScorePct: avgScorePct,
      securityBreaches: secBreachesCount,
      flaggedSubmissions: secFlaggedSubs,
      students: studentsWithStats
    };
  });

  // Filter section metrics by search / section filter
  const filteredSectionMetrics = sectionMetrics.filter(sec => {
    const matchesSearch = sec.sectionName.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesFilter = selectedSectionFilter === "all" || sec.sectionName === selectedSectionFilter || sec.sectionId === selectedSectionFilter;
    return matchesSearch && matchesFilter;
  });

  // 2. Calculate Enrolled Students Aggregated Summary
  const enrolledStudentSummaries = studentUsers.map(stu => {
    const stuSubs = monthlySubmissions.filter(s => 
      s.studentId === stu.uid || s.studentEmail.trim().toLowerCase() === stu.email.trim().toLowerCase()
    );
    let scoreSum = 0;
    let maxSum = 0;
    let breaches = 0;

    stuSubs.forEach(s => {
      scoreSum += s.gradedScore ?? s.score ?? 0;
      maxSum += s.total ?? s.totalMCQs ?? 100;
      breaches += s.violations ? s.violations.length : 0;
    });

    const avgScorePct = maxSum > 0 ? Math.round((scoreSum / maxSum) * 100) : (stuSubs.length > 0 ? 0 : null);

    return {
      uid: stu.uid,
      displayName: stu.displayName || "Student",
      email: stu.email,
      sections: stu.sections || [],
      totalSubmissions: stuSubs.length,
      averageScorePct: avgScorePct,
      securityBreaches: breaches,
      recentSubmissionDate: stuSubs.length > 0 ? Math.max(...stuSubs.map(s => s.submittedAt)) : null
    };
  });

  const filteredStudentSummaries = enrolledStudentSummaries.filter(stu => {
    const matchesSearch = 
      stu.displayName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      stu.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      stu.sections.some(s => s.toLowerCase().includes(searchQuery.toLowerCase()));
    
    const matchesFilter = selectedSectionFilter === "all" || stu.sections.includes(selectedSectionFilter);

    return matchesSearch && matchesFilter;
  });

  // Export to Excel for the selected month (Section breakdown + Enrolled students summary)
  const exportMonthlyReportExcel = () => {
    const wb = XLSX.utils.book_new();
    const monthName = months[selectedMonth];

    // Sheet 1: Section Performance
    const sectionRows = sectionMetrics.map(s => ({
      "Section Name": s.sectionName,
      "Enrolled Students Count": s.enrolledCount,
      "Total Submissions Taken": s.totalSubmissions,
      "Average Score (%)": `${s.averageScorePct}%`,
      "Total Security Breaches": s.securityBreaches,
      "Flagged Sessions": s.flaggedSubmissions
    }));
    const ws1 = XLSX.utils.json_to_sheet(sectionRows);
    XLSX.utils.book_append_sheet(wb, ws1, "Section_Performance");

    // Sheet 2: Enrolled Students Matrix
    const studentRows = enrolledStudentSummaries.map(stu => ({
      "Student Name": stu.displayName,
      "Student Email": stu.email,
      "Allocated Section(s)": stu.sections.join(", ") || "Unassigned",
      "Total Quizzes Taken": stu.totalSubmissions,
      "Average Score (%)": stu.avgScorePct !== null ? `${stu.avgScorePct}%` : "No submissions",
      "Total Security Breaches Flagged": stu.securityBreaches,
      "Last Exam Date": stu.recentSubmissionDate ? new Date(stu.recentSubmissionDate).toLocaleDateString() : "N/A"
    }));
    const ws2 = XLSX.utils.json_to_sheet(studentRows);
    XLSX.utils.book_append_sheet(wb, ws2, "Enrolled_Students");

    XLSX.writeFile(wb, `UET_Monthly_Section_Records_${monthName}_${selectedYear}.xlsx`);
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-emerald-600/20 text-emerald-400 rounded-2xl border border-emerald-500/30 shadow-lg shadow-emerald-950/50">
            <CalendarCheck className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-2xl font-black tracking-tight text-slate-100 uppercase">
              Monthly Quizzes <span className="text-emerald-400">Record Check</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Section averages, total submissions, security breaches & enrolled student performance
            </p>
          </div>
        </div>

        {/* Date Selector Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center bg-slate-900 border border-slate-800 rounded-xl p-1">
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="bg-transparent text-slate-200 text-xs font-bold px-3 py-1.5 focus:outline-none cursor-pointer"
            >
              {months.map((m, idx) => (
                <option key={m} value={idx} className="bg-slate-900 text-slate-200">
                  {m}
                </option>
              ))}
            </select>

            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="bg-transparent text-slate-200 text-xs font-bold px-3 py-1.5 focus:outline-none border-l border-slate-800 cursor-pointer"
            >
              {years.map((y) => (
                <option key={y} value={y} className="bg-slate-900 text-slate-200">
                  {y}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={() => {
              const now = new Date();
              setSelectedMonth(now.getMonth());
              setSelectedYear(now.getFullYear());
            }}
            className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 text-xs font-bold rounded-xl border border-slate-800 transition-colors"
          >
            Current Month
          </button>

          <button
            onClick={loadData}
            className="p-2 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 rounded-xl border border-slate-800 transition-colors"
            title="Refresh records"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* KPI Cards for the Selected Month */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Submissions</p>
            <CalendarCheck className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl font-black text-slate-100 mt-2">{totalSubmissionsCount}</p>
          <p className="text-[10px] text-slate-500 mt-1">In {months[selectedMonth]} {selectedYear}</p>
        </div>

        <div className="bg-indigo-950/20 border border-indigo-500/20 rounded-2xl p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-indigo-400 uppercase tracking-wider">Enrolled Students</p>
            <Users className="w-4 h-4 text-indigo-400" />
          </div>
          <p className="text-2xl font-black text-indigo-200 mt-2">{studentUsers.length}</p>
          <p className="text-[10px] text-indigo-500/70 mt-1">{uniqueStudents} active this month</p>
        </div>

        <div className="bg-emerald-950/20 border border-emerald-500/20 rounded-2xl p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">Class Avg Score</p>
            <TrendingUp className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-black text-emerald-200 mt-2">{monthlyAvgPct}%</p>
          <p className="text-[10px] text-emerald-500/70 mt-1">Across all sections</p>
        </div>

        <div className="bg-amber-950/20 border border-amber-500/20 rounded-2xl p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-amber-400 uppercase tracking-wider">Security Breaches</p>
            <ShieldAlert className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-black text-amber-200 mt-2">
            {totalBreachesCount}
          </p>
          <p className="text-[10px] text-amber-500/70 mt-1">{flaggedCount} flagged submissions</p>
        </div>
      </div>

      {/* Mode Switcher and Filter Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Tab switcher */}
        <div className="flex items-center bg-slate-900/80 p-1 rounded-xl border border-slate-800/80">
          <button
            onClick={() => setActiveTab("sections")}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
              activeTab === "sections"
                ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/30"
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-800"
            }`}
          >
            <Layers className="w-4 h-4" />
            Section Breakdown ({sections.length})
          </button>

          <button
            onClick={() => setActiveTab("students")}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
              activeTab === "students"
                ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/30"
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-800"
            }`}
          >
            <GraduationCap className="w-4 h-4" />
            Enrolled Students ({studentUsers.length})
          </button>
        </div>

        {/* Search & Section Filter */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px]">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={activeTab === "sections" ? "Search section name..." : "Search student name or email..."}
              className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-10 pr-4 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <select
            value={selectedSectionFilter}
            onChange={(e) => setSelectedSectionFilter(e.target.value)}
            className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 font-medium"
          >
            <option value="all">All Sections</option>
            {sections.map((s) => (
              <option key={s.id} value={s.name}>{s.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Content Area */}
      {loading ? (
        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-16 text-center text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-indigo-500 mb-3" />
          <p className="text-sm font-bold text-slate-200">Querying Monthly Records from Cloudflare D1 SQL...</p>
          <p className="text-xs text-slate-500 mt-1">Aggregating section averages, submissions and security breaches</p>
        </div>
      ) : activeTab === "sections" ? (
        /* 1. Section Breakdown Matrix */
        <div className="space-y-4">
          <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-950/50 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                    <th className="py-3.5 px-4">Section Name</th>
                    <th className="py-3.5 px-4">Enrolled Students</th>
                    <th className="py-3.5 px-4">Total Submissions</th>
                    <th className="py-3.5 px-4">Average Score</th>
                    <th className="py-3.5 px-4">Security Breaches</th>
                    <th className="py-3.5 px-4 text-right">Enrolled Students Roster</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {filteredSectionMetrics.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-500">
                        No sections found matching current filter or search criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredSectionMetrics.map((sec) => {
                      const isExpanded = expandedSectionId === sec.sectionId;
                      return (
                        <tr key={sec.sectionId} className="hover:bg-slate-800/30 transition-colors">
                          <td className="py-4 px-4">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-lg bg-indigo-950/50 border border-indigo-500/30 flex items-center justify-center font-bold text-indigo-400">
                                <Layers className="w-4 h-4" />
                              </div>
                              <div>
                                <p className="font-bold text-slate-100 text-xs">{sec.sectionName}</p>
                                <p className="text-[10px] text-slate-500 font-mono">ID: {sec.sectionId}</p>
                              </div>
                            </div>
                          </td>

                          <td className="py-4 px-4">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-800 rounded-lg text-slate-200 font-bold text-xs border border-slate-700">
                              <Users className="w-3.5 h-3.5 text-indigo-400" />
                              {sec.enrolledCount} Enrolled
                            </span>
                          </td>

                          <td className="py-4 px-4 font-bold text-slate-200">
                            <span className="px-2.5 py-1 bg-slate-800/70 rounded-lg border border-slate-700/60 text-xs">
                              {sec.totalSubmissions} Taken
                            </span>
                          </td>

                          <td className="py-4 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-24 bg-slate-800 rounded-full h-2 overflow-hidden border border-slate-700/50">
                                <div 
                                  className={`h-full rounded-full ${
                                    sec.averageScorePct >= 75 
                                      ? "bg-emerald-500" 
                                      : sec.averageScorePct >= 50 
                                      ? "bg-amber-500" 
                                      : "bg-rose-500"
                                  }`} 
                                  style={{ width: `${Math.min(sec.averageScorePct, 100)}%` }}
                                ></div>
                              </div>
                              <span className={`font-black text-xs ${
                                sec.averageScorePct >= 75 
                                  ? "text-emerald-400" 
                                  : sec.averageScorePct >= 50 
                                  ? "text-amber-400" 
                                  : "text-rose-400"
                              }`}>
                                {sec.totalSubmissions > 0 ? `${sec.averageScorePct}%` : "N/A"}
                              </span>
                            </div>
                          </td>

                          <td className="py-4 px-4">
                            {sec.securityBreaches > 0 ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-red-500/10 text-red-400 border border-red-500/30">
                                <ShieldAlert className="w-3.5 h-3.5" />
                                {sec.securityBreaches} Breach{sec.securityBreaches > 1 ? "es" : ""}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                0 Breaches (Clean)
                              </span>
                            )}
                          </td>

                          <td className="py-4 px-4 text-right">
                            <button
                              onClick={() => setExpandedSectionId(isExpanded ? null : sec.sectionId)}
                              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-lg text-xs transition-colors inline-flex items-center gap-1.5"
                            >
                              <span>{sec.students.length} Students</span>
                              {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* If a section is expanded, display its enrolled students below */}
          {expandedSectionId && (
            <div className="bg-slate-900/90 border border-indigo-500/30 rounded-2xl p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <GraduationCap className="w-5 h-5 text-indigo-400" />
                  <h3 className="font-bold text-slate-100 text-sm uppercase">
                    Enrolled Students in {sectionMetrics.find(s => s.sectionId === expandedSectionId)?.sectionName}
                  </h3>
                </div>
                <button
                  onClick={() => setExpandedSectionId(null)}
                  className="text-slate-400 hover:text-slate-200 text-xs font-bold flex items-center gap-1"
                >
                  <X className="w-4 h-4" /> Close
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {sectionMetrics.find(s => s.sectionId === expandedSectionId)?.students.length === 0 ? (
                  <p className="text-slate-500 text-xs col-span-full py-4 text-center">
                    No enrolled students assigned to this section yet.
                  </p>
                ) : (
                  sectionMetrics.find(s => s.sectionId === expandedSectionId)?.students.map((stu) => (
                    <div key={stu.uid} className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="font-bold text-slate-200 text-xs truncate">{stu.displayName || "Student"}</p>
                        {stu.breachesCount > 0 ? (
                          <span className="text-[10px] font-bold text-red-400 bg-red-500/10 px-2 py-0.5 rounded border border-red-500/20">
                            {stu.breachesCount} Flagged
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                            Clean
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-400 font-mono truncate">{stu.email}</p>
                      <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-[11px]">
                        <span className="text-slate-400">Tests: <strong className="text-slate-200">{stu.submissionsCount}</strong></span>
                        <span className="text-slate-400">
                          Avg: <strong className={stu.avgScorePct !== null ? (stu.avgScorePct >= 50 ? "text-emerald-400" : "text-rose-400") : "text-slate-500"}>
                            {stu.avgScorePct !== null ? `${stu.avgScorePct}%` : "None"}
                          </strong>
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* 2. Enrolled Students Aggregated Summary Table */
        <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950/50 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                  <th className="py-3.5 px-4">Student & Email</th>
                  <th className="py-3.5 px-4">Allocated Section(s)</th>
                  <th className="py-3.5 px-4">Tests Taken</th>
                  <th className="py-3.5 px-4">Average Score</th>
                  <th className="py-3.5 px-4">Security Breaches</th>
                  <th className="py-3.5 px-4 text-right">Integrity Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredStudentSummaries.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-500">
                      No enrolled students found matching search criteria.
                    </td>
                  </tr>
                ) : (
                  filteredStudentSummaries.map((stu) => {
                    return (
                      <tr key={stu.uid} className="hover:bg-slate-800/30 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center font-bold text-[10px] text-slate-300">
                              {stu.displayName ? stu.displayName.substring(0, 2).toUpperCase() : "ST"}
                            </div>
                            <div>
                              <p className="font-bold text-slate-200 text-xs">
                                {stu.displayName || "Student Candidate"}
                              </p>
                              <p className="text-[10px] text-slate-400 font-mono mt-0.5">{stu.email}</p>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          {stu.sections.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {stu.sections.map(s => (
                                <span key={s} className="px-2 py-0.5 bg-slate-800 text-slate-300 rounded text-[10px] font-bold border border-slate-700">
                                  {s}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-[10px] text-slate-500 italic">Unassigned</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 font-bold text-slate-200">
                          {stu.totalSubmissions} Test{stu.totalSubmissions !== 1 ? "s" : ""}
                        </td>

                        <td className="py-3.5 px-4">
                          {stu.avgScorePct !== null ? (
                            <div className="flex items-center gap-2">
                              <span
                                className={`font-black text-xs ${
                                  stu.avgScorePct >= 75
                                    ? "text-emerald-400"
                                    : stu.avgScorePct >= 50
                                    ? "text-amber-400"
                                    : "text-rose-400"
                                }`}
                              >
                                {stu.avgScorePct}%
                              </span>
                            </div>
                          ) : (
                            <span className="text-[10px] text-slate-500 font-mono">No submissions</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4">
                          {stu.securityBreaches > 0 ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-500/10 text-red-400 border border-red-500/30">
                              <ShieldAlert className="w-3 h-3" />
                              {stu.securityBreaches} Breach{stu.securityBreaches > 1 ? "es" : ""}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                              <CheckCircle2 className="w-3 h-3" />
                              Clean
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border ${
                            stu.securityBreaches > 0
                              ? "bg-red-950/40 text-red-400 border-red-500/30"
                              : stu.totalSubmissions > 0
                              ? "bg-emerald-950/40 text-emerald-400 border-emerald-500/30"
                              : "bg-slate-800 text-slate-400 border-slate-700"
                          }`}>
                            {stu.securityBreaches > 0 ? "FLAGGED" : stu.totalSubmissions > 0 ? "PASSED" : "PENDING"}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
