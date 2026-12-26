export type UserRole = "student" | "professor" | "admin";

export interface UserProfile {
  uid: string;
  email: string;
  role: UserRole;
  displayName: string;
  photoURL: string;
  sections?: string[]; // Students now have multiple section IDs
  assignedSections?: string[]; // For professors (section IDs)
  allowedAdminUids?: string[]; // Admins who can manage this user
  isBlocked?: boolean;
  blockedAt?: number;
  blockedBy?: string;
  blockedReason?: string;
  createdAt?: number;
}

export interface Section {
  id: string; // Usually used as name
  name: string;
  adminUid: string; // The admin who created this section
  createdAt: number;
}

export type QuestionType = "mcq" | "text" | "code";

export interface Question {
  id: string;
  text: string;
  type: QuestionType;
  options?: string[]; // For MCQ
  correctAnswer?: string;
  correctOption?: number; // Zero-based index of correct option for MCQs
  language?: string; // For code (e.g., 'javascript', 'python', 'cpp')
  imageUrl?: string; // Optional illustration image
  marks?: number; // Maximum marks/points for this question
  clo?: string; // Assigned Course Learning Outcome (e.g., "CLO 1")
}

export type QuizStatus = "draft" | "scheduled" | "deploying" | "active" | "on_hold" | "recovering" | "completed" | "cancelled";

export interface Quiz {
  id: string;
  title: string;
  description: string;
  professorId: string;
  imageUrl?: string; // Optional cover or illustration image for the quiz
  questions: Question[];
  startTime: number; // Date.now()
  durationMinutes: number;
  isActive: boolean;
  status?: QuizStatus;
  statusReason?: string;
  statusUpdatedAt?: number;
  targetSection?: string; // The section this quiz is assigned to ("All" if empty)
  targetSections?: string[]; // Multiple sections assigned to this quiz
  accessCode?: string; // Access key to start the quiz
  createdAt: number;
  deployedAt?: number; // Timestamp of when the quiz was deployed (active)
  sectionAverages?: Record<string, number>; // Section-wise average points
  enableAudioMonitoring?: boolean; // Anti-cheating: browser-side audio/voice activity detection
  allowVirtualMachine?: boolean; // SEB policy: whether execution inside a Virtual Machine is permitted (default false)
  clos?: string[]; // Course Learning Outcomes (e.g., ["CLO 1", "CLO 2", "CLO 3"])
}

export interface ProctoringPhotoMeta {
  dataUrl?: string;
  capturedAt?: number;
  driveFileId?: string;
  driveWebViewLink?: string;
  driveUploadedBy?: string;
  error?: string;
}

export interface ProctoringPhotos {
  startPhoto?: ProctoringPhotoMeta;
  submitPhoto?: ProctoringPhotoMeta;
}

export type EvidenceStage = "START" | "END";
export type EvidenceUploadStatus = "pending" | "uploaded" | "failed";

export interface EvidenceRecord {
  evidence_id: string;
  submission_id: string;
  student_id: string;
  studentEmail?: string;
  studentName?: string;
  rollNo: string;
  quiz_id: string;
  quizTitle: string;
  hasStartPhoto: boolean;
  hasEndPhoto: boolean;
  start_photo_uploaded_at: number | null;
  end_photo_uploaded_at: number | null;
  upload_status: EvidenceUploadStatus;
}

export interface Submission {
  id: string;
  quizId: string;
  professorId: string; // Ensure we can query by professor directly
  studentId: string;
  studentEmail: string;
  answers: Record<string, string>;
  submittedAt: number;
  score?: number; // Calculated MCQ score
  totalMCQs?: number; // Total possible MCQ marks
  total?: number; // Total possible marks
  gradedScore?: number; // Mutated/Edited total score assigned by professor
  gradedFeedback?: string; // Optional feedback message from professor
  violations: {
    type: string;
    timestamp: number;
  }[];
  proctoringPhotos?: ProctoringPhotos;
}

export type LogSeverity = "info" | "warning" | "error" | "security";

export type ActivityLogType = "auth" | "quiz" | "submission" | "violation" | "account" | "section" | "complaint" | "system";

export interface ActivityLog {
  id: string;
  type: ActivityLogType;
  action: string;
  details: string;
  userEmail?: string;
  userRole?: string;
  quizId?: string;
  severity: LogSeverity;
  timestamp: number;
  metadata?: Record<string, any>;
}

export type ComplaintCategory = "quiz_issue" | "technical" | "grading" | "access" | "other";
export type ComplaintStatus = "open" | "in_progress" | "resolved" | "closed";

export interface Complaint {
  id: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  subject: string;
  category: ComplaintCategory;
  description: string;
  quizId?: string;
  quizTitle?: string;
  sectionId?: string;
  status: ComplaintStatus;
  adminResponse?: string;
  resolvedBy?: string;
  resolvedAt?: number;
  submittedBy?: string;
  submittedByName?: string;
  submittedByEmail?: string;
  submittedByRole?: string;
  createdAt: number;
  updatedAt: number;
}

export interface AccessPermissions {
  allowProfessorAnswerKeyDownload: boolean;
  allowProfessorReportPDFDownload: boolean;
  enableAudioMonitoring?: boolean; // System-wide audio proctoring permission
  updatedAt?: number;
  updatedBy?: string;
}

export interface BlockedUserRecord {
  uid: string;
  email: string;
  displayName?: string;
  blockedAt: number;
  blockedBy: string;
  reason?: string;
}

export type NotificationAudience = "all" | "student" | "professor";
export type NotificationSeverity = "info" | "warning" | "urgent" | "exam";

export interface BroadcastNotification {
  id: string;
  title: string;
  message: string;
  audience: NotificationAudience;
  severity: NotificationSeverity;
  isActive: boolean;
  showAsPopup: boolean;
  createdAt: number;
  createdBy?: string;
  expiresAt?: number;
}

export type NavTab = "overview" | "gradebook" | "accounts" | "access" | "image-verification" | "logs" | "monthly-records" | "complaints" | "average-cheating" | "faqs";

