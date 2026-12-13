import { useState, useEffect, useCallback, useMemo } from "react";
import { api, calculateEarnedQuizScore } from "../lib/api";
import { downloadFilteredQuizExcelReport } from "../lib/exportUtils";
import { Quiz, Submission, UserProfile, Section } from "../types";
import { 
  ShieldAlert, 
  ShieldCheck, 
  CheckCircle, 
  BarChart3, 
  Search, 
  RefreshCw, 
  Activity, 
  Trash2, 
  Users, 
  FileText, 
  AlertTriangle, 
  GraduationCap, 
  Layers, 
  TrendingUp, 
  Clock, 
  ChevronRight,
  Filter,
  CheckCircle2,
  X,
  Crown,
  Eye,
  Maximize2,
  Keyboard,
  AlertCircle,
  Download,
  FileSpreadsheet
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { format } from "date-fns";

interface Props {
  currentUser: UserProfile;
}

export default function AverageCheatingView({ currentUser }: Props) {
  const isAdmin = currentUser.role === "admin";
  const isFaculty = currentUser.role === "professor" || isAdmin;
  const isSuperAdmin = currentUser.email.trim().toLowerCase() === "7syedmudassarali@gmail.com" || 
                       currentUser.email.trim().toLowerCase() === "syed.mudassaralishah13@gmail.com";

  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [allSubmissions, setAllSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSectionFilter, setSelectedSectionFilter] = useState<string>("all");
  const [selectedQuizFilter, setSelectedQuizFilter] = useState<string>("all");
  const [selectedBreachTypeFilter, setSelectedBreachTypeFilter] = useState<string>("all");
  const [activeViewTab, setActiveViewTab] = useState<"averages" | "submissions" | "breaches">("averages");

  // Security Breaches Detailed Inspection Modal Data
  const [viewingBreachDetails, setViewingBreachDetails] = useState<{
    id: string;
    studentKey: string;
    submissionId: string;
    studentId: string;
    studentName: string;
    studentEmail: string;
    sectionIds: string[];
    sectionList: string[];
    sectionNames: string;
    quizId: string;
    quizTitle: string;
    isQuizActive?: boolean;
    violations: { type: string; timestamp: number }[];
    breachCount: number;
    fullscreenCount: number;
    ctrlAltDeleteCount: number;
    score: number;
    earnedMarks: number;
    totalMarks: number;
    latestBreachTimestamp: number;
    submittedAt: number;
  } | null>(null);

  // Clear Breach confirmation modal data
  const [confirmClearModalData, setConfirmClearModalData] = useState<{
    submissionId: string;
    studentId: string;
    studentName: string;
    studentEmail: string;
    quizId: string;
    quizTitle: string;
    sectionNames: string;
    totalBreaches: number;
    violations: { type: string; timestamp: number }[];
    earnedMarks: number;
    totalMarks: number;
  } | null>(null);

  // Actions
  const [resettingStudentKey, setResettingStudentKey] = useState<string | null>(null);
  const [isResettingQuizKey, setIsResettingQuizKey] = useState<string | null>(null);
  const [isClearingBreachesKey, setIsClearingBreachesKey] = useState<string | null>(null);
  const [isConfirmingBulkReset, setIsConfirmingBulkReset] = useState(false);
  const [isResettingBulk, setIsResettingBulk] = useState(false);
  const [isExcelExportOpen, setIsExcelExportOpen] = useState(false);
  const [exportQuizFilter, setExportQuizFilter] = useState<string>("all");
  const [exportSectionFilter, setExportSectionFilter] = useState<string>("all");
  const [exportIntegrityFilter, setExportIntegrityFilter] = useState<"all" | "clean" | "flagged">("all");
  const [toastMessage, setToastMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const showToast = (text: string, type: "success" | "error" = "success") => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 3500);
  };

  const loadData = useCallback(async (forceRefresh: boolean = false) => {
    try {
      setLoading(true);
      const [qList, sList, uList, subList] = await Promise.all([
        api.getQuizzes(isAdmin ? undefined : currentUser.uid),
        api.getSections(forceRefresh),
        api.getUsers(forceRefresh),
        api.getSubmissions({ professorId: isAdmin ? undefined : currentUser.uid })
      ]);
      // Only retain submissions for quizzes that currently exist in the professor panel (stand-down quizzes are kept; deleted quizzes are excluded)
      const existingQuizMap = new Map(qList.map(q => [q.id, q]));
      const validSubList = subList
        .filter(s => existingQuizMap.has(s.quizId))
        .map(s => {
          // If uncleared violations exist, marks are strictly 0 until professor clears them!
          const hasUnclearedBreaches = s.violations && s.violations.length > 0;
          if (hasUnclearedBreaches) {
            return {
              ...s,
              score: 0
            };
          }
          if (s.gradedScore === undefined) {
            const quiz = existingQuizMap.get(s.quizId);
            if (quiz) {
              const { score: earnedScore, totalMarks } = calculateEarnedQuizScore(quiz, s.answers);
              if (s.score !== earnedScore || s.totalMCQs !== totalMarks) {
                const healed: Submission = {
                  ...s,
                  score: earnedScore,
                  totalMCQs: totalMarks > 0 ? totalMarks : s.totalMCQs
                };
                api.saveSubmission(healed).catch(err => console.warn("Failed to persist healed score:", err));
                return healed;
              }
            }
          }
          return s;
        });

      setQuizzes(qList);
      setSections(sList);
      setAllUsers(uList);
      setAllSubmissions(validSubList);
    } catch (err) {
      console.error("AverageCheatingView: Failed to load data:", err);
      showToast("Failed to load records", "error");
    } finally {
      setLoading(false);
    }
  }, [isAdmin, currentUser.uid]);

  const refreshSubmissions = useCallback(async () => {
    try {
      const subList = await api.getSubmissions({ professorId: isAdmin ? undefined : currentUser.uid });
      setAllSubmissions(prev => {
        const quizMap = new Map<string, Quiz>(quizzes.map(q => [q.id, q]));
        const filtered = quizMap.size > 0 ? subList.filter(s => quizMap.has(s.quizId)) : subList;
        return filtered.map(s => {
          const hasUnclearedBreaches = s.violations && s.violations.length > 0;
          if (hasUnclearedBreaches) {
            return {
              ...s,
              score: 0
            };
          }
          if ((s.score === 0 || s.score === undefined) && s.gradedScore === undefined) {
            const quiz = quizMap.get(s.quizId);
            if (quiz) {
              const { score: earnedScore, totalMarks } = calculateEarnedQuizScore(quiz, s.answers);
              if (earnedScore > 0) {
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
      });
    } catch (err) {
      console.warn("AverageCheatingView periodic poll failed:", err);
    }
  }, [isAdmin, currentUser.uid, quizzes]);

  useEffect(() => {
    if (!isFaculty) {
      setLoading(false);
      return;
    }
    loadData();
    // Use calm 60-second background refresh instead of aggressive 6-second polling
    const interval = setInterval(() => {
      refreshSubmissions();
    }, 60000);
    return () => clearInterval(interval);
  }, [loadData, refreshSubmissions, isFaculty]);

  const handleResetStudentQuiz = async (
    studentKey: string,
    quizId: string,
    quizTitle: string,
    submissionIds: string[]
  ) => {
    if (submissionIds.length === 0) return;
    const actionKey = `${studentKey}_${quizId}`;
    try {
      setIsResettingQuizKey(actionKey);
      await Promise.all(submissionIds.map(id => api.deleteSubmission(id)));
      const idSet = new Set(submissionIds);
      setAllSubmissions(prev => prev.filter(s => !idSet.has(s.id)));
      setResettingStudentKey(null);
      showToast(`Submission reset for "${quizTitle}". Student may retake the quiz.`);
    } catch (err) {
      console.error("Failed to reset quiz submission:", err);
      showToast("Failed to reset submission", "error");
    } finally {
      setIsResettingQuizKey(null);
    }
  };

  const handleBulkResetSubmissions = async (submissionIds: string[]) => {
    if (submissionIds.length === 0 || isResettingBulk) return;
    try {
      setIsResettingBulk(true);
      await Promise.all(submissionIds.map(id => api.deleteSubmission(id)));
      const idSet = new Set(submissionIds);
      setAllSubmissions(prev => prev.filter(s => !idSet.has(s.id)));
      setIsConfirmingBulkReset(false);
      showToast(`Reset ${submissionIds.length} student submission${submissionIds.length === 1 ? "" : "s"} successfully.`);
    } catch (err) {
      console.error("Failed to bulk reset submissions:", err);
      showToast("Failed to reset all selected submissions", "error");
    } finally {
      setIsResettingBulk(false);
    }
  };

  const handleConfirmClearBreaches = async () => {
    if (!confirmClearModalData) return;
    const { submissionId, studentName, earnedMarks, totalMarks, quizTitle } = confirmClearModalData;
    try {
      setIsClearingBreachesKey(submissionId);
      const targetSub = allSubmissions.find(s => s.id === submissionId);
      if (!targetSub) return;

      // When breaches are cleared, violations are wiped AND student receives their earned marks!
      const updatedSub: Submission = {
        ...targetSub,
        violations: [],
        score: earnedMarks,
        gradedScore: targetSub.gradedScore !== undefined ? targetSub.gradedScore : earnedMarks
      };

      await api.saveSubmission(updatedSub);
      setAllSubmissions(prev => prev.map(s => s.id === submissionId ? updatedSub : s));
      setConfirmClearModalData(null);
      showToast(`Breaches cleared for ${studentName}! Earned score of ${earnedMarks} / ${totalMarks} restored for "${quizTitle}".`);
    } catch (err) {
      console.error("Failed to clear breaches and restore marks:", err);
      showToast("Failed to clear breach records", "error");
    } finally {
      setIsClearingBreachesKey(null);
    }
  };

  const safeFormatDate = (ts: number, fmt: string) => {
    try {
      if (!ts) return "N/A";
      return format(new Date(ts), fmt);
    } catch {
      return "Invalid date";
    }
  };

  const isProfessor = currentUser.role === "professor";
  const profSectionSet = useMemo(() => {
    return new Set([
      ...(currentUser.assignedSections || []).map(s => s.trim().toLowerCase()),
      ...(currentUser.sections || []).map(s => s.trim().toLowerCase())
    ]);
  }, [currentUser.assignedSections, currentUser.sections]);

  // Determine sections visible to the current user:
  // Super Admin sees all sections; Professors see sections assigned to them; regular admins see only sections they created
  const visibleSections = useMemo(() => {
    if (isSuperAdmin) {
      return sections;
    }
    if (isProfessor) {
      return sections.filter(sec => 
        profSectionSet.has(sec.id.trim().toLowerCase()) || 
        profSectionSet.has(sec.name.trim().toLowerCase())
      );
    }
    return sections.filter(sec => 
      sec.adminUid === currentUser.uid || 
      sec.id.startsWith(`${currentUser.uid}_`)
    );
  }, [isSuperAdmin, isProfessor, sections, profSectionSet, currentUser.uid]);

  const visibleSecIds = useMemo(() => new Set(visibleSections.map(s => s.id)), [visibleSections]);
  const visibleSecNames = useMemo(() => new Set(visibleSections.map(s => s.name.trim().toLowerCase())), [visibleSections]);

  // Filtered submissions based on visible sections scope
  const existingQuizIds = useMemo(() => new Set(quizzes.map(q => q.id)), [quizzes]);
  
  const filteredSubmissions = useMemo(() => {
    return allSubmissions.filter(sub => {
      if (!existingQuizIds.has(sub.quizId)) return false;

      // Super Admin sees all submissions
      if (isSuperAdmin) return true;

      // For professors & regular admins, restrict to students/quizzes within their sections
      const student = allUsers.find(u => 
        u.uid === sub.studentId || 
        (sub.studentEmail && u.email.trim().toLowerCase() === sub.studentEmail.trim().toLowerCase())
      );
      const isStudentInVisibleSec = student?.sections?.some(secIdOrName => 
        visibleSecIds.has(secIdOrName) || 
        visibleSecNames.has(secIdOrName.trim().toLowerCase()) ||
        (isProfessor && profSectionSet.has(secIdOrName.trim().toLowerCase()))
      );

      const quiz = quizzes.find(q => q.id === sub.quizId);
      const isQuizInVisibleSec = (quiz?.targetSections?.some(s => visibleSecIds.has(s) || visibleSecNames.has(s.trim().toLowerCase()))) ||
                                 (quiz?.targetSection && (visibleSecIds.has(quiz.targetSection) || visibleSecNames.has(quiz.targetSection.trim().toLowerCase())));
      const isQuizCreatedByMe = quiz?.professorId === currentUser.uid;

      return isStudentInVisibleSec || isQuizInVisibleSec || isQuizCreatedByMe;
    });
  }, [allSubmissions, existingQuizIds, isSuperAdmin, isProfessor, allUsers, visibleSecIds, visibleSecNames, profSectionSet, quizzes, currentUser.uid]);

  // Build line-by-line student submission rows with marks & section details
  const allStudentMarksRows = useMemo(() => {
    return filteredSubmissions.map(sub => {
      const quiz = quizzes.find(q => q.id === sub.quizId);
      const student = allUsers.find(u => 
        u.uid === sub.studentId || 
        (sub.studentEmail && u.email.trim().toLowerCase() === sub.studentEmail.trim().toLowerCase())
      );

      const studentName = student?.displayName || (sub.studentEmail ? sub.studentEmail.split("@")[0] : "Student");
      const studentEmail = sub.studentEmail || student?.email || "unknown@domain.com";
      const quizTitle = quiz?.title || "Assessment";

      // Resolve student's section(s)
      const matchedSections: { id: string; name: string }[] = [];
      if (student && student.sections && student.sections.length > 0) {
        student.sections.forEach(secIdOrName => {
          const foundSec = visibleSections.find(s => 
            s.id === secIdOrName || 
            s.name.trim().toLowerCase() === secIdOrName.trim().toLowerCase()
          ) || sections.find(s => 
            s.id === secIdOrName || 
            s.name.trim().toLowerCase() === secIdOrName.trim().toLowerCase()
          );
          if (foundSec && !matchedSections.some(m => m.id === foundSec.id)) {
            matchedSections.push({ id: foundSec.id, name: foundSec.name });
          }
        });
      }
      if (matchedSections.length === 0 && quiz) {
        const quizSecs = quiz.targetSections && quiz.targetSections.length > 0
          ? quiz.targetSections
          : (quiz.targetSection ? [quiz.targetSection] : []);
        quizSecs.forEach(quizSec => {
          const foundSec = visibleSections.find(s => 
            s.id === quizSec || 
            s.name.trim().toLowerCase() === quizSec.trim().toLowerCase()
          ) || sections.find(s => 
            s.id === quizSec || 
            s.name.trim().toLowerCase() === quizSec.trim().toLowerCase()
          );
          if (foundSec && !matchedSections.some(m => m.id === foundSec.id)) {
            matchedSections.push({ id: foundSec.id, name: foundSec.name });
          }
        });
      }

      const violations = sub.violations || [];
      const breachCount = violations.length;

      // Calculate earned score from quiz questions and student answers
      const { score: calculatedEarned, totalMarks: calculatedTotal } = calculateEarnedQuizScore(quiz, sub.answers);
      const totalMarks = Number(sub.totalMCQs || calculatedTotal || quiz?.questions.length || 10);

      // Earned marks from calculation or previous manual grading
      const earnedScore = sub.gradedScore !== undefined
        ? sub.gradedScore
        : (sub.score !== undefined && sub.score > 0 ? sub.score : calculatedEarned);

      // CRITICAL RULE: If a student has uncleared breaches, their marks are strictly ZERO!
      // When professor clears breaches, their score will be restored to earnedScore.
      const score = breachCount > 0 ? 0 : earnedScore;
      const percentage = totalMarks > 0 ? Number(((score / totalMarks) * 100).toFixed(1)) : 0;

      return {
        submissionId: sub.id,
        studentId: sub.studentId || student?.uid || "",
        studentName,
        studentEmail,
        quizId: sub.quizId,
        quizTitle,
        isQuizActive: quiz?.isActive,
        sectionIds: matchedSections.map(m => m.id),
        sectionList: matchedSections.length > 0 ? matchedSections.map(m => m.name) : ["Unassigned"],
        sectionNames: matchedSections.length > 0 ? matchedSections.map(m => m.name).join(", ") : "Unassigned",
        score,
        earnedScore,
        totalMarks,
        percentage,
        submittedAt: sub.submittedAt,
        violations,
        breachCount
      };
    });
  }, [filteredSubmissions, quizzes, allUsers, visibleSections, sections]);

  const filteredStudentMarksRows = useMemo(() => {
    return allStudentMarksRows.filter(row => {
      if (selectedSectionFilter !== "all" && !row.sectionIds.includes(selectedSectionFilter)) {
        return false;
      }
      if (selectedQuizFilter !== "all" && row.quizId !== selectedQuizFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = row.studentName.toLowerCase().includes(q);
        const matchesEmail = row.studentEmail.toLowerCase().includes(q);
        const matchesQuiz = row.quizTitle.toLowerCase().includes(q);
        const matchesSection = row.sectionNames.toLowerCase().includes(q);
        if (!matchesName && !matchesEmail && !matchesQuiz && !matchesSection) return false;
      }
      return true;
    });
  }, [allStudentMarksRows, selectedSectionFilter, selectedQuizFilter, searchQuery]);

  // Group filtered student rows so each unique student appears only once, with all their attempted quizzes
  const groupedStudentRows = useMemo(() => {
    const map = new Map<string, {
      studentKey: string;
      studentId: string;
      studentName: string;
      studentEmail: string;
      sectionIds: string[];
      sectionList: string[];
      quizAttempts: {
        quizId: string;
        quizTitle: string;
        isQuizActive?: boolean;
        score: number;
        totalMarks: number;
        percentage: number;
        submittedAt: number;
        submissionIds: string[];
        breachesCount: number;
      }[];
      allSubmissionIds: string[];
    }>();

    filteredStudentMarksRows.forEach(row => {
      const normalizedEmail = row.studentEmail && row.studentEmail !== "unknown@domain.com"
        ? row.studentEmail.trim().toLowerCase()
        : "";
      const studentKey = normalizedEmail || row.studentId || row.submissionId;

      if (!map.has(studentKey)) {
        map.set(studentKey, {
          studentKey,
          studentId: row.studentId,
          studentName: row.studentName,
          studentEmail: row.studentEmail,
          sectionIds: [...row.sectionIds],
          sectionList: [...row.sectionList],
          quizAttempts: [],
          allSubmissionIds: []
        });
      }

      const group = map.get(studentKey)!;
      group.allSubmissionIds.push(row.submissionId);

      row.sectionIds.forEach(secId => {
        if (!group.sectionIds.includes(secId)) {
          group.sectionIds.push(secId);
        }
      });
      row.sectionList.forEach(secName => {
        if (!group.sectionList.includes(secName)) {
          group.sectionList.push(secName);
        }
      });
      if (group.sectionList.length > 1 && group.sectionList.includes("Unassigned")) {
        group.sectionList = group.sectionList.filter(s => s !== "Unassigned");
      }

      const existingQuiz = group.quizAttempts.find(q => q.quizId === row.quizId);
      if (existingQuiz) {
        if (!existingQuiz.submissionIds.includes(row.submissionId)) {
          existingQuiz.submissionIds.push(row.submissionId);
        }
        existingQuiz.breachesCount = (existingQuiz.breachesCount || 0) + row.breachCount;
        if (row.score > existingQuiz.score || row.submittedAt > existingQuiz.submittedAt) {
          existingQuiz.score = Math.max(existingQuiz.score, row.score);
          existingQuiz.totalMarks = row.totalMarks;
          existingQuiz.percentage = existingQuiz.totalMarks > 0
            ? Number(((existingQuiz.score / existingQuiz.totalMarks) * 100).toFixed(1))
            : 0;
          existingQuiz.submittedAt = Math.max(existingQuiz.submittedAt, row.submittedAt);
        }
      } else {
        group.quizAttempts.push({
          quizId: row.quizId,
          quizTitle: row.quizTitle,
          isQuizActive: row.isQuizActive,
          score: row.score,
          totalMarks: row.totalMarks,
          percentage: row.percentage,
          submittedAt: row.submittedAt,
          submissionIds: [row.submissionId],
          breachesCount: row.breachCount
        });
      }
    });

    return Array.from(map.values());
  }, [filteredStudentMarksRows]);

  // Proctoring Breached Students (Grouped by student and quiz - ONLY A SINGLE ROW PER STUDENT!)
  const allBreachedStudentsList = useMemo(() => {
    const map = new Map<string, {
      id: string;
      studentKey: string;
      submissionId: string;
      studentId: string;
      studentName: string;
      studentEmail: string;
      sectionIds: string[];
      sectionList: string[];
      sectionNames: string;
      quizId: string;
      quizTitle: string;
      isQuizActive?: boolean;
      violations: { type: string; timestamp: number }[];
      breachCount: number;
      fullscreenCount: number;
      ctrlAltDeleteCount: number;
      score: number;
      earnedMarks: number;
      totalMarks: number;
      latestBreachTimestamp: number;
      submittedAt: number;
    }>();

    allStudentMarksRows.forEach(row => {
      if (!row.violations || row.violations.length === 0) return;

      const normalizedEmail = row.studentEmail && row.studentEmail !== "unknown@domain.com"
        ? row.studentEmail.trim().toLowerCase()
        : "";
      const studentKey = normalizedEmail || row.studentId || row.submissionId;
      const groupKey = `${studentKey}_${row.quizId}`;

      const fsCount = row.violations.filter(v => v.type.toLowerCase().includes("full")).length;
      const cadCount = row.violations.filter(v => v.type.toLowerCase().includes("ctrl") || v.type.toLowerCase().includes("delete")).length;
      const latestTs = row.violations.reduce((max, v) => Math.max(max, v.timestamp), row.submittedAt);

      if (!map.has(groupKey)) {
        map.set(groupKey, {
          id: groupKey,
          studentKey,
          submissionId: row.submissionId,
          studentId: row.studentId,
          studentName: row.studentName,
          studentEmail: row.studentEmail,
          sectionIds: [...row.sectionIds],
          sectionList: [...row.sectionList],
          sectionNames: row.sectionNames,
          quizId: row.quizId,
          quizTitle: row.quizTitle,
          isQuizActive: row.isQuizActive,
          violations: [...row.violations],
          breachCount: row.violations.length,
          fullscreenCount: fsCount,
          ctrlAltDeleteCount: cadCount,
          score: 0,
          earnedMarks: row.earnedScore ?? 0,
          totalMarks: row.totalMarks,
          latestBreachTimestamp: latestTs,
          submittedAt: row.submittedAt
        });
      } else {
        const existing = map.get(groupKey)!;
        existing.violations = [...existing.violations, ...row.violations];
        existing.breachCount = existing.violations.length;
        existing.fullscreenCount += fsCount;
        existing.ctrlAltDeleteCount += cadCount;
        existing.latestBreachTimestamp = Math.max(existing.latestBreachTimestamp, latestTs);
        existing.earnedMarks = Math.max(existing.earnedMarks, row.earnedScore ?? 0);
      }
    });

    const list = Array.from(map.values());
    list.sort((a, b) => b.latestBreachTimestamp - a.latestBreachTimestamp);
    return list;
  }, [allStudentMarksRows]);

  const filteredBreachedStudents = useMemo(() => {
    return allBreachedStudentsList.filter(b => {
      if (selectedSectionFilter !== "all" && !b.sectionIds.includes(selectedSectionFilter)) {
        return false;
      }
      if (selectedQuizFilter !== "all" && b.quizId !== selectedQuizFilter) {
        return false;
      }
      if (selectedBreachTypeFilter !== "all") {
        if (selectedBreachTypeFilter === "fullscreen" && b.fullscreenCount === 0) {
          return false;
        }
        if (selectedBreachTypeFilter === "ctrl_alt_delete" && b.ctrlAltDeleteCount === 0) {
          return false;
        }
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = b.studentName.toLowerCase().includes(q);
        const matchEmail = b.studentEmail.toLowerCase().includes(q);
        const matchQuiz = b.quizTitle.toLowerCase().includes(q);
        const matchSec = b.sectionNames.toLowerCase().includes(q);
        if (!matchName && !matchEmail && !matchQuiz && !matchSec) return false;
      }
      return true;
    });
  }, [allBreachedStudentsList, selectedSectionFilter, selectedQuizFilter, selectedBreachTypeFilter, searchQuery]);

  const totalBreachesCount = useMemo(() => {
    return allBreachedStudentsList.reduce((sum, b) => sum + b.breachCount, 0);
  }, [allBreachedStudentsList]);

  const fullscreenBreachesCount = useMemo(() => {
    return allBreachedStudentsList.reduce((sum, b) => sum + b.fullscreenCount, 0);
  }, [allBreachedStudentsList]);

  const ctrlAltDeleteBreachesCount = useMemo(() => {
    return allBreachedStudentsList.reduce((sum, b) => sum + b.ctrlAltDeleteCount, 0);
  }, [allBreachedStudentsList]);

  const studentsWithBreachesCount = allBreachedStudentsList.length;

  // Calculate Section Performance Averages (restricted to visibleSections)
  const getSectionAverages = () => {
    return visibleSections
      .map(sec => {
        const sectionStudents = allUsers.filter(u => 
          u.sections?.some(s => s === sec.id || s.trim().toLowerCase() === sec.name.trim().toLowerCase())
        );
        const studentUids = new Set(sectionStudents.map(u => u.uid));
        const studentEmails = new Set(sectionStudents.map(u => u.email.trim().toLowerCase()));

        const secSubmissions = filteredSubmissions.filter(sub => 
          (studentUids.has(sub.studentId) || 
           (sub.studentEmail && studentEmails.has(sub.studentEmail.trim().toLowerCase())))
        );

        const secStudentRows = allStudentMarksRows.filter(row => {
          const matchesSec = row.sectionIds.includes(sec.id);
          if (!matchesSec) return false;
          if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            return (
              row.studentName.toLowerCase().includes(q) ||
              row.studentEmail.toLowerCase().includes(q) ||
              row.quizTitle.toLowerCase().includes(q) ||
              sec.name.toLowerCase().includes(q)
            );
          }
          return true;
        });

        if (secSubmissions.length === 0) {
          return {
            sectionId: sec.id,
            sectionName: sec.name,
            averageScoreNormalised: 0,
            totalSubmissionsCount: 0,
            quizBreakdown: [],
            studentRows: secStudentRows
          };
        }

        let totalNormalisedSum = 0;
        let validSubCount = 0;
        const quizSumMap: Record<string, { title: string; isActive?: boolean; sum: number; count: number; totalMCQs: number }> = {};

        secSubmissions.forEach(sub => {
          const quiz = quizzes.find(q => q.id === sub.quizId);
          if (!quiz) return;

          const rawScore = sub.gradedScore !== undefined ? sub.gradedScore : (sub.score !== undefined ? sub.score : 0);
          const score = typeof rawScore === "number" ? rawScore : (Number(rawScore) || 0);
          const total = Number(sub.totalMCQs || quiz.questions.length || 10);

          const percentage = total > 0 ? (score / total) * 100 : 0;
          totalNormalisedSum += percentage;
          validSubCount++;

          if (!quizSumMap[sub.quizId]) {
            quizSumMap[sub.quizId] = {
              title: quiz.title,
              isActive: quiz.isActive,
              sum: 0,
              count: 0,
              totalMCQs: total
            };
          }
          quizSumMap[sub.quizId].sum += score;
          quizSumMap[sub.quizId].count += 1;
          quizSumMap[sub.quizId].totalMCQs = total;
        });

        const overallAvg = validSubCount > 0 ? Number((totalNormalisedSum / validSubCount).toFixed(1)) : 0;

        const breakdown = Object.entries(quizSumMap).map(([quizId, data]) => ({
          quizId,
          quizTitle: data.title,
          isActive: data.isActive,
          averagePoints: Number((data.sum / data.count).toFixed(1)),
          totalPoints: data.totalMCQs,
          percentage: Number(((data.sum / data.count) / (data.totalMCQs || 1) * 100).toFixed(1)),
          submissionsCount: data.count
        }));

        return {
          sectionId: sec.id,
          sectionName: sec.name,
          averageScoreNormalised: overallAvg,
          totalSubmissionsCount: validSubCount,
          quizBreakdown: breakdown,
          studentRows: secStudentRows
        };
      });
  };

  if (!isFaculty) {
    return (
      <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl p-10 text-center max-w-lg mx-auto my-12">
        <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center mx-auto mb-4">
          <ShieldAlert className="w-6 h-6 text-white" />
        </div>
        <h2 className="text-lg font-bold text-white uppercase">Restricted Access</h2>
        <p className="text-xs text-neutral-400 mt-2">
          Average & Submission Analytics is restricted to faculty professors and administrative personnel only.
        </p>
      </div>
    );
  }

  const sectionAverages = getSectionAverages();

  // Metrics KPI calculations
  const totalSubmissionsMonitored = filteredSubmissions.length;
  const uniqueStudentsEvaluated = new Set(
    allStudentMarksRows.map(r => r.studentEmail.toLowerCase() || r.studentId)
  ).size;
  const validAvgList = sectionAverages.filter(s => s.totalSubmissionsCount > 0);
  const overallAvgScore = validAvgList.length > 0
    ? Math.round(validAvgList.reduce((acc, s) => acc + s.averageScoreNormalised, 0) / validAvgList.length)
    : 0;

  const openExcelExportModal = () => {
    setExportQuizFilter(selectedQuizFilter || "all");
    setExportSectionFilter(selectedSectionFilter || "all");
    setExportIntegrityFilter("all");
    setIsExcelExportOpen(true);
  };

  const excelExportMatchedRows = useMemo(() => {
    return allStudentMarksRows.filter(row => {
      if (exportQuizFilter !== "all" && row.quizId !== exportQuizFilter) {
        return false;
      }
      if (exportSectionFilter !== "all") {
        if (exportSectionFilter === "__unassigned__") {
          if (row.sectionIds.length > 0) return false;
        } else if (!row.sectionIds.includes(exportSectionFilter)) {
          return false;
        }
      }
      if (exportIntegrityFilter === "clean" && row.breachCount > 0) {
        return false;
      }
      if (exportIntegrityFilter === "flagged" && row.breachCount === 0) {
        return false;
      }
      return true;
    });
  }, [allStudentMarksRows, exportQuizFilter, exportSectionFilter, exportIntegrityFilter]);

  const excelExportPreview = useMemo(() => {
    const total = excelExportMatchedRows.length;
    const uniqueStudents = new Set(
      excelExportMatchedRows.map(r => (r.studentEmail || r.studentId || r.submissionId).trim().toLowerCase())
    ).size;
    const avgPct = total > 0
      ? Number((excelExportMatchedRows.reduce((sum, r) => sum + r.percentage, 0) / total).toFixed(1))
      : 0;
    const flagged = excelExportMatchedRows.filter(r => r.breachCount > 0).length;
    return { total, uniqueStudents, avgPct, flagged };
  }, [excelExportMatchedRows]);

  const handleDownloadExcelReport = () => {
    const quizLabel =
      exportQuizFilter === "all"
        ? "All_Quizzes"
        : quizzes.find(q => q.id === exportQuizFilter)?.title || "Selected_Quiz";

    const sectionLabel =
      exportSectionFilter === "all"
        ? "All_Sections"
        : exportSectionFilter === "__unassigned__"
        ? "Unassigned"
        : visibleSections.find(s => s.id === exportSectionFilter)?.name || "Selected_Section";

    const integrityLabel =
      exportIntegrityFilter === "clean"
        ? "Clean Submissions Only"
        : exportIntegrityFilter === "flagged"
        ? "Flagged Submissions Only"
        : "All Submissions";

    downloadFilteredQuizExcelReport({
      rows: excelExportMatchedRows,
      quizLabel,
      sectionLabel,
      integrityLabel
    });

    setIsExcelExportOpen(false);
    showToast(`Downloaded Excel report (${excelExportMatchedRows.length} submission${excelExportMatchedRows.length === 1 ? "" : "s"}).`);
  };

  return (
    <div id="average-cheating-analytics-container" className="space-y-8 animate-in fade-in duration-300 max-w-7xl mx-auto">
      {/* Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-6 right-6 z-50 px-5 py-3.5 rounded-xl border border-neutral-700 bg-neutral-900 text-white shadow-2xl flex items-center gap-3"
          >
            {toastMessage.type === "success" ? (
              <CheckCircle2 className="w-5 h-5 text-white flex-shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-neutral-400 flex-shrink-0" />
            )}
            <span className="text-xs font-semibold">{toastMessage.text}</span>
            <button onClick={() => setToastMessage(null)} className="ml-2 text-neutral-400 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-neutral-800 pb-6">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-white/10 text-white rounded-2xl border border-white/20 shadow-lg">
            <BarChart3 className="w-6 h-6 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-2xl font-black tracking-tight text-white uppercase">
                Average & <span className="text-neutral-400">Submission Reset</span>
              </h2>
              {isSuperAdmin ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/10 text-white border border-white/20">
                  <Crown className="w-3 h-3 text-white" />
                  Super Admin View (All Sections)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/10 text-white border border-white/20">
                  <Layers className="w-3 h-3 text-white" />
                  Created Sections Scope ({visibleSections.length})
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-400 mt-0.5">
              {isSuperAdmin 
                ? "Full institutional audit: All section averages, line-by-line student marks & submission reset controls"
                : "Section score averages, line-by-line student marks & submission reset controls for your sections"}
            </p>
          </div>
        </div>
      </div>

      {/* Notice if admin has not created any sections yet */}
      {!isSuperAdmin && visibleSections.length === 0 && !loading && (
        <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl p-6 text-center space-y-3">
          <div className="w-10 h-10 rounded-xl bg-neutral-800 border border-neutral-700 flex items-center justify-center mx-auto text-white">
            <Layers className="w-5 h-5 text-white" />
          </div>
          <h4 className="text-sm font-bold text-white">No Created Sections Found</h4>
          <p className="text-xs text-neutral-400 max-w-md mx-auto">
            You can only view averages and student submissions for sections you have created. Create an academic section in your Admin Dashboard to start monitoring records.
          </p>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-neutral-900/70 border border-neutral-800 rounded-2xl p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider">Total Submissions</p>
            <FileText className="w-4 h-4 text-neutral-400" />
          </div>
          <p className="text-2xl font-black text-white mt-2">{totalSubmissionsMonitored}</p>
          <p className="text-[10px] text-neutral-500 mt-1">Line-by-line student marks</p>
        </div>

        <div className="bg-neutral-900/70 border border-neutral-800 rounded-2xl p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider">Students Evaluated</p>
            <Users className="w-4 h-4 text-white" />
          </div>
          <p className="text-2xl font-black text-white mt-2">{uniqueStudentsEvaluated}</p>
          <p className="text-[10px] text-neutral-500 mt-1">Candidates with recorded marks</p>
        </div>

        <div className="bg-neutral-900/70 border border-neutral-800 rounded-2xl p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider">Average Class Score</p>
            <TrendingUp className="w-4 h-4 text-white" />
          </div>
          <p className="text-2xl font-black text-white mt-2">{overallAvgScore}%</p>
          <p className="text-[10px] text-neutral-500 mt-1">Normalised across sections</p>
        </div>

        <div className="bg-neutral-900/70 border border-neutral-800 rounded-2xl p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider">Sections Tracked</p>
            <Layers className="w-4 h-4 text-white" />
          </div>
          <p className="text-2xl font-black text-white mt-2">{visibleSections.length}</p>
          <p className="text-[10px] text-neutral-500 mt-1">
            {isSuperAdmin ? "All institutional sections" : "Your created sections"}
          </p>
        </div>
      </div>

      {/* Search & Tab Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-neutral-900/60 border border-neutral-800 p-3 rounded-2xl">
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-black/60 rounded-xl border border-neutral-800">
          <button
            onClick={() => setActiveViewTab("averages")}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeViewTab === "averages"
                ? "bg-white text-black shadow-md font-bold"
                : "text-neutral-400 hover:text-white"
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            Section Averages ({sectionAverages.length})
          </button>
          <button
            onClick={() => setActiveViewTab("submissions")}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeViewTab === "submissions"
                ? "bg-white text-black shadow-md font-bold"
                : "text-neutral-400 hover:text-white"
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Student Marks & Reset ({allStudentMarksRows.length})
          </button>
          <button
            onClick={() => setActiveViewTab("breaches")}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeViewTab === "breaches"
                ? "bg-white text-black shadow-md font-bold"
                : "text-neutral-400 hover:text-white"
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Security Breaches</span>
            {totalBreachesCount > 0 ? (
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold leading-none ${
                activeViewTab === "breaches" ? "bg-black text-white" : "bg-red-500/20 text-red-400 border border-red-500/30"
              }`}>
                {totalBreachesCount}
              </span>
            ) : (
              <span className="text-[10px] font-mono opacity-60">({totalBreachesCount})</span>
            )}
          </button>
          <button
            type="button"
            id="btn-open-quiz-excel-export"
            onClick={openExcelExportModal}
            className="px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-all flex items-center gap-1.5 cursor-pointer bg-emerald-500 hover:bg-emerald-400 text-black shadow-sm"
            title="Download filtered quiz report as Excel (.xlsx)"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Excel</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-grow sm:justify-end">
          {(activeViewTab === "submissions" || activeViewTab === "breaches") && (
            <>
              <select
                value={selectedSectionFilter}
                onChange={(e) => setSelectedSectionFilter(e.target.value)}
                className="bg-black border border-neutral-800 rounded-xl px-3 py-2 text-xs text-neutral-200 focus:outline-none focus:border-white cursor-pointer"
              >
                <option value="all">All Sections ({visibleSections.length})</option>
                {visibleSections.map(sec => (
                  <option key={sec.id} value={sec.id}>
                    {sec.name}
                  </option>
                ))}
              </select>

              <select
                value={selectedQuizFilter}
                onChange={(e) => setSelectedQuizFilter(e.target.value)}
                className="bg-black border border-neutral-800 rounded-xl px-3 py-2 text-xs text-neutral-200 focus:outline-none focus:border-white cursor-pointer max-w-[180px]"
              >
                <option value="all">All Quizzes ({quizzes.length})</option>
                {quizzes.map(q => (
                  <option key={q.id} value={q.id}>
                    {q.title}
                  </option>
                ))}
              </select>

              {activeViewTab === "breaches" && (
                <select
                  value={selectedBreachTypeFilter}
                  onChange={(e) => setSelectedBreachTypeFilter(e.target.value)}
                  className="bg-black border border-neutral-800 rounded-xl px-3 py-2 text-xs text-neutral-200 focus:outline-none focus:border-white cursor-pointer"
                >
                  <option value="all">All Breach Events ({totalBreachesCount})</option>
                  <option value="fullscreen">Full Screen Exits ({fullscreenBreachesCount})</option>
                  <option value="ctrl_alt_delete">Ctrl+Alt+Delete ({ctrlAltDeleteBreachesCount})</option>
                </select>
              )}
            </>
          )}

          <div className="relative flex-grow sm:max-w-xs">
            <Search className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search student name, email, quiz..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-black border border-neutral-800 rounded-xl pl-9 pr-4 py-2 text-xs text-neutral-200 placeholder-neutral-500 focus:outline-none focus:border-white transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-300"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content Layout */}
      <div className="space-y-6">
        
        {/* SECTION 1: SECTION PERFORMANCE AVERAGES */}
        {activeViewTab === "averages" && (
          <div className="space-y-6">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-white" />
                <h3 className="text-base font-bold text-white uppercase tracking-tight">
                  Section Performance Averages
                </h3>
              </div>
              <span className="text-[11px] text-neutral-400 font-mono">
                {sectionAverages.length} Sections
              </span>
            </div>

            {sectionAverages.length === 0 ? (
              <div className="bg-neutral-900/40 border border-neutral-800 p-8 rounded-2xl text-center text-neutral-500">
                {!isSuperAdmin && visibleSections.length === 0
                  ? "You have not created any sections yet. Create a section to view performance averages."
                  : "No section assignment records found."}
              </div>
            ) : (
              <div className="space-y-4">
                {sectionAverages.map((secAvg) => (
                  <div 
                    key={secAvg.sectionId} 
                    className="bg-neutral-900/70 border border-neutral-800 hover:border-neutral-700 rounded-2xl p-5 space-y-4 transition-all shadow-sm"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-bold text-white text-sm">{secAvg.sectionName}</h4>
                        <p className="text-[11px] text-neutral-400 font-mono mt-0.5">
                          {secAvg.totalSubmissionsCount} submission{secAvg.totalSubmissionsCount === 1 ? "" : "s"} evaluated
                        </p>
                      </div>
                      <div className="flex flex-col items-end">
                        <span className="text-[10px] text-neutral-400 font-mono uppercase font-bold">Section Avg</span>
                        <span className="text-2xl font-black text-white font-mono">
                          {secAvg.averageScoreNormalised}%
                        </span>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full bg-neutral-950 rounded-full h-2.5 overflow-hidden border border-neutral-800">
                      <div
                        className="h-full rounded-full transition-all duration-700 bg-white"
                        style={{ width: `${Math.min(secAvg.averageScoreNormalised, 100)}%` }}
                      />
                    </div>

                    {/* Protocol Breakdown */}
                    {secAvg.quizBreakdown.length > 0 && (
                      <div className="pt-3 space-y-2 border-t border-neutral-800">
                        <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest block mb-1">
                          Breakdown Per Protocol
                        </p>
                        <div className="space-y-1.5 font-mono text-[11px]">
                          {secAvg.quizBreakdown.map((qb) => (
                            <div 
                              key={qb.quizId} 
                              className="flex justify-between items-center bg-black/60 px-3 py-2 rounded-xl border border-neutral-800"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="truncate max-w-[200px] text-neutral-200 font-sans font-medium">
                                  {qb.quizTitle}
                                </span>
                                {qb.isActive ? (
                                  <span className="text-[9px] font-mono font-bold bg-white/10 text-white border border-white/20 px-1.5 py-0.5 rounded shrink-0">
                                    LIVE
                                  </span>
                                ) : (
                                  <span className="text-[9px] font-mono font-bold bg-neutral-800 text-neutral-400 border border-neutral-700 px-1.5 py-0.5 rounded shrink-0">
                                    Stand Down
                                  </span>
                                )}
                              </div>
                              <span className="font-mono text-white font-bold ml-2 shrink-0">
                                {qb.averagePoints} / {qb.totalPoints} pts ({qb.percentage}%)
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* SECTION 2: ALL STUDENTS MARKS LINE BY LINE & RESET SUBMISSION */}
        {activeViewTab === "submissions" && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-neutral-800">
              <div className="flex items-center gap-2">
                <RefreshCw className="w-5 h-5 text-white" />
                <h3 className="text-base font-bold text-white uppercase tracking-tight">
                  All Students Marks & Reset Submission (Line by Line)
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-white font-mono font-bold bg-white/10 px-2.5 py-1 rounded-full border border-white/20">
                  {groupedStudentRows.length} Student{groupedStudentRows.length === 1 ? "" : "s"} ({filteredStudentMarksRows.length} Submission{filteredStudentMarksRows.length === 1 ? "" : "s"})
                </span>

                {filteredStudentMarksRows.length > 0 && (
                  isConfirmingBulkReset ? (
                    <div className="inline-flex items-center gap-1.5 bg-neutral-900 border border-neutral-700 px-2.5 py-1 rounded-xl">
                      <span className="text-[10px] font-bold text-white uppercase mr-1">
                        Reset all {filteredStudentMarksRows.length}?
                      </span>
                      <button
                        onClick={() => handleBulkResetSubmissions(filteredStudentMarksRows.map(r => r.submissionId))}
                        disabled={isResettingBulk}
                        className="px-2.5 py-1 bg-white hover:bg-neutral-200 text-black rounded-lg text-[10px] font-bold transition-colors cursor-pointer"
                      >
                        {isResettingBulk ? "Resetting..." : "Yes, Reset All"}
                      </button>
                      <button
                        onClick={() => setIsConfirmingBulkReset(false)}
                        className="px-2 py-1 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-lg text-[10px] font-bold border border-neutral-700 transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setIsConfirmingBulkReset(true)}
                      className="px-3 py-1 bg-neutral-800 hover:bg-white text-neutral-200 hover:text-black text-[11px] font-bold rounded-xl border border-neutral-700 hover:border-white transition-all inline-flex items-center gap-1.5 cursor-pointer"
                      title="Reset all currently filtered student submissions"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Reset All Displayed ({filteredStudentMarksRows.length})</span>
                    </button>
                  )
                )}
              </div>
            </div>

            {groupedStudentRows.length === 0 ? (
              <div className="bg-neutral-900/40 border border-neutral-800 p-8 rounded-2xl text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center mx-auto text-white">
                  <FileText className="w-6 h-6" />
                </div>
                <h4 className="text-sm font-bold text-white">No Student Submissions Found</h4>
                <p className="text-xs text-neutral-400 max-w-sm mx-auto">
                  {!isSuperAdmin && visibleSections.length === 0
                    ? "No created sections to monitor. Create a section to view student marks and reset submissions."
                    : "No student submissions match your current section, quiz, or search filter."}
                </p>
              </div>
            ) : (
              <div className="bg-neutral-900/70 border border-neutral-800 rounded-2xl overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[920px] text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-neutral-800 bg-black/60 text-[10px] uppercase font-bold text-neutral-400 tracking-wider">
                        <th className="py-3.5 px-4 w-12">#</th>
                        <th className="py-3.5 px-4 min-w-[180px]">Student Name & Email</th>
                        <th className="py-3.5 px-4 min-w-[160px]">Section</th>
                        <th className="py-3.5 px-4 min-w-[180px]">Assessment / Quiz</th>
                        <th className="py-3.5 px-4 whitespace-nowrap">Marks Obtained</th>
                        <th className="py-3.5 px-4 whitespace-nowrap">Submitted At</th>
                        <th className="py-3.5 px-4 text-right whitespace-nowrap">Reset Submission</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-800">
                      {groupedStudentRows.map((group, idx) => (
                        <tr key={group.studentKey} className="hover:bg-neutral-800/30 transition-colors">
                          <td className="py-3.5 px-4 font-mono text-xs text-neutral-500 align-middle">
                            {idx + 1}
                          </td>
                          <td className="py-3.5 px-4 align-middle">
                            <p className="font-bold text-white text-xs leading-snug">{group.studentName}</p>
                            <p className="text-[10px] text-neutral-400 font-mono mt-0.5 break-all">{group.studentEmail}</p>
                          </td>
                          <td className="py-3.5 px-4 align-middle">
                            <div className="flex flex-wrap items-center gap-1.5 max-w-[240px]">
                              {group.sectionList.map((secName, sIdx) => (
                                <span
                                  key={`${group.studentKey}-sec-${sIdx}`}
                                  className="inline-flex items-center px-2.5 py-1 bg-neutral-800 text-neutral-200 rounded-lg text-[10px] leading-tight font-bold border border-neutral-700 whitespace-nowrap"
                                >
                                  {secName}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 align-middle">
                            <div className="flex flex-col gap-2">
                              {group.quizAttempts.map((attempt) => (
                                <div key={`${group.studentKey}-quiz-${attempt.quizId}`} className="flex flex-wrap items-center gap-2 min-h-[24px]">
                                  <span className="font-semibold text-white leading-snug">{attempt.quizTitle}</span>
                                  {attempt.isQuizActive ? (
                                    <span className="inline-flex items-center text-[9px] font-mono font-bold bg-white/10 text-white border border-white/20 px-1.5 py-0.5 rounded shrink-0">
                                      LIVE
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center text-[9px] font-mono font-bold bg-neutral-800 text-neutral-400 border border-neutral-700 px-1.5 py-0.5 rounded shrink-0">
                                      Stand Down
                                    </span>
                                  )}
                                  {attempt.breachesCount > 0 && (
                                    <button
                                      onClick={() => setActiveViewTab("breaches")}
                                      className="inline-flex items-center gap-1 text-[9px] font-mono font-bold bg-red-500/15 text-red-400 border border-red-500/30 px-1.5 py-0.5 rounded hover:bg-red-500/25 transition-colors cursor-pointer"
                                      title="Click to view breach incidents"
                                    >
                                      <ShieldAlert className="w-2.5 h-2.5 text-red-400" />
                                      {attempt.breachesCount} breach{attempt.breachesCount === 1 ? "" : "es"}
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap align-middle">
                            <div className="flex flex-col gap-2">
                              {group.quizAttempts.map((attempt) => (
                                <div key={`${group.studentKey}-marks-${attempt.quizId}`} className="flex items-center gap-2 min-h-[24px]">
                                  <span className="font-mono font-black text-white text-xs">
                                    {attempt.score} / {attempt.totalMarks} Marks
                                  </span>
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-white/10 text-white border border-white/20">
                                    {attempt.percentage}%
                                  </span>
                                </div>
                              ))}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-mono text-[11px] text-neutral-400 whitespace-nowrap align-middle">
                            <div className="flex flex-col gap-2">
                              {group.quizAttempts.map((attempt) => (
                                <div key={`${group.studentKey}-date-${attempt.quizId}`} className="flex items-center gap-1.5 min-h-[24px]">
                                  <span>{safeFormatDate(attempt.submittedAt, "MMM d, yyyy h:mm a")}</span>
                                  <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-white/10 text-white border border-white/20" title="Submitted through Exam App">
                                    [App]
                                  </span>
                                </div>
                              ))}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap align-middle">
                            {resettingStudentKey === group.studentKey ? (
                              <div className="inline-flex flex-col items-end gap-2 bg-neutral-950 border border-neutral-700 p-2.5 rounded-xl min-w-[230px] shadow-xl">
                                <div className="flex items-center justify-between w-full gap-3 border-b border-neutral-800 pb-1.5">
                                  <span className="text-[10px] font-bold text-neutral-300 uppercase tracking-wider">
                                    Select Quiz to Reset
                                  </span>
                                  <button
                                    onClick={() => setResettingStudentKey(null)}
                                    className="text-neutral-400 hover:text-white text-[10px] font-bold cursor-pointer inline-flex items-center gap-0.5"
                                  >
                                    <X className="w-3 h-3" />
                                    Cancel
                                  </button>
                                </div>
                                <div className="flex flex-col gap-1.5 w-full">
                                  {group.quizAttempts.map((attempt) => {
                                    const actionKey = `${group.studentKey}_${attempt.quizId}`;
                                    const isBusy = isResettingQuizKey === actionKey;
                                    return (
                                      <button
                                        key={`${group.studentKey}-reset-${attempt.quizId}`}
                                        onClick={() => handleResetStudentQuiz(
                                          group.studentKey,
                                          attempt.quizId,
                                          attempt.quizTitle,
                                          attempt.submissionIds
                                        )}
                                        disabled={isBusy}
                                        className="w-full px-3 py-1.5 bg-white hover:bg-neutral-200 text-black rounded-lg text-xs font-bold transition-all flex items-center justify-between gap-2 cursor-pointer"
                                        title={`Reset submission for ${attempt.quizTitle}`}
                                      >
                                        <span className="truncate max-w-[140px] text-left">
                                          {attempt.quizTitle}
                                        </span>
                                        <span className="text-[10px] font-mono bg-black/15 px-1.5 py-0.5 rounded shrink-0">
                                          {isBusy ? "Resetting..." : `${attempt.score}/${attempt.totalMarks} • Reset`}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            ) : (
                              <button
                                onClick={() => setResettingStudentKey(group.studentKey)}
                                className="px-3.5 py-1.5 bg-white hover:bg-neutral-200 text-black rounded-xl text-xs font-bold border border-white transition-all inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
                                title="Select which quiz submission to reset for this student"
                              >
                                <RefreshCw className="w-3.5 h-3.5 text-black" />
                                <span>Reset Submission</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* SECTION 3: SECURITY BREACHES */}
        {activeViewTab === "breaches" && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-neutral-800">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-white" />
                <h3 className="text-base font-bold text-white uppercase tracking-tight">
                  Proctoring Breaches Log
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-white font-mono font-bold bg-white/10 px-2.5 py-1 rounded-full border border-white/20">
                  {filteredBreachedStudents.length} Student{filteredBreachedStudents.length === 1 ? "" : "s"} Flagged ({totalBreachesCount} Total Incident{totalBreachesCount === 1 ? "" : "s"})
                </span>
              </div>
            </div>

            {/* Breach Policy Info Card */}
            <div className="bg-neutral-900/60 border border-neutral-800 p-4 rounded-2xl flex items-start gap-3">
              <ShieldAlert className="w-4 h-4 text-white shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-xs text-neutral-300 leading-relaxed font-sans">
                  <strong className="text-white uppercase tracking-wider font-mono mr-1">Proctoring Enforcement & Penalty Policy:</strong>
                  Security breaches are recorded only when a candidate <strong>exits full screen mode</strong> or invokes the <strong>Ctrl+Alt+Delete</strong> keyboard interrupt.
                  While breaches exist, marks are held at <strong>0</strong>. Clicking <strong>Clear Breach</strong> opens a confirmation screen to remove violations and restore the student's earned marks.
                </p>
              </div>
            </div>

            {/* Breaches Mini KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-neutral-900/70 border border-neutral-800 rounded-xl p-3.5">
                <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider">Total Breaches</p>
                <p className="text-xl font-black text-white mt-1 font-mono">{totalBreachesCount}</p>
                <p className="text-[9px] text-neutral-500 mt-0.5">Recorded violations</p>
              </div>
              <div className="bg-neutral-900/70 border border-neutral-800 rounded-xl p-3.5">
                <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider">Flagged Students</p>
                <p className="text-xl font-black text-white mt-1 font-mono">{studentsWithBreachesCount}</p>
                <p className="text-[9px] text-neutral-500 mt-0.5">Single row per candidate</p>
              </div>
              <div className="bg-neutral-900/70 border border-neutral-800 rounded-xl p-3.5">
                <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider">Full Screen Exits</p>
                <p className="text-xl font-black text-white mt-1 font-mono">{fullscreenBreachesCount}</p>
                <p className="text-[9px] text-neutral-500 mt-0.5">Terminal exit incidents</p>
              </div>
              <div className="bg-neutral-900/70 border border-neutral-800 rounded-xl p-3.5">
                <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider">Ctrl+Alt+Delete</p>
                <p className="text-xl font-black text-white mt-1 font-mono">{ctrlAltDeleteBreachesCount}</p>
                <p className="text-[9px] text-neutral-500 mt-0.5">Shortcut interrupts</p>
              </div>
            </div>

            {/* Breaches Table (Single row per student!) */}
            {filteredBreachedStudents.length === 0 ? (
              <div className="bg-neutral-900/40 border border-neutral-800 p-10 rounded-2xl text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center mx-auto text-white">
                  <ShieldCheck className="w-6 h-6 text-white" />
                </div>
                <h4 className="text-sm font-bold text-white">No Security Breaches Recorded</h4>
                <p className="text-xs text-neutral-400 max-w-sm mx-auto">
                  {allBreachedStudentsList.length === 0
                    ? "All student sessions are operating with full integrity. Only full screen exits and Ctrl+Alt+Delete shortcuts are logged as breaches."
                    : "No student breaches match your current section, quiz, or breach type filters."}
                </p>
              </div>
            ) : (
              <div className="bg-neutral-900/70 border border-neutral-800 rounded-2xl overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[960px] text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-neutral-800 bg-black/60 text-[10px] uppercase font-bold text-neutral-400 tracking-wider">
                        <th className="py-3.5 px-4 w-12">#</th>
                        <th className="py-3.5 px-4 min-w-[180px]">Student Name & Registration</th>
                        <th className="py-3.5 px-4 min-w-[140px]">Section</th>
                        <th className="py-3.5 px-4 min-w-[180px]">Assessment / Quiz</th>
                        <th className="py-3.5 px-4 min-w-[220px]">Logged Breaches</th>
                        <th className="py-3.5 px-4 min-w-[150px] whitespace-nowrap">Marks Status</th>
                        <th className="py-3.5 px-4 text-right whitespace-nowrap">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-800">
                      {filteredBreachedStudents.map((breach, idx) => {
                        const isClearing = isClearingBreachesKey === breach.submissionId;
                        const isResetting = isResettingQuizKey === `${breach.studentId}_${breach.quizId}`;

                        return (
                          <tr key={breach.id} className="hover:bg-neutral-800/30 transition-colors">
                            <td className="py-3.5 px-4 font-mono text-xs text-neutral-500 align-middle">
                              {idx + 1}
                            </td>
                            <td className="py-3.5 px-4 align-middle">
                              <p className="font-bold text-white text-xs leading-snug">{breach.studentName}</p>
                              <p className="text-[10px] text-neutral-400 font-mono mt-0.5 break-all">{breach.studentEmail}</p>
                            </td>
                            <td className="py-3.5 px-4 align-middle">
                              <div className="flex flex-wrap items-center gap-1.5 max-w-[200px]">
                                {breach.sectionList.map((secName, sIdx) => (
                                  <span
                                    key={`${breach.id}-sec-${sIdx}`}
                                    className="inline-flex items-center px-2 py-0.5 bg-neutral-800 text-neutral-200 rounded-lg text-[10px] font-bold border border-neutral-700 whitespace-nowrap"
                                  >
                                    {secName}
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 align-middle">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-white leading-snug">{breach.quizTitle}</span>
                                {breach.isQuizActive ? (
                                  <span className="text-[9px] font-mono font-bold bg-white/10 text-white border border-white/20 px-1.5 py-0.5 rounded shrink-0">
                                    LIVE
                                  </span>
                                ) : (
                                  <span className="text-[9px] font-mono font-bold bg-neutral-800 text-neutral-400 border border-neutral-700 px-1.5 py-0.5 rounded shrink-0">
                                    Stand Down
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 align-middle">
                              <div className="flex flex-col gap-1.5">
                                <div className="flex items-center gap-1.5">
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-red-500/15 text-red-400 border border-red-500/30">
                                    <ShieldAlert className="w-3 h-3 text-red-400" />
                                    {breach.breachCount} Incident{breach.breachCount === 1 ? "" : "s"}
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-1">
                                  {breach.fullscreenCount > 0 && (
                                    <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-neutral-800 text-neutral-300 border border-neutral-700">
                                      {breach.fullscreenCount}x Full Screen Exit
                                    </span>
                                  )}
                                  {breach.ctrlAltDeleteCount > 0 && (
                                    <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-neutral-800 text-neutral-300 border border-neutral-700">
                                      {breach.ctrlAltDeleteCount}x Ctrl+Alt+Delete
                                    </span>
                                  )}
                                </div>
                                <span className="text-[9px] text-neutral-500 font-mono">
                                  Latest: {safeFormatDate(breach.latestBreachTimestamp, "MMM d, h:mm a")}
                                </span>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                              <div className="flex flex-col">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-mono font-black text-red-400 text-xs">
                                    0 / {breach.totalMarks} Marks
                                  </span>
                                  <span className="text-[9px] font-bold text-red-400 bg-red-500/10 border border-red-500/20 px-1.5 py-0.5 rounded">
                                    Penalized
                                  </span>
                                </div>
                                <span className="text-[10px] text-neutral-400 mt-1">
                                  Earned: <strong className="text-white font-mono">{breach.earnedMarks}</strong> / {breach.totalMarks}
                                </span>
                                <span className="text-[9px] text-neutral-500 italic">
                                  (Restores upon clear)
                                </span>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap align-middle">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  onClick={() => setConfirmClearModalData({
                                    submissionId: breach.submissionId,
                                    studentId: breach.studentId,
                                    studentName: breach.studentName,
                                    studentEmail: breach.studentEmail,
                                    quizId: breach.quizId,
                                    quizTitle: breach.quizTitle,
                                    sectionNames: breach.sectionNames,
                                    totalBreaches: breach.breachCount,
                                    violations: breach.violations,
                                    earnedMarks: breach.earnedMarks,
                                    totalMarks: breach.totalMarks
                                  })}
                                  disabled={isClearing}
                                  className="px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 hover:text-white rounded-xl text-xs font-bold border border-neutral-700 transition-colors cursor-pointer inline-flex items-center gap-1.5 shadow-sm"
                                  title="Open confirmation box to clear breaches and restore earned marks"
                                >
                                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                                  <span>Clear Breach</span>
                                </button>
                                <button
                                  onClick={() => setViewingBreachDetails(breach)}
                                  className="px-3.5 py-1.5 bg-white hover:bg-neutral-200 text-black rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer inline-flex items-center gap-1.5 border border-white"
                                  title="View security breach audit log and detailed incident breakdown"
                                >
                                  <Eye className="w-3.5 h-3.5 text-black" />
                                  <span>View Details</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* DETAILED SECURITY BREACH FORENSIC INVESTIGATION MODAL */}
        {viewingBreachDetails && (
          <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
            <div className="bg-neutral-950 border border-neutral-800 rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">
              {/* Fixed Header */}
              <div className="flex items-center justify-between border-b border-neutral-800/80 px-5 py-3.5 bg-neutral-950 shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-400 shrink-0 shadow-sm">
                    <ShieldAlert className="w-4 h-4 text-red-400" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-black text-white uppercase tracking-tight">Security Breach Details</h3>
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-red-500/15 text-red-400 border border-red-500/30">
                        {viewingBreachDetails.breachCount} Incident{viewingBreachDetails.breachCount === 1 ? "" : "s"}
                      </span>
                    </div>
                    <p className="text-[10px] text-neutral-400">Proctoring integrity audit log & timestamped infractions</p>
                  </div>
                </div>
                <button
                  onClick={() => setViewingBreachDetails(null)}
                  className="text-neutral-400 hover:text-white p-1 rounded-lg hover:bg-neutral-900 border border-transparent hover:border-neutral-800 transition-all cursor-pointer"
                  title="Close inspection"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Modal Content */}
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">
                {/* Student & Assessment Context */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-neutral-900/60 border border-neutral-800 rounded-xl p-3 text-xs">
                  <div className="space-y-0.5">
                    <span className="text-[9px] uppercase font-bold text-neutral-400 tracking-wider">Candidate</span>
                    <p className="text-xs font-bold text-white leading-tight">
                      {viewingBreachDetails.studentName}
                    </p>
                    <p className="text-[10px] text-neutral-400 font-mono break-all">{viewingBreachDetails.studentEmail}</p>
                    <div className="pt-0.5 flex flex-wrap gap-1">
                      {viewingBreachDetails.sectionList.map((sec, idx) => (
                        <span key={idx} className="px-1.5 py-0.5 rounded bg-neutral-800 text-neutral-300 font-mono text-[9px] border border-neutral-700">
                          {sec}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-0.5 sm:border-l sm:border-neutral-800/80 sm:pl-3">
                    <span className="text-[9px] uppercase font-bold text-neutral-400 tracking-wider">Assessment Context</span>
                    <p className="text-xs font-bold text-white flex items-center gap-1.5 leading-tight">
                      <span className="truncate max-w-[180px]">{viewingBreachDetails.quizTitle}</span>
                      {viewingBreachDetails.isQuizActive ? (
                        <span className="text-[8px] font-mono font-bold bg-white/10 text-white border border-white/20 px-1 py-0.2 rounded shrink-0">
                          LIVE
                        </span>
                      ) : (
                        <span className="text-[8px] font-mono font-bold bg-neutral-800 text-neutral-400 border border-neutral-700 px-1 py-0.2 rounded shrink-0">
                          Stand Down
                        </span>
                      )}
                    </p>
                    <p className="text-[10px] text-neutral-400 flex items-center gap-1.5 flex-wrap">
                      <span>Submitted through app:</span>
                      <span className="text-neutral-200 font-mono">{safeFormatDate(viewingBreachDetails.submittedAt, "MMM d, h:mm a")}</span>
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-white/10 text-white border border-white/20">
                        [App]
                      </span>
                    </p>
                    <p className="text-[10px] text-neutral-400">
                      Latest Breach: <span className="text-red-400 font-mono">{safeFormatDate(viewingBreachDetails.latestBreachTimestamp, "MMM d, h:mm:ss a")}</span>
                    </p>
                  </div>
                </div>

                {/* Metric Breakdown Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="bg-neutral-900 border border-red-500/30 rounded-xl p-2.5 text-center">
                    <div className="flex items-center justify-center gap-1 text-red-400 mb-0.5">
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span className="text-[9px] uppercase font-bold tracking-wider">Total</span>
                    </div>
                    <p className="text-lg font-black text-red-400 font-mono">{viewingBreachDetails.breachCount}</p>
                    <p className="text-[9px] text-neutral-500">Breach Events</p>
                  </div>

                  <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-2.5 text-center">
                    <div className="flex items-center justify-center gap-1 text-neutral-300 mb-0.5">
                      <Maximize2 className="w-3.5 h-3.5 text-amber-400" />
                      <span className="text-[9px] uppercase font-bold tracking-wider">Fullscreen</span>
                    </div>
                    <p className="text-lg font-black text-white font-mono">{viewingBreachDetails.fullscreenCount}</p>
                    <p className="text-[9px] text-neutral-500">Window Exits</p>
                  </div>

                  <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-2.5 text-center">
                    <div className="flex items-center justify-center gap-1 text-neutral-300 mb-0.5">
                      <Keyboard className="w-3.5 h-3.5 text-red-400" />
                      <span className="text-[9px] uppercase font-bold tracking-wider">Ctrl+Alt+Del</span>
                    </div>
                    <p className="text-lg font-black text-white font-mono">{viewingBreachDetails.ctrlAltDeleteCount}</p>
                    <p className="text-[9px] text-neutral-500">Key Interrupts</p>
                  </div>

                  <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-2.5 text-center">
                    <div className="flex items-center justify-center gap-1 text-neutral-300 mb-0.5">
                      <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-[9px] uppercase font-bold tracking-wider">Marks</span>
                    </div>
                    <p className="text-lg font-black text-red-400 font-mono">0 <span className="text-[10px] text-neutral-500 font-normal">/ {viewingBreachDetails.totalMarks}</span></p>
                    <p className="text-[9px] text-emerald-400 font-medium">({viewingBreachDetails.earnedMarks} if cleared)</p>
                  </div>
                </div>

                {/* Timestamped Violations Audit Timeline */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-[11px] font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                      <Clock className="w-3 h-3 text-neutral-400" />
                      Chronological Violation Log ({viewingBreachDetails.violations.length})
                    </h4>
                    <span className="text-[9px] text-neutral-500 font-mono">Real-time telemetry</span>
                  </div>

                  <div className="border border-neutral-800 rounded-xl bg-neutral-900/40 overflow-hidden divide-y divide-neutral-800/80 max-h-48 overflow-y-auto">
                    {viewingBreachDetails.violations.length === 0 ? (
                      <div className="p-4 text-center text-xs text-neutral-500">
                        No specific violation records cataloged for this submission.
                      </div>
                    ) : (
                      viewingBreachDetails.violations.map((v, vIdx) => {
                        const isFs = v.type.toLowerCase().includes("full");
                        const isCad = v.type.toLowerCase().includes("ctrl") || v.type.toLowerCase().includes("delete");

                        return (
                          <div key={vIdx} className="p-2.5 flex items-start gap-2.5 hover:bg-neutral-900/80 transition-colors">
                            <div className="w-6 h-6 rounded-md bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400 shrink-0 font-mono text-[10px] font-bold mt-0.5">
                              #{vIdx + 1}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-1.5 flex-wrap">
                                <div className="flex items-center gap-1.5">
                                  {isFs ? (
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                      <Maximize2 className="w-2.5 h-2.5" />
                                      Full Screen Exit
                                    </span>
                                  ) : isCad ? (
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-red-500/15 text-red-400 border border-red-500/30">
                                      <Keyboard className="w-2.5 h-2.5" />
                                      Ctrl+Alt+Delete Pressed
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-neutral-800 text-neutral-300 border border-neutral-700">
                                      <AlertCircle className="w-2.5 h-2.5 text-red-400" />
                                      {v.type}
                                    </span>
                                  )}
                                  <span className="px-1 py-0.2 bg-red-500/10 text-red-400 border border-red-500/20 text-[8px] font-mono font-bold rounded uppercase">
                                    Critical
                                  </span>
                                </div>
                                <span className="font-mono text-[10px] text-neutral-400">
                                  {safeFormatDate(v.timestamp, "MMM d, h:mm:ss a")}
                                </span>
                              </div>
                              <p className="text-[11px] text-neutral-300 mt-0.5 leading-snug">
                                {isFs 
                                  ? "Candidate exited full screen mode or switched active window focus away from the test interface."
                                  : isCad
                                  ? "System interrupt shortcut detected. Candidate attempted to switch tasks or open system manager."
                                  : `Integrity event recorded: "${v.type}" during assessment.`}
                              </p>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Policy Enforced Alert Box */}
                <div className="bg-neutral-900 border border-neutral-800 p-2.5 rounded-xl flex items-start gap-2">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                  <div className="space-y-0.5 text-[10px]">
                    <p className="text-neutral-200 font-bold">Proctoring Enforcement Policy</p>
                    <p className="text-neutral-400 leading-snug">
                      Candidate marks are penalized to <strong className="text-red-400 font-mono">0 Marks</strong>. If the breach was an excused glitch, click <strong>"Clear Breaches & Restore Marks"</strong> to reinstate their earned score of <strong className="text-white font-mono">{viewingBreachDetails.earnedMarks} / {viewingBreachDetails.totalMarks}</strong>.
                    </p>
                  </div>
                </div>
              </div>

              {/* Fixed Footer */}
              <div className="flex items-center justify-between gap-2 px-5 py-3 border-t border-neutral-800/80 bg-neutral-950 shrink-0">
                <button
                  onClick={() => setViewingBreachDetails(null)}
                  className="px-3.5 py-1.5 bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white rounded-xl text-xs font-bold border border-neutral-800 transition-colors cursor-pointer"
                >
                  Close Inspection
                </button>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      const dataToClear = {
                        submissionId: viewingBreachDetails.submissionId,
                        studentId: viewingBreachDetails.studentId,
                        studentName: viewingBreachDetails.studentName,
                        studentEmail: viewingBreachDetails.studentEmail,
                        quizId: viewingBreachDetails.quizId,
                        quizTitle: viewingBreachDetails.quizTitle,
                        sectionNames: viewingBreachDetails.sectionNames,
                        totalBreaches: viewingBreachDetails.breachCount,
                        violations: viewingBreachDetails.violations,
                        earnedMarks: viewingBreachDetails.earnedMarks,
                        totalMarks: viewingBreachDetails.totalMarks
                      };
                      setViewingBreachDetails(null);
                      setConfirmClearModalData(dataToClear);
                    }}
                    className="px-3.5 py-1.5 bg-white hover:bg-neutral-200 text-black rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-1.5 cursor-pointer border border-white"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Clear Breaches & Restore Marks</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* CONFIRMATION BOX MODAL FOR CLEARING BREACHES */}
        {confirmClearModalData && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-neutral-950 border border-neutral-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in duration-150">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                    <ShieldAlert className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white">Confirm Clear Proctoring Breaches</h3>
                    <p className="text-xs text-neutral-400">Restore student marks and lift violation penalties</p>
                  </div>
                </div>
                <button
                  onClick={() => setConfirmClearModalData(null)}
                  className="text-neutral-500 hover:text-white p-1 rounded-lg hover:bg-neutral-800 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Student Details Card */}
              <div className="bg-neutral-900/80 border border-neutral-800 rounded-xl p-3.5 space-y-2 text-xs">
                <div className="flex justify-between items-center py-1 border-b border-neutral-800/60">
                  <span className="text-neutral-400 font-medium">Student Name:</span>
                  <span className="text-white font-bold">{confirmClearModalData.studentName}</span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-neutral-800/60">
                  <span className="text-neutral-400 font-medium">Registration / Email:</span>
                  <span className="text-neutral-200 font-mono text-[11px]">{confirmClearModalData.studentEmail}</span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-neutral-800/60">
                  <span className="text-neutral-400 font-medium">Section:</span>
                  <span className="text-neutral-200 font-medium">{confirmClearModalData.sectionNames}</span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-neutral-800/60">
                  <span className="text-neutral-400 font-medium">Quiz / Assessment:</span>
                  <span className="text-white font-semibold">{confirmClearModalData.quizTitle}</span>
                </div>
                <div className="flex justify-between items-center py-1">
                  <span className="text-neutral-400 font-medium">Recorded Breaches:</span>
                  <span className="text-red-400 font-mono font-bold bg-red-500/10 border border-red-500/20 px-2 py-0.5 rounded">
                    {confirmClearModalData.totalBreaches} Breach Incident{confirmClearModalData.totalBreaches === 1 ? "" : "s"}
                  </span>
                </div>
              </div>

              {/* Marks Impact Box */}
              <div className="bg-neutral-900 border border-neutral-700/80 rounded-xl p-4">
                <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider mb-2.5">Marks Impact Preview</p>
                <div className="grid grid-cols-2 gap-3 items-center">
                  <div className="bg-black/60 border border-red-500/30 rounded-xl p-3 text-center">
                    <span className="text-[10px] uppercase font-bold text-red-400 block mb-1">Current Marks</span>
                    <span className="text-2xl font-black text-red-400 font-mono">0</span>
                    <span className="text-neutral-500 text-xs font-mono"> / {confirmClearModalData.totalMarks}</span>
                    <p className="text-[10px] text-red-300 mt-1 font-medium">Breach Penalty (0 Marks)</p>
                  </div>
                  <div className="bg-black/60 border border-emerald-500/40 rounded-xl p-3 text-center">
                    <span className="text-[10px] uppercase font-bold text-emerald-400 block mb-1">Restored Marks</span>
                    <span className="text-2xl font-black text-emerald-400 font-mono">{confirmClearModalData.earnedMarks}</span>
                    <span className="text-neutral-500 text-xs font-mono"> / {confirmClearModalData.totalMarks}</span>
                    <p className="text-[10px] text-emerald-300 mt-1 font-medium">Candidate Will Receive</p>
                  </div>
                </div>
                <p className="text-[11px] text-neutral-400 mt-3 leading-relaxed">
                  Are you sure you want to clear proctoring breaches for <strong>{confirmClearModalData.studentName}</strong>?
                  When confirmed, their marks will be updated to their earned score of <strong>{confirmClearModalData.earnedMarks} / {confirmClearModalData.totalMarks}</strong>.
                  Otherwise, marks remain zero.
                </p>
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  onClick={() => setConfirmClearModalData(null)}
                  disabled={isClearingBreachesKey !== null}
                  className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white rounded-xl text-xs font-bold border border-neutral-700 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirmClearBreaches}
                  disabled={isClearingBreachesKey !== null}
                  className="px-4 py-2 bg-white hover:bg-neutral-200 text-black rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-2 cursor-pointer"
                >
                  {isClearingBreachesKey ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Clearing Breaches...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-black" />
                      <span>Confirm & Restore Marks</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* FILTERED EXCEL QUIZ REPORT MODAL */}
        {isExcelExportOpen && (
          <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
            <div className="bg-neutral-950 border border-neutral-800 rounded-2xl sm:rounded-3xl max-w-lg w-full max-h-[calc(100dvh-1.5rem)] sm:max-h-[88vh] flex flex-col shadow-2xl overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-neutral-800 flex items-start justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 shrink-0">
                    <FileSpreadsheet className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base sm:text-lg font-bold text-white tracking-tight">
                      Download Excel Quiz Report
                    </h3>
                    <p className="text-xs text-neutral-400 mt-0.5">
                      Choose a specific quiz, section, or export all records as an Excel (.xlsx) workbook.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsExcelExportOpen(false)}
                  className="p-1.5 sm:p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-neutral-900 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
                {/* Quiz Filter */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-neutral-400">
                    Quiz Filter
                  </label>
                  <select
                    value={exportQuizFilter}
                    onChange={(e) => setExportQuizFilter(e.target.value)}
                    className="w-full bg-black border border-neutral-800 focus:border-white rounded-xl px-3.5 py-2.5 text-xs text-white outline-none cursor-pointer"
                  >
                    <option value="all">All Quizzes ({quizzes.length})</option>
                    {quizzes.map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.title}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Section Filter */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-neutral-400">
                    Section Filter
                  </label>
                  <select
                    value={exportSectionFilter}
                    onChange={(e) => setExportSectionFilter(e.target.value)}
                    className="w-full bg-black border border-neutral-800 focus:border-white rounded-xl px-3.5 py-2.5 text-xs text-white outline-none cursor-pointer"
                  >
                    <option value="all">All Sections ({visibleSections.length})</option>
                    {visibleSections.map((sec) => (
                      <option key={sec.id} value={sec.id}>
                        {sec.name}
                      </option>
                    ))}
                    {allStudentMarksRows.some(r => r.sectionIds.length === 0) && (
                      <option value="__unassigned__">Unassigned Students</option>
                    )}
                  </select>
                </div>

                {/* Integrity Filter */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-neutral-400">
                    Submission Integrity
                  </label>
                  <div className="grid grid-cols-3 gap-2 p-1 bg-neutral-900 rounded-xl border border-neutral-800">
                    {[
                      { id: "all", label: "All" },
                      { id: "clean", label: "Clean Only" },
                      { id: "flagged", label: "Flagged Only" }
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setExportIntegrityFilter(opt.id as "all" | "clean" | "flagged")}
                        className={`py-2 px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          exportIntegrityFilter === opt.id
                            ? "bg-white text-black shadow-sm"
                            : "text-neutral-400 hover:text-white"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Live Preview Card */}
                <div className="p-3.5 rounded-2xl bg-black/60 border border-neutral-800 space-y-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-neutral-400">
                    Excel Workbook Preview (3 Sheets)
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="p-2.5 rounded-xl bg-neutral-900/80 border border-neutral-800">
                      <p className="text-[10px] text-neutral-400 uppercase font-bold">Submissions</p>
                      <p className="text-lg font-black text-white font-mono mt-0.5">{excelExportPreview.total}</p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-neutral-900/80 border border-neutral-800">
                      <p className="text-[10px] text-neutral-400 uppercase font-bold">Students</p>
                      <p className="text-lg font-black text-white font-mono mt-0.5">{excelExportPreview.uniqueStudents}</p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-neutral-900/80 border border-neutral-800">
                      <p className="text-[10px] text-neutral-400 uppercase font-bold">Avg Score</p>
                      <p className="text-lg font-black text-emerald-300 font-mono mt-0.5">{excelExportPreview.avgPct}%</p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-neutral-900/80 border border-neutral-800">
                      <p className="text-[10px] text-neutral-400 uppercase font-bold">Flagged</p>
                      <p className="text-lg font-black text-red-300 font-mono mt-0.5">{excelExportPreview.flagged}</p>
                    </div>
                  </div>
                  <p className="text-[11px] text-neutral-500 leading-relaxed">
                    Includes <span className="text-neutral-300 font-mono">Quiz_Submissions</span>, <span className="text-neutral-300 font-mono">Section_Summary</span>, and <span className="text-neutral-300 font-mono">Quiz_Summary</span> sheets.
                  </p>
                </div>
              </div>

              <div className="p-4 sm:p-5 border-t border-neutral-800 flex items-center justify-end gap-2.5 bg-neutral-950 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsExcelExportOpen(false)}
                  className="px-4 py-2 rounded-xl bg-neutral-900 border border-neutral-800 text-xs font-bold text-neutral-300 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDownloadExcelReport}
                  className="inline-flex items-center gap-2 px-4 sm:px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-extrabold uppercase tracking-wider cursor-pointer shadow-lg"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Excel (.xlsx)</span>
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
