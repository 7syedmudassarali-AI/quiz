export interface DocSection {
  id: string;
  title: string;
  category: string;
  summary: string;
  content: string[];
  keyPoints?: string[];
  table?: {
    headers: string[];
    rows: string[][];
  };
}

export const PORTAL_METADATA = {
  institution: "University of Engineering & Technology (UET)",
  systemName: "UET Portal Assessment & Examination System",
  version: "v4.2 Enterprise Edition",
  lastUpdated: "September 2026",
  ownerEmail: "7syedmudassarali@gmail.com",
  secondaryOwnerEmail: "syed.mudassaralishah13@gmail.com",
  portalUrl: "https://ais-pre-k3x35b72npkvdacx2w3oay-841723507667.asia-southeast1.run.app",
};

export const DOCUMENTATION_SECTIONS: DocSection[] = [
  {
    id: "executive-summary",
    title: "1. Executive Summary & Institutional Mission",
    category: "Overview",
    summary: "Institutional purpose, technological foundation, and academic examination objectives of the UET Assessment Portal.",
    content: [
      "The University of Engineering and Technology (UET) Portal Assessment & Examination System is an enterprise-grade academic platform built to administer high-stakes, tamper-resistant examinations, quizzes, and software engineering coding assessments.",
      "The system unifies the entire academic examination lifecycle into a cohesive, secure digital environment. From question authoring and section cohort allocation to zero-trust client-side proctoring, hybrid automated-manual grading, forensic audit logging, and longitudinal accreditation analytics, every institutional workflow is automated and secured.",
      "Engineered on a cloud-native serverless foundation with React 19, TypeScript, Tailwind CSS, and Google Cloud Firestore, the portal delivers real-time synchronization, sub-second latency for live examination telemetry, and zero data leakage across academic departments.",
      "This document serves as the authoritative, definitive institutional operations manual, providing complete start-to-end specifications for Super Administrators, Departmental Coordinators, Course Instructors, and System Auditors."
    ],
    keyPoints: [
      "Target Institution: University of Engineering & Technology (UET)",
      "Zero-Trust Proctoring Engine: Enforces fullscreen lock, tab-switch interception, clipboard disabling, and DevTools blocking",
      "Tri-Modal Question Architecture: Multiple Choice Questions (auto-scored), Subjective Free Text, and live Monaco Code Challenges",
      "Four-Tier RBAC Hierarchy: Master Super Admin (Root Owner), Secondary Administrators, Faculty / Professors, and Students",
      "Institutional Compliance: ABET and HEC accredited assessment reporting with one-click PDF & Word document generation"
    ]
  },
  {
    id: "rbac-matrix",
    title: "2. Role-Based Access Control (RBAC) & Privilege Matrix",
    category: "Security & Governance",
    summary: "Comprehensive breakdown of user roles, authorization boundaries, and functional privilege enforcement.",
    content: [
      "The portal implements a strict, multi-tiered Role-Based Access Control (RBAC) architecture. Access tokens and identity claims are validated both at the client router layer and within Google Cloud Firestore security rules to prevent unauthorized privilege escalation or data tampering.",
      "Users authenticate exclusively via Google Identity Services OAuth 2.0. Upon initial authentication, user accounts are mapped to their respective institutional profile in the database.",
      "The privilege hierarchy enforces strict vertical boundaries: Super Admins govern system policies and administrators; Administrators govern faculty rosters, student cohorts, and analytics; Faculty govern tests, questions, and grading; Students participate strictly as examinees."
    ],
    table: {
      headers: ["Functional Area", "Super Admin (Owner)", "Administrator", "Faculty / Professor", "Student Candidate"],
      rows: [
        ["Authentication & Profile", "Master Access (7syedmudassarali@gmail.com)", "Google OAuth (Admin Verified)", "Google OAuth (Faculty Verified)", "Google OAuth (UET Student)"],
        ["Secondary Admin Management", "Full Authority (Create, Assign, Revoke)", "Strictly Blocked", "Strictly Blocked", "Strictly Blocked"],
        ["Section Cohort Registry", "Universal (Create, Edit, Delete All)", "Assigned / Created Sections", "View Assigned Sections", "View Enrolled Sections Only"],
        ["Assessment Authoring", "Global Oversight & Audit", "Inspect Departmental Quizzes", "Create, Edit, Deploy, Archive", "Strictly Blocked"],
        ["Proctored Examination Runner", "Audit Simulation Mode", "Monitoring Telemetry Only", "Live Monitor Active Session", "Execute Active Proctored Exams"],
        ["Subjective & Code Evaluation", "Audit & Review Any Test", "Inspect Results & Scores", "Grade Submissions & Add Remarks", "Strictly Blocked"],
        ["Personal Gradebook & Analytics", "Not Applicable (Admin Role)", "Not Applicable (Admin Role)", "Not Applicable (Faculty Role)", "Exclusive Access (Attempted Tests Only)"],
        ["Average & Cheating Analytics", "Universal Institutional View", "Department / Section Scoped", "Assigned Course Quizzes", "Strictly Blocked"],
        ["Monthly Records & Archival", "Full Longitudinal Access", "Section & Monthly Archives", "Past Course Offerings", "Strictly Blocked"],
        ["Access Management & Locks", "Universal Emergency Lockdown", "View System Status", "Strictly Blocked", "Strictly Blocked"],
        ["Global Broadcast Notifications", "Publish System-Wide Popups", "Publish Section Notices", "Class Specific Announcements", "Receive & Acknowledge Only"],
        ["Audit Logs & Security Trails", "Full Forensic Logs Access", "Department Scoped Logs", "Quiz Specific Logs", "Strictly Blocked"],
        ["Complaints & Support Tickets", "Final Escalation Authority", "Resolve & Update Status", "View Course Complaints", "Submit Personal Tickets"],
        ["Documentation Manual Export", "Full PDF & Word Export", "View Read-Only", "Strictly Blocked", "Strictly Blocked"]
      ]
    },
    keyPoints: [
      "Owner Immutability: The root owner account (7syedmudassarali@gmail.com) cannot be deleted, downgraded, or reassigned by secondary administrators",
      "Zero Data Leakage: Non-student accounts are programmatically blocked and redirected from student gradebook views",
      "Server-Side Security Invariant: Firestore rules validate request.auth.uid and profile roles before executing any write operations"
    ]
  },
  {
    id: "super-admin-guide",
    title: "3. Super Admin (Master Owner) Governance Manual",
    category: "Administration",
    summary: "Administrative workflows, credential governance, and security controls reserved for the Master Super Administrator.",
    content: [
      "The Master Super Administrator holds root institutional authority over the UET Portal. The root owner identity (7syedmudassarali@gmail.com / syed.mudassaralishah13@gmail.com) is permanently hard-coded and cryptographically protected within both application routing and database rules.",
      "Key Responsibilities of the Super Admin include:",
      "1. Secondary Administrator Governance: Provisioning new department coordinators, delegating permitted section scopes, and revoking administrative credentials whenever organizational changes occur.",
      "2. Academic Section Registry: Instantiating institutional section identifiers (e.g., CS-2024-A, CS-2024-B, SE-Morning, EE-Afternoon) and managing section administrator ownership.",
      "3. Global Access Management & Emergency Lockdown: The Super Admin can instantly toggle emergency maintenance mode, block answer key downloads, or restrict grade report PDF exports during active investigation periods.",
      "4. Master Broadcast Notification Engine: Publishing urgent, high-priority modal popup alerts that immediately intercept all active user sessions across campus.",
      "5. Forensic Audit Inspection: Reviewing immutable, timestamped chronological logs of account role alterations, student proctoring violations, and security policy triggers.",
      "6. Master Documentation Generation: Exporting authoritative PDF and Word system manuals for university senate reviews, ABET accreditations, and institutional archives."
    ],
    keyPoints: [
      "Master Account: 7syedmudassarali@gmail.com is automatically recognized as Root Owner across all components",
      "Allowed Admin UIDs: The allowedAdminUids array defines which secondary admins can manage specific users and faculty rosters",
      "Emergency Killswitch: Master Access Management allows shutting down file exports or freezing submissions in real-time"
    ]
  },
  {
    id: "admin-operations",
    title: "4. Administrator Console & Departmental Operations",
    category: "Administration",
    summary: "Guide for Department Coordinators managing student rosters, faculty assignments, cheating alerts, and support tickets.",
    content: [
      "Department Administrators oversee day-to-day academic operations across their assigned academic sections:",
      "1. User Accounts Directory: Real-time search, filtering, and role management. Admins can filter users by role (All, Student, Professor, Admin) or search by student name, registration number, or email.",
      "2. Student Enrollment & Cohort Mapping: Assigning students to one or multiple academic sections using the interactive section selector tag system.",
      "3. Faculty Onboarding & Course Assignment: Provisioning professors and allocating their respective teaching sections via the assignedSections array.",
      "4. Cheating & Proctoring Oversight: Investigating flagged examination sessions, reviewing violation timelines (tab switches, fullscreen escapes), and assessing whether student marks require invalidation.",
      "5. Complaints & Appeals Resolution: Managing student support tickets regarding network disconnects, grading disputes, or proctor access issues. Admins can update status from 'open' to 'in_progress', 'resolved', or 'closed' and provide written official resolutions.",
      "6. Monthly Records Review: Inspecting cohort performance summaries organized by calendar month to detect academic drift or test difficulty anomalies."
    ],
    keyPoints: [
      "Multi-Section Assignment: Students can belong to multiple sections concurrently (e.g., core cohort + elective lab)",
      "Resolution Tracking: Every complaint resolution records the resolving admin's UID and timestamp for accountability"
    ]
  },
  {
    id: "academic-sections",
    title: "5. Academic Sections & Departmental Isolation",
    category: "Architecture",
    summary: "Cohort configuration, section ID conventions, cross-departmental isolation, and enrollment routing.",
    content: [
      "Academic sections form the primary structural partitioning mechanism within the UET Portal. Each section represents a discrete student cohort (e.g., CS-2024-A, CS-2024-B, SE-Morning, EE-Afternoon).",
      "Section Architecture Specifications:",
      "• Section Identifier (id): A unique alphanumeric string (e.g., 'CS-2024-A') serving as both document key and institutional identifier.",
      "• Name (name): Friendly title displayed across UI dropdowns and reports.",
      "• Creator / Owner (adminUid): UID of the administrator who created the section.",
      "• Creation Timestamp (createdAt): Epoch milliseconds when the section was established.",
      "• Student Mapping: The 'sections' array in user profiles links students to their assigned cohorts.",
      "• Professor Mapping: The 'assignedSections' array defines which sections a professor is authorized to teach and assess.",
      "• Quiz Scoping: Quizzes specify 'targetSections' (or 'targetSection'), restricting test visibility exclusively to students enrolled in those exact cohorts."
    ],
    keyPoints: [
      "Data Partitioning: Quizzes targeted to Section A will never appear on the dashboards of Section B students",
      "Multi-Target Tests: Instructors can target multiple sections simultaneously for shared common examinations",
      "Universal Section Option: Quizzes with targetSection 'All' are accessible across the entire institution"
    ]
  },
  {
    id: "faculty-authoring",
    title: "6. Faculty Assessment Authoring & Deployment Studio",
    category: "Academic",
    summary: "Step-by-step procedure for instructors to configure, draft, schedule, and deploy examinations.",
    content: [
      "The Faculty Assessment Studio empowers course instructors to construct multi-format examinations with high precision:",
      "Step 1 — Assessment Metadata:",
      "  • Title & Course Code: e.g., 'CS301: Advanced Data Structures & Algorithms - Midterm Exam'.",
      "  • Syllabus & Instructions: Formatted markdown instructions detailing grading policies and allowed materials.",
      "  • Duration (Minutes): Explicit test window countdown limit (e.g., 60 minutes).",
      "  • Cover Image URL: Optional illustration displayed on candidate test cards.",
      "Step 2 — Security & Section Targeting:",
      "  • Target Sections: Select one or more assigned sections (e.g., CS-2024-A, CS-2024-B) or select 'All'.",
      "  • Proctored Access Code: Mandatory 4-to-8 character secret code (e.g., 'UET@2026') required for candidates to unlock and start the exam.",
      "Step 3 — Scheduling & Deployment:",
      "  • Start Timestamp (startTime): Configured date/time window when the test becomes active.",
      "  • Active Toggle (isActive): Instant toggle allowing faculty to open or close the test on demand.",
      "  • Deployed Timestamp (deployedAt): Server timestamp recorded when the quiz goes live."
    ],
    keyPoints: [
      "Access Code Gate: Prevents students from starting the exam before the invigilator gives permission in the exam hall",
      "Dynamic Status: Instructors can pause, extend, or close tests in real-time from the Professor Console"
    ]
  },
  {
    id: "tri-modal-questions",
    title: "7. Tri-Modal Question Authoring & Examination Engineering",
    category: "Academic",
    summary: "Detailed specifications for authoring MCQs, subjective text questions, and live programming challenges.",
    content: [
      "The UET Assessment Portal provides three powerful question modalities tailored for science and engineering curricula:",
      "1. Multiple Choice Questions (MCQ):",
      "  • Structure: Question prompt + 4 selectable options + zero-indexed correct option identifier (correctOption: 0, 1, 2, or 3).",
      "  • Automated Scoring: Evaluated instantaneously upon submission. Students receive full points for exact match, zero for incorrect.",
      "  • Illustration: Supports optional diagram or formula image URL.",
      "2. Subjective Free Text / Short Answer Questions:",
      "  • Structure: Complex analytical prompt requiring narrative explanation, mathematical derivations, or theoretical reasoning.",
      "  • Evaluation: Scored manually by faculty in the Evaluation Studio with customizable point weighting and written feedback notes.",
      "3. Live Code Programming Challenges:",
      "  • Structure: Problem statement + programming language selection + starter code template.",
      "  • Supported Languages: JavaScript, Python, C++, Java.",
      "  • Candidate Environment: Full Microsoft Monaco Editor embedded with syntax highlighting, line numbers, automatic bracket matching, and intelligent tab indentation.",
      "  • Evaluation: Instructors inspect student code formatting, algorithmic logic, time complexity, and award custom scores."
    ],
    table: {
      headers: ["Modality", "Type Identifier", "Scoring Mechanism", "Input Interface", "Optimal Use Case"],
      rows: [
        ["Multiple Choice", "mcq", "Automated (Instant on Submit)", "Radio Selection (4 Options)", "Conceptual Recall, Rapid Diagnostics, Syntax Rules"],
        ["Subjective Text", "text", "Manual Faculty Scoring", "Multi-Line Textarea", "System Architecture, Theoretical Derivations, Design Decisions"],
        ["Code Challenge", "code", "Manual / Syntax Inspection", "Monaco Code Editor", "Algorithm Implementation, Bug Fixing, Data Structure Construction"]
      ]
    },
    keyPoints: [
      "Point Weighting: Each question can specify custom max marks (e.g., MCQ = 2 marks, Code = 10 marks)",
      "Zero-Index Guarantee: MCQ correctOption uses 0 for Option A, 1 for Option B, 2 for Option C, 3 for Option D"
    ]
  },
  {
    id: "anti-cheating-engine",
    title: "8. Client-Side Anti-Cheating & Proctoring Engine",
    category: "Examination",
    summary: "Comprehensive technical specifications of the zero-trust proctoring lockdown engine operating during student tests.",
    content: [
      "To guarantee academic integrity, the QuizTaking environment executes a multi-layered, client-side security lockdown engine:",
      "1. Mandatory Fullscreen Enforcement:",
      "  • Upon clicking 'Start Assessment', the browser triggers document.documentElement.requestFullscreen().",
      "  • If the candidate exits fullscreen (via ESC or F11), a high-visibility warning banner is displayed immediately.",
      "  • Every fullscreen exit increments the candidate's violation counter and records an infraction event with an epoch timestamp.",
      "2. Tab Switch & Page Visibility Monitoring:",
      "  • Utilizes the HTML5 Page Visibility API (document.hidden) and window blur event listeners.",
      "  • Navigating away to another browser tab or minimizing the window triggers a 'TAB_SWITCH' or 'WINDOW_BLUR' violation event.",
      "3. Clipboard Interception & Prevention:",
      "  • Event listeners on 'copy', 'cut', and 'paste' execute event.preventDefault() across the entire document.",
      "  • Prevents candidates from copying question text to search engines or pasting pre-written solutions into code editors.",
      "4. Keyboard Shortcut & Developer Tools Blocking:",
      "  • Keydown listeners intercept and block: F12, Ctrl+Shift+I, Ctrl+Shift+J, Ctrl+Shift+C (DevTools inspection), Ctrl+U (view source), Alt+Tab, and PrintScreen.",
      "5. Right-Click Context Menu Suppression:",
      "  • The 'contextmenu' event is suppressed to disable right-click inspect element or text search tools.",
      "6. Resilient High-Precision Timer & Auto-Commit:",
      "  • Exam time is calculated from server-synchronized timestamps (Date.now() vs endTime).",
      "  • Even if the browser tab is throttled in the background, the timer remains strictly synchronized.",
      "  • When remaining time hits 0:00, all current answers are automatically committed and submitted to Firestore without user intervention."
    ],
    table: {
      headers: ["Security Layer", "Mechanism / API", "Trigger Condition", "System Reaction", "Logged Metadata"],
      rows: [
        ["Fullscreen Lock", "Fullscreen API", "User presses ESC / exits window", "Screen warning modal + Violation count increment", "FULLSCREEN_EXIT + Timestamp"],
        ["Tab Switch Guard", "Page Visibility + Window Blur", "User switches tab or minimizes app", "Infraction banner + Incident logged", "TAB_SWITCH / BLUR + Timestamp"],
        ["Clipboard Lock", "document.addEventListener('copy/cut/paste')", "User attempts to copy or paste text", "Action blocked + Toast notification", "CLIPBOARD_ATTEMPT + Timestamp"],
        ["DevTools Trap", "KeyboardEvent e.keyCode (F12, Ctrl+Shift+I)", "User attempts to inspect DOM or JS console", "Keystroke cancelled + Event trapped", "DEVTOOLS_ATTEMPT + Timestamp"],
        ["Timer Auto-Commit", "Timestamp Differential Engine", "Countdown reaches 00:00", "Immediate forced submission to Firestore", "AUTO_SUBMIT_EXPIRED + Timestamp"]
      ]
    },
    keyPoints: [
      "Tamper-Evident Submissions: The violations array is permanently serialized onto the student's submission document",
      "Faculty Visibility: Instructors see the total violation count highlighted in red on their grading dashboard"
    ]
  },
  {
    id: "live-telemetry",
    title: "9. Live Examination Monitoring & Student Telemetry",
    category: "Examination",
    summary: "Real-time telemetry streams, active connection counts, and live submission monitoring during exam sessions.",
    content: [
      "While an assessment is underway, the Professor Dashboard transforms into a real-time command center:",
      "1. Live Candidate Counter: Displays total enrolled candidates in target sections vs candidates who have unlocked and entered the exam.",
      "2. Real-Time Submission Tracker: Submissions appear instantaneously via Firestore snapshot listeners as students submit.",
      "3. Active Infraction Heatmap: Faculty can see in real-time which students have triggered multiple proctoring violations.",
      "4. Network Drop Safeguard: Student answers are periodically cached locally in browser IndexedDB/LocalStorage, ensuring that temporary Wi-Fi blips do not erase written essays or code scripts."
    ],
    keyPoints: [
      "Sub-Second Updates: Powered by Firestore real-time onSnapshot queries",
      "Zero Refresh Required: Faculty dashboard updates dynamically without page reloads"
    ]
  },
  {
    id: "grading-pipeline",
    title: "10. Hybrid Automated & Subjective Evaluation Pipeline",
    category: "Academic",
    summary: "Algorithmic MCQ scoring, faculty grading studio, code review, subjective scoring, and marks finalization.",
    content: [
      "The evaluation pipeline combines instant algorithmic scoring with nuanced faculty oversight:",
      "Phase 1 — Instant MCQ Evaluation:",
      "  • Executed automatically when the submission document is created.",
      "  • Iterates through all MCQ questions, comparing answers[questionId] with question.correctOption.",
      "  • Calculates initial 'score' and total possible 'totalMCQs'.",
      "Phase 2 — Faculty Evaluation Studio:",
      "  • Instructors open the Submissions view for any completed assessment.",
      "  • Instructors inspect each student's response alongside correct answer guidelines.",
      "  • For Code Questions: Syntax-highlighted code viewer displays the candidate's implementation.",
      "  • For Subjective Questions: Full response is displayed with character counts and formatting.",
      "Phase 3 — Score Mutation & Constructive Feedback:",
      "  • Faculty input the finalized total score (gradedScore) with decimal precision (e.g., 28.5 / 30).",
      "  • Faculty compose personalized feedback (gradedFeedback) detailing strengths and areas for improvement.",
      "Phase 4 — Publishing & Grade Sheet Export:",
      "  • Once evaluated, scores are marked as finalized.",
      "  • Instructors can export official Grade Sheets in PDF, Excel, and CSV formats complete with class averages, standard deviation, and letter grades."
    ],
    keyPoints: [
      "Non-Destructive Scoring: Original MCQ auto-score is preserved alongside the professor's finalized gradedScore",
      "Audited Marks: Any score adjustment records the evaluating professor's UID and timestamp"
    ]
  },
  {
    id: "student-gradebook",
    title: "11. Student Gradebook & Analytics Architecture",
    category: "Student Experience",
    summary: "Personal student gradebook, attempt-only access controls, performance trends, and question review.",
    content: [
      "The Student Gradebook & Analytics module is engineered with strict privacy safeguards:",
      "1. Attempt-Only Visibility Constraint: Students can strictly view ONLY assessments that they have personally attempted and submitted. Tests that were missed or unattempted are completely excluded from the gradebook.",
      "2. Role-Based Navigation Guard: The Gradebook tab is visible strictly to accounts with role === 'student'. Faculty, Administrators, and Super Admins are automatically blocked and redirected to their operational consoles.",
      "3. Comprehensive Performance Metrics: Displays candidate score, maximum marks, percentage, class average benchmark, and professor written feedback.",
      "4. Individual Question Breakdown: If permitted by faculty access permissions, students can review their submitted answers alongside correct explanations to facilitate self-directed learning.",
      "5. Historical Progression: Visual trend lines show performance trajectories across quizzes throughout the semester."
    ],
    keyPoints: [
      "Absolute Privacy: Students can never see other students' marks, submission timestamps, or cheating violation logs",
      "Direct Redirection: Entering the /gradebook route as an admin or faculty triggers an instant redirect to /overview"
    ]
  },
  {
    id: "average-cheating-analytics",
    title: "12. Average & Cheating Breach Analytics Suite",
    category: "Analytics & Integrity",
    summary: "Departmental intelligence suite tracking proctoring infractions, section averages, and academic dishonesty trends.",
    content: [
      "The Average & Cheating Analytics view provides administrators and faculty with high-level intelligence regarding examination integrity:",
      "1. Section-by-Section Average Comparison: Calculates the mean percentage score for each academic cohort, highlighting performance disparities across morning and afternoon sessions.",
      "2. Cheating Breach Heatmap: Aggregates total proctoring violations categorized by infraction type (Fullscreen Exits, Tab Switches / Window Blurs, Copy/Paste Attempts).",
      "3. Assessment Outlier Identification: Flags examinations where cheating violations exceeded normal thresholds, signaling potential access code leaks or lack of invigilator supervision.",
      "4. Candidate Integrity Tally: Ranks students with the highest cumulative violation scores across multiple assessments for disciplinary review."
    ],
    table: {
      headers: ["Metric", "Calculation Formula", "Normal Threshold", "Alert Threshold", "Action Protocol"],
      rows: [
        ["Section Mean Score", "Sum(Scores) / Total Submissions", "60% – 78%", "< 45% or > 95%", "Curriculum review or re-assessment audit"],
        ["Fullscreen Exit Rate", "Total Exits / Submissions", "< 0.5 exits/student", "> 2.0 exits/student", "Investigate hardware or proctoring adherence"],
        ["Tab Switch Rate", "Total Tab Blurs / Submissions", "< 0.3 switches/student", "> 1.5 switches/student", "Flag candidates for disciplinary interview"],
        ["Clipboard Interceptions", "Count of Prevented Copy/Pastes", "0 attempts", "> 3 attempts", "Candidate response invalidated for external collusion"]
      ]
    },
    keyPoints: [
      "Longitudinal Tracking: Identifies repeat cheating offenders across multiple courses and semesters",
      "Evidence Packaging: Violations are logged with exact timestamps for presentation at Academic Integrity Committee hearings"
    ]
  },
  {
    id: "monthly-records-archival",
    title: "13. Monthly Examination Records & ABET Archival",
    category: "Accreditation & Records",
    summary: "Chronological archival system categorizing academic assessments by calendar month for accreditation and audit.",
    content: [
      "To satisfy academic accreditation standards (such as ABET and HEC requirements), the Monthly Records module archives examination performance chronologically:",
      "1. Calendar Month Partitioning: Assessments are automatically categorized by month (e.g., January 2026, February 2026, March 2026).",
      "2. Cohort Participation Rates: Tracks percentage of enrolled candidates who sat for the examination.",
      "3. Pass / Fail Grade Distributions: Visual bar charts depicting student distribution across grade bands (A, B, C, D, F).",
      "4. Longitudinal Quality Tracking: Compares midterm and final exam metrics against previous academic years to verify learning outcome attainment.",
      "5. One-Click Audit Export: Administrators can export monthly summaries into structured Excel and PDF dossiers for university accreditors."
    ],
    keyPoints: [
      "Accreditation Ready: Formatted according to ABET Criterion 4 (Continuous Improvement) guidelines",
      "Permanent History: Historical records remain immutable even after semesters are concluded"
    ]
  },
  {
    id: "access-management-lockdowns",
    title: "14. Institutional Access Management & Security Lockdowns",
    category: "Security & Governance",
    summary: "System-wide permission switches, emergency portal lockouts, and document download controls.",
    content: [
      "The Access Management Console grants Super Administrators instant control over high-risk institutional operations:",
      "1. Allow Professor Answer Key Download (allowProfessorAnswerKeyDownload):",
      "  • When enabled: Faculty can export master answer keys containing correct MCQ solutions.",
      "  • When disabled: Answer keys cannot be exported, preventing accidental digital distribution before exams.",
      "2. Allow Professor Report PDF Download (allowProfessorReportPDFDownload):",
      "  • Controls whether faculty can generate and download student grade report PDFs.",
      "3. Emergency System Maintenance Lockdown:",
      "  • In the event of a security breach or institutional alert, the Super Admin can freeze the portal, preventing new exam starts or grade modifications.",
      "4. Granular Permission Persistence: System permissions are stored in Firestore (/system_permissions/global) and evaluated instantaneously across all client devices."
    ],
    keyPoints: [
      "Zero Delay: Permission changes propagate in real-time without requiring server restarts",
      "Tamper-Resistant: Only root Super Admin credentials can alter global permission documents"
    ]
  },
  {
    id: "broadcast-notifications",
    title: "15. Broadcast Notification System & Urgent Popups",
    category: "Communications",
    summary: "Campus-wide notification engine delivering priority bulletins and modal popups to active users.",
    content: [
      "The Broadcast Notification Engine allows administrators to communicate critical updates across campus:",
      "1. Audience Targeting: Filter broadcasts by role: 'all' (entire campus), 'student' (examinees only), or 'professor' (instructors only).",
      "2. Severity Levels: Categorize bulletins as 'info' (general updates), 'warning' (maintenance notices), 'urgent' (critical security alerts), or 'exam' (assessment instructions).",
      "3. Fullscreen Modal Interception (showAsPopup):",
      "  • When set to true, active users immediately receive an unmissable modal popup dialog interrupting their screen.",
      "  • Ideal for emergency weather closures, unexpected server maintenance, or exam schedule shifts.",
      "4. Expiration Timestamps: Broadcasts specify an expiration timestamp, automatically archiving expired notices from user feeds."
    ],
    keyPoints: [
      "Universal Delivery: Guaranteed delivery to all active browser sessions within seconds",
      "Exam Safe: Popups can be suppressed during active proctored exams to prevent candidate disruption"
    ]
  },
  {
    id: "complaints-helpdesk",
    title: "16. Support Helpdesk & Complaints Resolution Workflow",
    category: "Support & Operations",
    summary: "Ticket lifecycle for handling student technical inquiries, grading appeals, and access disputes.",
    content: [
      "The Complaints & Helpdesk module manages student inquiries with full procedural transparency:",
      "Step 1 — Student Ticket Submission:",
      "  • Student submits ticket selecting one of 5 categories: 'quiz_issue', 'technical', 'grading', 'access', or 'other'.",
      "  • Student provides subject, detailed description, and optionally links the specific quizId or sectionId.",
      "Step 2 — Administrator Triage & Assignment:",
      "  • Tickets appear in the Admin Complaints dashboard with status 'open'.",
      "  • Administrator investigates the student's submission logs, proctoring violations, or network telemetry.",
      "Step 3 — Investigation & Status Transitions:",
      "  • Status updated to 'in_progress' while faculty are consulted regarding grading inquiries.",
      "Step 4 — Resolution & Formal Response:",
      "  • Administrator inputs official response (adminResponse) and sets status to 'resolved' or 'closed'.",
      "  • Timestamp (resolvedAt) and resolving admin name are permanently attached to the ticket."
    ],
    table: {
      headers: ["Ticket Category", "Typical Scenario", "Investigative Action", "Standard SLA"],
      rows: [
        ["quiz_issue", "Question prompt ambiguous or missing diagram", "Review question prompt in Authoring Studio; consult instructor", "4 Hours"],
        ["technical", "Browser crash or power outage during exam", "Inspect Firestore activity logs and submission timestamp", "2 Hours"],
        ["grading", "Dispute over subjective answer or code points awarded", "Review professor evaluation notes and candidate answer text", "24 Hours"],
        ["access", "Candidate entered incorrect access code or section error", "Verify student's assigned sections and quiz access code", "Immediate (15 Min)"],
        ["other", "General portal feedback or user account discrepancies", "Verify user profile in Accounts Directory", "12 Hours"]
      ]
    },
    keyPoints: [
      "Full Auditability: Both student and administrator can review ticket history and resolution comments",
      "Search & Filter: Admins can filter tickets by category, section, status, or student name"
    ]
  },
  {
    id: "system-audit-logs",
    title: "17. Forensic Audit Trails & System Activity Logging",
    category: "Security & Governance",
    summary: "Immutable, timestamped forensic audit trail capturing all critical actions across the platform.",
    content: [
      "The System Audit Logging infrastructure maintains a tamper-evident audit record of every significant event:",
      "1. Severity Classification: Events are categorized as 'info' (routine logins), 'warning' (access code failures), 'error' (database errors), or 'security' (proctoring breaches, unauthorized route access).",
      "2. Activity Types (ActivityLogType):",
      "  • 'auth': User logins, logouts, initial profile provisioning.",
      "  • 'quiz': Creation, editing, deployment, and archiving of assessments.",
      "  • 'submission': Candidate submission commitments and timer auto-submits.",
      "  • 'violation': Fullscreen exits, tab blurs, copy/paste attempts during exams.",
      "  • 'account': User role mutations, section assignments, account deletions.",
      "  • 'section': Creation, editing, and deletion of academic sections.",
      "  • 'complaint': Ticket submissions, status transitions, and resolution comments.",
      "  • 'system': Access management lock changes and emergency broadcast publications.",
      "3. Search & Inspection: Super Admins and Department Admins can filter logs by date range, severity, user email, or activity type."
    ],
    keyPoints: [
      "Immutable Records: Audit logs cannot be modified or purged by faculty or secondary administrators",
      "Evidence Integrity: Timestamps and user IDs provide cryptographic attribution for institutional audits"
    ]
  },
  {
    id: "database-schema-dictionary",
    title: "18. Database Architecture & Firestore Data Dictionary",
    category: "Technical Architecture",
    summary: "Exhaustive reference of Google Cloud Firestore collections, document structures, field types, and relational keys.",
    content: [
      "The UET Portal stores all persistent records inside Google Cloud Firestore, enforcing strict document schemas and referential integrity:",
      "1. Collection: 'users' — Document ID: {uid}",
      "  • uid (string): Google Firebase Auth UID.",
      "  • email (string): Institutional Google email address.",
      "  • role (string): 'student' | 'professor' | 'admin'.",
      "  • displayName (string): Full name of the user.",
      "  • photoURL (string): Profile avatar image URL.",
      "  • sections (array of strings): Assigned section IDs for students.",
      "  • assignedSections (array of strings): Authorized teaching section IDs for professors.",
      "  • allowedAdminUids (array of strings): Administrators authorized to manage this user.",
      "  • createdAt (number): Epoch milliseconds.",
      "2. Collection: 'sections' — Document ID: {sectionId}",
      "  • id (string): Alphanumeric section key (e.g., 'CS-2024-A').",
      "  • name (string): Section title.",
      "  • adminUid (string): Creator administrator UID.",
      "  • createdAt (number): Epoch timestamp.",
      "3. Collection: 'quizzes' — Document ID: {quizId}",
      "  • id (string): Unique quiz identifier.",
      "  • title (string): Title of the assessment.",
      "  • description (string): Instructions and syllabus markdown.",
      "  • professorId (string): Authoring instructor's UID.",
      "  • durationMinutes (number): Time limit in minutes.",
      "  • isActive (boolean): Current active status.",
      "  • accessCode (string): Proctor access key.",
      "  • targetSections (array of strings): Target cohort IDs.",
      "  • questions (array of objects): Questions array (id, text, type, options, correctOption, language, marks).",
      "  • startTime (number): Scheduled start timestamp.",
      "  • deployedAt (number): Deployment timestamp.",
      "  • createdAt (number): Creation timestamp.",
      "4. Collection: 'submissions' — Document ID: {submissionId}",
      "  • id (string): Unique submission identifier.",
      "  • quizId (string): Associated quiz ID.",
      "  • professorId (string): Associated professor ID.",
      "  • studentId (string): Examinee's UID.",
      "  • studentEmail (string): Examinee's email.",
      "  • answers (map of strings): Key-value map of questionId -> answerString.",
      "  • submittedAt (number): Epoch timestamp of submission.",
      "  • score (number): Automated MCQ points awarded.",
      "  • totalMCQs (number): Total possible MCQ points.",
      "  • total (number): Total possible assessment points.",
      "  • gradedScore (number): Finalized score assigned by instructor.",
      "  • gradedFeedback (string): Instructor's constructive written feedback.",
      "  • violations (array of objects): Infraction records [{ type: string, timestamp: number }].",
      "5. Collection: 'logs' — Activity audit logs (id, type, action, details, userEmail, userRole, severity, timestamp).",
      "6. Collection: 'complaints' — Student support tickets (id, studentId, studentName, studentEmail, subject, category, description, status, adminResponse, resolvedAt).",
      "7. Collection: 'broadcasts' — Global notifications (id, title, message, audience, severity, isActive, showAsPopup, createdAt, expiresAt).",
      "8. Collection: 'system_permissions' — Global permission doc 'global' (allowProfessorAnswerKeyDownload, allowProfessorReportPDFDownload, updatedAt)."
    ],
    keyPoints: [
      "Strict Types: All timestamps are stored as numeric epoch milliseconds for cross-platform compatibility",
      "Relational Integrity: Submissions contain foreign keys to both quizId and professorId for fast indexed queries"
    ]
  },
  {
    id: "end-to-end-workflow",
    title: "19. End-to-End Operational Lifecycle: Complete Start-to-End Walkthrough",
    category: "Master Workflow",
    summary: "Chronological narrative of how an entire academic semester examination cycle runs from initiation to archive.",
    content: [
      "This section provides an unbroken, chronological operational blueprint of an entire academic assessment cycle:",
      "Phase 1: Institutional Initialization (Weeks 1–2)",
      "  • Step 1.1: Super Admin authenticates with root owner account (7syedmudassarali@gmail.com).",
      "  • Step 1.2: Super Admin creates departmental sections (e.g., CS-2024-A, CS-2024-B, SE-Morning) in the Section Registry.",
      "  • Step 1.3: Super Admin provisions secondary Department Administrators and assigns permitted section management scopes.",
      "  • Step 1.4: Department Administrators onboard faculty instructors and link them to their respective teaching cohorts.",
      "  • Step 1.5: Students authenticate via Google OAuth; Admins verify rosters and enroll students into their designated sections.",
      "Phase 2: Examination Preparation & Authoring (Weeks 6–8)",
      "  • Step 2.1: Course instructors access the Faculty Dashboard and initiate a new assessment.",
      "  • Step 2.2: Instructors specify test parameters: Title, duration (minutes), target sections, and proctor access security code.",
      "  • Step 2.3: Instructors author questions across the three modalities: MCQs (with 0-based answer keys), Subjective prompts, and Monaco Code challenges.",
      "  • Step 2.4: Instructors review the draft test in simulation mode. The assessment remains inactive and hidden from students.",
      "Phase 3: Assessment Deployment & Live Proctoring (Exam Day)",
      "  • Step 3.1: In the lecture hall or proctored lab, the professor sets isActive = true and distributes the secret access code.",
      "  • Step 3.2: Students log in, navigate to 'My Assessments', locate the active test card, and enter the access code.",
      "  • Step 3.3: The browser enters forced fullscreen mode. Client proctoring listeners engage, blocking copy/paste, tab switching, and DevTools.",
      "  • Step 3.4: The candidate writes responses and executes code within the Monaco IDE. The timer counts down via resilient timestamp synchronization.",
      "  • Step 3.5: Any fullscreen exit or tab blur is recorded as an infraction with an exact timestamp.",
      "  • Step 3.6: Candidate completes test and clicks 'Submit Assessment' (or timer reaches 00:00 and auto-commits answers).",
      "Phase 4: Hybrid Evaluation & Feedback (Post-Exam 24–48 Hours)",
      "  • Step 4.1: Instantaneous MCQ scoring calculates automated points upon submission.",
      "  • Step 4.2: Professor opens the Evaluation Studio, reviews student code implementations and written essay answers.",
      "  • Step 4.3: Professor enters final gradedScore and writes personalized constructive feedback notes.",
      "  • Step 4.4: Professor finalizes marks and exports official PDF Grade Sheets, Excel rosters, and question performance summaries.",
      "Phase 5: Grade Publication & Student Review (Post-Exam Week 1)",
      "  • Step 5.1: Finalized grades are released. Students access their personal Gradebook (restricted strictly to tests they attempted).",
      "  • Step 5.2: Students inspect total score, class average benchmarks, individual question feedback, and model solutions.",
      "  • Step 5.3: If a student detects an anomaly, they submit a support ticket via Complaints & Helpdesk.",
      "  • Step 5.4: Administrator investigates logs, consults the instructor, and delivers a recorded official resolution.",
      "Phase 6: Institutional Analytics & Accreditation Archival (End of Semester)",
      "  • Step 6.1: Administrators open Average & Cheating Analytics to inspect cross-section performance disparities and violation heatmaps.",
      "  • Step 6.2: Assessments are categorized into Monthly Records, compiling participation rates and pass/fail distributions.",
      "  • Step 6.3: Super Admin exports comprehensive audit dossiers and official documentation manuals for ABET / HEC institutional accreditation.",
      "  • Step 6.4: The assessment cycle is officially archived, preserving an immutable audit record for future university audits."
    ],
    keyPoints: [
      "Zero Operational Gaps: Every single phase feeds directly into the next with cryptographic audit trails",
      "Total Governance: Complete visibility for Super Admins while preserving strict student privacy"
    ]
  },
  {
    id: "disaster-recovery",
    title: "20. Disaster Recovery, Fail-Safe Protocols & Troubleshooting",
    category: "Technical & Operations",
    summary: "Procedures for handling network drops, browser crashes, overtime submissions, and Firebase quota events.",
    content: [
      "The UET Assessment Portal integrates resilient fail-safe protocols to ensure zero data loss during technical disruptions:",
      "1. Transient Network Interruptions during Exam:",
      "  • Student answers are continuously mirrored in client-side memory and browser storage.",
      "  • If the candidate's Wi-Fi drops, the app displays a subtle offline indicator while retaining all input.",
      "  • When connectivity restores, pending answer updates and final submissions synchronize with Firestore automatically.",
      "2. Sudden Browser Crash or Power Loss:",
      "  • If a candidate's computer reboots, they can reopen the browser, navigate back to the portal, and re-enter the test with the access code.",
      "  • Previously entered answers are retrieved from the active submission draft.",
      "  • The exam timer continues from the original start timestamp, preventing candidate time manipulation.",
      "3. Overtime Submission Prevention:",
      "  • The server validates that submission timestamps fall within the allowable quiz duration plus a 30-second network latency buffer.",
      "  • Any late submission outside the authorized window is flagged as an overtime violation.",
      "4. Firebase Quota Exceeded Protocol:",
      "  • If the database reaches daily read/write quota thresholds, the system catches FirestoreErrorInfo with operationType and path.",
      "  • The user receives a clear, actionable notification and the Super Admin is alerted to inspect the Google Cloud Console.",
      "5. Emergency Super Admin Intervention:",
      "  • In extreme scenarios, the Super Admin can utilize Access Management to unlock specific students, reset access codes, or extend assessment windows."
    ],
    keyPoints: [
      "Zero Data Loss: Multi-layer caching guarantees that student work is never lost due to network fluctuations",
      "Deterministic Recovery: Clear procedural steps restore normal operations within minutes"
    ]
  }
];
