import React, { useState, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { api, getDynamicAccessCode, calculateEarnedQuizScore } from "../lib/api";
import * as XLSX from "xlsx";
import { UserProfile, Quiz, Question, QuestionType, Submission, Section, AccessPermissions, NavTab, QuizStatus } from "../types";
import { 
  Plus, 
  Trash2, 
  CheckCircle, 
  Users, 
  Clock, 
  ChevronRight, 
  FileText, 
  X, 
  AlertTriangle, 
  Eye, 
  Loader2, 
  Download, 
  Lock, 
  Edit3, 
  BookOpen, 
  ShieldAlert, 
  BarChart3, 
  Shield, 
  Activity, 
  RefreshCw, 
  Upload, 
  Image as ImageIcon, 
  Search, 
  FileCheck, 
  FileDown, 
  Copy, 
  Check, 
  GraduationCap, 
  Layers, 
  Mic,
  MicOff,
  Camera,
  ExternalLink,
  CloudUpload
} from "lucide-react";
import {
  connectGoogleDrive,
  DriveAuthError,
  getDriveAccessToken,
  getDriveConnectedEmail,
  getDriveRootFolderUrl,
  uploadQuizPhotoToDrive
} from "../lib/googleDrive";
import { motion, AnimatePresence } from "motion/react";
import { format } from "date-fns";
import {
  downloadQuizAnswerKey,
  downloadQuizPackageFile,
  downloadQuizReportPDF,
  downloadQuizWordDocx,
  parseQuizPackageFile,
} from "../lib/exportUtils";

const safeFormatDate = (val: any, formatStr: string = "MMM d, yyyy • h:mm a") => {
  if (!val) return "N/A";
  try {
    let parsed = val;
    if (typeof val === "string" && /^\d+$/.test(val)) {
      parsed = parseInt(val, 10);
    } else if (typeof val === "string") {
      parsed = new Date(val);
    }
    const d = parsed instanceof Date ? parsed : new Date(parsed);
    if (isNaN(d.getTime())) {
      return "N/A";
    }
    return format(d, formatStr);
  } catch (e) {
    return "N/A";
  }
};

interface Props {
  user: UserProfile;
  onNavigateTab?: (tab: NavTab) => void;
}

export default function ProfessorDash({ user, onNavigateTab }: Props) {
  const isAdmin = user.role === "admin";
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [isCreating, setIsCreating] = useState(false);
  const [editingQuizId, setEditingQuizId] = useState<string | null>(null);
  const [isRestrictedEdit, setIsRestrictedEdit] = useState(false);
  const [submissionCountForEditing, setSubmissionCountForEditing] = useState<number>(0);
  const [isCommitting, setIsCommitting] = useState(false);
  const [selectedQuiz, setSelectedQuiz] = useState<Quiz | null>(null);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [searchStudentQuery, setSearchStudentQuery] = useState("");
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);
  const [isDeleting, setIsDeleting] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [editingSubmissionId, setEditingSubmissionId] = useState<string | null>(null);
  const [viewingSubmissionId, setViewingSubmissionId] = useState<string | null>(null);
  const [editGradedScore, setEditGradedScore] = useState<string>("");
  const [editGradedFeedback, setEditGradedFeedback] = useState<string>("");
  const [isSavingGrade, setIsSavingGrade] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(Date.now());
  const [accessPermissions, setAccessPermissions] = useState<AccessPermissions>({
    allowProfessorAnswerKeyDownload: true,
    allowProfessorReportPDFDownload: true,
    enableAudioMonitoring: true
  });
  const isAudioMonitoringAvailable = isAdmin || accessPermissions.enableAudioMonitoring !== false;

  // Form State
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [allSubmissions, setAllSubmissions] = useState<Submission[]>([]);
  const [isSideMenuOpen, setIsSideMenuOpen] = useState(false);
  const [selectedAnalyticsQuizId, setSelectedAnalyticsQuizId] = useState<string>("");
  const [isDeletingUserUid, setIsDeletingUserUid] = useState<string | null>(null);
  const [isDeletingSubmissionId, setIsDeletingSubmissionId] = useState<string | null>(null);
  const [isClearingBreachSubmissionId, setIsClearingBreachSubmissionId] = useState<string | null>(null);
  const [isRefreshingData, setIsRefreshingData] = useState(false);
  const [quizPackageNotice, setQuizPackageNotice] = useState<string | null>(null);
  const [quizPackageError, setQuizPackageError] = useState<string | null>(null);
  const [isSyncingDrivePhotos, setIsSyncingDrivePhotos] = useState(false);
  const [syncingSubmissionId, setSyncingSubmissionId] = useState<string | null>(null);
  const [driveSyncStatus, setDriveSyncStatus] = useState<{ text: string; type: "success" | "error" | "info"; folderUrl?: string } | null>(null);
  const [newQuiz, setNewQuiz] = useState<Partial<Quiz>>({
    title: "",
    description: "",
    imageUrl: "",
    durationMinutes: 10,
    questions: [],
    isActive: false,
    targetSection: "All",
    accessCode: "",
    enableAudioMonitoring: false,
    clos: []
  });
  const [customClos, setCustomClos] = useState<string[]>([]);
  const [newCloInput, setNewCloInput] = useState("");
  const DEFAULT_CLOS = ["CLO 1", "CLO 2", "CLO 3"];
  const allCloOptions = Array.from(
    new Set([
      ...DEFAULT_CLOS,
      ...customClos,
      ...(newQuiz.clos || [])
    ])
  );

  const handleAddClo = () => {
    const raw = newCloInput.trim();
    if (!raw) return;
    const normalized = /^\d+$/.test(raw) ? `CLO ${raw}` : raw;
    const existingMatch = allCloOptions.find(c => c.toLowerCase() === normalized.toLowerCase());
    const targetClo = existingMatch || normalized;

    if (!existingMatch) {
      setCustomClos(prev => [...prev, targetClo]);
    }
    setNewQuiz(p => {
      const current = p.clos || [];
      if (current.some(c => c.toLowerCase() === targetClo.toLowerCase())) {
        return p;
      }
      return { ...p, clos: [...current, targetClo] };
    });
    setNewCloInput("");
  };

  const loadData = useCallback(async (forceRefresh: boolean = false) => {
    try {
      const [qData, sList, uList, subList, perms] = await Promise.all([
        api.getQuizzes(isAdmin ? undefined : user.uid),
        api.getSections(forceRefresh),
        api.getUsers(forceRefresh),
        api.getSubmissions({ professorId: isAdmin ? undefined : user.uid }),
        api.getAccessPermissions()
      ]);
      setAccessPermissions(perms);
      
      const quizMap = new Map(qData.map(q => [q.id, q]));
      const filteredSubList = subList
        .filter(sub => quizMap.has(sub.quizId))
        .map(s => {
          const realViolations = (s.violations || []).filter(
            v => v.type !== "audio-voice-activity" && v.type !== "audio-activity" && v.type !== "AUDIO_ACTIVITY"
          );
          if (realViolations.length === 0 && s.gradedScore === undefined) {
            const quiz = quizMap.get(s.quizId);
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

      // Calculate in-memory sectionAverages for each quiz without triggering cascading writes
      for (const quiz of qData) {
        const quizSubs = filteredSubList.filter(s => s.quizId === quiz.id);
        const sectionAverages: Record<string, number> = {};
        
        // 1. Calculate overall average
        if (quizSubs.length > 0) {
          const overallSum = quizSubs.reduce((acc, sub) => {
            const rawScore = sub.gradedScore !== undefined ? sub.gradedScore : (sub.score !== undefined ? sub.score : 0);
            return acc + (typeof rawScore === "number" ? rawScore : (Number(rawScore) || 0));
          }, 0);
          sectionAverages["All"] = Number((overallSum / quizSubs.length).toFixed(1));
        } else {
          sectionAverages["All"] = 0;
        }

        // 2. Calculate section-wise averages for all sections
        sList.forEach(sec => {
          const sectionStudents = uList.filter(u => u.sections?.includes(sec.id));
          const studentUids = new Set(sectionStudents.map(u => u.uid));
          const studentEmails = new Set(sectionStudents.map(u => u.email.trim().toLowerCase()));
          
          const secSubs = quizSubs.filter(sub => 
            studentUids.has(sub.studentId) || 
            (sub.studentEmail && studentEmails.has(sub.studentEmail.trim().toLowerCase()))
          );

          if (secSubs.length > 0) {
            const secSum = secSubs.reduce((acc, sub) => {
              const rawScore = sub.gradedScore !== undefined ? sub.gradedScore : (sub.score !== undefined ? sub.score : 0);
              return acc + (typeof rawScore === "number" ? rawScore : (Number(rawScore) || 0));
            }, 0);
            sectionAverages[sec.id] = Number((secSum / secSubs.length).toFixed(1));
          } else {
            sectionAverages[sec.id] = 0;
          }
        });

        quiz.sectionAverages = sectionAverages;
      }
      
      setQuizzes(qData);
      setAllUsers(uList);
      setAllSubmissions(filteredSubList);
      
      if (qData.length > 0) {
        setSelectedAnalyticsQuizId(prev => {
          if (!prev || prev === "all") return "all";
          const exists = qData.some(q => q.id === prev);
          return exists ? prev : "all";
        });
      } else {
        setSelectedAnalyticsQuizId("");
      }
      
      if (isAdmin) {
        setSections(sList);
      } else {
        const assigned = (user.assignedSections || []).map(s => s.trim().toLowerCase());
        const userSecs = (user.sections || []).map(s => s.trim().toLowerCase());
        const profSecSet = new Set([...assigned, ...userSecs]);
        const filtered = sList.filter(s => 
          profSecSet.has(s.id.trim().toLowerCase()) || 
          profSecSet.has(s.name.trim().toLowerCase())
        );
        setSections(filtered);
      }
    } catch (err) {
      console.error("Failed to load academic sections and quizzes:", err);
    }
  }, [user.uid, isAdmin, user.assignedSections, user.sections]);

  const handleDeleteSubmission = async (subId: string) => {
    if (!subId) return;
    try {
      await api.deleteSubmission(subId);
      await loadData();
      setIsDeletingSubmissionId(null);
    } catch (err) {
      console.error("Failed to delete exam submission:", err);
    }
  };

  const handleClearBreach = async (subId: string) => {
    if (!subId) return;
    try {
      const sub = allSubmissions.find(s => s.id === subId);
      if (!sub) return;

      let quiz = quizzes.find(q => q.id === sub.quizId) || null;
      if (!quiz) {
        quiz = await api.getQuiz(sub.quizId);
      }

      const { score: earnedScore, totalMarks } = calculateEarnedQuizScore(quiz, sub.answers);
      const restoredScore = quiz ? earnedScore : (sub.score || 0);
      const restoredTotal = totalMarks > 0 ? totalMarks : sub.totalMCQs;

      const updatedSubmission: Submission = {
        ...sub,
        score: restoredScore,
        totalMCQs: restoredTotal,
        gradedScore: sub.gradedScore !== undefined && sub.gradedScore > 0 ? sub.gradedScore : undefined,
        violations: [] // Clear infractions/violations completely and restore earned marks
      };
      await api.saveSubmission(updatedSubmission);
      setSubmissions(prev => prev.map(s => s.id === subId ? updatedSubmission : s));
      setAllSubmissions(prev => prev.map(s => s.id === subId ? updatedSubmission : s));
      await loadData();
      setIsClearingBreachSubmissionId(null);
    } catch (err) {
      console.error("Failed to clear breaches:", err);
    }
  };

  // Find breaches and group them by section ID
  const getBreachesBySection = () => {
    const breaches = allSubmissions.filter(s => {
      const realBreaches = (s.violations || []).filter(v => v.type !== "audio-voice-activity" && v.type !== "audio-activity" && v.type !== "AUDIO_ACTIVITY");
      return (
        realBreaches.length > 0 &&
        (!selectedAnalyticsQuizId || selectedAnalyticsQuizId === "all" || s.quizId === selectedAnalyticsQuizId)
      );
    });
    
    // Group them
    // We will have a map: string (section ID or "Unassigned") -> list of { studentId, submissionId, studentName, studentEmail, quizTitle, violationCount, violations, submittedAt }
    const grouped: Record<string, { studentId: string; submissionId: string; studentName: string; studentEmail: string; quizTitle: string; violationCount: number; violations: any[]; submittedAt: number }[]> = {};
    
    // Initialise keys for all of our professor's sections so they always appear in order
    sections.forEach(sec => {
      grouped[sec.id] = [];
    });
    grouped["Unassigned"] = [];
    
    breaches.forEach(sub => {
      const student = allUsers.find(u => u.uid === sub.studentId || u.email.trim().toLowerCase() === (sub.studentEmail || "").trim().toLowerCase());
      const quiz = quizzes.find(q => q.id === sub.quizId);
      
      const studentName = student?.displayName || "Student";
      const studentEmail = sub.studentEmail || student?.email || "unknown@domain.com";
      const quizTitle = quiz?.title || "Unknown Assessment";
      
      const realViolations = (sub.violations || []).filter((v: any) => v.type !== "audio-voice-activity" && v.type !== "audio-activity" && v.type !== "AUDIO_ACTIVITY");

      const breachObj = {
        studentId: sub.studentId || student?.uid || "",
        submissionId: sub.id,
        studentName,
        studentEmail,
        quizTitle,
        violationCount: realViolations.length,
        violations: realViolations,
        submittedAt: sub.submittedAt
      };
      
      if (student && student.sections && student.sections.length > 0) {
        student.sections.forEach(secId => {
          if (!grouped[secId]) {
            grouped[secId] = [];
          }
          grouped[secId].push(breachObj);
        });
      } else {
        // Look at quiz targetSection/targetSections as fallback, or use "Unassigned"
        const quizSecs = quiz?.targetSections && quiz?.targetSections.length > 0 ? quiz.targetSections : (quiz?.targetSection ? [quiz.targetSection] : []);
        const filteredSecs = quizSecs.filter(s => s !== "All" && s !== "unassigned");
        if (filteredSecs.length > 0) {
          filteredSecs.forEach(quizSec => {
            if (!grouped[quizSec]) {
              grouped[quizSec] = [];
            }
            grouped[quizSec].push(breachObj);
          });
        } else {
          grouped["Unassigned"].push(breachObj);
        }
      }
    });

    // Remove unassigned if empty
    if (grouped["Unassigned"] && grouped["Unassigned"].length === 0) {
      delete grouped["Unassigned"];
    }
    
    return grouped;
  };

  // Calculate Average Marks of Each Section
  const getSectionAverages = () => {
    return sections.map(sec => {
      // Find students in this section
      const sectionStudents = allUsers.filter(u => 
        u.sections?.some(s => s === sec.id || s.trim().toLowerCase() === sec.name.trim().toLowerCase())
      );
      
      const studentUids = new Set(sectionStudents.map(u => u.uid));
      const studentEmails = new Set(sectionStudents.map(u => u.email.trim().toLowerCase()));
      
      // Get all submissions from these students
      const secSubmissions = allSubmissions.filter(sub => 
        (studentUids.has(sub.studentId) || 
         (sub.studentEmail && studentEmails.has(sub.studentEmail.trim().toLowerCase()))) &&
        (!selectedAnalyticsQuizId || selectedAnalyticsQuizId === "all" || sub.quizId === selectedAnalyticsQuizId)
      );
      
      if (secSubmissions.length === 0) {
        return {
          sectionId: sec.id,
          sectionName: sec.name,
          averageScoreNormalised: 0,
          totalSubmissionsCount: 0,
          quizBreakdown: []
        };
      }
      
      let totalNormalisedSum = 0;
      let validSubCount = 0;
      
      // Also calculate average for each quiz
      const quizSumMap: Record<string, { title: string; sum: number; count: number; totalMCQs: number }> = {};
      
      secSubmissions.forEach(sub => {
        const quiz = quizzes.find(q => q.id === sub.quizId);
        const quizTitle = quiz?.title || "Unknown Assessment";
        
        const rawScore = sub.gradedScore !== undefined ? sub.gradedScore : (sub.score !== undefined ? sub.score : 0);
        const score = typeof rawScore === "number" ? rawScore : (Number(rawScore) || 0);
        const total = Number(sub.totalMCQs || quiz?.questions.length || 10);
        
        const percentage = total > 0 ? (score / total) * 100 : 0;
        totalNormalisedSum += percentage;
        validSubCount++;
        
        if (!quizSumMap[sub.quizId]) {
          quizSumMap[sub.quizId] = {
            title: quizTitle,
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
        quizBreakdown: breakdown
      };
    });
  };

  const refreshLiveAssessments = useCallback(async () => {
    try {
      const [qData, subList] = await Promise.all([
        api.getQuizzes(isAdmin ? undefined : user.uid),
        api.getSubmissions({ professorId: isAdmin ? undefined : user.uid })
      ]);
      setQuizzes(qData);
      const quizIds = new Set(qData.map(q => q.id));
      const filteredSubList = subList.filter(sub => quizIds.has(sub.quizId));
      setAllSubmissions(filteredSubList);
    } catch (err) {
      console.warn("Live assessment load error:", err);
    }
  }, [isAdmin, user.uid]);

  const handleManualRefresh = async () => {
    setIsRefreshingData(true);
    try {
      await loadData(true);
    } finally {
      setIsRefreshingData(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Local clock state only (zero database reads/writes)
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const currentUserEmailLower = (user.email || "").trim().toLowerCase();

  const ensureDriveToken = async (): Promise<{ accessToken: string; email: string }> => {
    const existing = getDriveAccessToken();
    const existingEmail = getDriveConnectedEmail() || currentUserEmailLower;
    if (existing) {
      return { accessToken: existing, email: existingEmail };
    }
    return await connectGoogleDrive();
  };

  const getTargetDriveEmail = (): string => {
    return (getDriveConnectedEmail() || currentUserEmailLower).trim().toLowerCase();
  };

  const countUnsyncedPhotosForSub = (sub: Submission, targetEmail?: string): number => {
    const p = sub.proctoringPhotos;
    if (!p) return 0;
    const ownerEmail = (targetEmail || getTargetDriveEmail()).trim().toLowerCase();
    let count = 0;
    if (p.startPhoto?.dataUrl && !(p.startPhoto.driveFileId && p.startPhoto.driveUploadedBy === ownerEmail)) {
      count++;
    }
    if (p.submitPhoto?.dataUrl && !(p.submitPhoto.driveFileId && p.submitPhoto.driveUploadedBy === ownerEmail)) {
      count++;
    }
    return count;
  };

  const syncSubmissionPhotosToDrive = async (
    quizObj: Quiz,
    sub: Submission,
    accessToken: string,
    targetEmail: string
  ): Promise<{ updatedSub: Submission; uploadedCount: number; folderUrl?: string }> => {
    const photos = { ...(sub.proctoringPhotos || {}) };
    let uploadedCount = 0;
    let folderUrl: string | undefined = undefined;
    const ownerEmail = targetEmail.trim().toLowerCase();

    if (photos.startPhoto?.dataUrl && !(photos.startPhoto.driveFileId && photos.startPhoto.driveUploadedBy === ownerEmail)) {
      const uploaded = await uploadQuizPhotoToDrive({
        dataUrl: photos.startPhoto.dataUrl,
        quizTitle: quizObj.title,
        quizId: quizObj.id,
        studentEmail: sub.studentEmail || sub.studentId,
        stage: "START",
        capturedAt: photos.startPhoto.capturedAt,
        accessToken
      });
      folderUrl = uploaded.folderUrl;
      photos.startPhoto = {
        ...photos.startPhoto,
        driveFileId: uploaded.fileId,
        driveWebViewLink: uploaded.webViewLink,
        driveUploadedBy: uploaded.uploadedBy || ownerEmail
      };
      uploadedCount++;
    }

    if (photos.submitPhoto?.dataUrl && !(photos.submitPhoto.driveFileId && photos.submitPhoto.driveUploadedBy === ownerEmail)) {
      const uploaded = await uploadQuizPhotoToDrive({
        dataUrl: photos.submitPhoto.dataUrl,
        quizTitle: quizObj.title,
        quizId: quizObj.id,
        studentEmail: sub.studentEmail || sub.studentId,
        stage: "SUBMIT",
        capturedAt: photos.submitPhoto.capturedAt,
        accessToken
      });
      folderUrl = uploaded.folderUrl || folderUrl;
      photos.submitPhoto = {
        ...photos.submitPhoto,
        driveFileId: uploaded.fileId,
        driveWebViewLink: uploaded.webViewLink,
        driveUploadedBy: uploaded.uploadedBy || ownerEmail
      };
      uploadedCount++;
    }

    const updatedSub: Submission = {
      ...sub,
      proctoringPhotos: photos
    };

    if (uploadedCount > 0) {
      await api.saveSubmission(updatedSub);
    }

    return { updatedSub, uploadedCount, folderUrl };
  };

  const handleSyncSingleSubmissionPhotosToDrive = async (quizObj: Quiz, sub: Submission) => {
    try {
      setSyncingSubmissionId(sub.id);
      setDriveSyncStatus(null);
      const { accessToken, email: driveEmail } = await ensureDriveToken();
      const { updatedSub, uploadedCount, folderUrl } = await syncSubmissionPhotosToDrive(quizObj, sub, accessToken, driveEmail);
      setSubmissions(prev => prev.map(s => s.id === updatedSub.id ? updatedSub : s));
      setAllSubmissions(prev => prev.map(s => s.id === updatedSub.id ? updatedSub : s));
      setDriveSyncStatus({
        text: uploadedCount > 0
          ? `Saved ${uploadedCount} photo${uploadedCount > 1 ? "s" : ""} for ${sub.studentEmail} to Google Drive (${driveEmail}).`
          : `Photos for ${sub.studentEmail} are already saved in Google Drive (${driveEmail}).`,
        type: "success",
        folderUrl: folderUrl || getDriveRootFolderUrl() || undefined
      });
    } catch (err: any) {
      if (err?.code === "auth/popup-closed-by-user" || err?.code === "auth/cancelled-popup-request") {
        return;
      }
      setDriveSyncStatus({
        text: err instanceof DriveAuthError
          ? err.message
          : (err?.message || "Failed to save photos to Google Drive."),
        type: "error"
      });
    } finally {
      setSyncingSubmissionId(null);
    }
  };

  const handleSyncAllQuizPhotosToDrive = async (quizObj: Quiz, subs: Submission[]) => {
    try {
      setIsSyncingDrivePhotos(true);
      setDriveSyncStatus(null);
      const { accessToken, email: driveEmail } = await ensureDriveToken();
      const subsWithPending = subs.filter(s => countUnsyncedPhotosForSub(s, driveEmail) > 0);
      if (subsWithPending.length === 0) {
        setDriveSyncStatus({
          text: `All captured photos for this quiz are already saved to Google Drive (${driveEmail}).`,
          type: "info",
          folderUrl: getDriveRootFolderUrl() || undefined
        });
        return;
      }

      let totalUploaded = 0;
      let latestFolderUrl: string | undefined = undefined;
      const updatedMap = new Map<string, Submission>();

      for (const sub of subsWithPending) {
        const { updatedSub, uploadedCount, folderUrl } = await syncSubmissionPhotosToDrive(quizObj, sub, accessToken, driveEmail);
        totalUploaded += uploadedCount;
        if (folderUrl) latestFolderUrl = folderUrl;
        if (uploadedCount > 0) {
          updatedMap.set(updatedSub.id, updatedSub);
        }
      }

      if (updatedMap.size > 0) {
        setSubmissions(prev => prev.map(s => updatedMap.get(s.id) || s));
        setAllSubmissions(prev => prev.map(s => updatedMap.get(s.id) || s));
      }

      setDriveSyncStatus({
        text: `Saved ${totalUploaded} verification photo${totalUploaded !== 1 ? "s" : ""} to Google Drive (${driveEmail}) inside "Quiz Verification Photos".`,
        type: "success",
        folderUrl: latestFolderUrl || getDriveRootFolderUrl() || undefined
      });
    } catch (err: any) {
      if (err?.code === "auth/popup-closed-by-user" || err?.code === "auth/cancelled-popup-request") {
        return;
      }
      setDriveSyncStatus({
        text: err instanceof DriveAuthError
          ? err.message
          : (err?.message || "Failed to sync photos to Google Drive."),
        type: "error"
      });
    } finally {
      setIsSyncingDrivePhotos(false);
    }
  };

  const handleSaveQuiz = async () => {
    setError(null);
    if (!newQuiz.title?.trim()) {
      setError("Please provide a title for the assessment protocol.");
      return;
    }

    if (!newQuiz.questions || newQuiz.questions.length === 0) {
      setError("Please add at least one question to the assessment.");
      return;
    }
    
    try {
      setIsCommitting(true);

      // Deep clean questions to remove undefined values
      const cleanedQuestions = (newQuiz.questions || []).map(q => {
        const cleanQ: any = {
          id: q.id || Math.random().toString(36).substr(2, 9),
          text: q.text || "",
          type: q.type || "mcq",
          marks: q.marks !== undefined ? q.marks : (q.type === 'mcq' ? 1 : 2)
        };
        if (q.options) cleanQ.options = q.options;
        if (q.correctOption !== undefined) cleanQ.correctOption = q.correctOption;
        if (q.correctAnswer) cleanQ.correctAnswer = q.correctAnswer;
        if (q.language) cleanQ.language = q.language;
        if (q.imageUrl) cleanQ.imageUrl = q.imageUrl;
        if (q.clo) cleanQ.clo = q.clo;
        return cleanQ;
      });

      const existingQuiz = editingQuizId ? quizzes.find(q => q.id === editingQuizId) : null;
      const quizId = editingQuizId || Math.random().toString(36).substr(2, 9);

      const quizData: Quiz = {
        id: quizId,
        title: newQuiz.title.trim(),
        description: newQuiz.description || "",
        imageUrl: newQuiz.imageUrl || "",
        questions: cleanedQuestions,
        professorId: existingQuiz ? existingQuiz.professorId : user.uid,
        durationMinutes: newQuiz.durationMinutes !== undefined ? newQuiz.durationMinutes : 10,
        isActive: newQuiz.isActive || false,
        targetSection: newQuiz.targetSection || "All",
        targetSections: newQuiz.targetSections || (newQuiz.targetSection && newQuiz.targetSection !== "All" ? [newQuiz.targetSection] : ["All"]),
        accessCode: newQuiz.accessCode || "",
        enableAudioMonitoring: isAudioMonitoringAvailable && newQuiz.enableAudioMonitoring === true,
        clos: newQuiz.clos || [],
        createdAt: existingQuiz ? existingQuiz.createdAt : Date.now(),
        startTime: existingQuiz ? (existingQuiz.startTime || Date.now()) : Date.now(),
        deployedAt: existingQuiz ? existingQuiz.deployedAt : undefined,
        sectionAverages: existingQuiz ? existingQuiz.sectionAverages : undefined,
        ...(editingQuizId ? { id: editingQuizId } : {})
      };

      await api.saveQuiz(quizData);

      // If updating a quiz with existing submissions, recalculate and sync student evaluations
      let updatedSubsCount = 0;
      if (editingQuizId) {
        try {
          const subs = await api.getSubmissions({ quizId: editingQuizId }, true);
          if (subs && subs.length > 0) {
            for (const sub of subs) {
              const realViolations = (sub.violations || []).filter(
                v => v.type !== "audio-voice-activity" && v.type !== "audio-activity" && v.type !== "AUDIO_ACTIVITY"
              );
              const { score: newEarned, totalMarks: newTotal } = calculateEarnedQuizScore(quizData, sub.answers, existingQuiz);
              const updatedSub: Submission = {
                ...sub,
                totalMCQs: newTotal > 0 ? newTotal : sub.totalMCQs,
                score: realViolations.length === 0 ? newEarned : (sub.score || 0)
              };
              await api.saveSubmission(updatedSub);
              updatedSubsCount++;
            }
          }
          api.invalidateSubmissionsCache();
        } catch (syncErr) {
          console.warn("Could not sync existing submissions after quiz edit:", syncErr);
        }
      }

      await loadData(true);

      setIsCreating(false);
      setEditingQuizId(null);
      setIsRestrictedEdit(false);
      setSubmissionCountForEditing(0);
      setError(null);
      setQuizPackageNotice(null);
      setQuizPackageError(null);
      if (editingQuizId && updatedSubsCount > 0) {
        setSuccessMessage(`Assessment saved! Re-graded and updated marks for ${updatedSubsCount} candidate submission(s) across the portal.`);
      } else {
        setSuccessMessage(`Assessment protocol successfully saved.`);
      }
      setTimeout(() => setSuccessMessage(null), 7000);
      setNewQuiz({ title: "", description: "", imageUrl: "", durationMinutes: 10, questions: [], isActive: false, targetSection: "All", targetSections: ["All"], accessCode: "", enableAudioMonitoring: false, clos: [] });
      setCustomClos([]);
      setNewCloInput("");
    } catch (err: any) {
      console.error("Save quiz error:", err);
      setError(err?.message || "Failed to save quiz protocol. Please try again.");
    } finally {
      setIsCommitting(false);
    }
  };

  const handleEditClick = async (quiz: Quiz) => {
    try {
      const subs = await api.getSubmissions({ 
        quizId: quiz.id, 
        professorId: isAdmin ? undefined : user.uid 
      });
      // Store submission count for informative messaging; allow full editing regardless of submissions
      setSubmissionCountForEditing(subs.length);
      setIsRestrictedEdit(false);

      setNewQuiz({
        title: quiz.title,
        description: quiz.description,
        imageUrl: quiz.imageUrl || "",
        durationMinutes: quiz.durationMinutes,
        questions: quiz.questions,
        targetSection: quiz.targetSection || "All",
        targetSections: quiz.targetSections || (quiz.targetSection && quiz.targetSection !== "All" ? [quiz.targetSection] : ["All"]),
        accessCode: quiz.accessCode || "",
        isActive: quiz.isActive,
        enableAudioMonitoring: quiz.enableAudioMonitoring === true,
        clos: quiz.clos || []
      });
      setCustomClos((quiz.clos || []).filter(c => !DEFAULT_CLOS.includes(c)));
      setNewCloInput("");
      setQuizPackageNotice(null);
      setQuizPackageError(null);
      setEditingQuizId(quiz.id);
      setIsCreating(true);
    } catch (err) {
      console.error(err);
      setError("Failed to verify submission status.");
    }
  };

  const handleResumeQuiz = async (quiz: Quiz) => {
    try {
      await api.setQuizStatus(quiz.id, "active", undefined);
      setSuccessMessage(`Assessment '${quiz.title}' resumed successfully.`);
      setTimeout(() => setSuccessMessage(null), 5000);
      await loadData();
    } catch (err: any) {
      setError(err?.message || "Failed to resume quiz protocol.");
    }
  };

  const toggleQuizStatus = async (quiz: Quiz) => {
    try {
      const isNowActive = !quiz.isActive;
      let nextDeployedAt: number | undefined = undefined;
      let nextAccessCode = quiz.accessCode;
      let nextStatus: QuizStatus = isNowActive ? "deploying" : "completed";

      if (isNowActive) {
        const previousKey = quiz.deployedAt
          ? getDynamicAccessCode(quiz.id, quiz.deployedAt)
          : (quiz.accessCode || "");
        nextDeployedAt = Date.now();
        while (getDynamicAccessCode(quiz.id, nextDeployedAt) === previousKey) {
          nextDeployedAt += 1;
        }
        nextAccessCode = getDynamicAccessCode(quiz.id, nextDeployedAt);
      }

      const updatedQuiz: Quiz = { 
        ...quiz, 
        isActive: isNowActive, 
        status: nextStatus,
        statusReason: undefined,
        statusUpdatedAt: Date.now(),
        deployedAt: nextDeployedAt,
        accessCode: nextAccessCode
      };
      await api.saveQuiz(updatedQuiz);
      await loadData();

      // Run initial stability check for approximately 10-15 seconds after deployment
      if (isNowActive) {
        setSuccessMessage(`Protocol deployed. Performing 12s initial system stability check...`);
        setTimeout(() => setSuccessMessage(null), 6000);
        setTimeout(async () => {
          try {
            const health = await api.getSystemHealth();
            if (health.overloaded) {
              const reason = `Auto overload protection: database latency (${health.avgLatencyMs}ms) exceeded safe threshold.`;
              await api.setQuizStatus(quiz.id, "on_hold", reason);
              setError(`Protocol put on hold: ${reason}`);
            } else {
              await api.setQuizStatus(quiz.id, "active");
            }
            await loadData();
          } catch (e) {
            console.warn("Stability check error:", e);
          }
        }, 12000);
      } else {
        setSuccessMessage(`Protocol '${quiz.title}' stood down successfully.`);
        setTimeout(() => setSuccessMessage(null), 4000);
      }
    } catch (err: any) {
      console.error(err);
      setError(err?.message || "Failed to toggle quiz status");
    }
  };

  const deleteQuiz = async (id: string) => {
    if (deleteConfirm !== id) {
      setDeleteConfirm(id);
      setTimeout(() => setDeleteConfirm(prev => prev === id ? null : prev), 3000);
      return;
    }

    setDeleteConfirm(null);
    setError(null);
    try {
      setIsDeleting(id);
      await api.deleteQuiz(id);
      await loadData();
    } catch (err: any) {
      console.error("Delete error:", err);
      setError(`Access Denied: ${err.message}`);
    } finally {
      setIsDeleting(null);
    }
  };

  const viewSubmissions = async (quiz: Quiz) => {
    setSelectedQuiz(quiz);
    setSearchStudentQuery("");
    setViewingSubmissionId(null);
    setEditingSubmissionId(null);
    setLoadingSubmissions(true);
    try {
      const subs = await api.getSubmissions({ 
        quizId: quiz.id, 
        professorId: isAdmin ? undefined : user.uid 
      }, true);
      const syncedSubs = subs.map(s => {
        const realViolations = (s.violations || []).filter(
          v => v.type !== "audio-voice-activity" && v.type !== "audio-activity" && v.type !== "AUDIO_ACTIVITY"
        );
        if (realViolations.length === 0 && s.gradedScore === undefined) {
          const { score: earnedScore, totalMarks } = calculateEarnedQuizScore(quiz, s.answers);
          return {
            ...s,
            score: earnedScore,
            totalMCQs: totalMarks > 0 ? totalMarks : s.totalMCQs
          };
        }
        return s;
      });
      setSubmissions(syncedSubs);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingSubmissions(false);
    }
  };

  const startEditingGrade = (sub: Submission) => {
    setEditingSubmissionId(sub.id);
    setEditGradedScore(sub.gradedScore !== undefined ? String(sub.gradedScore) : sub.score !== undefined ? String(sub.score) : "");
    setEditGradedFeedback(sub.gradedFeedback || "");
  };

  const handleSaveGrade = async (sub: Submission) => {
    try {
      const parsedNum = editGradedScore.trim() !== "" ? Number(editGradedScore) : undefined;
      const updatedSubmission: Submission = {
        ...sub,
        gradedScore: parsedNum !== undefined && !isNaN(parsedNum) ? parsedNum : undefined,
        gradedFeedback: editGradedFeedback.trim() !== "" ? editGradedFeedback : undefined
      };
      await api.saveSubmission(updatedSubmission);
      
      // Update local state in submissions array
      setSubmissions(prev => prev.map(s => s.id === sub.id ? updatedSubmission : s));
      // Update local state in allSubmissions array so section averages recalculate immediately
      setAllSubmissions(prev => prev.map(s => s.id === sub.id ? updatedSubmission : s));
      setEditingSubmissionId(null);
      await loadData();

      // Ensure active quiz submission list preserves the update
      if (selectedQuiz) {
        setSubmissions(prev => prev.map(s => s.id === sub.id ? updatedSubmission : s));
      }
    } catch (err) {
      console.error("Failed to save grade:", err);
      setError("Failed to persist grading update.");
    }
  };

  const handleDownloadAnswerKey = (quiz: Quiz) => {
    if (!isAdmin && !accessPermissions.allowProfessorAnswerKeyDownload) {
      setError("Access Restricted: Downloading Answer Key PDFs has been locked by the Administrator.");
      return;
    }
    downloadQuizAnswerKey(quiz);
  };

  const handleDownloadQuizWord = async (quiz: Quiz) => {
    await downloadQuizWordDocx(quiz);
  };

  const handleDownloadQuestionsAnswersXlsx = (quiz: Quiz, subs: Submission[]) => {
    if (!subs || subs.length === 0) return;

    const nonMcqQuestions = (quiz.questions || [])
      .map((q, idx) => ({ q, number: idx + 1 }))
      .filter(({ q }) => q.type !== "mcq");
    if (nonMcqQuestions.length === 0) return;

    const headers = [
      "Student Email",
      "Question #",
      "Question Type",
      "CLO",
      "Question",
      "Student Answer",
      "Total Marks",
      "Obtained Marks"
    ];

    const dataRows: Array<Array<string | number>> = [headers];

    for (const sub of subs) {
      const email = sub.studentEmail || sub.studentId || "";
      const answers = sub.answers || {};
      const realViolations = (sub.violations || []).filter(
        v => v.type !== "audio-voice-activity" && v.type !== "audio-activity" && v.type !== "AUDIO_ACTIVITY"
      );
      const isPenalized = realViolations.length > 0 && sub.gradedScore === undefined;

      nonMcqQuestions.forEach(({ q, number }) => {
        const answer = answers[q.id] ?? "";
        const totalMarks = q.marks ?? 2;
        let obtainedMarks: number | string = "";

        if (isPenalized) {
          obtainedMarks = 0;
        } else if (q.correctAnswer) {
          const isMatch =
            String(answer).trim().toLowerCase() ===
            String(q.correctAnswer).trim().toLowerCase();
          obtainedMarks = isMatch ? totalMarks : 0;
        }

        dataRows.push([
          email,
          number,
          q.type || "text",
          q.clo || "",
          q.text || "",
          String(answer),
          totalMarks,
          obtainedMarks
        ]);
      });
    }

    const worksheet = XLSX.utils.aoa_to_sheet(dataRows);
    worksheet["!cols"] = [
      { wch: 30 },
      { wch: 11 },
      { wch: 14 },
      { wch: 12 },
      { wch: 48 },
      { wch: 48 },
      { wch: 12 },
      { wch: 15 }
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Questions & Answers");

    const safeTitle = (quiz.title || "quiz")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "") || "quiz";

    XLSX.writeFile(workbook, `${safeTitle}_questions_answers.xlsx`);
  };

  const handleDownloadReport = async (quiz: Quiz) => {
    if (!isAdmin && !accessPermissions.allowProfessorReportPDFDownload) {
      setError("Access Restricted: Downloading Student Performance Report PDFs has been locked by the Administrator.");
      return;
    }
    try {
      setError(null);
      const subs = await api.getSubmissions({ 
        quizId: quiz.id, 
        professorId: isAdmin ? undefined : user.uid 
      });

      if (subs.length === 0) {
        alert("No submissions found for this protocol.");
        return;
      }

      downloadQuizReportPDF(quiz, subs, allUsers);
    } catch (err) {
      console.error("Report generation failed:", err);
      setError("Failed to compile academic report PDF.");
    }
  };

  const addQuestion = (type: QuestionType) => {
    const question: Question = {
      id: Math.random().toString(36).substr(2, 9),
      text: "",
      type,
      marks: type === "mcq" ? 1 : 2,
    };
    
    // Only add fields if they are relevant to the type
    if (type === "mcq") {
      question.options = ["", "", "", ""];
    } else if (type === "code") {
      question.language = "javascript";
    }

    setNewQuiz(prev => ({ ...prev, questions: [...(prev.questions || []), question] }));
  };

  return (
    <div className="max-w-7xl mx-auto space-y-10">
      {!isCreating && (
        <>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h2 className="text-3xl font-bold text-slate-100 tracking-tight">Academic Oversight</h2>
          <div className="flex items-center gap-3 mt-2">
            <p className="text-neutral-500 text-[10px] uppercase tracking-[0.2em] font-bold">
              {isAdmin ? 'System Administrator Console' : 'Management Console'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-4">
          <button
            onClick={handleManualRefresh}
            disabled={isRefreshingData}
            className="bg-neutral-900 border border-neutral-800 text-neutral-200 hover:text-white px-5 py-3 rounded-xl font-bold flex items-center gap-2 hover:bg-neutral-800 transition-all shadow-lg hover:border-neutral-700 cursor-pointer disabled:opacity-50"
            title="Refresh assessments and student statistics"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshingData ? "animate-spin text-white" : "text-neutral-400"}`} />
            <span>Refresh</span>
          </button>
          <button
            onClick={() => {
              if (onNavigateTab) {
                onNavigateTab("average-cheating");
              } else {
                setIsSideMenuOpen(true);
              }
            }}
            className="bg-slate-900 border border-slate-800 text-slate-200 hover:text-white px-6 py-3 rounded-xl font-bold flex items-center gap-2 hover:bg-slate-800 transition-all shadow-lg hover:border-slate-700 cursor-pointer"
          >
            <ShieldAlert className="w-5 h-5 text-white" />
            See Average and Cheating
          </button>
          <button
            onClick={() => {
              setEditingQuizId(null);
              setIsRestrictedEdit(false);
              setError(null);
              setQuizPackageNotice(null);
              setQuizPackageError(null);
              setNewQuiz({ 
                title: "", 
                description: "", 
                imageUrl: "", 
                durationMinutes: 10, 
                questions: [{
                  id: Math.random().toString(36).substr(2, 9),
                  text: "",
                  type: "mcq",
                  options: ["", "", "", ""],
                  correctOption: 0,
                  marks: 1
                }], 
                isActive: false, 
                targetSection: "All", 
                targetSections: ["All"], 
                accessCode: "",
                enableAudioMonitoring: false,
                clos: []
              });
              setCustomClos([]);
              setNewCloInput("");
              setIsCreating(true);
            }}
            className="bg-white text-black px-6 py-3 rounded-xl font-bold flex items-center gap-2 hover:bg-neutral-200 transition-all shadow-lg border border-white whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-5 h-5 text-black" />
            Create Quiz
          </button>
        </div>
      </div>

      {error && (
        <motion.div 
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-sm flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 flex-shrink-0" />
            <span>{error}</span>
          </div>
          <button onClick={() => setError(null)} className="p-1 hover:bg-red-500/5 rounded">
            <X className="w-4 h-4" />
          </button>
        </motion.div>
      )}

      {successMessage && (
        <motion.div 
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-300 text-sm flex items-center justify-between shadow-lg shadow-emerald-950/20"
        >
          <div className="flex items-center gap-3">
            <CheckCircle className="w-5 h-5 text-emerald-400 flex-shrink-0" />
            <span className="font-medium">{successMessage}</span>
          </div>
          <button onClick={() => setSuccessMessage(null)} className="p-1 hover:bg-emerald-500/10 text-emerald-400 rounded">
            <X className="w-4 h-4" />
          </button>
        </motion.div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {quizzes.map(quiz => (
          <motion.div
            layoutId={quiz.id}
            key={quiz.id}
            className="bg-slate-900 rounded-2xl border border-slate-800 p-7 hover:border-slate-700 transition-all flex flex-col group relative overflow-hidden"
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 blur-3xl -mr-16 -mt-16 rounded-full group-hover:bg-white/10 transition-colors"></div>
            
            <div className="flex justify-between items-start mb-6 relative z-10">
              <div className="flex flex-col items-start gap-1">
                <div className="flex items-center gap-2 flex-wrap">
                  {quiz.status === 'on_hold' ? (
                    <div className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-widest border bg-amber-500/20 text-amber-300 border-amber-500/40 flex items-center gap-1">
                      <ShieldAlert className="w-3 h-3 text-amber-400 animate-pulse" />
                      ON HOLD (OVERLOAD)
                    </div>
                  ) : quiz.status === 'deploying' ? (
                    <div className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-widest border bg-sky-500/20 text-sky-300 border-sky-500/40 flex items-center gap-1">
                      <Loader2 className="w-3 h-3 animate-spin text-sky-400" />
                      STABILITY CHECK
                    </div>
                  ) : (
                    <div className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-widest border transition-colors ${
                      quiz.isActive 
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' 
                        : 'bg-slate-800 text-slate-500 border-slate-700'
                    }`}>
                      {quiz.isActive ? 'LIVE DEPLOYMENT' : 'DRAFT PROTOCOL'}
                    </div>
                  )}
                  {(() => {
                    const subCount = allSubmissions.filter(s => s.quizId === quiz.id).length;
                    if (subCount > 0) {
                      return (
                        <span 
                          className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-widest border bg-emerald-500/10 text-emerald-400 border-emerald-500/30 flex items-center gap-1"
                          title={`${subCount} submission${subCount === 1 ? '' : 's'} recorded. Quiz can still be edited anytime.`}
                        >
                          <Users className="w-3 h-3 text-emerald-400" />
                          {subCount} {subCount === 1 ? "Submission" : "Submissions"}
                        </span>
                      );
                    }
                    return null;
                  })()}
                </div>
                {quiz.isActive && quiz.deployedAt && (
                  <span className="text-[10px] font-mono text-white font-bold flex items-center gap-1 mt-1 bg-white/10 px-2 py-0.5 rounded border border-white/20 w-fit">
                    <Lock className="w-3 h-3 text-white" />
                    Key: {getDynamicAccessCode(quiz.id, quiz.deployedAt)}
                  </span>
                )}
              </div>
              
              <div className="flex items-center gap-2">
                <button 
                   onClick={(e) => {
                     e.stopPropagation();
                     e.preventDefault();
                     deleteQuiz(quiz.id);
                   }}
                   disabled={isDeleting === quiz.id}
                   className={`p-2 rounded-lg transition-all border disabled:opacity-50 cursor-pointer ${
                     deleteConfirm === quiz.id 
                       ? 'bg-red-500 text-white border-red-400' 
                       : 'bg-slate-800 border-slate-700 text-slate-500 hover:text-red-400 hover:border-red-400/30'
                   }`}
                   title={deleteConfirm === quiz.id ? "Click again to confirm" : "Delete Quiz"}
                >
                  {isDeleting === quiz.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : deleteConfirm === quiz.id ? (
                    <span className="text-[10px] font-black uppercase tracking-tighter">Confirm</span>
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
            
            <h3 className="text-xl font-semibold text-slate-100 mb-2 truncate group-hover:text-white transition-colors">{quiz.title}</h3>
            <p className="text-sm text-slate-400 mb-6 line-clamp-2 h-10 text-[13px] leading-relaxed">{quiz.description}</p>
            
            <div className="mt-auto space-y-4 relative z-10">
              <div className="flex flex-col gap-1 pb-4 border-b border-slate-800">
                <span className="text-[9px] text-slate-500 uppercase font-black tracking-widest">Alotted Sections</span>
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {quiz.targetSections && quiz.targetSections.length > 0 ? (
                    quiz.targetSections.includes("All") ? (
                      <span className="text-[9px] font-bold text-neutral-300 bg-neutral-800 px-2.5 py-0.5 rounded border border-neutral-700">
                        Global (All)
                      </span>
                    ) : (
                      quiz.targetSections.map(sid => (
                        <span key={sid} className="text-[9px] font-bold text-white bg-white/10 px-2.5 py-0.5 rounded border border-white/20">
                          {sections.find(s => s.id === sid)?.name || sid}
                        </span>
                      ))
                    )
                  ) : quiz.targetSection && quiz.targetSection !== "All" ? (
                    <span className="text-[9px] font-bold text-white bg-white/10 px-2.5 py-0.5 rounded border border-white/20">
                      {sections.find(s => s.id === quiz.targetSection)?.name || quiz.targetSection}
                    </span>
                  ) : (
                    <span className="text-[9px] font-bold text-neutral-300 bg-neutral-800 px-2.5 py-0.5 rounded border border-neutral-700">
                      Global (All)
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 pb-6 border-b border-slate-800">
                <div className="flex flex-col">
                  <span className="text-[9px] text-slate-500 uppercase font-black tracking-widest">Duration</span>
                  <div className="flex items-center gap-2 text-xs text-slate-300 font-mono mt-1">
                    <Clock className="w-3.5 h-3.5 text-slate-600" />
                    <span>{quiz.durationMinutes}m</span>
                  </div>
                </div>
                <div className="flex flex-col">
                  <span className="text-[9px] text-slate-500 uppercase font-black tracking-widest">Questions</span>
                  <div className="flex items-center gap-2 text-xs text-slate-300 font-mono mt-1">
                    <FileText className="w-3.5 h-3.5 text-slate-600" />
                    <span>{quiz.questions.length}Q</span>
                  </div>
                </div>
              </div>
              
              {quiz.status === 'on_hold' && (
                <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[11px] flex flex-col gap-1">
                  <div className="font-semibold flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                    Overload Protection Engaged
                  </div>
                  <div className="text-[10px] text-amber-200/80">
                    {quiz.statusReason || "Elevated database latency or failure rate detected."}
                  </div>
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
                {quiz.status === 'on_hold' ? (
                  <div className="flex-1 flex gap-2">
                    <button
                      onClick={() => handleResumeQuiz(quiz)}
                      className="flex-1 min-w-[120px] h-10 px-3 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all bg-amber-500 text-black hover:bg-amber-400 font-mono shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      RESUME
                    </button>
                    <button
                      onClick={() => toggleQuizStatus(quiz)}
                      className="h-10 px-3 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all border bg-slate-800 border-slate-700 text-slate-400 hover:bg-slate-700 cursor-pointer"
                    >
                      STAND DOWN
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => toggleQuizStatus(quiz)}
                    disabled={quiz.status === 'deploying'}
                    className={`flex-1 min-w-[120px] h-10 px-5 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all border flex items-center justify-center whitespace-nowrap cursor-pointer ${
                      quiz.status === 'deploying'
                        ? 'bg-sky-500/20 text-sky-300 border-sky-500/40 cursor-wait'
                        : quiz.isActive 
                        ? 'bg-slate-800 border-slate-700 text-slate-400 hover:bg-slate-700' 
                        : 'bg-white text-black border-white hover:bg-neutral-200 shadow-lg'
                    }`}
                  >
                    {quiz.status === 'deploying' ? (
                      <span className="flex items-center gap-1.5">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        CHECKING...
                      </span>
                    ) : quiz.isActive ? 'STAND DOWN' : 'DEPLOY'}
                  </button>
                )}
                <div className="flex items-center justify-between sm:justify-end gap-1.5 shrink-0">
                  <button
                    onClick={() => handleEditClick(quiz)}
                    className="h-10 w-10 flex items-center justify-center shrink-0 bg-slate-800 text-slate-300 border border-slate-700 rounded-lg hover:bg-slate-700 hover:text-white hover:border-slate-500 transition-all cursor-pointer"
                    title="Edit Quiz (Fully editable anytime, including after submissions)"
                  >
                    <Edit3 className="w-4 h-4 text-white" />
                  </button>
                  <button
                    onClick={() => viewSubmissions(quiz)}
                    className="h-10 w-10 flex items-center justify-center shrink-0 bg-slate-800 text-slate-400 border border-slate-700 rounded-lg hover:bg-slate-700 hover:text-slate-100 transition-all cursor-pointer"
                    title="View Submissions"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => {
                      setSelectedAnalyticsQuizId(quiz.id);
                      setIsSideMenuOpen(true);
                    }}
                    className="h-10 w-10 flex items-center justify-center shrink-0 bg-slate-800 text-slate-400 border border-slate-700 rounded-lg hover:bg-slate-700 hover:text-white hover:border-neutral-500 transition-all cursor-pointer"
                    title="Integrity & Section Stats"
                  >
                    <ShieldAlert className="w-4 h-4 text-white" />
                  </button>
                  <button
                    onClick={() => handleDownloadQuizWord(quiz)}
                    className="h-10 w-10 flex items-center justify-center shrink-0 bg-slate-800 text-slate-400 border border-slate-700 rounded-lg hover:bg-slate-700 hover:text-white hover:border-neutral-500 transition-all cursor-pointer"
                    title="Download Unsolved Quiz (Word .docx)"
                  >
                    <FileDown className="w-4 h-4 text-white" />
                  </button>
                  <button
                    onClick={() => handleDownloadAnswerKey(quiz)}
                    className={`h-10 w-10 flex items-center justify-center shrink-0 rounded-lg border transition-all cursor-pointer ${
                      !isAdmin && !accessPermissions.allowProfessorAnswerKeyDownload
                        ? "bg-slate-900 border-neutral-700 text-neutral-500 hover:border-neutral-500"
                        : "bg-slate-800 text-slate-400 border-slate-700 hover:bg-slate-700 hover:text-white hover:border-neutral-500"
                    }`}
                    title={
                      !isAdmin && !accessPermissions.allowProfessorAnswerKeyDownload
                        ? "Answer Key Downloads Locked by Administrator"
                        : "Download Answer Key (PDF)"
                    }
                  >
                    {!isAdmin && !accessPermissions.allowProfessorAnswerKeyDownload ? (
                      <Lock className="w-4 h-4 text-neutral-500" />
                    ) : (
                      <FileCheck className="w-4 h-4 text-white" />
                    )}
                  </button>
                  <button
                    onClick={() => handleDownloadReport(quiz)}
                    className={`h-10 w-10 flex items-center justify-center shrink-0 rounded-lg border transition-all cursor-pointer ${
                      !isAdmin && !accessPermissions.allowProfessorReportPDFDownload
                        ? "bg-slate-900 border-rose-500/30 text-rose-400/80 hover:border-rose-500/60"
                        : "bg-slate-800 text-slate-400 border-slate-700 hover:bg-slate-700 hover:text-slate-100"
                    }`}
                    title={
                      !isAdmin && !accessPermissions.allowProfessorReportPDFDownload
                        ? "Student PDF Reports Locked by Administrator"
                        : "Download Report (PDF)"
                    }
                  >
                    {!isAdmin && !accessPermissions.allowProfessorReportPDFDownload ? (
                      <Lock className="w-4 h-4 text-rose-400" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        ))}
      </div>
        </>
      )}

      {isCreating && (
        <div className="absolute inset-0 m-0! z-10 flex flex-col bg-slate-900 overflow-hidden">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="bg-slate-900 w-full h-full flex flex-col overflow-hidden"
          >
            <div className="flex-1 overflow-y-auto overscroll-contain px-5 sm:px-8 lg:px-10 py-6 sm:py-8 space-y-8 w-full">
              {error && (
                <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-4 text-rose-400 text-xs flex items-center justify-between">
                  <span><strong>Error:</strong> {error}</span>
                  <button onClick={() => setError(null)} className="text-rose-400 hover:text-rose-200 font-bold text-xs uppercase tracking-wider ml-4">Dismiss</button>
                </div>
              )}

              {submissionCountForEditing > 0 && (
                <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-4 text-emerald-300 text-xs flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <CheckCircle className="w-5 h-5 flex-shrink-0 text-emerald-400" />
                    <div>
                      <span className="font-bold text-emerald-200">Post-Submission Editing Active:</span>
                      <span className="text-emerald-300/90 ml-1.5">
                        This quiz has {submissionCountForEditing} student submission{submissionCountForEditing === 1 ? "" : "s"}. You can freely edit questions, options, correct answers, marks, and settings. Saved changes to the answer key will automatically sync with student evaluations.
                      </span>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 bg-emerald-500/20 border border-emerald-500/40 rounded-lg text-[10px] font-bold text-emerald-300 whitespace-nowrap uppercase tracking-wider">
                    Editable
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-500 mb-2 block tracking-widest">Protocol Designation</label>
                  <input
                    type="text"
                    value={newQuiz.title}
                    disabled={isRestrictedEdit}
                    onChange={e => setNewQuiz(p => ({ ...p, title: e.target.value }))}
                    className={`w-full px-5 py-4 rounded-xl border text-slate-200 outline-none transition-all font-medium ${isRestrictedEdit ? 'opacity-50 cursor-not-allowed bg-slate-900 border-dashed border-slate-800' : 'bg-slate-950 border-slate-800 focus:border-indigo-500'}`}
                    placeholder="e.g. Advanced Neural Architectures"
                  />
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-slate-500 mb-2 block tracking-widest">Time Constraint (Mins)</label>
                  <input
                    type="number"
                    value={isNaN(newQuiz.durationMinutes as number) ? "" : newQuiz.durationMinutes}
                    disabled={isRestrictedEdit}
                    onChange={e => {
                      const val = parseInt(e.target.value);
                      setNewQuiz(p => ({ ...p, durationMinutes: isNaN(val) ? 0 : val }));
                    }}
                    className={`w-full px-5 py-4 rounded-xl border text-slate-200 outline-none transition-all font-mono ${isRestrictedEdit ? 'opacity-50 cursor-not-allowed bg-slate-900 border-dashed border-slate-800' : 'bg-slate-950 border-slate-800 focus:border-indigo-500'}`}
                  />
                </div>
                <div id="quiz-target-sections-allocator" className="md:col-span-2">
                  <label className="text-[10px] uppercase font-bold text-slate-500 mb-2 block tracking-widest">Alot to Sections</label>
                  <p className="text-[11px] text-slate-500 mb-2 leading-relaxed">Select multiple sections for this assessment. Default is Global.</p>
                  <div className="flex flex-wrap gap-2 p-3 bg-slate-950 border border-slate-800 rounded-xl min-h-[58px]">
                    <button
                      type="button"
                      disabled={isRestrictedEdit}
                      onClick={() => {
                        setNewQuiz(p => ({
                          ...p,
                          targetSection: "All",
                          targetSections: ["All"]
                        }));
                      }}
                      className={`px-3 py-1.5 text-[11px] font-bold rounded-lg transition-all border cursor-pointer ${
                        (newQuiz.targetSections?.includes("All") || (!newQuiz.targetSections || newQuiz.targetSections.length === 0) || newQuiz.targetSection === "All")
                          ? "bg-white border-white text-black shadow-md"
                          : "bg-slate-900 border-slate-800/80 text-slate-400 hover:text-slate-300 hover:bg-slate-800"
                      } ${isRestrictedEdit ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                      Global (All Sections)
                    </button>
                    {sections.map(sec => {
                      const isSelected = newQuiz.targetSections && newQuiz.targetSections.includes(sec.id) && !newQuiz.targetSections.includes("All");
                      return (
                        <button
                          key={sec.id}
                          type="button"
                          disabled={isRestrictedEdit}
                          onClick={() => {
                            setNewQuiz(p => {
                              const currentSecs = p.targetSections ? p.targetSections.filter(x => x !== "All") : [];
                              const updatedSecs = currentSecs.includes(sec.id)
                                ? currentSecs.filter(id => id !== sec.id)
                                : [...currentSecs, sec.id];
                              const finalSecs = updatedSecs.length === 0 ? ["All"] : updatedSecs;
                              return {
                                ...p,
                                targetSection: finalSecs.includes("All") || finalSecs.length > 1 ? "All" : finalSecs[0],
                                targetSections: finalSecs
                              };
                            });
                          }}
                          className={`px-3 py-1.5 text-[11px] font-bold rounded-lg transition-all border cursor-pointer ${
                            isSelected
                              ? "bg-white border-white text-black shadow-md"
                              : "bg-slate-900 border-slate-800/80 text-slate-400 hover:text-slate-300 hover:bg-slate-800"
                          } ${isRestrictedEdit ? 'opacity-50 cursor-not-allowed' : ''}`}
                        >
                          {sec.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div id="quiz-clos-allocator" className="md:col-span-2">
                  <label className="text-[10px] uppercase font-bold text-slate-500 mb-2 block tracking-widest">Course Learning Outcomes (CLO)</label>
                  <p className="text-[11px] text-slate-500 mb-2 leading-relaxed">Select existing CLOs (e.g. CLO 1, 2, 3) or create a custom one for this assessment.</p>
                  <div className="space-y-3 p-3 bg-slate-950 border border-slate-800 rounded-xl min-h-[58px]">
                    <div className="flex flex-wrap gap-2">
                      {allCloOptions.map(clo => {
                        const isSelected = (newQuiz.clos || []).includes(clo);
                        const isCustom = !DEFAULT_CLOS.includes(clo);
                        return (
                          <div key={clo} className="inline-flex items-center">
                            <button
                              type="button"
                              disabled={isRestrictedEdit}
                              onClick={() => {
                                setNewQuiz(p => {
                                  const current = p.clos || [];
                                  const updated = current.includes(clo)
                                    ? current.filter(c => c !== clo)
                                    : [...current, clo];
                                  return { ...p, clos: updated };
                                });
                              }}
                              className={`px-3 py-1.5 text-[11px] font-bold transition-all border cursor-pointer ${
                                isCustom && !isRestrictedEdit ? "rounded-l-lg" : "rounded-lg"
                              } ${
                                isSelected
                                  ? "bg-white border-white text-black shadow-md"
                                  : "bg-slate-900 border-slate-800/80 text-slate-400 hover:text-slate-300 hover:bg-slate-800"
                              } ${isRestrictedEdit ? 'opacity-50 cursor-not-allowed' : ''}`}
                            >
                              {clo}
                            </button>
                            {isCustom && !isRestrictedEdit && (
                              <button
                                type="button"
                                onClick={() => {
                                  setCustomClos(prev => prev.filter(c => c !== clo));
                                  setNewQuiz(p => ({
                                    ...p,
                                    clos: (p.clos || []).filter(c => c !== clo),
                                    questions: (p.questions || []).map(q =>
                                      q.clo === clo ? { ...q, clo: undefined } : q
                                    )
                                  }));
                                }}
                                aria-label={`Remove ${clo}`}
                                className={`px-1.5 py-1.5 text-[11px] font-bold rounded-r-lg border border-l-0 transition-all cursor-pointer ${
                                  isSelected
                                    ? "bg-white border-white text-black hover:bg-neutral-200 shadow-md"
                                    : "bg-slate-900 border-slate-800/80 text-slate-500 hover:text-rose-400 hover:bg-slate-800"
                                }`}
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    {!isRestrictedEdit && (
                      <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-800/80">
                        <input
                          type="text"
                          value={newCloInput}
                          onChange={e => setNewCloInput(e.target.value)}
                          onKeyDown={e => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleAddClo();
                            }
                          }}
                          placeholder="Create CLO (e.g. 4, CLO 4, or CLO 4 - Analysis)"
                          className="flex-grow px-3 py-1.5 text-[11px] rounded-lg bg-slate-900 border border-slate-800 text-slate-200 placeholder-slate-500 outline-none focus:border-indigo-500"
                        />
                        <button
                          type="button"
                          onClick={handleAddClo}
                          disabled={!newCloInput.trim()}
                          className="px-3 py-1.5 text-[11px] font-bold rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer inline-flex items-center justify-center gap-1 whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Add CLO
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Anti-Cheating & Audio Proctoring Settings */}
              <div className="p-5 bg-slate-950 border border-slate-800 rounded-2xl space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-xl border flex items-center justify-center ${
                      isAudioMonitoringAvailable
                        ? "bg-white/10 border-white/20 text-white"
                        : "bg-slate-900 border-slate-700 text-slate-500"
                    }`}>
                      {isAudioMonitoringAvailable ? (
                        <Mic className="w-5 h-5 text-white" />
                      ) : (
                        <MicOff className="w-5 h-5 text-slate-500" />
                      )}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-xs font-bold text-white uppercase tracking-wider">Audio Monitoring (Informational)</h4>
                        {!isAudioMonitoringAvailable && (
                          <span className="px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded-full bg-slate-800 text-slate-400 border border-slate-700">
                            Unavailable
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400">
                        {isAudioMonitoringAvailable
                          ? "Monitor microphone audio activity. Normal conversation and ambient sounds are not classified as cheating."
                          : "Disabled by the Super Administrator in Access Management. Professors cannot enable audio monitoring right now."}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isRestrictedEdit || !isAudioMonitoringAvailable}
                    onClick={() => {
                      if (!isAudioMonitoringAvailable) return;
                      setNewQuiz(p => ({ ...p, enableAudioMonitoring: !(p.enableAudioMonitoring === true) }));
                    }}
                    title={!isAudioMonitoringAvailable ? "Disabled by Super Administrator" : undefined}
                    className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors ${
                      isAudioMonitoringAvailable && newQuiz.enableAudioMonitoring === true ? "bg-white" : "bg-slate-800"
                    } ${isRestrictedEdit || !isAudioMonitoringAvailable ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                        isAudioMonitoringAvailable && newQuiz.enableAudioMonitoring === true ? "translate-x-6 bg-black" : "translate-x-1 bg-slate-400"
                      }`}
                    />
                  </button>
                </div>
                <p className="text-[10px] text-slate-500 italic leading-relaxed pt-1 border-t border-slate-900">
                  * Note: Audio is processed 100% locally in candidate's browser via Web Audio API. Normal conversation or ambient noise is NOT recorded as a cheating violation. Audio is never recorded, stored, or uploaded.
                </p>
              </div>

              <div className="space-y-6">
                {!isRestrictedEdit && (
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Payload Definition</h3>
                    <div className="flex gap-3">
                      {["mcq", "text", "code"].map(type => (
                        <button 
                          key={type}
                          onClick={() => addQuestion(type as QuestionType)} 
                          className="text-[10px] uppercase font-bold bg-slate-800 text-slate-300 px-4 py-2 rounded-lg hover:bg-indigo-600 hover:text-white transition-all border border-slate-700"
                        >
                          + Add {type}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-6">
                  {newQuiz.questions?.map((q, qIndex) => (
                    <div key={q.id} className="p-8 bg-slate-950/50 rounded-2xl relative border border-slate-800 group hover:border-slate-700 transition-all">
                      {!isRestrictedEdit && (
                        <button 
                          onClick={() => setNewQuiz(p => ({ ...p, questions: p.questions?.filter(x => x.id !== q.id) }))}
                          className="absolute top-6 right-6 text-slate-500 hover:text-red-400 p-1.5 hover:bg-slate-900 rounded-lg transition-all"
                          title="Remove Question"
                        >
                          <Trash2 className="w-5 h-5" />
                        </button>
                      )}
                      
                      <div className="flex items-center gap-3 mb-6 flex-wrap pr-12">
                        <span className="w-7 h-7 bg-white text-black text-xs flex items-center justify-center rounded font-bold">{qIndex + 1}</span>
                        <span className="px-2 py-0.5 bg-white/10 text-white text-[9px] font-bold rounded uppercase border border-white/20">{q.type === 'code' ? 'Algorithmic' : q.type === 'mcq' ? 'Selective' : 'Analytical Text'}</span>
                        
                        <div className="flex items-center gap-2 ml-auto flex-wrap">
                          <div className="flex items-center gap-2 bg-slate-900 border border-slate-700/80 rounded-xl px-3 py-1">
                            <label
                              htmlFor={`question-clo-${q.id}`}
                              className="text-[10px] font-bold uppercase tracking-wider text-indigo-400"
                            >
                              CLO:
                            </label>
                            <select
                              id={`question-clo-${q.id}`}
                              value={q.clo || ""}
                              disabled={isRestrictedEdit}
                              onChange={e => {
                                const val = e.target.value;
                                const qs = [...(newQuiz.questions || [])];
                                qs[qIndex] = { ...qs[qIndex], clo: val || undefined };
                                setNewQuiz(p => ({ ...p, questions: qs }));
                              }}
                              className={`bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs font-bold text-slate-200 focus:outline-none focus:border-indigo-400 cursor-pointer ${isRestrictedEdit ? 'opacity-50 cursor-not-allowed' : ''}`}
                            >
                              <option value="">None</option>
                              {Array.from(
                                new Set([
                                  ...((newQuiz.clos && newQuiz.clos.length > 0) ? newQuiz.clos : allCloOptions),
                                  ...(q.clo ? [q.clo] : [])
                                ])
                              ).map(clo => (
                                <option key={clo} value={clo}>
                                  {clo}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="flex items-center gap-2 bg-slate-900 border border-slate-700/80 rounded-xl px-3 py-1">
                            <label className="text-[10px] font-bold uppercase tracking-wider text-amber-400">Marks / Points:</label>
                            {q.type === 'mcq' ? (
                              <span className="text-xs text-amber-300 font-bold font-mono px-2 py-0.5 bg-amber-500/10 rounded border border-amber-500/20">1 Mark</span>
                            ) : (
                              <input
                                type="number"
                                min="1"
                                max="500"
                                value={q.marks ?? 2}
                                disabled={isRestrictedEdit}
                                onChange={e => {
                                  const val = Math.max(1, parseInt(e.target.value) || 1);
                                  const qs = [...(newQuiz.questions || [])];
                                  qs[qIndex].marks = val;
                                  setNewQuiz(p => ({ ...p, questions: qs }));
                                }}
                                className={`w-16 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-amber-300 font-bold font-mono text-center focus:outline-none focus:border-amber-400 ${isRestrictedEdit ? 'opacity-50 cursor-not-allowed' : ''}`}
                              />
                            )}
                          </div>
                        </div>
                      </div>

                      <input
                        type="text"
                        value={q.text}
                        disabled={isRestrictedEdit}
                        onChange={e => {
                          const qs = [...(newQuiz.questions || [])];
                          qs[qIndex].text = e.target.value;
                          setNewQuiz(p => ({ ...p, questions: qs }));
                        }}
                        className={`w-full bg-transparent border-0 px-0 py-2 text-xl font-semibold text-white focus:ring-0 outline-none placeholder:text-zinc-800 ${isRestrictedEdit ? 'opacity-60 cursor-not-allowed' : ''}`}
                        placeholder="Define the problem..."
                      />

                      {q.type === "mcq" && (
                        <div className="mt-6 space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest flex items-center gap-1.5">
                              Options & Answer Key
                            </span>
                            <span className="text-[10px] text-emerald-400 font-mono flex items-center gap-1 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 w-fit">
                              <CheckCircle className="w-3 h-3 text-emerald-400" />
                              Changing correct option updates all students' marks automatically
                            </span>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {q.options?.map((opt, oIndex) => (
                              <div key={oIndex} className="flex gap-3 items-center group/opt">
                                <button
                                  type="button"
                                  disabled={isRestrictedEdit}
                                  onClick={() => {
                                    const qs = [...(newQuiz.questions || [])];
                                    qs[qIndex].correctOption = oIndex;
                                    setNewQuiz(p => ({ ...p, questions: qs }));
                                  }}
                                  className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                                    q.correctOption === oIndex 
                                      ? 'bg-emerald-500 border-emerald-400 text-black shadow-[0_0_10px_rgba(16,185,129,0.5)]' 
                                      : 'border-zinc-700 hover:border-zinc-400 bg-zinc-900/60'
                                  }`}
                                  title={q.correctOption === oIndex ? "Current Correct Option (Answer Key)" : "Click to set as correct answer key"}
                                >
                                  {q.correctOption === oIndex && <CheckCircle className="w-3.5 h-3.5 text-black stroke-[3]" />}
                                </button>
                                <div className="flex-grow relative flex items-center">
                                  <input
                                    type="text"
                                    value={opt}
                                    disabled={isRestrictedEdit}
                                    onChange={e => {
                                      const qs = [...(newQuiz.questions || [])];
                                      qs[qIndex].options![oIndex] = e.target.value;
                                      setNewQuiz(p => ({ ...p, questions: qs }));
                                    }}
                                    className={`w-full bg-black/50 px-4 py-3 rounded-xl border text-sm transition-all outline-none ${
                                      q.correctOption === oIndex 
                                        ? 'border-emerald-500/60 text-white bg-emerald-950/20 shadow-inner' 
                                        : 'border-white/10 text-zinc-300 focus:border-white'
                                    } ${isRestrictedEdit ? 'opacity-50 cursor-not-allowed border-dashed' : ''}`}
                                    placeholder={`Candidate Option ${oIndex + 1}`}
                                  />
                                  {q.correctOption === oIndex && (
                                    <span className="absolute right-9 text-[9px] font-black uppercase tracking-wider text-emerald-400 bg-emerald-500/20 px-2 py-0.5 rounded border border-emerald-500/30 pointer-events-none hidden sm:inline-block">
                                      Key
                                    </span>
                                  )}
                                  {!isRestrictedEdit && q.options && q.options.length > 2 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const qs = [...(newQuiz.questions || [])];
                                        qs[qIndex].options = qs[qIndex].options?.filter((_, i) => i !== oIndex);
                                        if (qs[qIndex].correctOption === oIndex) {
                                          qs[qIndex].correctOption = undefined;
                                        } else if (qs[qIndex].correctOption !== undefined && qs[qIndex].correctOption > oIndex) {
                                          qs[qIndex].correctOption! -= 1;
                                        }
                                        setNewQuiz(p => ({ ...p, questions: qs }));
                                      }}
                                      className="absolute right-2 p-2 text-zinc-700 hover:text-white opacity-0 group-hover/opt:opacity-100 transition-all cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                            {!isRestrictedEdit && (
                              <button
                                type="button"
                                onClick={() => {
                                  const qs = [...(newQuiz.questions || [])];
                                  qs[qIndex].options = [...(qs[qIndex].options || []), ""];
                                  setNewQuiz(p => ({ ...p, questions: qs }));
                                }}
                                className="text-[10px] uppercase font-bold text-white hover:text-zinc-300 transition-colors text-left pl-5 cursor-pointer py-2"
                              >
                                + Expand Logic Gate
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {q.type === "code" && (
                        <div className="mt-6 flex items-center gap-4">
                          <label className="text-[10px] uppercase font-bold text-zinc-500 tracking-widest">Environment</label>
                          <select
                            value={q.language}
                            disabled={isRestrictedEdit}
                            onChange={e => {
                              const qs = [...(newQuiz.questions || [])];
                              qs[qIndex].language = e.target.value;
                              setNewQuiz(p => ({ ...p, questions: qs }));
                            }}
                            className={`bg-black px-4 py-2 rounded-lg border border-white/10 text-xs text-zinc-300 outline-none focus:border-white transition-all uppercase font-bold ${isRestrictedEdit ? 'opacity-50 cursor-not-allowed' : ''}`}
                          >
                            <option value="javascript">JavaScript</option>
                            <option value="python">Python</option>
                            <option value="cpp">C++ Core</option>
                            <option value="java">JVM / Java</option>
                          </select>
                        </div>
                      )}

                      {/* Optional Question Image Section */}
                      <div className="mt-6 pt-6 border-t border-slate-800/20 flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
                        <div className="flex-grow w-full">
                          <label className="text-[9px] uppercase font-bold text-slate-500 mb-1.5 block tracking-widest flex items-center gap-1.5">
                            <ImageIcon className="w-3.5 h-3.5 text-indigo-400" />
                            Question Illustration / Reference Image (Optional)
                          </label>
                          <div className="flex w-full flex-col sm:flex-row gap-3">
                            <input
                              type="text"
                              placeholder="Paste image URL (e.g. https://...)"
                              value={q.imageUrl || ""}
                              disabled={isRestrictedEdit}
                              onChange={e => {
                                const qs = [...(newQuiz.questions || [])];
                                qs[qIndex].imageUrl = e.target.value;
                                setNewQuiz(p => ({ ...p, questions: qs }));
                              }}
                              className={`flex-grow bg-slate-950 px-4 py-2.5 rounded-xl border border-slate-800/80 text-xs text-slate-200 outline-none transition-all placeholder:text-slate-800 ${isRestrictedEdit ? 'opacity-50 cursor-not-allowed' : 'focus:border-indigo-505 focus:ring-1 focus:ring-indigo-500'}`}
                            />
                            
                            {!isRestrictedEdit && (
                              <label className="bg-slate-900 hover:bg-slate-800 hover:text-white border border-slate-800 text-slate-400 px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap transition-colors flex items-center justify-center gap-2">
                                <Upload className="w-3.5 h-3.5 text-indigo-400" />
                                Attach Local File
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={e => {
                                    const file = e.target.files?.[0];
                                    if (file) {
                                      const reader = new FileReader();
                                      reader.onloadend = () => {
                                        const qs = [...(newQuiz.questions || [])];
                                        qs[qIndex].imageUrl = reader.result as string;
                                        setNewQuiz(p => ({ ...p, questions: qs }));
                                      };
                                      reader.readAsDataURL(file);
                                    }
                                  }}
                                />
                              </label>
                            )}
                          </div>
                        </div>
                        {q.imageUrl && (
                          <div className="relative group bg-slate-900 p-2 rounded-xl border border-slate-800 self-center">
                            <img src={q.imageUrl} alt="Question ref" className="max-h-16 max-w-[140px] rounded object-contain" referrerPolicy="no-referrer" />
                            {!isRestrictedEdit && (
                              <button
                                type="button"
                                onClick={() => {
                                  const qs = [...(newQuiz.questions || [])];
                                  delete qs[qIndex].imageUrl;
                                  setNewQuiz(p => ({ ...p, questions: qs }));
                                }}
                                className="absolute -top-1.5 -right-1.5 bg-rose-600 text-white p-1 rounded-full hover:bg-rose-500 opacity-0 group-hover:opacity-100 transition-opacity shadow-lg flex items-center justify-center cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-8 border-t border-slate-800 space-y-4">
                {quizPackageError && (
                  <div className="bg-rose-500/10 border border-rose-500/30 rounded-xl px-3.5 py-2.5 text-rose-300 text-xs flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                      <span>{quizPackageError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setQuizPackageError(null)}
                      className="text-rose-400 hover:text-rose-200 text-[10px] font-bold uppercase tracking-wider shrink-0 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                {quizPackageNotice && (
                  <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3.5 py-2.5 text-emerald-300 text-xs flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>{quizPackageNotice}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setQuizPackageNotice(null)}
                      className="text-emerald-400 hover:text-emerald-200 text-[10px] font-bold uppercase tracking-wider shrink-0 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-stretch gap-3 sm:gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        setQuizPackageError(null);
                        if (!newQuiz.questions || newQuiz.questions.length === 0) {
                          setQuizPackageError("Add at least one question before downloading the quiz file.");
                          return;
                        }
                        const fileName = downloadQuizPackageFile(newQuiz);
                        setQuizPackageNotice(
                          `Downloaded "${fileName}" locally (not saved to database). Upload this exact file anytime to recreate the quiz.`
                        );
                      } catch (err: any) {
                        setQuizPackageError(err?.message || "Failed to download quiz package.");
                      }
                    }}
                    title="Download your drafted quiz locally (.quiz.json) without saving to the database"
                    className="flex-1 min-w-[150px] py-4 sm:py-5 px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-slate-500 text-slate-200 hover:text-white text-xs font-bold uppercase tracking-widest flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-4 h-4 text-emerald-400 shrink-0" />
                    Download Quiz
                  </button>

                  {!isRestrictedEdit && (
                    <label
                      title="Upload a .quiz.json file to load a drafted quiz"
                      className="flex-1 min-w-[150px] py-4 sm:py-5 px-4 rounded-2xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 hover:border-indigo-400 text-indigo-200 hover:text-white text-xs font-bold uppercase tracking-widest flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap"
                    >
                      <Upload className="w-4 h-4 text-indigo-300 shrink-0" />
                      Upload Quiz
                      <input
                        type="file"
                        accept=".quiz.json,.json,application/json"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (!file) return;
                          try {
                            setError(null);
                            setQuizPackageError(null);
                            setQuizPackageNotice(null);
                            const rawText = await file.text();
                            const { quizDraft, questionCount, durationMinutes, matchedSectionsNote } =
                              parseQuizPackageFile(rawText, sections);

                            setNewQuiz((prev) => ({
                              ...quizDraft,
                              isActive: editingQuizId ? prev.isActive : false,
                            }));

                            const titlePreview = quizDraft.title?.trim() || "Untitled Quiz";
                            const actionLabel = editingQuizId ? "Save Quiz" : "Create Quiz";
                            setQuizPackageNotice(
                              `Loaded "${titlePreview}" (${questionCount} question${questionCount === 1 ? "" : "s"} • ${durationMinutes} min${durationMinutes === 1 ? "" : "s"}) from "${file.name}". Click "${actionLabel}" to commit to the database.${
                                matchedSectionsNote ? ` (${matchedSectionsNote})` : ""
                              }`
                            );
                          } catch (err: any) {
                            setQuizPackageError(
                              err?.message ||
                                "Could not upload quiz file. Make sure it matches the .quiz.json format exported by Download Quiz."
                            );
                          }
                        }}
                      />
                    </label>
                  )}

                  <button
                    onClick={() => {
                      setIsCreating(false);
                      setEditingQuizId(null);
                      setQuizPackageNotice(null);
                      setQuizPackageError(null);
                    }}
                    className="flex-1 min-w-[150px] py-4 sm:py-5 px-4 rounded-2xl font-bold uppercase tracking-widest text-xs bg-slate-800 border border-slate-700 text-slate-400 hover:bg-slate-700 transition-all cursor-pointer whitespace-nowrap"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveQuiz}
                    disabled={isCommitting}
                    className="flex-1 min-w-[150px] py-4 sm:py-5 px-4 rounded-2xl font-bold uppercase tracking-widest text-xs bg-white text-black hover:bg-neutral-200 transition-all shadow-xl border border-white flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    {isCommitting ? (
                      <Loader2 className="w-4 h-4 animate-spin text-black" />
                    ) : editingQuizId ? "Save Quiz" : "Create Quiz"}
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}

      {selectedQuiz && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-slate-900 rounded-3xl w-full max-w-5xl p-10 max-h-[90vh] overflow-y-auto border border-slate-800 shadow-2xl"
          >
            <div className="flex justify-between items-center gap-4 flex-wrap mb-10 border-b border-slate-800 pb-8">
              <div>
                <h2 className="text-3xl font-bold text-slate-100 tracking-tight">{selectedQuiz.title}</h2>
                <div className="flex items-center gap-2 flex-wrap mt-1">
                  <p className="text-slate-500 text-xs uppercase tracking-widest">Intelligence Assessment Report</p>
                  {selectedQuiz.clos && selectedQuiz.clos.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {selectedQuiz.clos.map(clo => (
                        <span
                          key={clo}
                          className="text-[10px] font-bold text-indigo-300 uppercase tracking-wider px-2 py-0.5 bg-indigo-500/15 rounded border border-indigo-500/30 font-mono"
                        >
                          {clo}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0 flex-wrap justify-end">
                {(() => {
                  const totalPendingPhotos = submissions.reduce((sum, s) => sum + countUnsyncedPhotosForSub(s), 0);
                  const totalCapturedPhotos = submissions.reduce(
                    (sum, s) => sum + (s.proctoringPhotos?.startPhoto?.dataUrl ? 1 : 0) + (s.proctoringPhotos?.submitPhoto?.dataUrl ? 1 : 0),
                    0
                  );
                  return (
                    <button
                      type="button"
                      onClick={() => handleSyncAllQuizPhotosToDrive(selectedQuiz, submissions)}
                      disabled={loadingSubmissions || isSyncingDrivePhotos || totalCapturedPhotos === 0}
                      className="flex items-center gap-2 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 disabled:bg-slate-900 disabled:text-slate-600 disabled:border-slate-800 disabled:cursor-not-allowed text-white border border-slate-700 rounded-xl text-xs font-bold uppercase tracking-wider transition-all shadow-md cursor-pointer whitespace-nowrap"
                      title={
                        totalCapturedPhotos === 0
                          ? "No verification photos captured yet"
                          : "Save all captured start & submit student photos into your Google Drive folder"
                      }
                    >
                      {isSyncingDrivePhotos ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CloudUpload className="w-4 h-4" />
                      )}
                      <span>
                        {isSyncingDrivePhotos
                          ? "Saving to Drive..."
                          : totalPendingPhotos > 0
                            ? `Save Photos to Drive (${totalPendingPhotos})`
                            : "Photos in Drive"}
                      </span>
                    </button>
                  );
                })()}
                <button
                  type="button"
                  onClick={() => handleDownloadQuestionsAnswersXlsx(selectedQuiz, submissions)}
                  disabled={
                    loadingSubmissions ||
                    submissions.length === 0 ||
                    !(selectedQuiz.questions || []).some(q => q.type !== "mcq")
                  }
                  className="flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-neutral-200 disabled:bg-slate-800 disabled:text-slate-500 disabled:border-slate-700 disabled:cursor-not-allowed text-black border border-white rounded-xl text-xs font-bold uppercase tracking-wider transition-all shadow-md cursor-pointer whitespace-nowrap"
                  title={
                    !(selectedQuiz.questions || []).some(q => q.type !== "mcq")
                      ? "No non-MCQ questions to export"
                      : "Download student text and code questions and answers as XLSX (excludes MCQs)"
                  }
                >
                  <Download className="w-4 h-4" />
                  <span>Download XLSX</span>
                </button>
                <button 
                  onClick={() => {
                    setDriveSyncStatus(null);
                    setSelectedQuiz(null);
                  }}
                  className="p-3 text-slate-500 hover:bg-slate-800 rounded-full transition-colors cursor-pointer"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
            </div>

            {driveSyncStatus && (
              <div
                className={`mb-6 px-4 py-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 ${
                  driveSyncStatus.type === "success"
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                    : driveSyncStatus.type === "error"
                      ? "bg-red-500/10 border-red-500/30 text-red-300"
                      : "bg-slate-800/80 border-slate-700 text-slate-300"
                }`}
              >
                <div className="flex items-center gap-3 flex-wrap">
                  <span>{driveSyncStatus.text}</span>
                  {driveSyncStatus.folderUrl && (
                    <a
                      href={driveSyncStatus.folderUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 underline font-bold hover:opacity-80 whitespace-nowrap"
                    >
                      Open Folder in Drive
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setDriveSyncStatus(null)}
                  className="text-current opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {loadingSubmissions ? (
              <div className="flex flex-col items-center justify-center py-32 space-y-4">
                <div className="w-10 h-10 border-4 border-slate-800 border-t-indigo-500 rounded-full animate-spin" />
                <p className="text-[10px] text-slate-500 uppercase tracking-[0.2em]">Retreiving Cloud Data...</p>
              </div>
            ) : submissions.length === 0 ? (
              <div className="text-center py-24 bg-slate-950 rounded-3xl border-2 border-dashed border-slate-800">
                <Users className="w-16 h-16 text-slate-800 mx-auto mb-6" />
                <p className="text-slate-500 uppercase font-bold tracking-widest text-xs">No Data Signal Detected</p>
              </div>
            ) : (() => {
              const filteredSubmissions = submissions.filter(sub => {
                if (!searchStudentQuery.trim()) return true;
                const q = searchStudentQuery.toLowerCase().trim();
                const studentProf = allUsers.find(u => u.uid === sub.studentId || u.email.trim().toLowerCase() === (sub.studentEmail || "").trim().toLowerCase());
                const studentName = (studentProf?.displayName || "").toLowerCase();
                const studentEmail = (sub.studentEmail || "").toLowerCase();
                const studentUid = (sub.studentId || "").toLowerCase();

                return studentEmail.includes(q) || studentName.includes(q) || studentUid.includes(q);
              });

              const totalQuizMarks = selectedQuiz.questions.reduce(
                (acc, q) => acc + (q.type === "mcq" ? 1 : (q.marks ?? 2)),
                0
              );

              return (
                <div className="space-y-3">
                  {/* Search Bar for Roll No / Email / Name */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-slate-950/60 p-4 border border-slate-800/80 rounded-2xl">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={searchStudentQuery}
                        onChange={(e) => setSearchStudentQuery(e.target.value)}
                        placeholder="Search student by Roll No, Email, or Name..."
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-11 pr-10 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-all font-mono"
                      />
                      {searchStudentQuery && (
                        <button
                          onClick={() => setSearchStudentQuery("")}
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-300 rounded-full"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    <div className="text-xs font-mono text-slate-400 bg-slate-900 px-4 py-2.5 rounded-xl border border-slate-800 flex items-center justify-center gap-2 whitespace-nowrap">
                      <Users className="w-3.5 h-3.5 text-white" />
                      <span>Showing <strong className="text-white">{filteredSubmissions.length}</strong> of <strong className="text-slate-300">{submissions.length}</strong> submissions</span>
                    </div>
                  </div>

                  {filteredSubmissions.length === 0 ? (
                    <div className="text-center py-16 bg-slate-950/50 rounded-2xl border border-dashed border-slate-800">
                      <Search className="w-10 h-10 text-slate-700 mx-auto mb-3" />
                      <p className="text-slate-300 font-bold text-sm">No student found matching "{searchStudentQuery}"</p>
                      <p className="text-slate-500 text-xs mt-1">Try searching by Roll No, Registration ID, Email, or Name</p>
                      <button 
                        onClick={() => setSearchStudentQuery("")} 
                        className="mt-4 px-4 py-2 bg-neutral-800 text-white hover:bg-neutral-700 rounded-xl text-xs font-mono font-bold transition-all border border-neutral-700 cursor-pointer"
                      >
                        Clear Search Filter
                      </button>
                    </div>
                  ) : (
                    filteredSubmissions.map(sub => {
                      const studentProf = allUsers.find(u => u.uid === sub.studentId || u.email.trim().toLowerCase() === (sub.studentEmail || "").trim().toLowerCase());
                      const studentName = studentProf?.displayName || "";
                      const registrationNo = sub.studentEmail
                        ? sub.studentEmail.split("@")[0].toUpperCase()
                        : (sub.studentId || "N/A");
                      const awardedMarks = sub.gradedScore !== undefined ? sub.gradedScore : (sub.score !== undefined ? sub.score : 0);
                      const maxMarks = sub.total || sub.totalMCQs || totalQuizMarks;
                      const isViewing = viewingSubmissionId === sub.id;
                      const isEditing = editingSubmissionId === sub.id;

                      return (
                        <div key={sub.id} className="px-5 py-3.5 bg-slate-950/60 border border-slate-800 rounded-xl hover:border-slate-700 transition-all">
                          {/* Single-Line Row: Registration Number, Marks, Edit Marks, View */}
                          <div className="flex items-center justify-between gap-4 flex-wrap sm:flex-nowrap">
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="font-mono font-bold text-sm text-white tracking-wider uppercase whitespace-nowrap">
                                {registrationNo}
                              </span>
                              {studentName && studentName.toLowerCase() !== registrationNo.toLowerCase() && (
                                <span className="text-xs text-slate-400 truncate hidden md:inline">
                                  ({studentName})
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2.5 shrink-0 ml-auto">
                              {/* Marks */}
                              <div className="flex items-center gap-1.5 px-3 py-1.5 bg-white/10 border border-white/20 rounded-lg font-mono text-xs whitespace-nowrap">
                                <span className="text-[10px] text-slate-400 uppercase font-bold">Marks:</span>
                                <span className="font-bold text-white">{awardedMarks}</span>
                                <span className="text-slate-400">/ {maxMarks}</span>
                              </div>

                              {/* Edit Marks Button */}
                              <button
                                type="button"
                                onClick={() => {
                                  if (isEditing) {
                                    setEditingSubmissionId(null);
                                  } else {
                                    startEditingGrade(sub);
                                  }
                                }}
                                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap border ${
                                  isEditing
                                    ? "bg-slate-800 text-white border-slate-600"
                                    : "bg-white hover:bg-neutral-200 text-black border-white"
                                }`}
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Edit Marks</span>
                              </button>

                              {/* View Attempted Quiz Button */}
                              <button
                                type="button"
                                onClick={() => setViewingSubmissionId(prev => prev === sub.id ? null : sub.id)}
                                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap border ${
                                  isViewing
                                    ? "bg-white text-black border-white"
                                    : "bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700"
                                }`}
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>{isViewing ? "Hide" : "View"}</span>
                              </button>
                            </div>
                          </div>

                          {/* Inline Edit Marks Panel */}
                          {isEditing && (
                            <div className="mt-4 p-4 bg-slate-900 border border-neutral-700 rounded-xl space-y-3 shadow-xl">
                              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                                <div className="md:col-span-1">
                                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Awarded Score / Marks</label>
                                  <input
                                    type="number"
                                    value={editGradedScore}
                                    onChange={(e) => setEditGradedScore(e.target.value)}
                                    placeholder={sub.score !== undefined ? String(sub.score) : "e.g. 10"}
                                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-white transition-all font-mono"
                                  />
                                </div>
                                
                                <div className="md:col-span-3">
                                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Feedback & Academic Notes</label>
                                  <input
                                    type="text"
                                    value={editGradedFeedback}
                                    onChange={(e) => setEditGradedFeedback(e.target.value)}
                                    placeholder="Provide custom constructive comments or code evaluation notes..."
                                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-white transition-all"
                                  />
                                </div>
                              </div>

                              <div className="flex justify-end gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => setEditingSubmissionId(null)}
                                  className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSaveGrade(sub)}
                                  className="px-4 py-1.5 bg-white hover:bg-neutral-200 text-black border border-white rounded-lg text-xs font-bold uppercase tracking-wider shadow-lg transition-all flex items-center gap-1.5 cursor-pointer"
                                >
                                  <CheckCircle className="w-3.5 h-3.5 text-black" />
                                  Save Grade
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Attempted Quiz Details (Shown when View is clicked) */}
                          {isViewing && (
                            <div className="mt-4 pt-4 border-t border-slate-800 space-y-4">
                              <div className="flex items-center justify-between text-xs text-slate-400 font-mono flex-wrap gap-2">
                                <span>Student Email: <strong className="text-slate-200">{sub.studentEmail || "N/A"}</strong></span>
                                <span className="flex items-center gap-1.5">
                                  <span>Submitted through app: <strong className="text-slate-200">{safeFormatDate(sub.submittedAt)}</strong></span>
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-white/10 text-white border border-white/20">
                                    [App]
                                  </span>
                                </span>
                              </div>

                              {sub.gradedFeedback && (
                                <div className="p-3.5 bg-white/5 border border-white/10 rounded-xl">
                                  <span className="text-[10px] font-bold text-white uppercase tracking-widest block mb-1">Academic Feedback</span>
                                  <p className="text-slate-300 text-xs italic leading-relaxed">"{sub.gradedFeedback}"</p>
                                </div>
                              )}

                              {/* Verification Photos (Start & Submission) */}
                              {(sub.proctoringPhotos?.startPhoto || sub.proctoringPhotos?.submitPhoto) && (
                                <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl space-y-3">
                                  <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <div className="flex items-center gap-2">
                                      <Camera className="w-4 h-4 text-white" />
                                      <span className="text-[10px] font-bold text-white uppercase tracking-widest">
                                        Verification Photos
                                      </span>
                                    </div>
                                    {countUnsyncedPhotosForSub(sub) > 0 && (
                                      <button
                                        type="button"
                                        disabled={syncingSubmissionId === sub.id}
                                        onClick={() => handleSyncSingleSubmissionPhotosToDrive(selectedQuiz, sub)}
                                        className="inline-flex items-center gap-1.5 px-3 py-1 bg-white hover:bg-neutral-200 text-black rounded-lg text-[10px] font-bold uppercase tracking-wider cursor-pointer disabled:opacity-50"
                                      >
                                        {syncingSubmissionId === sub.id ? (
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                        ) : (
                                          <CloudUpload className="w-3 h-3" />
                                        )}
                                        Save to My Drive
                                      </button>
                                    )}
                                  </div>

                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    {([
                                      { label: "Start Photo", photo: sub.proctoringPhotos?.startPhoto },
                                      { label: "Submission Photo", photo: sub.proctoringPhotos?.submitPhoto }
                                    ]).map(({ label, photo }) => (
                                      <div
                                        key={label}
                                        className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2"
                                      >
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                                            {label}
                                          </span>
                                          {photo?.driveWebViewLink && (
                                            <a
                                              href={photo.driveWebViewLink}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-300 hover:text-indigo-200"
                                            >
                                              Open in Drive
                                              <ExternalLink className="w-3 h-3" />
                                            </a>
                                          )}
                                        </div>
                                        {photo?.dataUrl ? (
                                          <img
                                            src={photo.dataUrl}
                                            alt={`${label} for ${sub.studentEmail}`}
                                            className="w-full h-44 object-cover rounded-lg border border-slate-800 bg-black"
                                          />
                                        ) : (
                                          <div className="w-full h-44 rounded-lg border border-dashed border-slate-800 flex items-center justify-center text-[11px] text-slate-500 px-3 text-center">
                                            {photo?.error || "No photo captured"}
                                          </div>
                                        )}
                                        {photo?.capturedAt && (
                                          <p className="text-[10px] font-mono text-slate-500">
                                            {safeFormatDate(photo.capturedAt)}
                                          </p>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              <div className="bg-slate-900 rounded-xl p-5 space-y-6">
                                {selectedQuiz.questions.map((q, idx) => (
                                  <div key={q.id} className="border-b last:border-0 border-slate-800 pb-6 last:pb-0">
                                    <div className="flex items-center gap-3 mb-2.5 flex-wrap">
                                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-2 py-0.5 bg-slate-800 rounded border border-slate-700">
                                        Prompt {idx + 1} • {q.type}
                                      </span>
                                      {q.clo && (
                                        <span className="text-[10px] font-bold text-indigo-300 uppercase tracking-widest px-2 py-0.5 bg-indigo-500/15 rounded border border-indigo-500/30 font-mono">
                                          {q.clo}
                                        </span>
                                      )}
                                      <span className="text-[10px] font-bold text-amber-400 uppercase tracking-widest px-2.5 py-0.5 bg-amber-500/10 rounded-lg border border-amber-500/20 font-mono ml-auto">
                                        {q.type === 'mcq' ? 1 : (q.marks ?? 2)} {q.type === 'mcq' || (q.marks === 1) ? 'Mark' : 'Marks'}
                                      </span>
                                    </div>
                                    <p className="text-slate-200 font-medium mb-3 text-sm leading-relaxed">{q.text}</p>
                                    <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 text-sm font-mono text-slate-300">
                                      {q.type === 'code' ? (
                                        <pre className="whitespace-pre-wrap leading-relaxed">{(sub.answers || {})[q.id] as string || "NO RESPONSE RECORDED"}</pre>
                                      ) : (
                                        <p className="leading-relaxed">{(sub.answers || {})[q.id] as string || 'NO RESPONSE RECORDED'}</p>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              );
            })()}
          </motion.div>
        </div>
      )}

      {/* Side Menu Drawer for Security & Performance Analytics */}
      <AnimatePresence>
        {isSideMenuOpen && (
          <div className="fixed inset-0 z-50 flex justify-end">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsSideMenuOpen(false)}
              className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            />

            {/* Drawer Content */}
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="relative w-full max-w-xl bg-slate-900 border-l border-slate-800 h-full flex flex-col shadow-2xl z-10"
            >
              {/* Drawer Header */}
              <div className="p-6 border-b border-slate-800 flex items-center justify-between bg-slate-950/40">
                <div className="flex items-center gap-3">
                  <div className="bg-white/10 p-2.5 rounded-xl border border-white/20">
                    <ShieldAlert className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-100">Oversight Operations Insights</h3>
                    <p className="text-[10px] text-slate-400 font-mono uppercase tracking-wider">Security Breaches & Section Stats</p>
                  </div>
                </div>
                <button
                  onClick={() => setIsSideMenuOpen(false)}
                  className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Drawer Scrollable Area */}
              <div className="flex-grow overflow-y-auto p-6 space-y-8 custom-scrollbar">
                
                {/* Protocol Scope Filter */}
                <div className="bg-slate-950/45 border border-slate-800 p-4 rounded-xl space-y-2 select-none">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-white animate-pulse" />
                    <span className="text-[9px] font-black text-white uppercase tracking-widest font-mono">Scoped Assessment Protocol</span>
                  </div>
                  <select
                    value={selectedAnalyticsQuizId || ""}
                    onChange={(e) => setSelectedAnalyticsQuizId(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-800 text-slate-200 rounded-lg px-3 py-2 text-xs font-semibold focus:outline-none focus:border-white cursor-pointer hover:border-slate-700 transition-colors"
                  >
                    <option value="all">All Assessment Protocols</option>
                    {quizzes.map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.title} {q.isActive ? "• (LIVE)" : "• (DRAFT)"}
                      </option>
                    ))}
                  </select>
                </div>
                
                {/* SECTION 1: SECTION-WISE SECURITY BREACHES */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 pb-2 border-b border-slate-800">
                    <Shield className="w-4 h-4 text-white" />
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-300">Security Breaches (Section-Wise)</span>
                  </div>

                  {Object.entries(getBreachesBySection()).filter(([_, records]) => records.length > 0).length === 0 ? (
                    <div className="bg-slate-950/40 border border-slate-800/80 p-6 rounded-2xl text-center">
                      <CheckCircle className="w-8 h-8 text-white/60 mx-auto mb-2" />
                      <p className="text-xs text-slate-400 font-medium font-sans">All student systems report stable integrity</p>
                      <p className="text-[10px] text-slate-500 mt-1 font-mono uppercase tracking-wider">No violations recorded across all sections</p>
                    </div>
                  ) : (
                    <div className="space-y-6">
                      {Object.entries(getBreachesBySection()).map(([sectionId, records]) => {
                        if (records.length === 0) return null;
                        const secName = sections.find(s => s.id === sectionId)?.name || sectionId;

                        return (
                          <div key={sectionId} className="bg-slate-950/30 border border-slate-800 rounded-2xl p-4 space-y-3">
                            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                              <span className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5 font-sans">
                                <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                                Section: {secName}
                              </span>
                              <span className="px-2 py-0.5 bg-white/10 text-white text-[10px] uppercase font-bold rounded border border-white/20 font-mono">
                                {records.length} breach{records.length > 1 ? "es" : ""}
                              </span>
                            </div>

                            <div className="space-y-3">
                              {records.map((b, idx) => (
                                <div key={idx} className="bg-slate-900/60 p-3 rounded-xl border border-slate-800/50 space-y-1.5">
                                  <div className="flex items-start justify-between gap-2">
                                    <div>
                                      <p className="text-xs font-bold text-slate-100 font-sans">{b.studentName}</p>
                                      <p className="text-[10px] text-slate-500 font-mono">{b.studentEmail}</p>
                                    </div>
                                    <span className="text-[10px] font-mono text-white font-bold bg-white/10 px-2 py-0.5 rounded border border-white/20">
                                      {b.violationCount} Violations
                                    </span>
                                  </div>

                                  <div className="text-[11px] text-slate-400 font-sans">
                                    Protocol: <span className="text-slate-300 font-semibold">{b.quizTitle}</span>
                                  </div>

                                  {/* Detailed violations list */}
                                  <div className="pt-1 select-none">
                                    <div className="bg-neutral-950 rounded-lg border border-neutral-800 p-2.5 text-[10px] text-neutral-300 font-mono space-y-1">
                                      {b.violations.map((v, vidx) => (
                                        <div key={vidx} className="flex justify-between items-center">
                                          <span>
                                            ↳ {
                                              v.type === "fullscreen-exit" || v.type === "fullscreen_change"
                                                ? "Exited Fullscreen Mode"
                                                : v.type === "visibility-hidden" || v.type === "tab_switch"
                                                ? "Minimized / Switched Tab"
                                                : v.type === "window-blur"
                                                ? "Lost Window Focus / Clicked Away"
                                                : v.type === "key-escape-press"
                                                ? "Escape Key Pressed (Attempted Exit)"
                                                : v.type === "key-system-press"
                                                ? "Windows / OS Shortcut Key Intercepted"
                                                : v.type === "audio-voice-activity" || v.type === "audio-activity" || v.type === "AUDIO_ACTIVITY"
                                                ? "Audio Activity (Informational — Not Cheating)"
                                                : v.type === "mic-permission-denied"
                                                ? "Microphone Permission Inactive"
                                                : v.type || "Lockdown Violation"
                                            }
                                          </span>
                                          <span className="text-[8px] text-neutral-500 font-mono tracking-tighter">
                                            {safeFormatDate(v.timestamp, "h:mm:ss a")}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>

                                  {/* Deletion & Reset Actions */}
                                  <div className="flex gap-2 pt-2 border-t border-slate-800/40 select-none">
                                    {isClearingBreachSubmissionId === b.submissionId ? (
                                      <div className="w-full flex flex-col gap-1.5 p-2 bg-white/10 border border-white/20 rounded-lg">
                                        <p className="text-[10px] text-white font-bold uppercase tracking-wider text-center font-sans">Clear breach violations but keep quiz records?</p>
                                        <div className="flex gap-1 font-sans">
                                          <button
                                            onClick={() => handleClearBreach(b.submissionId)}
                                            className="flex-1 py-1 bg-white hover:bg-neutral-200 text-black rounded text-[10px] font-bold transition-colors cursor-pointer"
                                          >
                                            Yes, Pardon
                                          </button>
                                          <button
                                            onClick={() => setIsClearingBreachSubmissionId(null)}
                                            className="flex-1 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold transition-colors cursor-pointer"
                                          >
                                            Cancel
                                          </button>
                                        </div>
                                      </div>
                                    ) : isDeletingSubmissionId === b.submissionId ? (
                                      <div className="w-full flex flex-col gap-1.5 p-2 bg-neutral-900 border border-neutral-700 rounded-lg">
                                        <p className="text-[10px] text-neutral-200 font-bold uppercase tracking-wider text-center font-sans">Delete submission record so they can retake?</p>
                                        <div className="flex gap-1 font-sans">
                                          <button
                                            onClick={() => handleDeleteSubmission(b.submissionId)}
                                            className="flex-1 py-1 bg-neutral-800 hover:bg-neutral-700 text-white rounded text-[10px] font-bold transition-colors cursor-pointer"
                                          >
                                            Yes, Delete Submission
                                          </button>
                                          <button
                                            onClick={() => setIsDeletingSubmissionId(null)}
                                            className="flex-1 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold transition-colors cursor-pointer"
                                          >
                                            No, Keep
                                          </button>
                                        </div>
                                      </div>
                                    ) : (
                                      <div className="flex flex-col sm:flex-row gap-2 w-full">
                                        <button
                                          onClick={() => setIsClearingBreachSubmissionId(b.submissionId)}
                                          className="flex-1 py-1.5 px-2 bg-white/10 hover:bg-white/20 text-[10px] font-bold text-white border border-white/20 rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                                          title="Pardon student's breach violations, keeping exam answers and grading"
                                        >
                                          <CheckCircle className="w-3 h-3 text-white" />
                                          Clear Breach Only
                                        </button>
                                        <button
                                          onClick={() => setIsDeletingSubmissionId(b.submissionId)}
                                          className="flex-1 py-1.5 px-2 bg-slate-950/25 hover:bg-slate-800/45 text-[10px] font-bold text-slate-400 hover:text-slate-200 border border-slate-800 hover:border-slate-700 rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                                          title="Deletes this submission fully so they can retake the quiz"
                                        >
                                          <RefreshCw className="w-3 h-3 text-slate-400" />
                                          Reset Submission
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* SECTION 2: SECTION PERFORMANCE AVERAGES */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 pb-2 border-b border-slate-800">
                    <BarChart3 className="w-4 h-4 text-white" />
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-300">Section Performance Averages</span>
                  </div>

                  {getSectionAverages().length === 0 ? (
                    <div className="bg-slate-950/40 border border-slate-800/80 p-6 rounded-2xl text-center text-slate-500">
                      No assignments exist for average marks computation.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {getSectionAverages().map((secAvg) => (
                        <div key={secAvg.sectionId} className="bg-slate-950/40 border border-slate-800 rounded-2xl p-5 space-y-4">
                          <div className="flex items-center justify-between">
                            <div>
                              <h4 className="font-bold text-slate-200 text-sm font-sans">{secAvg.sectionName}</h4>
                              <p className="text-[10px] text-slate-500 font-mono uppercase tracking-wider">
                                {secAvg.totalSubmissionsCount} submission{secAvg.totalSubmissionsCount === 1 ? "" : "s"} tracked
                              </p>
                            </div>
                            <div className="flex flex-col items-end">
                              <span className="text-[10px] text-slate-500 font-mono uppercase font-bold text-right">Avg Score</span>
                              <span className="text-xl font-black text-white font-mono">
                                {secAvg.averageScoreNormalised}%
                              </span>
                            </div>
                          </div>

                          {/* Progress bar */}
                          <div className="w-full bg-slate-900 rounded-full h-2 overflow-hidden border border-slate-800">
                            <div
                              className="bg-white h-full rounded-full transition-all duration-500"
                              style={{ width: `${Math.min(secAvg.averageScoreNormalised, 100)}%` }}
                            />
                          </div>

                          {/* Quiz breakdown within the section */}
                          {secAvg.quizBreakdown.length > 0 && (
                            <div className="pt-2.5 space-y-2 border-t border-slate-800/60">
                              <p className="text-[10px] font-bold text-white uppercase tracking-widest block mb-1">Breakdown Per Protocol</p>
                              <div className="space-y-1.5 font-mono text-[11px] text-slate-400">
                                {secAvg.quizBreakdown.map((qb) => (
                                  <div key={qb.quizId} className="flex justify-between items-center bg-slate-900/40 px-3 py-1.5 rounded-lg border border-slate-800">
                                    <span className="truncate max-w-[240px] text-slate-300 font-sans font-medium">{qb.quizTitle}</span>
                                    <span className="font-mono text-white font-semibold ml-2 text-right">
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

              </div>

              {/* Drawer Footer */}
              <div className="p-6 border-t border-slate-800 bg-slate-950/20 text-center text-slate-650 text-[10px] font-mono uppercase tracking-widest mt-auto">
                Academic Integrity Monitor • Live Diagnostics
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}