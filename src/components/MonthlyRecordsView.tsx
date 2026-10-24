import { useState, useEffect, useMemo } from "react";
import * as XLSX from "xlsx";
import { api, calculateEarnedQuizScore } from "../lib/api";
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
  GraduationCap,
  Mail,
  Send,
  AlertCircle,
  Eye,
  FileText,
  Sparkles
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

  // Email Report Modal State
  const [selectedStudentForEmail, setSelectedStudentForEmail] = useState<any | null>(null);
  const [emailRemarks, setEmailRemarks] = useState("");
  const [emailModalTab, setEmailModalTab] = useState<"form" | "preview">("form");
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailStatus, setEmailStatus] = useState<{ type: "idle" | "success" | "error"; message?: string; messageId?: string }>({ type: "idle" });

  // Batch Email Modal State
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [batchTargetSection, setBatchTargetSection] = useState<string>("all");
  const [batchRemarks, setBatchRemarks] = useState<string>("");
  const [batchSending, setBatchSending] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number; sent: number; failed: number }>({ current: 0, total: 0, sent: 0, failed: 0 });
  const [batchLogs, setBatchLogs] = useState<Array<{ student: string; email: string; status: "success" | "error"; msg?: string }>>([]);

  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  const years = [2024, 2025, 2026, 2027];

  const loadData = async (forceRefresh: boolean = false) => {
    try {
      if (users.length === 0) setLoading(true);
      const isProfessor = currentUser.role === "professor";
      const [qList, sList, uList, secList] = await Promise.all([
        api.getQuizzes(isProfessor ? currentUser.uid : undefined, forceRefresh),
        api.getSubmissions(isProfessor ? { professorId: currentUser.uid } : undefined, forceRefresh),
        api.getUsers(forceRefresh),
        api.getSections(forceRefresh)
      ]);
      const activeQuizMap = new Map(qList.map(q => [q.id, q]));
      const validSubmissions = sList
        .filter(s => activeQuizMap.has(s.quizId))
        .map(s => {
          const realViolations = (s.violations || []).filter(
            v => v.type !== "audio-voice-activity" && v.type !== "audio-activity" && v.type !== "AUDIO_ACTIVITY"
          );
          if (realViolations.length === 0 && (s.score === undefined || s.score === null) && s.gradedScore === undefined) {
            const quiz = activeQuizMap.get(s.quizId);
            if (quiz && s.answers && Object.keys(s.answers).length > 0) {
              const { score: earnedScore, totalMarks } = calculateEarnedQuizScore(quiz, s.answers);
              if (earnedScore !== undefined && earnedScore !== null) {
                return {
                  ...s,
                  score: earnedScore,
                  totalMCQs: totalMarks > 0 ? totalMarks : s.totalMCQs
                };
              }
            }
          }
          return s;
        });
      setQuizzes(qList);
      setSubmissions(validSubmissions);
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

  const isSuperAdmin = 
    currentUser.email.trim().toLowerCase() === "7syedmudassarali@gmail.com" ||
    currentUser.email.trim().toLowerCase() === "syed.mudassaralishah13@gmail.com";

  const isProfessor = currentUser.role === "professor";
  const profSectionSet = useMemo(() => {
    return new Set([
      ...(currentUser.assignedSections || []).map(s => s.trim().toLowerCase()),
      ...(currentUser.sections || []).map(s => s.trim().toLowerCase())
    ]);
  }, [currentUser.assignedSections, currentUser.sections]);

  // Filter sections based on Super Admin vs Professor vs Standard Admin
  const visibleSections = useMemo(() => {
    if (isSuperAdmin) return sections;
    if (isProfessor) {
      return sections.filter(s => profSectionSet.has(s.id.trim().toLowerCase()) || profSectionSet.has(s.name.trim().toLowerCase()));
    }
    const adminSecs = sections.filter(s => s.adminUid === currentUser.uid);
    return adminSecs.length > 0 ? adminSecs : sections;
  }, [sections, isSuperAdmin, isProfessor, profSectionSet, currentUser.uid]);

  const visibleSectionIds = useMemo(() => new Set(visibleSections.map(s => s.id)), [visibleSections]);
  const visibleSectionNames = useMemo(() => new Set(visibleSections.map(s => s.name.trim().toLowerCase())), [visibleSections]);

  // Filter student users based on Super Admin vs Professor vs Standard Admin
  const studentUsers = useMemo(() => {
    const allStudents = users.filter(u => u.role === "student" || !u.role);
    if (isSuperAdmin) return allStudents;
    if (isProfessor) {
      return allStudents.filter(u => 
        (u.sections || []).some(sec => 
          profSectionSet.has(sec.trim().toLowerCase()) || 
          visibleSectionIds.has(sec) || 
          visibleSectionNames.has(sec.trim().toLowerCase())
        )
      );
    }

    return allStudents.filter(u => {
      const isDirectlyCreated = (u.allowedAdminUids || []).includes(currentUser.uid);
      const isInMySection = (u.sections || []).some(sec => 
        visibleSectionIds.has(sec) || visibleSectionNames.has(sec.trim().toLowerCase())
      );
      return isDirectlyCreated || isInMySection;
    });
  }, [users, isSuperAdmin, isProfessor, profSectionSet, currentUser.uid, visibleSectionIds, visibleSectionNames]);

  const relevantStudentUids = useMemo(() => new Set(studentUsers.map(u => u.uid)), [studentUsers]);
  const relevantStudentEmails = useMemo(() => new Set(studentUsers.map(u => u.email.trim().toLowerCase())), [studentUsers]);

  // Filter submissions by the chosen year & month (and admin/prof scope)
  const monthlySubmissions = useMemo(() => {
    const activeQuizIdSet = new Set(quizzes.map(q => q.id));
    return submissions.filter((sub) => {
      if (!sub.submittedAt) return false;
      // Strictly exclude any submissions whose quiz was deleted by the professor
      if (!activeQuizIdSet.has(sub.quizId)) return false;

      const date = new Date(sub.submittedAt);
      const matchesDate = date.getFullYear() === selectedYear && date.getMonth() === selectedMonth;
      if (!matchesDate) return false;

      if (isSuperAdmin) return true;
      return relevantStudentUids.has(sub.studentId) || relevantStudentEmails.has(sub.studentEmail.trim().toLowerCase());
    });
  }, [submissions, quizzes, selectedYear, selectedMonth, isSuperAdmin, relevantStudentUids, relevantStudentEmails]);

  // Calculate high-level KPIs for the chosen month
  const totalSubmissionsCount = monthlySubmissions.length;
  const uniqueStudents = new Set(monthlySubmissions.map(s => s.studentId || s.studentEmail)).size;
  
  let totalBreachesCount = 0;
  let flaggedCount = 0;
  let totalScoreSum = 0;
  let totalMaxSum = 0;

  monthlySubmissions.forEach(sub => {
    const breaches = sub.violations ? sub.violations.length : 0;
    totalBreachesCount += breaches;
    if (breaches > 0) flaggedCount += 1;

    const score = sub.gradedScore ?? sub.score ?? 0;
    const maxScore = sub.total ?? sub.totalMCQs ?? 100;
    totalScoreSum += score;
    totalMaxSum += maxScore;
  });
  const monthlyAvgPct = totalMaxSum > 0 ? Math.round((totalScoreSum / totalMaxSum) * 100) : 0;

  // Helper map from section ID to section display Name
  const sectionIdToNameMap = useMemo(() => {
    const map = new Map<string, string>();
    sections.forEach(s => {
      map.set(s.id, s.name);
      map.set(s.id.trim().toLowerCase(), s.name);
      map.set(s.name, s.name);
      map.set(s.name.trim().toLowerCase(), s.name);
    });
    visibleSections.forEach(s => {
      map.set(s.id, s.name);
      map.set(s.id.trim().toLowerCase(), s.name);
      map.set(s.name, s.name);
      map.set(s.name.trim().toLowerCase(), s.name);
    });
    return map;
  }, [sections, visibleSections]);

  // Helper to check if a student's sections match a given section ID or Name filter
  const studentMatchesSection = (stuSections: string[], filterVal: string) => {
    if (!filterVal || filterVal === "all") return true;
    const filterNorm = filterVal.trim().toLowerCase();
    const matchedSection = sections.find(
      sec =>
        sec.id === filterVal ||
        sec.id.trim().toLowerCase() === filterNorm ||
        sec.name.trim().toLowerCase() === filterNorm
    );
    return (stuSections || []).some(s => {
      const sNorm = s.trim().toLowerCase();
      const mappedName = (sectionIdToNameMap.get(s) || sectionIdToNameMap.get(sNorm) || s).trim().toLowerCase();
      if (s === filterVal || sNorm === filterNorm || mappedName === filterNorm) return true;
      if (matchedSection) {
        return (
          s === matchedSection.id ||
          sNorm === matchedSection.id.trim().toLowerCase() ||
          sNorm === matchedSection.name.trim().toLowerCase() ||
          mappedName === matchedSection.name.trim().toLowerCase()
        );
      }
      return false;
    });
  };

  // 1. Calculate Section Performance Matrix
  const sectionMetrics = useMemo(() => {
    return visibleSections.map((sec) => {
      // Enrolled students in this section
      const enrolledStudents = studentUsers.filter(u => 
        u.sections?.some(s => s === sec.id || s.trim().toLowerCase() === sec.name.trim().toLowerCase())
      );
      const enrolledUids = new Set(enrolledStudents.map(u => u.uid));
      const enrolledEmails = new Set(enrolledStudents.map(u => u.email.trim().toLowerCase()));

      // Submissions for this section in the selected month
      const secSubs = monthlySubmissions.filter(sub => {
        const targetUser = studentUsers.find(u => u.email.trim().toLowerCase() === sub.studentEmail.trim().toLowerCase() || u.uid === sub.studentId);
        const isUserEnrolled = enrolledUids.has(sub.studentId) || enrolledEmails.has(sub.studentEmail.trim().toLowerCase()) ||
          targetUser?.sections?.includes(sec.id) || targetUser?.sections?.includes(sec.name);
        
        const targetQuiz = quizzes.find(q => q.id === sub.quizId);
        if (!targetQuiz) return false;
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
  }, [visibleSections, studentUsers, monthlySubmissions, quizzes]);

  // Filter section metrics by search / section filter
  const filteredSectionMetrics = sectionMetrics.filter(sec => {
    const matchesSearch = sec.sectionName.toLowerCase().includes(searchQuery.toLowerCase());
    const filterNorm = selectedSectionFilter.trim().toLowerCase();
    const matchesFilter =
      selectedSectionFilter === "all" ||
      sec.sectionId === selectedSectionFilter ||
      sec.sectionName === selectedSectionFilter ||
      sec.sectionId.trim().toLowerCase() === filterNorm ||
      sec.sectionName.trim().toLowerCase() === filterNorm;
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

    let finalStatus = "Pending Tests";
    if (breaches > 0) {
      finalStatus = "Flagged for Review";
    } else if (stuSubs.length > 0) {
      if ((avgScorePct ?? 0) >= 80) finalStatus = "Excellent Standing";
      else if ((avgScorePct ?? 0) >= 50) finalStatus = "Good Standing";
      else finalStatus = "Academic Review";
    }

    return {
      uid: stu.uid,
      displayName: stu.displayName || "Student",
      email: stu.email,
      sections: stu.sections || [],
      totalSubmissions: stuSubs.length,
      averageScorePct: avgScorePct,
      avgScorePct: avgScorePct,
      securityBreaches: breaches,
      finalStatus,
      recentSubmissionDate: stuSubs.length > 0 ? Math.max(...stuSubs.map(s => s.submittedAt)) : null
    };
  });

  const filteredStudentSummaries = enrolledStudentSummaries.filter(stu => {
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !q ||
      stu.displayName.toLowerCase().includes(q) ||
      stu.email.toLowerCase().includes(q) ||
      stu.sections.some(s => {
        const displayName = sectionIdToNameMap.get(s) || sectionIdToNameMap.get(s.trim().toLowerCase()) || s;
        return s.toLowerCase().includes(q) || displayName.toLowerCase().includes(q);
      });

    const matchesFilter = studentMatchesSection(stu.sections, selectedSectionFilter);

    return matchesSearch && matchesFilter;
  });

  // Students targeted inside the Batch Email Modal (supports All Sections or specific Section)
  const batchTargetStudents = enrolledStudentSummaries.filter(stu => {
    const matchesSection = studentMatchesSection(stu.sections, batchTargetSection);
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !q ||
      stu.displayName.toLowerCase().includes(q) ||
      stu.email.toLowerCase().includes(q) ||
      stu.sections.some(s => {
        const displayName = sectionIdToNameMap.get(s) || sectionIdToNameMap.get(s.trim().toLowerCase()) || s;
        return s.toLowerCase().includes(q) || displayName.toLowerCase().includes(q);
      });
    return matchesSection && matchesSearch;
  });

  // Helper to build email payload for a student
  const buildStudentReportPayload = (stu: typeof enrolledStudentSummaries[0], customRemarks?: string) => {
    const monthName = `${months[selectedMonth]} ${selectedYear}`;
    
    // Get submissions for this student in the selected month
    const stuSubs = monthlySubmissions.filter(s => 
      s.studentId === stu.uid || s.studentEmail.trim().toLowerCase() === stu.email.trim().toLowerCase()
    );

    const testDetails = stuSubs.map(s => {
      const quiz = quizzes.find(q => q.id === s.quizId);
      const scoreVal = s.gradedScore ?? s.score ?? 0;
      const maxVal = s.total ?? s.totalMCQs ?? 100;
      const pct = maxVal > 0 ? Math.round((scoreVal / maxVal) * 100) : 0;
      const vCount = s.violations ? s.violations.length : 0;
      return {
        quizTitle: quiz?.title || s.quizId,
        dateStr: new Date(s.submittedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
        scoreText: `${scoreVal}/${maxVal} (${pct}%)`,
        violationsCount: vCount,
        status: vCount > 0 ? "Flagged" : (pct >= 50 ? "Passed" : "Below Par")
      };
    });

    const readableSections = stu.sections.map(s => sectionIdToNameMap.get(s) || s);

    let finalStatus = "No Tests Taken";
    if (stu.securityBreaches > 0) {
      finalStatus = "Security Review Required (Flagged)";
    } else if (stu.totalSubmissions > 0) {
      if ((stu.avgScorePct ?? 0) >= 80) {
        finalStatus = "Excellent Standing (Passed)";
      } else if ((stu.avgScorePct ?? 0) >= 50) {
        finalStatus = "Good Standing (Passed)";
      } else {
        finalStatus = "Academic Review (Needs Improvement)";
      }
    }

    return {
      toEmail: stu.email,
      toName: stu.displayName,
      monthName,
      testsAttempted: stu.totalSubmissions,
      averageScorePct: stu.avgScorePct ?? 0,
      totalViolations: stu.securityBreaches,
      finalStatus,
      sections: readableSections,
      testDetails,
      adminRemarks: customRemarks?.trim() || undefined,
      generatedAt: Date.now()
    };
  };

  const handleOpenEmailModal = (stu: any) => {
    setSelectedStudentForEmail(stu);
    setEmailRemarks("");
    setEmailModalTab("form");
    setEmailStatus({ type: "idle" });
  };

  const handleSendSingleEmail = async () => {
    if (!selectedStudentForEmail) return;
    setSendingEmail(true);
    setEmailStatus({ type: "idle" });

    try {
      const payload = buildStudentReportPayload(selectedStudentForEmail, emailRemarks);
      const res = await api.sendStudentMonthlyReport(payload);
      if (res.success) {
        setEmailStatus({
          type: "success",
          message: `Monthly report successfully delivered to ${selectedStudentForEmail.email}`,
          messageId: res.messageId
        });
      } else {
        setEmailStatus({
          type: "error",
          message: res.error || "Failed to dispatch email via Brevo"
        });
      }
    } catch (err: any) {
      setEmailStatus({
        type: "error",
        message: err.message || "An unexpected error occurred"
      });
    } finally {
      setSendingEmail(false);
    }
  };

  const handleOpenBatchModal = (targetSectionId?: string) => {
    setBatchTargetSection(targetSectionId !== undefined ? targetSectionId : selectedSectionFilter);
    setBatchRemarks("");
    setBatchProgress({ current: 0, total: 0, sent: 0, failed: 0 });
    setBatchLogs([]);
    setBatchModalOpen(true);
  };

  const handleBatchSend = async () => {
    const eligible = batchTargetStudents.filter(s => s.email && s.email.includes("@"));
    if (eligible.length === 0) return;

    setBatchSending(true);
    setBatchProgress({ current: 0, total: eligible.length, sent: 0, failed: 0 });
    setBatchLogs([]);

    for (let i = 0; i < eligible.length; i++) {
      const stu = eligible[i];
      setBatchProgress(prev => ({ ...prev, current: i + 1 }));
      try {
        const payload = buildStudentReportPayload(stu, batchRemarks);
        const res = await api.sendStudentMonthlyReport(payload);
        if (res.success) {
          setBatchProgress(prev => ({ ...prev, sent: prev.sent + 1 }));
          setBatchLogs(prev => [...prev, { student: stu.displayName, email: stu.email, status: "success" }]);
        } else {
          setBatchProgress(prev => ({ ...prev, failed: prev.failed + 1 }));
          setBatchLogs(prev => [...prev, { student: stu.displayName, email: stu.email, status: "error", msg: res.error }]);
        }
      } catch (e: any) {
        setBatchProgress(prev => ({ ...prev, failed: prev.failed + 1 }));
        setBatchLogs(prev => [...prev, { student: stu.displayName, email: stu.email, status: "error", msg: e.message }]);
      }
      await new Promise(r => setTimeout(r, 200));
    }
    setBatchSending(false);
  };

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
      "Allocated Section(s)": stu.sections.map(s => sectionIdToNameMap.get(s) || s).join(", ") || "Unassigned",
      "Total Quizzes Taken": stu.totalSubmissions,
      "Average Score (%)": stu.avgScorePct !== null ? `${stu.avgScorePct}%` : "No submissions",
      "Total Security Breaches Flagged": stu.securityBreaches,
      "Final Academic Standing": stu.finalStatus,
      "Last Exam Date": stu.recentSubmissionDate ? new Date(stu.recentSubmissionDate).toLocaleDateString() : "N/A"
    }));
    const ws2 = XLSX.utils.json_to_sheet(studentRows);
    XLSX.utils.book_append_sheet(wb, ws2, "Enrolled_Students");

    XLSX.writeFile(wb, `UET_Monthly_Section_Records_${monthName}_${selectedYear}.xlsx`);
  };

  if (currentUser.role === "student") {
    return (
      <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl p-10 text-center max-w-lg mx-auto my-12">
        <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center mx-auto mb-4">
          <ShieldAlert className="w-6 h-6 text-white" />
        </div>
        <h2 className="text-lg font-bold text-white uppercase">Restricted Access</h2>
        <p className="text-xs text-neutral-400 mt-2">
          Monthly Quizzes Record is restricted to faculty professors and administrative personnel only.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-neutral-800 pb-6">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-white/10 text-white rounded-2xl border border-white/20 shadow-lg">
            <CalendarCheck className="w-6 h-6 text-white" />
          </div>
          <div>
            <h2 className="text-2xl font-black tracking-tight text-white uppercase">
              Monthly Quizzes <span className="text-neutral-400">Record Check</span>
            </h2>
            <p className="text-xs text-neutral-400 mt-0.5">
              Section averages, total submissions, security breaches & enrolled student performance
            </p>
          </div>
        </div>

        {/* Date Selector Controls & Export Actions */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center bg-neutral-900 border border-neutral-800 rounded-xl p-1">
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="bg-transparent text-white text-xs font-bold px-3 py-1.5 focus:outline-none cursor-pointer"
            >
              {months.map((m, idx) => (
                <option key={m} value={idx} className="bg-neutral-900 text-white">
                  {m}
                </option>
              ))}
            </select>

            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="bg-transparent text-white text-xs font-bold px-3 py-1.5 focus:outline-none border-l border-neutral-800 cursor-pointer"
            >
              {years.map((y) => (
                <option key={y} value={y} className="bg-neutral-900 text-white">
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
            className="px-3 py-2 bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-white text-xs font-bold rounded-xl border border-neutral-800 transition-colors cursor-pointer"
          >
            Current Month
          </button>

          <button
            onClick={exportMonthlyReportExcel}
            className="px-3.5 py-2 bg-white hover:bg-neutral-200 text-black text-xs font-bold rounded-xl border border-white inline-flex items-center gap-1.5 transition-all shadow-sm cursor-pointer"
            title="Download Monthly Excel Sheet"
          >
            <Download className="w-4 h-4 text-black" />
            <span>Excel Export</span>
          </button>

          <button
            onClick={() => loadData(true)}
            className="p-2 bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-white rounded-xl border border-neutral-800 transition-colors cursor-pointer"
            title="Refresh records"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* KPI Cards for the Selected Month */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider">Total Submissions</p>
            <CalendarCheck className="w-4 h-4 text-neutral-400" />
          </div>
          <p className="text-2xl font-black text-white mt-2">{totalSubmissionsCount}</p>
          <p className="text-[10px] text-neutral-500 mt-1">In {months[selectedMonth]} {selectedYear}</p>
        </div>

        <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider">Enrolled Students</p>
            <Users className="w-4 h-4 text-neutral-400" />
          </div>
          <p className="text-2xl font-black text-white mt-2">{studentUsers.length}</p>
          <p className="text-[10px] text-neutral-500 mt-1">{uniqueStudents} active this month</p>
        </div>

        <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider">Class Avg Score</p>
            <TrendingUp className="w-4 h-4 text-neutral-400" />
          </div>
          <p className="text-2xl font-black text-white mt-2">{monthlyAvgPct}%</p>
          <p className="text-[10px] text-neutral-500 mt-1">Across all sections</p>
        </div>

        <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider">Security Breaches</p>
            <ShieldAlert className="w-4 h-4 text-white" />
          </div>
          <p className="text-2xl font-black text-white mt-2">
            {totalBreachesCount}
          </p>
          <p className="text-[10px] text-neutral-500 mt-1">{flaggedCount} flagged submissions</p>
        </div>
      </div>

      {/* Mode Switcher and Filter Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Tab switcher */}
        <div className="flex items-center bg-neutral-900 p-1 rounded-xl border border-neutral-800">
          <button
            onClick={() => setActiveTab("sections")}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === "sections"
                ? "bg-white text-black shadow-md font-bold"
                : "text-neutral-400 hover:text-white hover:bg-neutral-800"
            }`}
          >
            <Layers className="w-4 h-4" />
            Section Breakdown ({visibleSections.length})
          </button>

          <button
            onClick={() => setActiveTab("students")}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === "students"
                ? "bg-white text-black shadow-md font-bold"
                : "text-neutral-400 hover:text-white hover:bg-neutral-800"
            }`}
          >
            <GraduationCap className="w-4 h-4" />
            Enrolled Students ({studentUsers.length})
          </button>
        </div>

        {/* Search & Section Filter */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px]">
            <Search className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={activeTab === "sections" ? "Search section name..." : "Search student name or email..."}
              className="w-full bg-black border border-neutral-800 rounded-xl pl-10 pr-4 py-2 text-xs text-neutral-200 placeholder-neutral-500 focus:outline-none focus:border-white"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-300"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <select
            value={selectedSectionFilter}
            onChange={(e) => setSelectedSectionFilter(e.target.value)}
            className="bg-neutral-900 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-neutral-200 focus:outline-none focus:border-white font-medium cursor-pointer"
          >
            <option value="all">All Sections ({enrolledStudentSummaries.length})</option>
            {visibleSections.map((s) => {
              const secStudentCount = enrolledStudentSummaries.filter(stu => studentMatchesSection(stu.sections, s.id)).length;
              return (
                <option key={s.id} value={s.id}>
                  {s.name} ({secStudentCount})
                </option>
              );
            })}
          </select>
        </div>
      </div>

      {/* Main Content Area */}
      {loading ? (
        <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl p-16 text-center text-neutral-400">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-white mb-3" />
          <p className="text-sm font-bold text-white">Querying Monthly Records from Database...</p>
          <p className="text-xs text-neutral-500 mt-1">Aggregating section averages, submissions and security breaches</p>
        </div>
      ) : activeTab === "sections" ? (
        /* 1. Section Breakdown Matrix */
        <div className="space-y-4">
          <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-neutral-800 bg-black/50 text-[10px] uppercase font-bold text-neutral-400 tracking-wider">
                    <th className="py-3.5 px-4">Section Name</th>
                    <th className="py-3.5 px-4">Enrolled Students</th>
                    <th className="py-3.5 px-4">Total Submissions</th>
                    <th className="py-3.5 px-4">Average Score</th>
                    <th className="py-3.5 px-4">Security Breaches</th>
                    <th className="py-3.5 px-4 text-right">Enrolled Students Roster</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800">
                  {filteredSectionMetrics.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-neutral-500">
                        No sections found matching current filter or search criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredSectionMetrics.map((sec) => {
                      const isExpanded = expandedSectionId === sec.sectionId;
                      return (
                        <tr key={sec.sectionId} className="hover:bg-neutral-800/30 transition-colors">
                          <td className="py-4 px-4">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-lg bg-neutral-800 border border-neutral-700 flex items-center justify-center font-bold text-white">
                                <Layers className="w-4 h-4 text-white" />
                              </div>
                              <div>
                                <p className="font-bold text-white text-xs">{sec.sectionName}</p>
                              </div>
                            </div>
                          </td>

                          <td className="py-4 px-4">
                            <span className="font-semibold text-neutral-300">
                              {sec.enrolledCount} Candidate{sec.enrolledCount !== 1 ? "s" : ""}
                            </span>
                          </td>

                          <td className="py-4 px-4">
                            <span className="font-bold text-neutral-200">
                              {sec.totalSubmissions} Test{sec.totalSubmissions !== 1 ? "s" : ""}
                            </span>
                          </td>

                          <td className="py-4 px-4">
                            <div className="flex items-center gap-2">
                              <span className="font-black text-xs text-white">
                                {sec.averageScorePct}%
                              </span>
                            </div>
                          </td>

                          <td className="py-4 px-4">
                            {sec.securityBreaches > 0 ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-white/10 text-white border border-white/20">
                                <ShieldAlert className="w-3.5 h-3.5 text-white" />
                                {sec.securityBreaches} Breach{sec.securityBreaches > 1 ? "es" : ""}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-neutral-800 text-neutral-300 border border-neutral-700">
                                <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                                0 Breaches (Clean)
                              </span>
                            )}
                          </td>

                          <td className="py-4 px-4 text-right">
                            <div className="inline-flex items-center justify-end gap-2">
                              <button
                                onClick={() => handleOpenBatchModal(sec.sectionId)}
                                disabled={sec.students.length === 0}
                                className="px-3 py-1.5 bg-white hover:bg-neutral-200 disabled:opacity-40 text-black font-bold rounded-lg text-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                                title={`Email report to all students in ${sec.sectionName}`}
                              >
                                <Mail className="w-3.5 h-3.5 text-black" />
                                <span>Email Section</span>
                              </button>
                              <button
                                onClick={() => setExpandedSectionId(isExpanded ? null : sec.sectionId)}
                                className="px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-white font-bold rounded-lg text-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer border border-neutral-700"
                              >
                                <span>{sec.students.length} Students</span>
                                {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                              </button>
                            </div>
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
            <div className="bg-neutral-900/90 border border-neutral-700 rounded-2xl p-6 space-y-4 shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-800 pb-3">
                <div className="flex items-center gap-2">
                  <GraduationCap className="w-5 h-5 text-white" />
                  <h3 className="font-bold text-white text-sm uppercase">
                    Enrolled Students in {sectionMetrics.find(s => s.sectionId === expandedSectionId)?.sectionName}
                  </h3>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    onClick={() => handleOpenBatchModal(expandedSectionId)}
                    className="px-3 py-1.5 bg-white hover:bg-neutral-200 text-black rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Mail className="w-3.5 h-3.5 text-black" />
                    <span>Email All in Section</span>
                  </button>
                  <button
                    onClick={() => setExpandedSectionId(null)}
                    className="text-neutral-400 hover:text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-4 h-4" /> Close
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {sectionMetrics.find(s => s.sectionId === expandedSectionId)?.students.length === 0 ? (
                  <p className="text-neutral-500 text-xs col-span-full py-4 text-center">
                    No enrolled students assigned to this section yet.
                  </p>
                ) : (
                  sectionMetrics.find(s => s.sectionId === expandedSectionId)?.students.map((stu) => {
                    const summaryObj = enrolledStudentSummaries.find(s => s.uid === stu.uid);
                    return (
                      <div key={stu.uid} className="bg-black/80 border border-neutral-800 rounded-xl p-3.5 space-y-2">
                        <div className="flex items-center justify-between">
                          <p className="font-bold text-white text-xs truncate">{stu.displayName || "Student"}</p>
                          {stu.breachesCount > 0 ? (
                            <span className="text-[10px] font-bold text-white bg-white/10 px-2 py-0.5 rounded border border-white/20">
                              {stu.breachesCount} Flagged
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold text-neutral-300 bg-neutral-800 px-2 py-0.5 rounded border border-neutral-700">
                              Clean
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-neutral-400 font-mono truncate">{stu.email}</p>
                        <div className="flex items-center justify-between pt-2 border-t border-neutral-800 text-[11px]">
                          <span className="text-neutral-400">Tests: <strong className="text-white">{stu.submissionsCount}</strong></span>
                          <span className="text-neutral-400">
                            Avg: <strong className={stu.avgScorePct !== null ? "text-white" : "text-neutral-500"}>
                              {stu.avgScorePct !== null ? `${stu.avgScorePct}%` : "None"}
                            </strong>
                          </span>
                          {summaryObj && (
                            <button
                              onClick={() => handleOpenEmailModal(summaryObj)}
                              className="px-2 py-1 bg-white hover:bg-neutral-200 text-black rounded text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Mail className="w-3 h-3 text-black" />
                              <span>Email</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* 2. Enrolled Students Aggregated Summary Table */
        <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl overflow-hidden shadow-sm">
          {/* Batch Email Action Bar */}
          <div className="p-4 border-b border-neutral-800 bg-neutral-950/60 flex items-center justify-end">
            <button
              onClick={() => handleOpenBatchModal(selectedSectionFilter)}
              disabled={filteredStudentSummaries.length === 0}
              className="px-4 py-2 bg-white hover:bg-neutral-200 disabled:opacity-50 text-black rounded-xl text-xs font-bold transition-all shadow-md inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5 text-black shrink-0" />
              <span>
                {selectedSectionFilter === "all"
                  ? `Email Report to All Students (${filteredStudentSummaries.length})`
                  : `Email Report to ${sectionIdToNameMap.get(selectedSectionFilter) || "Section"} (${filteredStudentSummaries.length})`}
              </span>
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-neutral-800 bg-black/50 text-[10px] uppercase font-bold text-neutral-400 tracking-wider">
                  <th className="py-3.5 px-4">Student & Email</th>
                  <th className="py-3.5 px-4">Allocated Section(s)</th>
                  <th className="py-3.5 px-4">Tests Taken</th>
                  <th className="py-3.5 px-4">Average Score</th>
                  <th className="py-3.5 px-4">Security Breaches</th>
                  <th className="py-3.5 px-4">Integrity Status</th>
                  <th className="py-3.5 px-4 text-right">Email Report Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800">
                {filteredStudentSummaries.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-neutral-500">
                      No enrolled students found matching search criteria.
                    </td>
                  </tr>
                ) : (
                  filteredStudentSummaries.map((stu) => {
                    return (
                      <tr key={stu.uid} className="hover:bg-neutral-800/30 transition-colors">
                        <td className="py-3.5 px-4 min-w-[190px]">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-7 h-7 rounded-lg bg-neutral-800 border border-neutral-700 flex items-center justify-center font-bold text-[10px] text-white shrink-0">
                              {stu.displayName ? stu.displayName.substring(0, 2).toUpperCase() : "ST"}
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-white text-xs truncate">
                                {stu.displayName || "Student Candidate"}
                              </p>
                              <p className="text-[10px] text-neutral-400 font-mono mt-0.5 truncate max-w-[170px] sm:max-w-xs break-all" title={stu.email}>
                                {stu.email}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          {stu.sections.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {stu.sections.map(s => {
                                const displayName = sectionIdToNameMap.get(s) || s;
                                return (
                                  <span key={s} className="px-2 py-0.5 bg-neutral-800 text-neutral-300 rounded text-[10px] font-bold border border-neutral-700">
                                    {displayName}
                                  </span>
                                );
                              })}
                            </div>
                          ) : (
                            <span className="text-[10px] text-neutral-500 italic">Unassigned</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 font-bold text-neutral-200 whitespace-nowrap">
                          {stu.totalSubmissions} Test{stu.totalSubmissions !== 1 ? "s" : ""}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {stu.avgScorePct !== null ? (
                            <div className="flex items-center gap-2">
                              <span className="font-black text-xs text-white">
                                {stu.avgScorePct}%
                              </span>
                            </div>
                          ) : (
                            <span className="text-[10px] text-neutral-500 font-mono">No submissions</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {stu.securityBreaches > 0 ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/10 text-white border border-white/20">
                              <ShieldAlert className="w-3 h-3 text-white" />
                              {stu.securityBreaches} Breach{stu.securityBreaches > 1 ? "es" : ""}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-neutral-800 text-neutral-300 border border-neutral-700">
                              <CheckCircle2 className="w-3 h-3 text-white" />
                              Clean
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border ${
                            stu.securityBreaches > 0
                              ? "bg-white/10 text-white border-white/20"
                              : stu.totalSubmissions > 0
                              ? "bg-neutral-800 text-white border-neutral-700"
                              : "bg-neutral-900 text-neutral-400 border-neutral-800"
                          }`}>
                            {stu.securityBreaches > 0 ? "FLAGGED" : stu.totalSubmissions > 0 ? "PASSED" : "PENDING"}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <button
                            onClick={() => handleOpenEmailModal(stu)}
                            className="px-2.5 sm:px-3 py-1.5 bg-white hover:bg-neutral-200 text-black rounded-lg text-[11px] sm:text-xs font-bold transition-all shadow-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Mail className="w-3.5 h-3.5 shrink-0 text-black" />
                            <span>Email Report</span>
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
      )}

      {/* ========================================================================= */}
      {/* 1. INDIVIDUAL STUDENT EMAIL REPORT MODAL */}
      {/* ========================================================================= */}
      {selectedStudentForEmail && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-neutral-950 border border-neutral-800 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl space-y-0 my-3 sm:my-8 max-h-[92vh] flex flex-col">
            
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-neutral-800 bg-neutral-900/60 flex items-start sm:items-center justify-between gap-3 shrink-0">
              <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/10 text-white border border-white/20 flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
                  <Mail className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-white leading-snug">
                    Send Monthly Performance & Integrity Report
                  </h3>
                  <p className="text-[11px] sm:text-xs text-neutral-400 mt-0.5 break-words">
                    Recipient: <strong className="text-white">{selectedStudentForEmail.displayName}</strong>
                    <span className="text-neutral-400 font-mono text-[10px] sm:text-[11px] break-all block sm:inline sm:ml-1">
                      ({selectedStudentForEmail.email})
                    </span>
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedStudentForEmail(null)}
                className="p-1.5 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Tab Switcher */}
            <div className="flex items-center px-4 sm:px-6 pt-3 sm:pt-4 border-b border-neutral-800 bg-neutral-900/90 gap-2 sm:gap-4 overflow-x-auto no-scrollbar shrink-0">
              <button
                onClick={() => setEmailModalTab("form")}
                className={`pb-2.5 sm:pb-3 text-xs font-bold transition-all border-b-2 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                  emailModalTab === "form"
                    ? "text-white border-white"
                    : "text-neutral-400 border-transparent hover:text-white"
                }`}
              >
                <FileText className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span>Report Metrics & Remarks</span>
              </button>

              <button
                onClick={() => setEmailModalTab("preview")}
                className={`pb-2.5 sm:pb-3 text-xs font-bold transition-all border-b-2 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                  emailModalTab === "preview"
                    ? "text-white border-white"
                    : "text-neutral-400 border-transparent hover:text-white"
                }`}
              >
                <Eye className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span>Live Email Template</span>
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-6 space-y-4 sm:space-y-6 max-h-[60vh] sm:max-h-[68vh] overflow-y-auto flex-1">
              {emailModalTab === "form" ? (
                <div className="space-y-4 sm:space-y-6">
                  {/* Summary Metric Badges */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                    <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-2.5 sm:p-3">
                      <p className="text-[10px] font-bold uppercase text-neutral-400">Tests Given</p>
                      <p className="text-base sm:text-lg font-black text-white mt-0.5 sm:mt-1">
                        {selectedStudentForEmail.totalSubmissions}
                      </p>
                      <p className="text-[10px] text-neutral-500 truncate">{months[selectedMonth]} {selectedYear}</p>
                    </div>

                    <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-2.5 sm:p-3">
                      <p className="text-[10px] font-bold uppercase text-neutral-400">Avg Score</p>
                      <p className="text-base sm:text-lg font-black text-white mt-0.5 sm:mt-1">
                        {selectedStudentForEmail.avgScorePct !== null ? `${selectedStudentForEmail.avgScorePct}%` : "N/A"}
                      </p>
                      <p className="text-[10px] text-neutral-500">Class Average</p>
                    </div>

                    <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-2.5 sm:p-3">
                      <p className="text-[10px] font-bold uppercase text-neutral-400">Security Breaches</p>
                      <p className="text-base sm:text-lg font-black text-white mt-0.5 sm:mt-1">
                        {selectedStudentForEmail.securityBreaches}
                      </p>
                      <p className="text-[10px] text-neutral-500 truncate">
                        {selectedStudentForEmail.securityBreaches === 0 ? "Clean Integrity" : "Alerts Detected"}
                      </p>
                    </div>

                    <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-2.5 sm:p-3">
                      <p className="text-[10px] font-bold uppercase text-neutral-400">Final Standing</p>
                      <p className="text-xs font-bold mt-1 sm:mt-1.5 truncate text-white">
                        {selectedStudentForEmail.securityBreaches > 0 ? "Flagged for Review" : selectedStudentForEmail.totalSubmissions > 0 ? "Good Standing" : "Pending"}
                      </p>
                      <p className="text-[10px] text-neutral-500">Official Standing</p>
                    </div>
                  </div>

                  {/* Individual Tests Attempted Breakdown */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-neutral-300 uppercase tracking-wider flex items-center gap-1.5">
                      <CalendarCheck className="w-3.5 h-3.5 text-white" />
                      Tests Attempted in {months[selectedMonth]} {selectedYear}
                    </h4>
                    {monthlySubmissions.filter(s => s.studentId === selectedStudentForEmail.uid || s.studentEmail.trim().toLowerCase() === selectedStudentForEmail.email.trim().toLowerCase()).length === 0 ? (
                      <div className="p-4 bg-neutral-900 border border-neutral-800 rounded-xl text-center text-xs text-neutral-500 italic">
                        No submissions recorded for this student in {months[selectedMonth]} {selectedYear}.
                      </div>
                    ) : (
                      <div className="border border-neutral-800 rounded-xl overflow-x-auto">
                        <table className="w-full text-left text-xs min-w-[320px]">
                          <thead className="bg-neutral-900 border-b border-neutral-800 text-[10px] font-bold text-neutral-400 uppercase">
                            <tr>
                              <th className="py-2.5 px-3">Assessment Title</th>
                              <th className="py-2.5 px-3 text-center">Date</th>
                              <th className="py-2.5 px-3 text-center">Score</th>
                              <th className="py-2.5 px-3 text-right">Violations</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-neutral-800">
                            {monthlySubmissions.filter(s => s.studentId === selectedStudentForEmail.uid || s.studentEmail.trim().toLowerCase() === selectedStudentForEmail.email.trim().toLowerCase()).map(sub => {
                              const q = quizzes.find(item => item.id === sub.quizId);
                              const vCount = sub.violations ? sub.violations.length : 0;
                              const scoreVal = sub.gradedScore ?? sub.score ?? 0;
                              const maxVal = sub.total ?? sub.totalMCQs ?? 100;
                              const pct = maxVal > 0 ? Math.round((scoreVal / maxVal) * 100) : 0;
                              return (
                                <tr key={sub.id} className="hover:bg-neutral-800/30">
                                  <td className="py-2.5 px-3 font-semibold text-white">{q?.title || sub.quizId}</td>
                                  <td className="py-2.5 px-3 text-center text-neutral-400 font-mono text-[11px]">
                                    {new Date(sub.submittedAt).toLocaleDateString()}
                                  </td>
                                  <td className="py-2.5 px-3 text-center font-bold text-white">
                                    {scoreVal}/{maxVal} ({pct}%)
                                  </td>
                                  <td className="py-2.5 px-3 text-right">
                                    {vCount > 0 ? (
                                      <span className="text-white font-bold text-[10px] bg-white/10 px-2 py-0.5 rounded border border-white/20">
                                        {vCount} Flag{vCount > 1 ? "s" : ""}
                                      </span>
                                    ) : (
                                      <span className="text-neutral-300 font-bold text-[10px] bg-neutral-800 px-2 py-0.5 rounded border border-neutral-700">
                                        Clean
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Optional Faculty Notes / Remarks */}
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-neutral-300 uppercase tracking-wider">
                      Faculty / Administration Comments & Advice (Optional)
                    </label>
                    <textarea
                      rows={3}
                      value={emailRemarks}
                      onChange={(e) => setEmailRemarks(e.target.value)}
                      placeholder="Add personalized faculty feedback, commendations, or instructions for the student..."
                      className="w-full bg-neutral-900 border border-neutral-800 rounded-xl p-3 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-white"
                    />
                  </div>
                </div>
              ) : (
                /* LIVE EMAIL PREVIEW TAB */
                <div className="space-y-4">
                  {/* Brand Profile Logo Preview Header */}
                  <div className="text-center pt-1">
                    <img
                      src="https://lh3.googleusercontent.com/a/ACg8ocLYBgnKRXcgGVhrwhymVlJD15MOSsLKAG_3fYaT7HxysYIq2Jw=s432-c-no"
                      alt="Quiz Portal Logo"
                      className="w-16 h-16 rounded-full object-cover mx-auto border-2 border-white shadow-md"
                    />
                  </div>

                  <div className="bg-white text-slate-800 rounded-xl p-4 sm:p-6 border border-slate-300 shadow-inner space-y-4 sm:space-y-5 font-sans overflow-hidden">
                    <div className="border-b border-slate-200 pb-3 flex items-center justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-slate-900 text-xs sm:text-sm">UET Lahore</h4>
                        <p className="text-[10px] sm:text-[11px] text-slate-500">Academic Support & Examination Portal</p>
                      </div>
                    </div>

                  <div>
                    <div className="inline-block bg-neutral-100 text-neutral-800 border border-neutral-300 text-[10px] sm:text-xs font-bold px-2.5 sm:px-3 py-0.5 rounded-full mb-2">
                      {selectedStudentForEmail.securityBreaches > 0 ? "Flagged for Integrity Review" : "Good Academic Standing"}
                    </div>
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
                      Monthly Academic & Proctoring Report
                    </h3>
                  </div>

                  <p className="text-xs text-slate-700 leading-relaxed">
                    Dear <strong>{selectedStudentForEmail.displayName}</strong>,
                    <br /><br />
                    Here is your official evaluation summary for <strong>{months[selectedMonth]} {selectedYear}</strong> covering all assessments taken, overall score average, and proctoring integrity records.
                  </p>

                  {/* 4 Metric Boxes */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 text-center">
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col justify-center items-center">
                      <p className="text-[10px] sm:text-[11px] uppercase font-bold tracking-wider text-slate-500">Tests Attempted</p>
                      <p className="text-base sm:text-lg font-bold text-slate-900 mt-0.5">
                        {selectedStudentForEmail.totalSubmissions}
                        <span className="text-xs font-normal text-slate-500 ml-1">
                          test{selectedStudentForEmail.totalSubmissions !== 1 ? 's' : ''}
                        </span>
                      </p>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col justify-center items-center">
                      <p className="text-[10px] sm:text-[11px] uppercase font-bold tracking-wider text-slate-500">Average Score</p>
                      <p className="text-base sm:text-lg font-bold text-neutral-900 mt-0.5">
                        {selectedStudentForEmail.avgScorePct !== null ? `${selectedStudentForEmail.avgScorePct}%` : "N/A"}
                      </p>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col justify-center items-center">
                      <p className="text-[10px] sm:text-[11px] uppercase font-bold tracking-wider text-slate-500">Security Breaches</p>
                      <p className="text-base sm:text-lg font-bold mt-0.5 text-neutral-900">
                        {selectedStudentForEmail.securityBreaches}
                        <span className="text-xs font-semibold ml-1.5">
                          ({selectedStudentForEmail.securityBreaches === 0 ? "Clean" : "Alerts Detected"})
                        </span>
                      </p>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col justify-center items-center">
                      <p className="text-[10px] sm:text-[11px] uppercase font-bold tracking-wider text-slate-500">Final Status</p>
                      <p className="text-xs sm:text-sm font-bold mt-1 text-neutral-900">
                        {selectedStudentForEmail.securityBreaches > 0 ? "Flagged for Integrity Review" : "Good Academic Standing"}
                      </p>
                    </div>
                  </div>

                  {emailRemarks && (
                    <div className="bg-neutral-100 border-l-4 border-black p-3 rounded text-xs text-slate-800 break-words">
                      <p className="font-bold text-black text-[10px] uppercase tracking-wider mb-1">Faculty & Administration Remarks:</p>
                      <p>{emailRemarks}</p>
                    </div>
                  )}

                  <div className="pt-2 text-[11px] text-slate-500 border-t border-slate-200">
                    Best regards,<br />
                    <strong className="text-slate-800">Academic Support & Integrity Team</strong>
                  </div>
                </div>
                </div>
              )}

              {/* Status Alert Messages */}
              {emailStatus.type === "success" && (
                <div className="p-3.5 sm:p-4 bg-neutral-900 border border-neutral-700 rounded-xl flex items-center gap-3 text-white text-xs">
                  <CheckCircle2 className="w-5 h-5 flex-shrink-0 text-white" />
                  <div className="min-w-0">
                    <p className="font-bold">Email Report Dispatched Successfully!</p>
                    <p className="text-[11px] text-neutral-400 mt-0.5 break-words">{emailStatus.message}</p>
                  </div>
                </div>
              )}

              {emailStatus.type === "error" && (
                <div className="p-3.5 sm:p-4 bg-neutral-900 border border-neutral-700 rounded-xl flex items-center gap-3 text-white text-xs">
                  <AlertCircle className="w-5 h-5 flex-shrink-0 text-white" />
                  <div className="min-w-0">
                    <p className="font-bold">Email Dispatch Failed</p>
                    <p className="text-[11px] text-neutral-400 mt-0.5 break-words">{emailStatus.message}</p>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-3.5 sm:p-5 border-t border-neutral-800 bg-neutral-900/60 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3 shrink-0">
              <button
                onClick={() => setSelectedStudentForEmail(null)}
                className="w-full sm:w-auto px-4 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-bold rounded-xl transition-colors text-center cursor-pointer border border-neutral-700"
              >
                Close
              </button>

              <button
                onClick={handleSendSingleEmail}
                disabled={sendingEmail}
                className="w-full sm:w-auto px-4 sm:px-5 py-2.5 bg-white hover:bg-neutral-200 disabled:opacity-50 text-black text-xs font-bold rounded-xl shadow-lg inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                {sendingEmail ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-black" />
                    <span>Dispatching Official Email...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4 text-black" />
                    <span>Send Official Report via Email</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. BATCH EMAIL REPORT MODAL */}
      {/* ========================================================================= */}
      {batchModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-neutral-950 border border-neutral-800 rounded-2xl w-full max-w-xl overflow-hidden shadow-2xl space-y-0 my-3 sm:my-8 max-h-[92vh] flex flex-col">
            
            {/* Batch Modal Header */}
            <div className="p-4 sm:p-5 border-b border-neutral-800 bg-neutral-900/60 flex items-start sm:items-center justify-between gap-3 shrink-0">
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/10 text-white border border-white/20 flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
                  <Mail className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-white leading-tight">
                    Batch Email Performance Reports
                  </h3>
                  <p className="text-[11px] sm:text-xs text-neutral-400 mt-0.5 truncate">
                    Dispatch monthly reports to all enrolled students for {months[selectedMonth]} {selectedYear}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setBatchModalOpen(false)}
                disabled={batchSending}
                className="p-1.5 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors disabled:opacity-50 shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Batch Modal Body */}
            <div className="p-4 sm:p-6 space-y-4 sm:space-y-5 max-h-[60vh] overflow-y-auto flex-1">
              {/* Target Section Selector inside Modal */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-neutral-300 uppercase tracking-wider">
                  Select Target Section Scope
                </label>
                <select
                  value={batchTargetSection}
                  onChange={(e) => setBatchTargetSection(e.target.value)}
                  disabled={batchSending}
                  className="w-full bg-neutral-900 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-white font-semibold cursor-pointer"
                >
                  <option value="all">All Sections ({enrolledStudentSummaries.length} Students)</option>
                  {visibleSections.map((s) => {
                    const secCount = enrolledStudentSummaries.filter(stu => studentMatchesSection(stu.sections, s.id)).length;
                    return (
                      <option key={s.id} value={s.id}>
                        {s.name} ({secCount} Students)
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="p-3.5 sm:p-4 bg-neutral-900 border border-neutral-800 rounded-xl space-y-1.5">
                <p className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-white shrink-0" />
                  Target Recipients: {batchTargetStudents.length} Student Candidate{batchTargetStudents.length !== 1 ? "s" : ""}{" "}
                  ({batchTargetSection === "all" ? "All Sections" : sectionIdToNameMap.get(batchTargetSection) || batchTargetSection})
                </p>
                <p className="text-[11px] text-neutral-400 leading-relaxed">
                  Each student will receive their individual assessment performance, class average score, proctoring security breach count, and official final standing for {months[selectedMonth]} {selectedYear}.
                </p>
              </div>

              {/* Optional Batch Remarks */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-neutral-300 uppercase tracking-wider">
                  Faculty / Administration Remarks for Recipients (Optional)
                </label>
                <textarea
                  rows={2}
                  value={batchRemarks}
                  onChange={(e) => setBatchRemarks(e.target.value)}
                  disabled={batchSending}
                  placeholder="Optional note to include in all dispatched monthly email reports..."
                  className="w-full bg-neutral-900 border border-neutral-800 rounded-xl p-3 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-white"
                />
              </div>

              {batchSending && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-neutral-300 font-bold">
                    <span>Dispatching Reports ({batchProgress.current} / {batchProgress.total})</span>
                    <span>{Math.round((batchProgress.current / Math.max(1, batchProgress.total)) * 100)}%</span>
                  </div>
                  <div className="w-full bg-neutral-800 h-2 rounded-full overflow-hidden">
                    <div 
                      className="bg-white h-full transition-all duration-300"
                      style={{ width: `${(batchProgress.current / Math.max(1, batchProgress.total)) * 100}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-neutral-400">
                    <span className="text-white font-semibold">✓ {batchProgress.sent} Sent</span>
                    {batchProgress.failed > 0 && (
                      <span className="text-neutral-400 font-semibold">✗ {batchProgress.failed} Failed</span>
                    )}
                  </div>
                </div>
              )}

              {batchLogs.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-white uppercase tracking-wider">Dispatch Activity Log</p>
                  <div className="border border-neutral-800 bg-black/60 rounded-xl p-3 max-h-48 overflow-y-auto divide-y divide-neutral-800 text-xs font-mono">
                    {batchLogs.map((log, idx) => (
                      <div key={idx} className="py-1.5 flex items-center justify-between gap-2">
                        <span className="text-neutral-300 truncate max-w-[200px] sm:max-w-[260px]">{log.student} ({log.email})</span>
                        {log.status === "success" ? (
                          <span className="text-white text-[10px] font-bold shrink-0">SENT ✓</span>
                        ) : (
                          <span className="text-neutral-400 text-[10px] font-bold truncate max-w-[120px] sm:max-w-[140px] shrink-0" title={log.msg}>
                            FAILED ✗
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Batch Modal Footer */}
            <div className="p-3.5 sm:p-5 border-t border-neutral-800 bg-neutral-900/60 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3 shrink-0">
              <button
                onClick={() => setBatchModalOpen(false)}
                disabled={batchSending}
                className="w-full sm:w-auto px-4 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-bold rounded-xl transition-colors disabled:opacity-50 text-center cursor-pointer border border-neutral-700"
              >
                Close
              </button>

              <button
                onClick={handleBatchSend}
                disabled={batchSending || batchTargetStudents.length === 0}
                className="w-full sm:w-auto px-4 sm:px-5 py-2.5 bg-white hover:bg-neutral-200 disabled:opacity-50 text-black text-xs font-bold rounded-xl shadow-lg inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                {batchSending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-black" />
                    <span>Sending ({batchProgress.current}/{batchProgress.total})...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4 text-black" />
                    <span>
                      Send {batchTargetStudents.length} Student Report{batchTargetStudents.length !== 1 ? "s" : ""}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
