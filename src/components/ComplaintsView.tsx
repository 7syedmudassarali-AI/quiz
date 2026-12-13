import { useState, useEffect, useMemo, useRef, FormEvent, MouseEvent } from "react";
import { api } from "../lib/api";
import { Complaint, ComplaintCategory, ComplaintStatus, UserProfile, Quiz, Section, Submission } from "../types";
import { 
  MessageSquareWarning, 
  Search, 
  Plus, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  X, 
  RefreshCw, 
  Loader2, 
  Send, 
  ShieldCheck, 
  Trash2, 
  Download, 
  GraduationCap, 
  CheckCircle, 
  HelpCircle, 
  Timer, 
  AlertTriangle,
  Lock,
  Info,
  Mail,
  ExternalLink,
  Copy,
  Wrench,
  Eye,
  Check,
  ChevronDown
} from "lucide-react";
import * as XLSX from "xlsx";

interface ComplaintsViewProps {
  currentUser: UserProfile;
}

export default function ComplaintsView({ currentUser }: ComplaintsViewProps) {
  const isStudent = currentUser.role === "student";
  const isProfessor = currentUser.role === "professor";
  const isAdmin = currentUser.role === "admin";
  const isFaculty = isProfessor || isAdmin;

  const isSuperAdmin = 
    currentUser.email.trim().toLowerCase() === "7syedmudassarali@gmail.com" ||
    currentUser.email.trim().toLowerCase() === "syed.mudassaralishah13@gmail.com";

  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);

  // Filter & Search states
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  // Modal / Form states
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedComplaint, setSelectedComplaint] = useState<Complaint | null>(null);

  // In-App Deletion Modal State (Eliminates window.confirm iframe blocks)
  const [complaintToDelete, setComplaintToDelete] = useState<Complaint | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showBatchPurgeModal, setShowBatchPurgeModal] = useState<boolean>(false);
  const [batchPurgeType, setBatchPurgeType] = useState<"older7" | "allResolved">("older7");
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // New Complaint Form (Professors & Admins filing on behalf of students)
  const [formData, setFormData] = useState({
    studentId: "",
    subject: "",
    category: "quiz_issue" as ComplaintCategory,
    quizId: "",
    sectionId: "",
    description: ""
  });
  const [showEmailDropdown, setShowEmailDropdown] = useState(false);
  const [isFilteringEmails, setIsFilteringEmails] = useState(false);
  const emailComboboxRef = useRef<HTMLDivElement>(null);

  // Admin Response / Resolution State
  const [adminResponseText, setAdminResponseText] = useState("");
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  // Brevo Diagnostics & Testing Modal State
  const [showBrevoModal, setShowBrevoModal] = useState(false);
  const [brevoModalTab, setBrevoModalTab] = useState<"test" | "preview">("test");
  const [previewType, setPreviewType] = useState<"submission" | "resolved">("submission");
  const [testEmailAddress, setTestEmailAddress] = useState(currentUser.email || "7syedmudassarali@gmail.com");
  const [isTestingBrevo, setIsTestingBrevo] = useState(false);
  const [brevoTestResult, setBrevoTestResult] = useState<{
    status?: "idle" | "success" | "error";
    message?: string;
    ipDetected?: string;
  }>({ status: "idle" });

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 5000);
  };

  const handleTestBrevoEmail = async () => {
    if (!testEmailAddress.trim() || !testEmailAddress.includes("@")) {
      showToast("Please enter a valid recipient email address for testing.");
      return;
    }
    try {
      setIsTestingBrevo(true);
      setBrevoTestResult({ status: "idle" });
      const res = await api.sendResolutionEmail({
        toEmail: testEmailAddress.trim(),
        toName: currentUser.displayName || "Proctoring Admin",
        ticketId: "TEST-" + Math.floor(1000 + Math.random() * 9000),
        subject: "Brevo Email Gateway Test Connection",
        category: "technical",
        quizTitle: "Live API Proctor Diagnostics",
        adminResponse: "This is an automated test message sent from the Proctoring System to verify Brevo SMTP email delivery.",
        status: "resolved",
        resolvedBy: "Resolved by Admin",
        resolvedAt: Date.now()
      });

      if (res.success) {
        setBrevoTestResult({
          status: "success",
          message: `Email successfully accepted by Brevo API! Message ID: ${res.messageId}`
        });
        showToast(`Brevo test email sent successfully to ${testEmailAddress}!`);
      } else {
        const errMsg = res.error || "Unknown error";
        let ip: string | undefined;
        const ipMatch = errMsg.match(/([0-9a-fA-F:.]+(?:\/[0-9]+)?)/);
        if (ipMatch) {
          ip = ipMatch[1];
        }
        setBrevoTestResult({
          status: "error",
          message: errMsg,
          ipDetected: ip
        });
        showToast("Brevo test failed. See diagnostic details.");
      }
    } catch (err: any) {
      setBrevoTestResult({
        status: "error",
        message: err.message || "Failed to contact email dispatch service"
      });
      showToast("Brevo test failed: " + err.message);
    } finally {
      setIsTestingBrevo(false);
    }
  };

  const loadData = async (forceRefresh: boolean = false) => {
    try {
      setLoading(true);
      const [complaintList, quizList, secList, userList, subList] = await Promise.all([
        api.getComplaints(isStudent ? { studentId: currentUser.uid, studentEmail: currentUser.email } : undefined),
        isStudent ? Promise.resolve([]) : api.getQuizzes(isProfessor ? currentUser.uid : undefined, forceRefresh),
        isStudent ? Promise.resolve([]) : api.getSections(forceRefresh),
        isStudent ? Promise.resolve([]) : api.getUsers(forceRefresh),
        isProfessor ? api.getSubmissions({ professorId: currentUser.uid }, forceRefresh) : Promise.resolve([])
      ]);
      setComplaints(complaintList);
      setQuizzes(quizList);
      setSections(secList);
      setAllUsers(userList);
      setSubmissions(subList);
    } catch (err) {
      console.error("Failed to load complaints data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [currentUser.uid, currentUser.role]);

  useEffect(() => {
    const handleClickOutside = (event: globalThis.MouseEvent) => {
      if (emailComboboxRef.current && !emailComboboxRef.current.contains(event.target as Node)) {
        setShowEmailDropdown(false);
        setIsFilteringEmails(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Handle Form Submission by Faculty / Instructor on behalf of student
  const handleSubmitComplaint = async (e: FormEvent) => {
    e.preventDefault();
    if (isStudent) {
      showToast("Direct complaint submission is disabled for students. Please tell your professor to submit on your behalf.");
      return;
    }
    const rawRecipient = formData.studentId.trim();
    if (!rawRecipient || !formData.subject.trim() || !formData.description.trim()) return;

    const normalizedRecipient = rawRecipient.toLowerCase();
    const isSelf =
      rawRecipient === currentUser.uid ||
      normalizedRecipient === currentUser.email.trim().toLowerCase();
    const targetStudent = allUsers.find(
      u => u.uid === rawRecipient || u.email.trim().toLowerCase() === normalizedRecipient
    );

    if (!isSelf && !targetStudent && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawRecipient)) {
      showToast("Please select a user or enter a valid email address.");
      return;
    }

    try {
      setSubmitting(true);
      const targetQuiz = quizzes.find(q => q.id === formData.quizId);

      const studentUid = isSelf ? currentUser.uid : (targetStudent ? targetStudent.uid : rawRecipient);
      const studentName = isSelf
        ? (currentUser.displayName || currentUser.email)
        : targetStudent
        ? (targetStudent.displayName || targetStudent.email)
        : rawRecipient.split("@")[0] || "Student Candidate";
      const studentEmail = isSelf ? currentUser.email : (targetStudent ? targetStudent.email : rawRecipient);

      const newComplaint = await api.saveComplaint({
        studentId: studentUid,
        studentName: studentName || "User",
        studentEmail: studentEmail,
        subject: formData.subject.trim(),
        category: formData.category,
        description: formData.description.trim(),
        quizId: formData.quizId || undefined,
        quizTitle: targetQuiz?.title || undefined,
        sectionId: formData.sectionId || (targetStudent?.sections?.[0]) || currentUser.sections?.[0] || undefined,
        submittedBy: currentUser.uid,
        submittedByName: currentUser.displayName || currentUser.email,
        submittedByEmail: currentUser.email,
        submittedByRole: currentUser.role
      });

      // Send automated email notification to both student and professor
      let emailDispatched = false;
      try {
        const emailRes = await api.sendComplaintSubmissionEmail({
          studentEmail: studentEmail,
          studentName: studentName,
          professorEmail: currentUser.email,
          professorName: currentUser.displayName || currentUser.email,
          subject: formData.subject.trim(),
          category: formData.category,
          quizTitle: targetQuiz?.title,
          description: formData.description.trim(),
          complaintId: newComplaint.id
        });
        if (emailRes.success) {
          emailDispatched = true;
        }
      } catch (e) {
        console.warn("Could not dispatch complaint confirmation emails:", e);
      }

      setComplaints(prev => [newComplaint, ...prev]);
      setShowSubmitModal(false);
      setShowEmailDropdown(false);
      setIsFilteringEmails(false);
      setFormData({
        studentId: "",
        subject: "",
        category: "quiz_issue",
        quizId: "",
        sectionId: "",
        description: ""
      });
      
      if (emailDispatched) {
        showToast(`Complaint filed! Notification email sent to student (${studentEmail}) & professor (${currentUser.email}).`);
      } else {
        showToast("Complaint ticket filed successfully. You can track its status here.");
      }
    } catch (err) {
      console.error("Failed to submit complaint:", err);
      showToast("Failed to submit complaint ticket.");
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Admin Status Update & Resolution
  const handleUpdateStatus = async (complaintId: string, status: ComplaintStatus) => {
    if (!isAdmin) {
      showToast("Access Denied: Only administrators can update complaint status or resolve tickets.");
      return;
    }
    try {
      setIsUpdatingStatus(true);
      const now = Date.now();
      const targetComplaint = complaints.find(c => c.id === complaintId);
      const targetEmail = targetComplaint?.studentEmail;
      const targetProfEmail = targetComplaint?.submittedByEmail || (targetComplaint?.submittedByRole === "faculty" ? targetComplaint?.submittedByName : undefined);

      const res = await api.updateComplaintStatus(
        complaintId,
        status,
        adminResponseText.trim() || undefined,
        "Resolved by Admin"
      );

      setComplaints(prev =>
        prev.map(c => {
          if (c.id === complaintId) {
            return {
              ...c,
              status,
              adminResponse: adminResponseText.trim() || c.adminResponse,
              resolvedBy: "Resolved by Admin",
              resolvedAt: (status === "resolved" || status === "closed") ? now : c.resolvedAt,
              updatedAt: now
            };
          }
          return c;
        })
      );

      if (selectedComplaint && selectedComplaint.id === complaintId) {
        setSelectedComplaint(prev => prev ? {
          ...prev,
          status,
          adminResponse: adminResponseText.trim() || prev.adminResponse,
          resolvedBy: "Resolved by Admin",
          resolvedAt: (status === "resolved" || status === "closed") ? now : prev.resolvedAt,
          updatedAt: now
        } : null);
      }

      setAdminResponseText("");
      const isResolvedOrClosed = status === "resolved" || status === "closed";
      
      if (isResolvedOrClosed && (targetEmail || targetProfEmail)) {
        if (res.emailSent) {
          const sentRecipients = res.recipientsSent && res.recipientsSent.length > 0 
            ? res.recipientsSent.join(" & ") 
            : [targetEmail, targetProfEmail].filter(Boolean).join(" & ");
          showToast(`Status updated to '${status.toUpperCase()}'. Resolution email delivered to: ${sentRecipients}.`);
        } else {
          showToast(`Status updated to '${status.toUpperCase()}', but Brevo email was not delivered: ${res.emailError || "Check Brevo configuration"}`);
        }
      } else {
        showToast(`Complaint status updated to '${status.toUpperCase().replace("_", " ")}'. ${status === "resolved" ? "Delete button is now unlocked." : ""}`);
      }
    } catch (err) {
      console.error("Failed to update complaint status:", err);
      showToast("Error updating complaint status. Please try again.");
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  // Initiate In-App Deletion (Admin Only)
  const triggerDelete = (complaint: Complaint, e?: MouseEvent) => {
    if (e) e.stopPropagation();

    if (!isAdmin) {
      showToast("Access Denied: Only administrators have permission to delete complaint records.");
      return;
    }
    
    // Condition: Deletion is unlocked once the issue is resolved
    if (complaint.status !== "resolved") {
      showToast("Notice: Issues must be marked as 'Resolved' before they can be deleted.");
      return;
    }
    
    setComplaintToDelete(complaint);
  };

  // Confirm and Execute Deletion via In-App Modal (Bypasses window.confirm iframe restriction)
  const confirmDeleteComplaint = async () => {
    if (!complaintToDelete) return;
    try {
      setIsDeleting(true);
      await api.deleteComplaint(complaintToDelete.id, currentUser.email);
      setComplaints(prev => prev.filter(c => c.id !== complaintToDelete.id));
      if (selectedComplaint?.id === complaintToDelete.id) {
        setSelectedComplaint(null);
      }
      showToast(`Complaint ticket #${complaintToDelete.id.substring(0, 8)} deleted successfully.`);
      setComplaintToDelete(null);
    } catch (err) {
      console.error("Failed to delete complaint:", err);
      showToast("Error deleting complaint ticket. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  };

  // Batch Purge In-App Execution
  const confirmBatchPurge = async () => {
    try {
      setIsDeleting(true);
      const days = batchPurgeType === "older7" ? 7 : 0;
      const count = await api.deleteResolvedComplaints(days, currentUser.email);
      await loadData();
      if (selectedComplaint && selectedComplaint.status === "resolved") {
        setSelectedComplaint(null);
      }
      setShowBatchPurgeModal(false);
      showToast(`Successfully purged ${count} resolved complaint tickets.`);
    } catch (err) {
      console.error("Failed to purge complaints:", err);
      showToast("Error during batch purge.");
    } finally {
      setIsDeleting(false);
    }
  };

  // Set of all section IDs and names associated with this professor
  const profSectionSet = useMemo(() => {
    const set = new Set<string>();
    
    // 1. Direct assigned sections on professor profile
    (currentUser.assignedSections || []).forEach(s => {
      if (s) set.add(s.trim().toLowerCase());
    });
    (currentUser.sections || []).forEach(s => {
      if (s) set.add(s.trim().toLowerCase());
    });

    // 2. Sections created by this professor in the system
    sections.forEach(s => {
      if (s.adminUid === currentUser.uid) {
        if (s.id) set.add(s.id.trim().toLowerCase());
        if (s.name) set.add(s.name.trim().toLowerCase());
      }
      if (set.has(s.id.trim().toLowerCase()) || set.has(s.name.trim().toLowerCase())) {
        set.add(s.id.trim().toLowerCase());
        set.add(s.name.trim().toLowerCase());
      }
    });

    // 3. Sections targeted by quizzes created by this professor
    quizzes.forEach(q => {
      if (q.professorId === currentUser.uid || q.creatorId === currentUser.uid) {
        if (q.targetSection && q.targetSection !== "All") {
          set.add(q.targetSection.trim().toLowerCase());
        }
        (q.targetSections || []).forEach(sec => {
          if (sec && sec !== "All") {
            set.add(sec.trim().toLowerCase());
          }
        });
      }
    });

    return set;
  }, [currentUser, sections, quizzes]);

  // Map section ID to readable Section Name
  const sectionIdToNameMap = useMemo(() => {
    const map = new Map<string, string>();
    sections.forEach(s => {
      if (s.id) {
        map.set(s.id, s.name);
        map.set(s.id.trim().toLowerCase(), s.name);
      }
      if (s.name) {
        map.set(s.name.trim().toLowerCase(), s.name);
      }
    });
    return map;
  }, [sections]);

  const getSectionDisplayName = (secIdOrName?: string, studentId?: string, studentEmail?: string) => {
    let target = secIdOrName;
    if (!target && (studentId || studentEmail)) {
      const student = allUsers.find(u => u.uid === studentId || (studentEmail && u.email.trim().toLowerCase() === studentEmail.trim().toLowerCase()));
      if (student?.sections && student.sections.length > 0) {
        target = student.sections[0];
      }
    }
    if (!target) return "";

    // 1. Direct match in ID map
    if (sectionIdToNameMap.has(target)) {
      return sectionIdToNameMap.get(target)!;
    }
    if (sectionIdToNameMap.has(target.trim().toLowerCase())) {
      return sectionIdToNameMap.get(target.trim().toLowerCase())!;
    }

    // 2. Direct match in sections array
    const found = sections.find(s => 
      s.id === target || 
      s.id.toLowerCase() === target.toLowerCase() ||
      s.name.trim().toLowerCase() === target.trim().toLowerCase()
    );
    if (found) return found.name;

    // 3. Check student's enrolled sections
    if (studentId || studentEmail) {
      const student = allUsers.find(u => u.uid === studentId || (studentEmail && u.email.trim().toLowerCase() === studentEmail.trim().toLowerCase()));
      if (student?.sections && student.sections.length > 0) {
        for (const sId of student.sections) {
          if (sectionIdToNameMap.has(sId)) return sectionIdToNameMap.get(sId)!;
          const match = sections.find(s => s.id === sId || s.name.trim().toLowerCase() === sId.trim().toLowerCase());
          if (match) return match.name;
        }
      }
    }

    return target;
  };

  // Filter visible sections and managed user accounts based on Super Admin vs Professor vs Standard Admin
  const visibleSections = useMemo(() => {
    if (isSuperAdmin) return sections;
    if (isProfessor) {
      return sections.filter(s => 
        profSectionSet.has(s.id.trim().toLowerCase()) || 
        profSectionSet.has(s.name.trim().toLowerCase()) || 
        s.adminUid === currentUser.uid
      );
    }
    return sections.filter(s => s.adminUid === currentUser.uid);
  }, [sections, isSuperAdmin, isProfessor, profSectionSet, currentUser.uid]);

  const visibleSectionIds = useMemo(() => new Set(visibleSections.map(s => s.id)), [visibleSections]);
  const visibleSectionNames = useMemo(() => new Set(visibleSections.map(s => s.name.trim().toLowerCase())), [visibleSections]);

  // Filter students who are registered with this professor / faculty
  const registeredStudents = useMemo(() => {
    const allStudents = allUsers.filter(u => (u.role === "student" || !u.role) && u.email !== currentUser.email);

    // If current user is a professor, restrict strictly to students registered with this professor
    if (isProfessor) {
      const submissionStudentUids = new Set(submissions.map(s => s.studentId));
      const submissionStudentEmails = new Set(submissions.map(s => s.studentEmail.trim().toLowerCase()));

      return allStudents.filter(student => {
        // 1. Student has section matching professor's sections
        const matchesSection = (student.sections || []).some(sec => 
          profSectionSet.has(sec.trim().toLowerCase()) ||
          visibleSectionIds.has(sec) ||
          visibleSectionNames.has(sec.trim().toLowerCase())
        );
        if (matchesSection) return true;

        // 2. Student created or managed by this professor
        if ((student.allowedAdminUids || []).includes(currentUser.uid)) {
          return true;
        }

        // 3. Student has submitted an assessment for this professor
        if (submissionStudentUids.has(student.uid) || submissionStudentEmails.has(student.email.trim().toLowerCase())) {
          return true;
        }

        return false;
      }).sort((a, b) => (a.email || "").localeCompare(b.email || ""));
    }

    // If standard admin (not super admin), restrict to students in their managed sections or allowedAdminUids
    if (isAdmin && !isSuperAdmin) {
      return allStudents.filter(student => {
        const matchesSection = (student.sections || []).some(sec => 
          visibleSectionIds.has(sec) || visibleSectionNames.has(sec.trim().toLowerCase())
        );
        const matchesAdmin = (student.allowedAdminUids || []).includes(currentUser.uid);
        return matchesSection || matchesAdmin;
      }).sort((a, b) => (a.email || "").localeCompare(b.email || ""));
    }

    // Super Admin: if super admin has assignedSections, prioritize them; otherwise all students
    if (isSuperAdmin && profSectionSet.size > 0) {
      const profFiltered = allStudents.filter(student => 
        (student.sections || []).some(sec => 
          profSectionSet.has(sec.trim().toLowerCase()) ||
          visibleSectionIds.has(sec) ||
          visibleSectionNames.has(sec.trim().toLowerCase())
        )
      );
      if (profFiltered.length > 0) {
        return profFiltered.sort((a, b) => (a.email || "").localeCompare(b.email || ""));
      }
    }

    return allStudents.sort((a, b) => (a.email || "").localeCompare(b.email || ""));
  }, [allUsers, currentUser, isProfessor, isAdmin, isSuperAdmin, profSectionSet, visibleSectionIds, visibleSectionNames, submissions]);

  // Determine allowed complaints based on role & ownership
  const accessibleComplaints = complaints.filter(c => {
    // Super Admin sees ALL complaints across the institution
    if (isSuperAdmin) return true;

    // Student Scope: Students see all complaints filed on their behalf by professors
    if (isStudent) {
      const isMyStudentId = c.studentId === currentUser.uid;
      const isMyEmail = c.studentEmail && currentUser.email && c.studentEmail.trim().toLowerCase() === currentUser.email.trim().toLowerCase();
      const isMyStudentIdEmail = c.studentId && currentUser.email && c.studentId.trim().toLowerCase() === currentUser.email.trim().toLowerCase();
      return Boolean(isMyStudentId || isMyEmail || isMyStudentIdEmail);
    }

    // Check if directly submitted by the current user (Professor or Admin)
    const isSubmittedByMe = 
      c.submittedBy === currentUser.uid || 
      (c.submittedByEmail && c.submittedByEmail.trim().toLowerCase() === currentUser.email.trim().toLowerCase());
    if (isSubmittedByMe) return true;

    // Professor Scope: see all submitted complaints, complaints for their assigned sections, and quizzes they authored
    if (isProfessor) {
      const profSections = new Set([
        ...(currentUser.assignedSections || []).map(s => s.trim().toLowerCase()),
        ...(currentUser.sections || []).map(s => s.trim().toLowerCase())
      ]);

      // Check if complaint is for a quiz created by this professor
      const quiz = quizzes.find(q => q.id === c.quizId);
      if (quiz && (quiz.creatorId === currentUser.uid || quiz.professorId === currentUser.uid)) {
        return true;
      }

      // Check if complaint section matches professor's sections
      if (c.sectionId && profSections.has(c.sectionId.trim().toLowerCase())) {
        return true;
      }

      // Check if candidate student belongs to one of the professor's assigned sections
      const studentUser = allUsers.find(u => 
        u.uid === c.studentId || 
        u.email.trim().toLowerCase() === c.studentEmail.trim().toLowerCase()
      );
      if (studentUser && (studentUser.sections || []).some(s => profSections.has(s.trim().toLowerCase()))) {
        return true;
      }

      return false;
    }

    // Standard Admin: only see complaints filed by students or professors they created/manage, or for their sections
    const filerUser = allUsers.find(u => 
      u.uid === c.studentId || 
      u.email.trim().toLowerCase() === c.studentEmail.trim().toLowerCase()
    );

    if (filerUser) {
      const isDirectlyCreated = (filerUser.allowedAdminUids || []).includes(currentUser.uid);
      const isStudentInMySection = (filerUser.sections || []).some(sec => 
        visibleSectionIds.has(sec) || visibleSectionNames.has(sec.trim().toLowerCase())
      );
      const isProfInMySection = (filerUser.assignedSections || []).some(sec => 
        visibleSectionIds.has(sec) || visibleSectionNames.has(sec.trim().toLowerCase())
      );
      if (isDirectlyCreated || isStudentInMySection || isProfInMySection) return true;
    }

    // Check if complaint is linked directly to a section created by this admin
    if (c.sectionId && (visibleSectionIds.has(c.sectionId) || visibleSectionNames.has(c.sectionId.trim().toLowerCase()))) {
      return true;
    }

    // Check if complaint is linked to a quiz created by this admin
    const quiz = quizzes.find(q => q.id === c.quizId);
    if (quiz) {
      if (quiz.creatorId === currentUser.uid || quiz.professorId === currentUser.uid) return true;
      const isQuizInSec = (quiz.targetSections || []).some(sec => visibleSectionIds.has(sec) || visibleSectionNames.has(sec.trim().toLowerCase()));
      if (isQuizInSec) return true;
    }

    return false;
  });

  // Filtered Complaints for search and category/status
  const filteredComplaints = accessibleComplaints.filter(c => {
    const matchesSearch = 
      c.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.studentName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.studentEmail.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (c.quizTitle && c.quizTitle.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesStatus = statusFilter === "all" || c.status === statusFilter;
    const matchesCategory = categoryFilter === "all" || c.category === categoryFilter;

    return matchesSearch && matchesStatus && matchesCategory;
  });

  // KPI Calculations
  const totalCount = accessibleComplaints.length;
  const openCount = accessibleComplaints.filter(c => c.status === "open").length;
  const inProgressCount = accessibleComplaints.filter(c => c.status === "in_progress").length;
  const resolvedCount = accessibleComplaints.filter(c => c.status === "resolved").length;

  // Export to Excel
  const exportComplaintsToExcel = () => {
    const wb = XLSX.utils.book_new();
    const rows = filteredComplaints.map(c => ({
      "Ticket ID": c.id,
      "Date Filed": new Date(c.createdAt).toLocaleString(),
      "Student Name": c.studentName,
      "Student Email": c.studentEmail,
      "Subject": c.subject,
      "Category": c.category.toUpperCase().replace("_", " "),
      "Related Quiz": c.quizTitle || "N/A",
      "Section": getSectionDisplayName(c.sectionId, c.studentId, c.studentEmail) || "N/A",
      "Status": c.status.toUpperCase().replace("_", " "),
      "Description": c.description,
      "Admin Resolution Remark": c.adminResponse || "None",
      "Resolved By": c.resolvedBy ? (c.resolvedBy.includes("@") ? "Resolved by Admin" : c.resolvedBy) : "N/A",
      "Resolution Date": c.resolvedAt ? new Date(c.resolvedAt).toLocaleString() : "Pending",
      "Auto-Deletion Scheduled": c.status === "resolved" && c.resolvedAt 
        ? new Date(c.resolvedAt + 7 * 24 * 60 * 60 * 1000).toLocaleString() 
        : "N/A"
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, "Complaints");
    XLSX.writeFile(wb, `UET_Grievance_Complaints_${new Date().toISOString().split("T")[0]}.xlsx`);
  };

  const getCategoryBadge = (cat: ComplaintCategory) => {
    switch (cat) {
      case "quiz_issue":
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-white/10 text-white border border-white/20">Quiz Problem</span>;
      case "technical":
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-white/10 text-white border border-white/20">Technical Glitch</span>;
      case "grading":
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-white/10 text-white border border-white/20">Grading Discrepancy</span>;
      case "access":
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-white/10 text-white border border-white/20">Access & Key</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-neutral-800 text-neutral-300 border border-neutral-700">General</span>;
    }
  };

  const getStatusBadge = (status: ComplaintStatus) => {
    switch (status) {
      case "open":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-white/10 text-white border border-white/20">
            <AlertCircle className="w-3.5 h-3.5" />
            OPEN
          </span>
        );
      case "in_progress":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-neutral-800 text-neutral-200 border border-neutral-700">
            <Clock className="w-3.5 h-3.5" />
            IN PROGRESS
          </span>
        );
      case "resolved":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-white text-black border border-white">
            <CheckCircle2 className="w-3.5 h-3.5" />
            RESOLVED
          </span>
        );
      case "closed":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-neutral-900 text-neutral-400 border border-neutral-800">
            <CheckCircle2 className="w-3.5 h-3.5 text-neutral-400" />
            CLOSED
          </span>
        );
      default:
        return null;
    }
  };

  const renderAutoDeleteBadge = (item: Complaint) => {
    if (item.status !== "resolved") return null;
    const resolvedAt = item.resolvedAt || item.updatedAt || item.createdAt;
    const autoDeleteAt = resolvedAt + (7 * 24 * 60 * 60 * 1000);
    const msLeft = autoDeleteAt - Date.now();
    const daysLeft = Math.max(0, Math.ceil(msLeft / (24 * 60 * 60 * 1000)));

    return (
      <span 
        className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-neutral-300 bg-neutral-900 border border-neutral-700 px-2 py-0.5 rounded-md"
        title={`Auto-deletion scheduled on ${new Date(autoDeleteAt).toLocaleString()}`}
      >
        <Timer className="w-3 h-3 text-neutral-400" />
        {daysLeft <= 0 ? "Auto-purging" : `Auto-deletes in ${daysLeft}d`}
      </span>
    );
  };

  // Student loading state
  if (isStudent && loading && accessibleComplaints.length === 0) {
    return (
      <div id="student-complaints-loading" className="min-h-[60vh] flex flex-col items-center justify-center p-8 text-center animate-in fade-in duration-300">
        <Loader2 className="w-8 h-8 animate-spin text-white mb-3" />
        <p className="text-sm font-bold text-slate-200">Checking Support & Grievance Tickets...</p>
        <p className="text-xs text-slate-400 mt-1">Retrieving status updates from your professors and examination administration</p>
      </div>
    );
  }

  // Student specific view when no complaints have been submitted by a professor yet
  if (isStudent && !loading && accessibleComplaints.length === 0) {
    return (
      <div id="student-complaints-empty-view" className="min-h-[50vh] sm:min-h-[60vh] flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-300">
        {toastMessage && (
          <div className="fixed top-6 right-6 z-50 bg-neutral-900 border border-neutral-700 text-white px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-3 animate-in slide-in-from-top-4 duration-200 max-w-md">
            <Info className="w-5 h-5 text-white shrink-0" />
            <span className="text-xs font-medium">{toastMessage}</span>
            <button onClick={() => setToastMessage(null)} className="text-neutral-400 hover:text-white ml-auto cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div id="student-complaint-notice-card" className="max-w-lg w-full text-center space-y-3.5 sm:space-y-4 p-5 sm:p-8 bg-neutral-950 border border-neutral-800 rounded-2xl sm:rounded-3xl shadow-2xl backdrop-blur-xl">
          <div className="w-12 h-12 sm:w-14 sm:h-14 mx-auto rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center text-white shadow-lg">
            <MessageSquareWarning className="w-6 h-6 sm:w-7 sm:h-7 text-white" />
          </div>

          <div className="space-y-1.5 sm:space-y-2">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full text-[10px] sm:text-[11px] font-bold bg-white/10 text-white border border-white/20 uppercase tracking-wider">
              <ShieldCheck className="w-3.5 h-3.5 text-white" />
              Student Support Notice
            </div>
            <h2 className="text-base sm:text-xl font-black text-white tracking-tight leading-snug">
              Tell your professor or instructor to submit a complaint
            </h2>
            <p className="text-[11px] sm:text-xs text-neutral-400 leading-relaxed max-w-md mx-auto">
              Direct complaint submission by student accounts is disabled. If you have experienced any quiz or examination issue, please inform your professor or instructor to submit a complaint ticket on your behalf.
            </p>
          </div>

          <div className="p-3 sm:p-3.5 bg-neutral-900 border border-neutral-800 rounded-xl sm:rounded-2xl text-left space-y-1">
            <div className="flex items-center gap-2 text-[11px] sm:text-xs font-bold text-white">
              <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white shrink-0" />
              <span>Real-Time Status Visibility</span>
            </div>
            <p className="text-[10px] sm:text-[11px] text-neutral-400 leading-relaxed pl-5 sm:pl-6">
              When your professor submits a complaint ticket regarding your exam or quiz, it will automatically appear here with real-time status updates (<span className="text-white font-semibold">Open</span>, <span className="text-neutral-300 font-semibold">In Progress</span>, <span className="text-white font-semibold">Resolved</span>) and official administrative responses.
            </p>
          </div>

          <div className="pt-1 sm:pt-2 flex justify-center">
            <button
              id="btn-student-refresh-complaints"
              onClick={() => loadData(true)}
              disabled={loading}
              className="w-full sm:w-auto px-4 py-2 sm:px-5 sm:py-2.5 bg-white hover:bg-neutral-200 text-black font-bold rounded-xl border border-white transition-all text-xs flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Check / Refresh for Submitted Complaints</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Toast Message Notification */}
      {toastMessage && (
        <div className="fixed top-6 right-6 z-50 bg-neutral-900 border border-neutral-700 text-white px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-3 animate-in slide-in-from-top-4 duration-200 max-w-md">
          <Info className="w-5 h-5 text-white shrink-0" />
          <span className="text-xs font-medium">{toastMessage}</span>
          <button onClick={() => setToastMessage(null)} className="text-neutral-400 hover:text-white ml-auto">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-neutral-800 pb-6">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-white/10 text-white rounded-2xl border border-white/20 shadow-lg">
            <MessageSquareWarning className="w-6 h-6 text-white" />
          </div>
          <div>
            <h2 className="text-2xl font-black tracking-tight text-white uppercase">
              {isStudent ? "Student Support &" : isProfessor ? "Instructor Grievance &" : "Complaint"} <span className="text-neutral-400">{isStudent ? "Grievance Status" : "Resolution Center"}</span>
            </h2>
            <p className="text-xs text-neutral-400 mt-0.5">
              {isStudent 
                ? "Track the real-time status and administrative responses for complaints submitted by your professors." 
                : isProfessor
                ? "Track complaint statuses for your students, submit grievances on their behalf, and inspect administrative resolutions in real-time"
                : "Review student grievances, examine details, submit administrative responses, and resolve tickets"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isAdmin && (
            <button
              onClick={() => {
                setShowBrevoModal(true);
                setBrevoTestResult({ status: "idle" });
              }}
              className="px-3 py-2 bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white rounded-xl border border-neutral-800 transition-all text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
              title="Test Brevo transactional email delivery and inspect configuration"
            >
              <Mail className="w-3.5 h-3.5 text-white" />
              Brevo Email Setup
            </button>
          )}

          <button
            onClick={() => loadData(true)}
            className="p-2.5 bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-white rounded-xl border border-neutral-800 transition-colors cursor-pointer"
            title="Refresh tickets"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>

          {isFaculty && (
            <button
              onClick={() => setShowSubmitModal(true)}
              className="px-4 py-2.5 bg-white hover:bg-neutral-200 text-black font-bold rounded-xl shadow-lg border border-white transition-all text-xs flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              File Complaint / Grievance
            </button>
          )}
        </div>
      </div>

      {/* Student Advisory Banner */}
      {isStudent && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center gap-4 shadow-lg">
          <div className="p-3 bg-white/10 text-white rounded-2xl shrink-0 border border-white/20">
            <ShieldCheck className="w-6 h-6 text-white" />
          </div>
          <div className="space-y-1 flex-1">
            <div className="flex items-center gap-2">
              <h3 className="text-sm sm:text-base font-bold text-white">
                Grievance Status Portal (Student Read-Only)
              </h3>
              <span className="text-[10px] font-bold text-white bg-white/10 px-2 py-0.5 rounded-full border border-white/20 uppercase tracking-wider">
                Live Status Tracker
              </span>
            </div>
            <p className="text-xs text-neutral-400 leading-relaxed">
              When your course professor submits a complaint ticket regarding an exam issue, grading discrepancy, or technical glitch, you can track its real-time progress and official resolution feedback here. Direct student submission or editing is disabled.
            </p>
          </div>
        </div>
      )}

      {/* Auto-Deletion Policy Notice Banner */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-white/10 text-white border border-white/20 shrink-0">
            <Timer className="w-4 h-4 text-white" />
          </div>
          <div>
            <p className="text-xs font-bold text-white">
              Automatic 7-Day Resolution Purge & Admin Deletion Policy
            </p>
            <p className="text-[11px] text-neutral-400">
              When an issue is marked as <span className="text-white font-bold">Resolved</span>, the delete option becomes active for administrators, and the ticket is automatically deleted after 7 days.
            </p>
          </div>
        </div>

        {isAdmin && (
          <button
            onClick={() => {
              setBatchPurgeType("allResolved");
              setShowBatchPurgeModal(true);
            }}
            className="px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 hover:text-white text-[11px] font-bold rounded-xl border border-neutral-700 transition-all shrink-0 flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete All Resolved
          </button>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider">Total Complaints</p>
            <MessageSquareWarning className="w-4 h-4 text-neutral-400" />
          </div>
          <p className="text-2xl font-black text-white mt-2">{totalCount}</p>
          <p className="text-[10px] text-neutral-500 mt-1">{isStudent ? "Filed for your account" : "In database"}</p>
        </div>

        <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider">Pending / Open</p>
            <AlertCircle className="w-4 h-4 text-white" />
          </div>
          <p className="text-2xl font-black text-white mt-2">{openCount}</p>
          <p className="text-[10px] text-neutral-500 mt-1">{isStudent ? "Under admin review" : "Requires review & action"}</p>
        </div>

        <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider">In Progress</p>
            <Clock className="w-4 h-4 text-white" />
          </div>
          <p className="text-2xl font-black text-white mt-2">{inProgressCount}</p>
          <p className="text-[10px] text-neutral-500 mt-1">{isStudent ? "Active investigation" : "Currently investigated"}</p>
        </div>

        <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl p-4 shadow-sm backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider">Resolved</p>
            <CheckCircle2 className="w-4 h-4 text-white" />
          </div>
          <p className="text-2xl font-black text-white mt-2">{resolvedCount}</p>
          <p className="text-[10px] text-neutral-500 mt-1">{isStudent ? "Resolution published" : "Deletable & Auto-purges in 7d"}</p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {["all", "open", "in_progress", "resolved"].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all uppercase tracking-wider cursor-pointer ${
                statusFilter === st
                  ? "bg-white text-black shadow-md font-bold"
                  : "bg-neutral-900 text-neutral-400 hover:text-white border border-neutral-800"
              }`}
            >
              {st.replace("_", " ")}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px]">
            <Search className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by keyword, student or quiz..."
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
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="bg-neutral-900 border border-neutral-800 rounded-xl px-3 py-2 text-xs text-neutral-200 focus:outline-none focus:border-white font-medium"
          >
            <option value="all">All Categories</option>
            <option value="quiz_issue">Quiz Problem</option>
            <option value="technical">Technical Glitch</option>
            <option value="grading">Grading Discrepancy</option>
            <option value="access">Access & Key</option>
            <option value="other">General Grievance</option>
          </select>
        </div>
      </div>

      {/* Main Complaints List and Detail Panel */}
      {loading ? (
        <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl p-16 text-center text-neutral-400">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-white mb-3" />
          <p className="text-sm font-bold text-white">Loading Support & Grievance Tickets...</p>
        </div>
      ) : filteredComplaints.length === 0 ? (
        <div className="bg-neutral-900/60 border border-neutral-800 rounded-2xl p-12 text-center">
          <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center mx-auto mb-3 text-white">
            <HelpCircle className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-white">No Complaints Found</h3>
          <p className="text-xs text-neutral-400 mt-1 max-w-md mx-auto">
            {isStudent 
              ? "No complaint records on file for your account. If you encounter an issue during tests or quizzes, please tell your professor or instructor to submit a complaint." 
              : "There are no student complaints currently matching your filter criteria."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Complaints Table/List */}
          <div className={`space-y-3 ${selectedComplaint ? "lg:col-span-6" : "lg:col-span-12"}`}>
            {filteredComplaints.map((item) => {
              const isSelected = selectedComplaint?.id === item.id;
              const isResolved = item.status === "resolved";

              return (
                <div
                  key={item.id}
                  onClick={() => {
                    setSelectedComplaint(item);
                    setAdminResponseText(item.adminResponse || "");
                  }}
                  className={`group bg-neutral-900/70 border rounded-2xl p-4 transition-all cursor-pointer relative ${
                    isSelected 
                      ? "border-white bg-neutral-900 shadow-lg" 
                      : "border-neutral-800 hover:border-neutral-700 hover:bg-neutral-850"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {getStatusBadge(item.status)}
                        {getCategoryBadge(item.category)}
                        {renderAutoDeleteBadge(item)}
                        <span className="text-[10px] text-white font-mono bg-white/10 px-2 py-0.5 rounded border border-white/20 truncate max-w-[280px]" title={`Submitted by: ${item.submittedByEmail || (item.submittedBy === currentUser.uid ? currentUser.email : item.submittedByName || "Professor")}`}>
                          Submitted by: {item.submittedByEmail || (item.submittedBy === currentUser.uid ? currentUser.email : item.submittedByName || "Professor")}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-white truncate">
                        {item.subject}
                      </h4>
                      <p className="text-xs text-neutral-400 line-clamp-2 leading-relaxed">
                        {item.description}
                      </p>
                    </div>

                    <div className="text-right shrink-0 space-y-1">
                      <div className="flex items-center justify-end gap-1.5">
                        <span className="text-[10px] text-neutral-500 block">
                          {new Date(item.createdAt).toLocaleDateString()}
                        </span>

                        {isAdmin && (
                          <button
                            onClick={(e) => triggerDelete(item, e)}
                            className={`p-1.5 rounded-lg border transition-all ${
                              isResolved 
                                ? "text-white hover:text-black hover:bg-white bg-neutral-800 border-neutral-700 cursor-pointer shadow-sm" 
                                : "text-neutral-600 bg-black/40 border-neutral-800 cursor-not-allowed"
                            }`}
                            title={
                              isResolved 
                                ? "Admin: Delete resolved ticket" 
                                : "Delete unlocked after issue is marked as Resolved"
                            }
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {item.adminResponse && (
                        <span className="inline-flex items-center gap-1 text-[10px] text-white font-bold bg-white/10 px-2 py-0.5 rounded border border-white/20">
                          <CheckCircle className="w-3 h-3 text-white" /> Responded
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 pt-3 border-t border-neutral-800 flex items-center justify-between text-[11px] text-neutral-400">
                    <div className="flex items-center gap-2 truncate">
                      <GraduationCap className="w-3.5 h-3.5 text-white shrink-0" />
                      <span className="text-neutral-300 font-bold truncate">{item.studentName}</span>
                      <span className="text-neutral-500 truncate font-mono">({item.studentEmail})</span>
                    </div>

                    {item.quizTitle && (
                      <span className="text-[10px] text-white bg-white/10 px-2 py-0.5 rounded border border-white/20 truncate max-w-[150px]">
                        Quiz: {item.quizTitle}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Selected Complaint Detail & Admin Resolution Panel */}
          {selectedComplaint && (
            <div className="lg:col-span-6 bg-neutral-900 border border-neutral-800 rounded-2xl p-6 space-y-6 shadow-xl sticky top-6">
              <div className="flex items-start justify-between gap-4 border-b border-neutral-800 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    {getStatusBadge(selectedComplaint.status)}
                    {getCategoryBadge(selectedComplaint.category)}
                    {renderAutoDeleteBadge(selectedComplaint)}
                    <span className="text-xs text-white font-mono bg-white/10 px-2.5 py-1 rounded-lg border border-white/20 font-medium">
                      Submitted by: {selectedComplaint.submittedByEmail || (selectedComplaint.submittedBy === currentUser.uid ? currentUser.email : selectedComplaint.submittedByName || "Professor")}
                    </span>
                  </div>
                  <h3 className="text-lg font-black text-white">
                    {selectedComplaint.subject}
                  </h3>
                </div>

                <div className="flex items-center gap-2">
                  {isAdmin && (
                    <button
                      onClick={() => triggerDelete(selectedComplaint)}
                      disabled={selectedComplaint.status !== "resolved"}
                      className={`px-3 py-1.5 text-xs font-bold rounded-xl border transition-all flex items-center gap-1.5 ${
                        selectedComplaint.status === "resolved"
                          ? "text-black bg-white hover:bg-neutral-200 border-white cursor-pointer shadow-md"
                          : "text-neutral-500 bg-neutral-950 border-neutral-800 cursor-not-allowed opacity-60"
                      }`}
                      title={
                        selectedComplaint.status === "resolved"
                          ? "Permanently Delete Ticket"
                          : "Issue must be resolved before it can be deleted"
                      }
                    >
                      {selectedComplaint.status !== "resolved" ? (
                        <Lock className="w-3.5 h-3.5 text-neutral-500" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5 text-black" />
                      )}
                      Delete
                    </button>
                  )}
                  <button
                    onClick={() => setSelectedComplaint(null)}
                    className="p-2 text-neutral-400 hover:text-white bg-neutral-800 rounded-xl transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Student and Ticket Meta Info */}
              <div className="grid grid-cols-2 gap-3 bg-black/60 p-3.5 rounded-xl border border-neutral-800 text-xs">
                <div>
                  <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider">Candidate / Student</p>
                  <p className="font-bold text-white mt-0.5">{selectedComplaint.studentName}</p>
                  <p className="text-[11px] text-neutral-400 font-mono truncate">{selectedComplaint.studentEmail}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider">Filed Timestamp</p>
                  <p className="text-white mt-0.5">{new Date(selectedComplaint.createdAt).toLocaleString()}</p>
                  {getSectionDisplayName(selectedComplaint.sectionId, selectedComplaint.studentId, selectedComplaint.studentEmail) && (
                    <p className="text-[11px] text-neutral-300 mt-0.5">
                      Section: <span className="font-semibold text-white">{getSectionDisplayName(selectedComplaint.sectionId, selectedComplaint.studentId, selectedComplaint.studentEmail)}</span>
                    </p>
                  )}
                </div>
                {selectedComplaint.quizTitle && (
                  <div className="col-span-2 pt-2 border-t border-neutral-800">
                    <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider">Associated Assessment</p>
                    <p className="font-bold text-white mt-0.5">{selectedComplaint.quizTitle}</p>
                  </div>
                )}
                {(selectedComplaint.submittedByName || selectedComplaint.submittedByEmail) && (
                  <div className="col-span-2 pt-2 border-t border-neutral-800 flex items-center justify-between">
                    <div>
                      <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider">Filed By (Submitter)</p>
                      <p className="font-bold text-white mt-0.5">
                        {selectedComplaint.submittedByName || selectedComplaint.submittedByEmail} 
                        {selectedComplaint.submittedByEmail ? ` (${selectedComplaint.submittedByEmail})` : ""}
                      </p>
                    </div>
                    {(selectedComplaint.submittedBy === currentUser.uid || (selectedComplaint.submittedByEmail && selectedComplaint.submittedByEmail.toLowerCase() === currentUser.email.toLowerCase())) && (
                      <span className="text-[10px] text-white bg-white/10 px-2 py-0.5 rounded border border-white/20 font-bold">
                        You submitted this ticket
                      </span>
                    )}
                  </div>
                )}
                {selectedComplaint.status === "resolved" && selectedComplaint.resolvedAt && (
                  <div className="col-span-2 pt-2 border-t border-neutral-800 flex items-center justify-between text-[11px]">
                    <span className="text-neutral-400 flex items-center gap-1">
                      <Timer className="w-3.5 h-3.5 text-white" />
                      Auto-Purge Expiry:
                    </span>
                    <span className="font-mono text-white font-bold">
                      {new Date(selectedComplaint.resolvedAt + 7 * 24 * 60 * 60 * 1000).toLocaleString()}
                    </span>
                  </div>
                )}
              </div>

              {/* Complaint Description */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-neutral-300 uppercase tracking-wider">Student Description</h4>
                <div className="bg-black/80 border border-neutral-800 rounded-xl p-4 text-xs text-neutral-200 leading-relaxed whitespace-pre-wrap">
                  {selectedComplaint.description}
                </div>
              </div>

              {/* Official Response History */}
              {selectedComplaint.adminResponse && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-white" />
                      Administrative Resolution & Feedback
                    </h4>
                    {selectedComplaint.resolvedAt && (
                      <span className="text-[10px] text-neutral-400">
                        {new Date(selectedComplaint.resolvedAt).toLocaleString()}
                      </span>
                    )}
                  </div>
                  <div className="bg-neutral-950 border border-neutral-700 rounded-xl p-4 text-xs text-neutral-200 leading-relaxed whitespace-pre-wrap">
                    {selectedComplaint.adminResponse}
                    {selectedComplaint.resolvedBy && (
                      <p className="text-[10px] text-neutral-400 mt-2 font-mono">
                        {selectedComplaint.resolvedBy.includes("@") ? "Resolved by Admin" : selectedComplaint.resolvedBy}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Administrative Resolution & Action Controls (Admin Only) */}
              {isAdmin ? (
                <div className="space-y-4 pt-4 border-t border-neutral-800">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                      Resolve or Update Ticket
                    </h4>
                    <span className="text-[10px] text-neutral-400 font-mono">Admin Action</span>
                  </div>

                  <div className="space-y-2">
                    <label className="text-[11px] font-bold text-neutral-400 block">
                      Resolution Remarks / Student Feedback
                    </label>
                    <textarea
                      rows={3}
                      value={adminResponseText}
                      onChange={(e) => setAdminResponseText(e.target.value)}
                      placeholder="Type your official administrative feedback or instructions for the student here..."
                      className="w-full bg-black border border-neutral-800 rounded-xl p-3 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-white"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      disabled={isUpdatingStatus}
                      onClick={() => handleUpdateStatus(selectedComplaint.id, "in_progress")}
                      className="px-3 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      Mark In Progress
                    </button>

                    <button
                      id="btn-resolve-and-email"
                      disabled={isUpdatingStatus}
                      onClick={() => handleUpdateStatus(selectedComplaint.id, "resolved")}
                      className="px-4 py-2.5 bg-white hover:bg-neutral-200 text-black font-bold rounded-xl text-xs transition-all shadow-md flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      title={`Resolves issue, enables deletion, and dispatches automated resolution email`}
                    >
                      {isUpdatingStatus ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-black" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5 text-black" />
                      )}
                      <span>Resolve &amp; Email Student + Professor</span>
                    </button>

                    <button
                      onClick={() => triggerDelete(selectedComplaint)}
                      disabled={selectedComplaint.status !== "resolved"}
                      className={`px-3 py-2 text-xs font-bold rounded-xl border transition-all ml-auto flex items-center gap-1.5 ${
                        selectedComplaint.status === "resolved"
                          ? "bg-neutral-800 hover:bg-neutral-700 text-white border-neutral-600 shadow-md cursor-pointer"
                          : "bg-neutral-950 text-neutral-600 border-neutral-800 cursor-not-allowed opacity-60"
                      }`}
                      title={
                        selectedComplaint.status === "resolved"
                          ? "Permanently Delete Ticket"
                          : "Delete unlocks after issue is marked Resolved"
                      }
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete Ticket
                    </button>
                  </div>

                  {selectedComplaint.status !== "resolved" && (
                    <p className="text-[11px] text-neutral-400 bg-neutral-950 border border-neutral-800 p-2.5 rounded-xl flex items-center gap-2">
                      <Lock className="w-3.5 h-3.5 text-white shrink-0" />
                      Deletion is protected: Click <strong>&apos;Resolve Issue&apos;</strong> above to resolve the complaint and enable the Delete button.
                    </p>
                  )}
                </div>
              ) : isProfessor ? (
                <div className="pt-4 border-t border-neutral-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-neutral-300 uppercase tracking-wider flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-white" />
                      Complaint Status & Resolution Tracking
                    </h4>
                    <span className="text-[10px] text-white font-semibold bg-white/10 px-2 py-0.5 rounded border border-white/20">
                      Instructor View (Read-Only)
                    </span>
                  </div>

                  <div className="bg-black/70 border border-neutral-800 rounded-xl p-3.5 text-xs text-neutral-400 space-y-2">
                    <p className="leading-relaxed">
                      Only institutional administrators can modify ticket statuses, mark complaints as in progress or resolved, and delete records.
                    </p>
                    <div className="flex items-center gap-2 pt-1 text-[11px] text-white">
                      <span className="text-neutral-500">Current Ticket Status:</span>
                      {getStatusBadge(selectedComplaint.status)}
                    </div>
                  </div>
                </div>
              ) : isStudent ? (
                <div className="pt-4 border-t border-neutral-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-neutral-300 uppercase tracking-wider flex items-center gap-2">
                      <ShieldCheck className="w-3.5 h-3.5 text-white" />
                      Grievance Status & Faculty Submitter
                    </h4>
                    <span className="text-[10px] text-white font-semibold bg-white/10 px-2 py-0.5 rounded border border-white/20">
                      Student View (Read-Only)
                    </span>
                  </div>

                  <div className="bg-black/70 border border-neutral-800 rounded-xl p-3.5 text-xs text-neutral-400 space-y-2">
                    <p className="leading-relaxed">
                      This grievance ticket was submitted on your behalf by Professor <strong className="text-white font-mono">{selectedComplaint.submittedByEmail || selectedComplaint.submittedByName || "your instructor"}</strong>. Administrative responses and ticket updates are published directly by the examination committee. Students cannot edit or submit complaints directly.
                    </p>
                    <div className="flex items-center gap-2 pt-1 text-[11px] text-white">
                      <span className="text-neutral-500">Current Ticket Status:</span>
                      {getStatusBadge(selectedComplaint.status)}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>
      )}

      {/* In-App Single Complaint Deletion Modal (100% Reliable in iframe) */}
      {complaintToDelete && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-white/10 text-white rounded-2xl border border-white/20">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Permanently Delete Ticket?</h3>
                <p className="text-xs text-neutral-400 font-mono">#{complaintToDelete.id}</p>
              </div>
            </div>

            <div className="bg-black p-3.5 rounded-xl border border-neutral-800 text-xs space-y-1.5">
              <p className="text-white font-bold">{complaintToDelete.subject}</p>
              <p className="text-neutral-400 text-[11px]">
                Filed by: {complaintToDelete.studentName} ({complaintToDelete.studentEmail})
              </p>
              <div className="pt-2 flex items-center gap-2">
                <span className="text-[10px] text-white font-bold bg-white/10 px-2 py-0.5 rounded border border-white/20">
                  Status: {complaintToDelete.status.toUpperCase()}
                </span>
              </div>
            </div>

            <p className="text-xs text-neutral-400">
              This will permanently remove the complaint record and associated logs from the database. This action cannot be undone.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-neutral-800">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setComplaintToDelete(null)}
                className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-white font-bold rounded-xl text-xs transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={confirmDeleteComplaint}
                className="px-4 py-2 bg-white hover:bg-neutral-200 text-black font-bold rounded-xl text-xs transition-all shadow-lg flex items-center gap-2 disabled:opacity-50"
              >
                {isDeleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-App Batch Purge Modal */}
      {showBatchPurgeModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-white/10 text-white rounded-2xl border border-white/20">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">
                  {batchPurgeType === "older7" ? "Purge Resolved Complaints (>7 Days)" : "Delete All Resolved Tickets"}
                </h3>
                <p className="text-xs text-neutral-400">Database cleanup operation</p>
              </div>
            </div>

            <p className="text-xs text-neutral-300 leading-relaxed">
              {batchPurgeType === "older7" 
                ? "This will delete all tickets that were marked Resolved more than 7 days ago."
                : "This will immediately delete ALL currently resolved tickets regardless of resolution date."}
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-neutral-800">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setShowBatchPurgeModal(false)}
                className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-white font-bold rounded-xl text-xs transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={confirmBatchPurge}
                className="px-4 py-2 bg-white hover:bg-neutral-200 text-black font-bold rounded-xl text-xs transition-all shadow-lg flex items-center gap-2 disabled:opacity-50"
              >
                {isDeleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                Execute Purge
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Faculty / Admin Submit Complaint Modal */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl max-w-lg w-full max-h-[90vh] flex flex-col shadow-2xl animate-in zoom-in-95 duration-200 overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-neutral-800 p-4 sm:p-5 shrink-0 bg-neutral-900">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-white/10 border border-white/20 text-white">
                  <MessageSquareWarning className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">File Student Grievance / Complaint</h3>
                  <p className="text-[11px] text-neutral-400">Instructor submission on behalf of student candidate</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="text-neutral-400 hover:text-white p-1.5 rounded-lg hover:bg-neutral-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Form Body */}
            <form onSubmit={handleSubmitComplaint} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              <div className="space-y-1.5" ref={emailComboboxRef}>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-neutral-300">
                    Select or Enter Email <span className="text-white font-bold">*</span>
                  </label>
                  {isProfessor && (
                    <span className="text-[10px] text-neutral-400 font-medium">
                      {registeredStudents.length} registered candidate{registeredStudents.length !== 1 ? 's' : ''}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <input
                    type="text"
                    required
                    autoComplete="off"
                    value={formData.studentId}
                    onFocus={() => setShowEmailDropdown(true)}
                    onChange={(e) => {
                      setFormData(prev => ({ ...prev, studentId: e.target.value }));
                      setIsFilteringEmails(true);
                      setShowEmailDropdown(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        setShowEmailDropdown(false);
                        setIsFilteringEmails(false);
                      }
                    }}
                    placeholder="Type email address or select from list..."
                    className="w-full bg-black border border-neutral-800 rounded-xl pl-3.5 pr-16 py-2.5 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-white font-medium font-mono"
                  />
                  <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                    {formData.studentId && (
                      <button
                        type="button"
                        onClick={() => {
                          setFormData(prev => ({ ...prev, studentId: "" }));
                          setIsFilteringEmails(false);
                          setShowEmailDropdown(true);
                        }}
                        className="p-1 text-neutral-500 hover:text-white rounded-md transition-colors cursor-pointer"
                        title="Clear email"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setIsFilteringEmails(false);
                        setShowEmailDropdown(prev => !prev);
                      }}
                      className="p-1 text-neutral-400 hover:text-white rounded-md transition-colors cursor-pointer"
                      title="Toggle email suggestions"
                    >
                      <ChevronDown className={`w-4 h-4 transition-transform duration-150 ${showEmailDropdown ? "rotate-180" : ""}`} />
                    </button>
                  </div>

                  {showEmailDropdown && (() => {
                    const query = isFilteringEmails ? formData.studentId.trim().toLowerCase() : "";
                    const showMyself =
                      (isProfessor || isAdmin) &&
                      (!query ||
                        "myself".includes(query) ||
                        currentUser.email.toLowerCase().includes(query) ||
                        (currentUser.displayName || "").toLowerCase().includes(query));
                    const filteredStudents = registeredStudents.filter(u =>
                      !query ||
                      u.email.toLowerCase().includes(query) ||
                      (u.displayName || "").toLowerCase().includes(query)
                    );
                    const typedTrimmed = formData.studentId.trim();
                    const exactInList =
                      typedTrimmed.toLowerCase() === currentUser.email.trim().toLowerCase() ||
                      registeredStudents.some(u => u.email.trim().toLowerCase() === typedTrimmed.toLowerCase());

                    return (
                      <div className="absolute left-0 right-0 mt-1.5 max-h-52 overflow-y-auto bg-neutral-950 border border-neutral-700 rounded-xl shadow-2xl z-30 divide-y divide-neutral-900">
                        {typedTrimmed && !exactInList && (
                          <button
                            type="button"
                            onClick={() => {
                              setFormData(prev => ({ ...prev, studentId: typedTrimmed }));
                              setShowEmailDropdown(false);
                              setIsFilteringEmails(false);
                            }}
                            className="w-full text-left px-3.5 py-2.5 text-xs hover:bg-neutral-900 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <span className="text-neutral-200 font-mono truncate">
                              Use typed: <strong className="text-white">{typedTrimmed}</strong>
                            </span>
                            <span className="text-[10px] text-neutral-400 shrink-0 uppercase tracking-wider font-bold">
                              Custom
                            </span>
                          </button>
                        )}
                        {showMyself && (
                          <button
                            type="button"
                            onClick={() => {
                              setFormData(prev => ({ ...prev, studentId: currentUser.email }));
                              setShowEmailDropdown(false);
                              setIsFilteringEmails(false);
                            }}
                            className="w-full text-left px-3.5 py-2.5 text-xs hover:bg-neutral-900 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <span className="text-white font-mono truncate">
                              Myself ({currentUser.email})
                            </span>
                            {formData.studentId.trim().toLowerCase() === currentUser.email.trim().toLowerCase() && (
                              <Check className="w-3.5 h-3.5 text-white shrink-0" />
                            )}
                          </button>
                        )}
                        {filteredStudents.map(u => {
                          const isSelected = formData.studentId.trim().toLowerCase() === u.email.trim().toLowerCase();
                          return (
                            <button
                              key={u.uid}
                              type="button"
                              onClick={() => {
                                setFormData(prev => ({ ...prev, studentId: u.email }));
                                setShowEmailDropdown(false);
                                setIsFilteringEmails(false);
                              }}
                              className="w-full text-left px-3.5 py-2.5 text-xs hover:bg-neutral-900 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                            >
                              <div className="min-w-0">
                                <p className="text-white font-mono truncate">{u.email}</p>
                                {u.displayName && (
                                  <p className="text-[10px] text-neutral-400 truncate">{u.displayName}</p>
                                )}
                              </div>
                              {isSelected && <Check className="w-3.5 h-3.5 text-white shrink-0" />}
                            </button>
                          );
                        })}
                        {!showMyself && filteredStudents.length === 0 && !typedTrimmed && (
                          <div className="px-3.5 py-3 text-[11px] text-neutral-500 text-center">
                            No registered students found in your section(s). Type any email address above.
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-neutral-300">
                  Subject / Summary <span className="text-white font-bold">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Midterm exam timer anomaly for Section A"
                  value={formData.subject}
                  onChange={(e) => setFormData(prev => ({ ...prev, subject: e.target.value }))}
                  className="w-full bg-black border border-neutral-800 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-white font-medium"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-neutral-300">
                    Category <span className="text-white font-bold">*</span>
                  </label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData(prev => ({ ...prev, category: e.target.value as ComplaintCategory }))}
                    className="w-full bg-black border border-neutral-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-white"
                  >
                    <option value="quiz_issue">Quiz Technical Issue</option>
                    <option value="technical">Platform Glitch</option>
                    <option value="grading">Grading Discrepancy</option>
                    <option value="access">Access Code / Password</option>
                    <option value="other">General Grievance</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-neutral-300">
                    Related Quiz (Optional)
                  </label>
                  <select
                    value={formData.quizId}
                    onChange={(e) => setFormData(prev => ({ ...prev, quizId: e.target.value }))}
                    className="w-full bg-black border border-neutral-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-white"
                  >
                    <option value="">None / General</option>
                    {quizzes.map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-neutral-300">
                  Detailed Description <span className="text-white font-bold">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="Please describe the issue or grievance in detail, including question numbers, timestamps, or student details..."
                  value={formData.description}
                  onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                  className="w-full bg-black border border-neutral-800 rounded-xl p-3 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-white leading-relaxed resize-none"
                />
              </div>

              <div className="p-3 bg-neutral-950 border border-neutral-800 rounded-xl flex items-start gap-2.5 text-xs text-neutral-300">
                <Mail className="w-4 h-4 text-white shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-white">Automated Dual Email Dispatch:</span> Upon filing, an official notification copy will automatically be emailed to both the selected student's email and your professor email ({currentUser.email}).
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-neutral-800 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowSubmitModal(false)}
                  className="px-4 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-white font-bold rounded-xl text-xs transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 bg-white hover:bg-neutral-200 text-black font-bold rounded-xl text-xs transition-all shadow-lg flex items-center gap-2 disabled:opacity-50"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  Submit Grievance Ticket
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Brevo Email Gateway Setup & Diagnostics Modal */}
      {showBrevoModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-neutral-900 border border-neutral-800 rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-neutral-950 p-5 border-b border-neutral-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-white/10 text-white rounded-2xl border border-white/20">
                  <Mail className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-white text-base flex items-center gap-2">
                    Brevo Transactional Email Gateway
                  </h3>
                  <p className="text-[11px] text-neutral-400 font-mono">
                    Automated Student Resolution & Closure Notifications
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowBrevoModal(false)}
                className="text-neutral-400 hover:text-white p-1 rounded-lg hover:bg-neutral-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Tabs */}
            <div className="flex border-b border-neutral-800 px-6 pt-3 bg-black">
              <button
                onClick={() => setBrevoModalTab("test")}
                className={`pb-3 px-3 text-xs font-bold transition-all border-b-2 flex items-center gap-1.5 ${
                  brevoModalTab === "test"
                    ? "border-white text-white"
                    : "border-transparent text-neutral-400 hover:text-white"
                }`}
              >
                <Send className="w-3.5 h-3.5" />
                Live Connection & Test
              </button>
              <button
                onClick={() => setBrevoModalTab("preview")}
                className={`pb-3 px-3 text-xs font-bold transition-all border-b-2 flex items-center gap-1.5 ${
                  brevoModalTab === "preview"
                    ? "border-white text-white"
                    : "border-transparent text-neutral-400 hover:text-white"
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                Email Template Preview
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              {brevoModalTab === "test" ? (
                <>
                  {/* Configuration Status Card */}
                  <div className="bg-black border border-neutral-800 rounded-2xl p-4 space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-neutral-400">Sender Address:</span>
                      <span className="font-mono font-bold text-white">7syedmudassarali@gmail.com</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-neutral-400">Sender Name:</span>
                      <span className="font-medium text-white">UET Lahore Academic Support</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-neutral-400">Brevo API Key:</span>
                      <span className="font-mono text-white font-bold flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                        xkeysib-b378...MYPUYg1
                      </span>
                    </div>
                  </div>

                  {/* Live Test Form */}
                  <div className="space-y-3">
                    <label className="text-xs font-bold text-neutral-300 block">
                      Send Live Test Resolution Email
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="email"
                        value={testEmailAddress}
                        onChange={(e) => setTestEmailAddress(e.target.value)}
                        placeholder="Enter recipient email address..."
                        className="flex-1 bg-black border border-neutral-800 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono focus:outline-none focus:border-white"
                      />
                      <button
                        onClick={handleTestBrevoEmail}
                        disabled={isTestingBrevo}
                        className="px-4 py-2.5 bg-white hover:bg-neutral-200 text-black font-bold rounded-xl text-xs transition-all shadow-md flex items-center gap-2 disabled:opacity-50 shrink-0"
                      >
                        {isTestingBrevo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                        Send Test
                      </button>
                    </div>
                  </div>

                  {/* Test Result Display */}
                  {brevoTestResult.status === "success" && (
                    <div className="p-4 bg-neutral-950 border border-neutral-700 rounded-2xl space-y-2 animate-in fade-in">
                      <div className="flex items-center gap-2 text-white font-bold text-xs">
                        <CheckCircle2 className="w-4 h-4 text-white shrink-0" />
                        <span>Brevo Gateway Active & Ready</span>
                      </div>
                      <p className="text-[11px] text-neutral-300 font-mono break-all">
                        {brevoTestResult.message}
                      </p>
                    </div>
                  )}

                  {brevoTestResult.status === "error" && (
                    <div className="p-4 bg-neutral-950 border border-neutral-700 rounded-2xl space-y-3 animate-in fade-in">
                      <div className="flex items-center gap-2 text-white font-bold text-xs">
                        <AlertTriangle className="w-4 h-4 text-white shrink-0" />
                        <span>Brevo API Delivery Alert</span>
                      </div>
                      
                      <div className="text-[11px] text-neutral-200 font-mono bg-black p-2.5 rounded-xl border border-neutral-800 break-all">
                        {brevoTestResult.message}
                      </div>

                      {/* Brevo IP Restriction Direct Helper */}
                      <div className="bg-black border border-neutral-800 rounded-xl p-3 space-y-2">
                        <p className="text-xs font-bold text-white flex items-center gap-1.5">
                          <Wrench className="w-3.5 h-3.5 text-white" />
                          How to Resolve Brevo IP Restriction:
                        </p>
                        <ol className="text-[11px] text-neutral-300 space-y-1.5 list-decimal pl-4">
                          <li>
                            Log in to Brevo and open the{" "}
                            <a
                              href="https://app.brevo.com/security/authorised_ips"
                              target="_blank"
                              rel="noreferrer"
                              className="text-white underline font-bold inline-flex items-center gap-1 hover:text-neutral-300"
                            >
                              Authorised IP Addresses Settings <ExternalLink className="w-3 h-3" />
                            </a>
                          </li>
                          <li>
                            Turn <strong>OFF</strong> the <em>"Authorised IP Addresses"</em> whitelist switch (or add your cloud instance IP), so API requests from cloud deployment containers are permitted.
                          </li>
                          <li>
                            Confirm that <strong>7syedmudassarali@gmail.com</strong> is listed under <strong>Senders & IP → Senders</strong> in Brevo.
                          </li>
                        </ol>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                /* Email Template Preview */
                <div className="space-y-3 animate-in fade-in">
                  <div className="flex items-center justify-between text-xs text-neutral-400">
                    <span className="font-medium text-neutral-300">Transaction Email Template Preview</span>
                    <span className="text-[11px] text-white font-medium">Clean Monochrome Layout</span>
                  </div>

                  {/* Template selector pills */}
                  <div className="flex items-center gap-2 p-1 bg-black rounded-xl border border-neutral-800">
                    <button
                      type="button"
                      onClick={() => setPreviewType("submission")}
                      className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold transition-all ${
                        previewType === "submission"
                          ? "bg-white text-black shadow"
                          : "text-neutral-400 hover:text-white"
                      }`}
                    >
                      ● New Grievance Submission Email
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewType("resolved")}
                      className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold transition-all ${
                        previewType === "resolved"
                          ? "bg-white text-black shadow"
                          : "text-neutral-400 hover:text-white"
                      }`}
                    >
                      ✓ Ticket Resolution Email
                    </button>
                  </div>

                  {/* Outer Mail Container */}
                  <div className="bg-black p-3 sm:p-5 rounded-2xl border border-neutral-800 shadow-inner flex flex-col items-center">
                    {/* Inner Card */}
                    <div className="w-full max-w-[580px] mx-auto bg-neutral-950 rounded-xl border border-neutral-800 shadow-sm overflow-hidden text-neutral-300 font-sans space-y-4">
                      {/* Top Accent Brand Line */}
                      <div className="h-1 w-full bg-white" />

                      {/* Header Bar */}
                      <div className="px-4 sm:px-5 pt-3 pb-3 border-b border-neutral-800 flex flex-col sm:flex-row items-center sm:justify-between text-center sm:text-left gap-3">
                        <div className="flex flex-col sm:flex-row items-center gap-2.5 sm:gap-3">
                          <div className="w-10 h-10 rounded-full border border-neutral-700 overflow-hidden bg-neutral-900 shadow-sm flex items-center justify-center flex-shrink-0">
                            <img
                              src="/StoreLogo_sm.png"
                              alt="UET Lahore Logo"
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                (e.target as HTMLElement).style.display = 'none';
                                if ((e.target as HTMLElement).parentElement) {
                                  (e.target as HTMLElement).parentElement!.innerHTML = '<span class="text-xl">🏛️</span>';
                                }
                              }}
                            />
                          </div>
                          <div>
                            <div className="text-sm font-bold text-white leading-tight">
                              UET Lahore
                            </div>
                            <div className="text-[11px] text-neutral-400">
                              Academic Support & Examination Portal
                            </div>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 bg-neutral-900 border border-neutral-800 rounded-md text-[11px] font-mono font-semibold text-white break-all max-w-full">
                          Submitted by: {currentUser.email}
                        </span>
                      </div>

                      {previewType === "submission" ? (
                        <div className="px-4 sm:px-5 pb-5 space-y-4">
                          {/* Status Badge */}
                          <div className="text-center sm:text-left">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-xs font-bold text-white">
                              ● Grievance Ticket Filed
                            </span>
                          </div>

                          {/* Heading */}
                          <div className="text-center sm:text-left">
                            <h4 className="text-lg font-bold text-white">
                              Academic grievance ticket recorded
                            </h4>
                            <p className="text-xs text-neutral-400 mt-0.5">
                              Recorded on {new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                            </p>
                          </div>

                          {/* Body Text */}
                          <p className="text-xs text-neutral-300 leading-relaxed break-words">
                            Hello <strong className="text-white">Alex Johnson (student@uet.edu.pk)</strong>,<br />
                            This is an automated notification to inform you that Professor <strong className="text-white font-mono break-all">{currentUser.email}</strong> has submitted an official academic grievance ticket regarding <strong className="text-white">"Potential unauthorized window blur during Question 7"</strong>.
                          </p>

                          {/* Statement Box */}
                          <div className="bg-black border border-neutral-800 border-l-4 border-l-white rounded-lg p-3.5 space-y-1">
                            <div className="text-[10px] font-bold text-white uppercase tracking-wider">
                              Professor Statement & Grievance Description
                            </div>
                            <p className="text-xs text-neutral-300 leading-relaxed">
                              Multiple window blur anomalies were detected during the final assessment window. Student is requested to clarify system state during the 5-minute proctor review.
                            </p>
                          </div>

                          {/* Details Table */}
                          <div className="border border-neutral-800 rounded-lg overflow-hidden text-xs">
                            <div className="bg-neutral-900 px-3.5 py-2 border-b border-neutral-800 text-[11px] font-bold text-neutral-300 uppercase tracking-wider">
                              Ticket Information
                            </div>
                            <div className="divide-y divide-neutral-800 bg-black">
                              <div className="flex flex-col sm:flex-row sm:justify-between gap-0.5 sm:gap-3 px-3.5 py-2">
                                <span className="text-neutral-400">Submitted By</span>
                                <span className="font-semibold font-mono text-white break-all sm:text-right">{currentUser.email}</span>
                              </div>
                              <div className="flex flex-col sm:flex-row sm:justify-between gap-0.5 sm:gap-3 px-3.5 py-2">
                                <span className="text-neutral-400">Candidate Email</span>
                                <span className="font-mono text-white break-all sm:text-right">student@uet.edu.pk</span>
                              </div>
                              <div className="flex flex-col sm:flex-row sm:justify-between gap-0.5 sm:gap-3 px-3.5 py-2">
                                <span className="text-neutral-400">Subject</span>
                                <span className="font-medium text-white break-words sm:text-right">Potential unauthorized window blur</span>
                              </div>
                              <div className="flex flex-col sm:flex-row sm:justify-between gap-0.5 sm:gap-3 px-3.5 py-2">
                                <span className="text-neutral-400">Category</span>
                                <span className="font-semibold text-white sm:text-right">PROCTORING / CHEATING</span>
                              </div>
                              <div className="flex flex-col sm:flex-row sm:justify-between gap-0.5 sm:gap-3 px-3.5 py-2">
                                <span className="text-neutral-400">Assessment</span>
                                <span className="text-white sm:text-right">Midterm Examination</span>
                              </div>
                              <div className="flex flex-col sm:flex-row sm:justify-between gap-0.5 sm:gap-3 px-3.5 py-2">
                                <span className="text-neutral-400">Status</span>
                                <span className="font-bold text-white sm:text-right">OPEN / UNDER REVIEW</span>
                              </div>
                            </div>
                          </div>

                          {/* Instructions */}
                          <p className="text-xs text-neutral-400 leading-relaxed">
                            <strong className="text-white block mb-1">This is an automated email, please do not reply to this email.</strong>
                            This notification is generated from the examination portal. Administrative officers and department coordinators will review the grievance and provide an update through the portal upon resolution.
                          </p>

                          {/* Sign-off */}
                          <div className="text-xs text-neutral-400 pt-2 border-t border-neutral-800">
                            <p className="mb-2">Best regards,</p>
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-full border border-neutral-700 overflow-hidden bg-neutral-900 shadow-xs flex items-center justify-center flex-shrink-0">
                                <img
                                  src="/StoreLogo_sm.png"
                                  alt="UET Logo"
                                  className="w-full h-full object-cover"
                                  referrerPolicy="no-referrer"
                                />
                              </div>
                              <div>
                                <strong className="text-white block text-xs">Academic Support & Integrity Team</strong>
                                <span className="text-[10px] text-neutral-400">University of Engineering and Technology Lahore</span>
                              </div>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="px-4 sm:px-5 pb-5 space-y-4">
                          {/* Status Badge */}
                          <div className="text-center sm:text-left">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-xs font-bold text-white">
                              <Check className="w-3.5 h-3.5 text-white" /> Ticket Resolved
                            </span>
                          </div>

                          {/* Heading */}
                          <div className="text-center sm:text-left">
                            <h4 className="text-lg font-bold text-white">
                              Your support ticket has been resolved
                            </h4>
                            <p className="text-xs text-neutral-400 mt-0.5">
                              Processed on {new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                            </p>
                          </div>

                          {/* Body Text */}
                          <p className="text-xs text-neutral-300 leading-relaxed break-words">
                            Hello <strong className="text-white">Alex Johnson (student@uet.edu.pk)</strong>,<br />
                            We are following up to let you know that the academic support ticket regarding <strong className="text-white">"Camera disconnection during Question 4"</strong> (submitted by Professor <strong className="text-white font-mono break-all">{currentUser.email}</strong>) has been reviewed and marked as <strong className="text-white">RESOLVED</strong> by the administration team.
                          </p>

                          {/* Official Resolution Note Box */}
                          <div className="bg-black border border-neutral-800 border-l-4 border-l-white rounded-lg p-3.5 space-y-1">
                            <div className="text-[10px] font-bold text-white uppercase tracking-wider">
                              Resolution & Feedback Note
                            </div>
                            <p className="text-xs text-neutral-300 leading-relaxed">
                              We reviewed your session recording and confirmed the momentary video interruption was caused by a network fluctuation. The security flag has been dismissed and your quiz attempt is verified.
                            </p>
                          </div>

                          {/* Details Table */}
                          <div className="border border-neutral-800 rounded-lg overflow-hidden text-xs">
                            <div className="bg-neutral-900 px-3.5 py-2 border-b border-neutral-800 text-[11px] font-bold text-neutral-300 uppercase tracking-wider">
                              Ticket Information
                            </div>
                            <div className="divide-y divide-neutral-800 bg-black">
                              <div className="flex flex-col sm:flex-row sm:justify-between gap-0.5 sm:gap-3 px-3.5 py-2">
                                <span className="text-neutral-400">Submitted By</span>
                                <span className="font-semibold font-mono text-white break-all sm:text-right">{currentUser.email}</span>
                              </div>
                              <div className="flex flex-col sm:flex-row sm:justify-between gap-0.5 sm:gap-3 px-3.5 py-2">
                                <span className="text-neutral-400">Candidate Email</span>
                                <span className="font-mono text-white break-all sm:text-right">student@uet.edu.pk</span>
                              </div>
                              <div className="flex flex-col sm:flex-row sm:justify-between gap-0.5 sm:gap-3 px-3.5 py-2">
                                <span className="text-neutral-400">Subject</span>
                                <span className="font-medium text-white break-words sm:text-right">Camera disconnection</span>
                              </div>
                              <div className="flex flex-col sm:flex-row sm:justify-between gap-0.5 sm:gap-3 px-3.5 py-2">
                                <span className="text-neutral-400">Category</span>
                                <span className="font-semibold text-white sm:text-right">TECHNICAL</span>
                              </div>
                              <div className="flex flex-col sm:flex-row sm:justify-between gap-0.5 sm:gap-3 px-3.5 py-2">
                                <span className="text-neutral-400">Assessment</span>
                                <span className="text-white sm:text-right">Midterm Examination</span>
                              </div>
                              <div className="flex flex-col sm:flex-row sm:justify-between gap-0.5 sm:gap-3 px-3.5 py-2">
                                <span className="text-neutral-400">Resolved By</span>
                                <span className="font-medium text-white sm:text-right">Resolved by Admin</span>
                              </div>
                              <div className="flex flex-col sm:flex-row sm:justify-between gap-0.5 sm:gap-3 px-3.5 py-2">
                                <span className="text-neutral-400">Status</span>
                                <span className="font-bold text-white sm:text-right">RESOLVED</span>
                              </div>
                            </div>
                          </div>

                          {/* Instructions */}
                          <p className="text-xs text-neutral-400 leading-relaxed break-words">
                            <strong className="text-white block mb-1">This is an automated email, please do not reply to this email.</strong>
                            This administrative notification was delivered to both the candidate (<strong className="text-neutral-200">student@uet.edu.pk</strong>) and submitting professor (<strong className="text-neutral-200 break-all">{currentUser.email}</strong>). If you have further questions or require follow-up, please submit a new ticket or reach out through the UET portal.
                          </p>

                          {/* Sign-off */}
                          <div className="text-xs text-neutral-400 pt-2 border-t border-neutral-800">
                            <p className="mb-2">Best regards,</p>
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-full border border-neutral-700 overflow-hidden bg-neutral-900 shadow-xs flex items-center justify-center flex-shrink-0">
                                <img
                                  src="/StoreLogo_sm.png"
                                  alt="UET Logo"
                                  className="w-full h-full object-cover"
                                  referrerPolicy="no-referrer"
                                />
                              </div>
                              <div>
                                <strong className="text-white block text-xs">Academic Support & Integrity Team</strong>
                                <span className="text-[10px] text-neutral-400">University of Engineering and Technology Lahore</span>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Footer */}
                      <div className="bg-neutral-900/70 border-t border-neutral-800 px-5 py-3 text-center text-[11px] text-neutral-400 space-y-0.5">
                        <div className="font-medium text-neutral-200">
                          University of Engineering and Technology (UET) Lahore
                        </div>
                        <div className="text-[10px] text-neutral-400">
                          Academic Integrity & Online Examination Portal
                        </div>
                        <div className="text-[10px] text-neutral-500">
                          © {new Date().getFullYear()} UET Lahore. All rights reserved.
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex justify-end pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowBrevoModal(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-xl text-xs transition-colors"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
