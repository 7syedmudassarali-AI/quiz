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

export type ApplicationRoleType = "section_leader" | "learner";
export type ApplicationStatus = "pending" | "approved" | "rejected";

export interface StudentApplication {
  id: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  appliedRole: ApplicationRoleType;
  sectionId?: string;
  sectionName?: string;
  preferredDay?: string;
  preferredTime?: string;
  institutionName?: string;
  registrationNumber?: string;
  cgpaOrSemester?: string;
  motivation: string;
  experience?: string;
  status: ApplicationStatus;
  reviewedBy?: string;
  reviewNote?: string;
  createdAt: number;
  updatedAt: number;
}

export interface RoleApplication {
  id: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  appliedRole: ApplicationRoleType;
  sectionId?: string;
  sectionName?: string;
  preferredDay?: string;
  preferredTime?: string;
  institutionName?: string;
  motivation: string;
  experience?: string;
  status: ApplicationStatus;
  reviewedBy?: string;
  reviewerNote?: string;
  createdAt: number;
  updatedAt: number;
}

export type PythonApplicationPosition = "learner" | "section_leader";
export type PythonApplicationStatus = "pending" | "accepted" | "rejected";

export interface PythonClassApplication {
  id: string;
  position: PythonApplicationPosition;
  fullName: string;
  email: string;
  phone: string;
  department: string;
  rollNumber?: string;
  experienceLevel: string;
  preferredSchedule: string;
  motivation: string;
  priorExperience?: string;
  portfolioUrl?: string;
  committed: boolean;
  status: PythonApplicationStatus;
  createdAt: number;
}

export interface ProgramWeekModule {
  week: number;
  title: string;
  summary: string;
  topics: string[];
  deliverable?: string;
}

export interface ProgramMeetingConfig {
  platform: string;
  meetingUrl: string;
  meetingId?: string;
  passcode?: string;
  hostName?: string;
  scheduleNote?: string;
}

export interface ProgramWorkspaceConfig {
  programTitle: string;
  programSubtitle: string;
  weeks: ProgramWeekModule[];
  meeting: ProgramMeetingConfig;
  sectionMeetingLinks?: Record<string, string>;
  updatedAt?: number;
  updatedBy?: string;
}

export interface SectionMate {
  id: string;
  studentId: string;
  name: string;
  email: string;
  appliedRole: ApplicationRoleType;
  institutionName?: string;
  preferredDay?: string;
  preferredTime?: string;
  sectionName?: string;
  isCurrentUser?: boolean;
}

export type AttendanceStatus = "present" | "absent" | "late" | "excused";

export interface SectionAttendanceRecord {
  id: string;
  sectionKey: string;
  sectionName?: string;
  sessionDate: string; // YYYY-MM-DD
  weekNumber?: number;
  sessionTitle?: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  status: AttendanceStatus;
  note?: string;
  markedById: string;
  markedByName?: string;
  createdAt: number;
  updatedAt: number;
}

export type NavTab = "overview" | "gradebook" | "apply" | "applications" | "accounts" | "access" | "logs" | "monthly-records" | "complaints" | "average-cheating" | "faqs";

