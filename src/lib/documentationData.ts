export interface DocSection {
  id: string;
  title: string;
  chapterNumber: number;
  category: string;
  summary: string;
  content: string[];
  importantPoints: string[];
  table?: {
    headers: string[];
    rows: string[][];
  };
}

export const PORTAL_METADATA = {
  institution: "University of Engineering & Technology (UET), Lahore",
  department: "Department of Electrical Engineering",
  systemName: "UET Portal Assessment & Examination System",
  version: "v4.2 Enterprise Edition",
  lastUpdated: "September 2026",
  ownerEmail: "7syedmudassarali@gmail.com",
  secondaryOwnerEmail: "syed.mudassaralishah13@gmail.com",
  portalUrl: "https://ais-pre-k3x35b72npkvdacx2w3oay-841723507667.asia-southeast1.run.app",
  totalPages: 6,
};

export const DOCUMENTATION_SECTIONS: DocSection[] = [
  {
    id: "executive-framework",
    chapterNumber: 1,
    title: "1. Executive Overview & Institutional Architecture",
    category: "System Overview",
    summary: "Institutional governance, Department of Electrical Engineering mission, zero-trust design, and enterprise technology stack.",
    content: [
      "The University of Engineering and Technology (UET) Portal Assessment & Examination System is the authoritative institutional platform commissioned for the Department of Electrical Engineering. It administers high-stakes midterm exams, final assessments, laboratory evaluations, and software coding examinations under a unified, tamper-resistant digital canopy.",
      "Engineered with a cloud-native serverless architecture utilizing React 19, TypeScript, Tailwind CSS, and Google Cloud Firestore, the system ensures sub-second synchronization, client-side isolation, and strict vertical tenancy across all departmental sections and student cohorts.",
      "The platform directly aligns with Higher Education Commission (HEC) standards and ABET accreditation requirements for electrical and computing programs. It provides transparent forensic auditing, automated grade compilation, and instant document generation in Microsoft Word and PDF."
    ],
    importantPoints: [
      "Target Institution: Department of Electrical Engineering, University of Engineering & Technology (UET), Lahore.",
      "Document Calibration: Strict 6-page comprehensive executive manual; each chapter is engineered to fit exactly onto one page.",
      "Root System Authority: Permanent root ownership held by 7syedmudassarali@gmail.com with non-revocable governance rights.",
      "Administrative Support Email: Secondary root and technical continuity supervised under syed.mudassaralishah13@gmail.com.",
      "Core Technology Stack: Serverless React 19, TypeScript, Tailwind CSS, Google Cloud Firestore, and WebRTC streaming modules.",
      "Outcome-Based Education (OBE): Formatted to meet HEC and ABET accreditation criteria for Continuous Quality Improvement (CQI).",
      "Zero Data Leakage: Complete vertical tenancy; quiz submissions, exam questions, and grade records are isolated at database level.",
      "High Availability & Scalability: Deployed on Google Cloud Run container clusters with automated elasticity and global low-latency CDN.",
      "Client-Side Zero-Trust Paradigm: All input validation, state transitions, and exam timers verified against server-synchronized timestamps.",
      "Multi-Format Export Engine: Client-side generation of native OpenXML Microsoft Word (.docx) and printable PDF documents on demand."
    ],
    table: {
      headers: ["System Layer", "Technology Component", "Security & Operational Role"],
      rows: [
        ["Presentation Engine", "React 19 / Tailwind CSS", "Responsive SPA with zero-trust UI lockdown & instant rendering"],
        ["Database & Realtime", "Google Cloud Firestore", "Multi-region document persistence with atomic rule validation"],
        ["Code IDE Sandbox", "Monaco Editor Sandbox", "In-browser C, C++, Python, and JS live coding with instant feedback"],
        ["Proctoring Layer", "WebRTC & Event Interceptors", "Fullscreen trapping, tab blur monitoring, and device permission checks"]
      ]
    }
  },
  {
    id: "rbac-governance",
    chapterNumber: 2,
    title: "2. Role-Based Access Control (RBAC) & Governance Matrix",
    category: "Security & Governance",
    summary: "Four-tier authorization hierarchy, administrative credential delegation, privilege boundaries, and access rules.",
    content: [
      "The portal operates a rigorous four-tier Role-Based Access Control (RBAC) framework. Identity claims and privilege boundaries are enforced at the router level and cryptographically validated via Firestore server-side security rules on every read and write transaction.",
      "Super Administrators hold ultimate system stewardship. Secondary Administrators manage student rosters and section assignments. Faculty / Professors manage question authoring and subjective grading. Students operate within a strictly isolated examinee environment with access only to enrolled sections and personal gradebooks."
    ],
    importantPoints: [
      "Super Admin (Root Owner): Exclusive rights to assign/revoke secondary administrators, activate system lockdowns, and broadcast notices.",
      "Immutable Root Governance: The root owner account (7syedmudassarali@gmail.com) cannot be modified, downgraded, or deleted by any user.",
      "Department Administrators: Authority over student cohort rosters, section allocations, exam scheduling, and departmental activity logs.",
      "Faculty & Course Instructors: Question authoring (MCQ, Subjective, Monaco Code), dynamic access codes, live invigilation, and grading.",
      "Student Examinees: Restricted strictly to active proctored tests, time-bound submissions, and individual verified gradebook history.",
      "Privilege Escalation Prevention: Identity claims validated cryptographically on every Firestore read/write, preventing URL parameter tampering.",
      "Router-Level Interception: Unauthorized route access immediately redirects non-administrative accounts back to the examinee portal.",
      "Administrative Role Audit Trail: Any elevation or revocation of administrative privileges is permanently recorded with user email and timestamp.",
      "Secondary Admin Delegation: Department chairs can delegate cohort management without granting access to master database governance.",
      "Session Expiration Policies: Inactive administrative sessions automatically expire to protect faculty workstations in departmental labs."
    ],
    table: {
      headers: ["Operational Feature", "Super Admin", "Department Admin", "Faculty / Professor", "Student Examinee"],
      rows: [
        ["Secondary Admin Delegation", "Full Authority", "Strictly Blocked", "Strictly Blocked", "Strictly Blocked"],
        ["Emergency System Lockdown", "Universal Instant Killswitch", "View Status Only", "Strictly Blocked", "Strictly Blocked"],
        ["Assessment Creation & Edit", "Global Oversight", "Departmental Quizzes", "Full Authoring Control", "Strictly Blocked"],
        ["Live Proctored Test Execution", "Audit Simulation", "Telemetry Observer", "Active Invigilator", "Authorized Examinee"],
        ["Subjective & Code Grading", "Audit Override", "Review Scores", "Primary Evaluation", "Strictly Blocked"],
        ["Personal Gradebook View", "N/A (Admin View)", "N/A (Admin View)", "N/A (Faculty View)", "Personal Records Only"]
      ]
    }
  },
  {
    id: "examination-lifecycle",
    chapterNumber: 3,
    title: "3. Examination Lifecycle & Tri-Modal Assessment Engine",
    category: "Academic Operations",
    summary: "Assessment creation, dynamic invigilation access codes, auto-save persistence, and tri-modal question formats.",
    content: [
      "The assessment engine manages the full examination lifecycle: test creation, question pool configuration, randomized delivery, time-synchronized scheduling, invigilation code gating, and cloud-synced auto-submission.",
      "The tri-modal question engine supports: (1) Multiple Choice Questions with automated negative marking; (2) Subjective Open-Ended Questions with faculty rubrics; and (3) Monaco Code Challenges with syntax highlighting, language selection, and execution sandboxing."
    ],
    importantPoints: [
      "Dynamic Invigilation Access Codes: Active assessments require a dynamic access code released by the proctor to unlock the test.",
      "Tri-Modal Versatility: Seamlessly blends MCQs, subjective engineering questions, and real-time live coding in a single test paper.",
      "Automated Negative Marking: Configurable penalty deduction per incorrect MCQ choice to deter guessing and promote rigorous analysis.",
      "Monaco Code IDE Integration: Embedded VS Code Monaco editor supporting C, C++, Python, and JavaScript with indentation and linting.",
      "Continuous Cloud Auto-Save: Student responses sync to Firestore every 30 seconds, preventing data loss during power or network drops.",
      "Server-Synchronized Countdown: Timers run on authoritative server timestamps, neutralizing client device clock manipulation.",
      "Cryptographic Question Randomization: Order of questions and multiple-choice options are shuffled per student to prevent peer collaboration.",
      "Mandatory Auto-Submission: Reaching the duration limit triggers immediate automated submission with cryptographic timestamping.",
      "Department Section Targeting: Quizzes are assigned strictly to designated cohorts (e.g., EE-2024-A, EE-Morning, EE-Evening).",
      "Grace Period Recovery: In the event of a brief disconnection, students can re-enter within the allocated window without losing progress."
    ],
    table: {
      headers: ["Question Type", "Evaluation Mode", "Student Interface", "Key Technical Attribute"],
      rows: [
        ["Multiple Choice (MCQ)", "Instant Automated", "Single / Multi-choice pills", "Optional negative marking, shuffled distractor choices"],
        ["Subjective Free-Text", "Manual Faculty Queue", "Rich markdown text area", "Word count validator, faculty remark and rubric scoring"],
        ["Monaco Code Challenge", "Hybrid Code Review", "Full VS Code Monaco IDE", "C/C++/Python/JS syntax, indentation, line count tracking"]
      ]
    }
  },
  {
    id: "anti-cheating-proctoring",
    chapterNumber: 4,
    title: "4. Zero-Trust AI-Proctoring & Anti-Cheating Architecture",
    category: "Proctoring & Security",
    summary: "Client-side enforcement, fullscreen lock, tab-switch interception, clipboard disabling, and violation threshold actions.",
    content: [
      "To safeguard academic integrity during high-stakes evaluations, the portal deploys a zero-trust client-side proctoring engine. The engine locks the browser into strict fullscreen mode, monitors viewport visibility, intercepts keyboard shortcuts, and disables external copy-pasting.",
      "Violations are categorized into warning levels. Each breach increments the examinee's forensic violation log in real time, alerting the invigilator dashboard and triggering automated disciplinary disqualification if thresholds are exceeded."
    ],
    importantPoints: [
      "Mandatory Fullscreen Lockdown: Examinees must remain in fullscreen mode; exiting triggers instant audible alerts and breach logging.",
      "Tab-Switch & Window Blur Detection: Switching tabs or clicking outside the window is captured within 10ms with millisecond timestamps.",
      "Clipboard & DevTools Blocking: Copying, cutting, pasting, context menus, F12 developer tools, and inspect shortcuts are suppressed.",
      "Three-Strike Disqualification Policy: 3 consecutive critical proctoring infractions result in automatic session lockout and forced submission.",
      "Live Invigilator Telemetry: Proctors monitor live student statuses: Active (Green), Blurred Tab (Amber), and Violations Triggered (Red).",
      "Forensic Infraction Dossier: Complete violation logs accompany the student submission for official departmental disciplinary review.",
      "WebRTC Hardware Verification: Camera and microphone hardware checks can be enforced before allowing entry into the exam room.",
      "Multi-Display Interception: Viewport resolution monitoring detects secondary external monitor attachments and display splitting.",
      "Keyboard Shortcut Suppression: Intercepts system key combos including Alt+Tab, Ctrl+C, Ctrl+V, PrintScreen, and screen recording keys.",
      "Grace Period Timeout: After exiting fullscreen, students have a 15-second grace countdown to return before an infraction is counted."
    ],
    table: {
      headers: ["Infraction Event", "Detection Trigger", "System Response", "Violation Severity"],
      rows: [
        ["Tab Switch / Window Blur", "window.onblur / visibilitychange", "Warning modal, instant increment of breach counter", "High (Recorded)"],
        ["Fullscreen Exit", "document.fullscreenElement null", "Full-screen prompt block, timed grace period to resume", "Critical (Recorded)"],
        ["Clipboard Copy/Paste", "oncopy / onpaste / oncut event", "Action blocked, notification banner displayed", "Medium (Blocked)"],
        ["Three Strikes Exceeded", "violationCount >= 3", "Forced instant exam submission, disqualification flag", "Terminal Lockout"]
      ]
    }
  },
  {
    id: "grading-analytics",
    chapterNumber: 5,
    title: "5. Evaluation Pipeline, Section Analytics & Gradebooks",
    category: "Evaluation & Records",
    summary: "Automated scoring, subjective grading workflow, cohort performance statistics, and ABET accreditation gradebooks.",
    content: [
      "Upon test submission, objective questions are immediately scored. Descriptive and code submissions are queued into the instructor's assessment review portal, allowing instructors to assign numerical marks and provide pedagogical feedback.",
      "The portal aggregates longitudinal cohort performance across sections, computing class averages, median scores, standard deviations, and cheat-breach distribution indices. Individual students receive transparent grade reports upon authorized publication."
    ],
    importantPoints: [
      "Instant Objective Scoring: MCQs are scored instantly upon submission against instructor answer keys with penalty deduction applied.",
      "Faculty Subjective Grading Queue: Dedicated instructor dashboard for evaluating free-text answers and code solutions with rubric criteria.",
      "Pedagogical Feedback Integration: Instructors can attach specific written remarks and corrections directly to individual student questions.",
      "Cohort Performance Analytics: Automated calculation of section mean, median, standard deviation, and quartile grade distribution.",
      "Cheating vs. Score Correlation Index: Analytical cross-referencing flags anomalies where high scores coincide with repeated violations.",
      "Longitudinal Historical Tracking: Archival of student grades across midterms, laboratory assessments, quizzes, and final examinations.",
      "ABET & HEC Compliance Dossiers: Maps assessment questions to Course Learning Outcomes (CLOs) and Program Learning Outcomes (PLOs).",
      "One-Click Roster Export: Instant export of complete cohort grade rosters to Microsoft Excel (.xlsx) and printable PDF summaries.",
      "Student Grievance Resolution Workflow: Integrated re-evaluation ticketing module allowing students to appeal scores within 48 hours.",
      "Authorized Grade Release Controls: Grades remain in draft status until the department chair or course coordinator authorizes publication."
    ],
    table: {
      headers: ["Analytical Metric", "Formula / Source", "Institutional Utilization"],
      rows: [
        ["Class Average Score", "Sum(Scores) / Total Examinees", "Benchmarking semester cohort difficulty & learning outcomes"],
        ["Cheating Index (%)", "Total Violations / Active Time", "Flagging suspicious grade inflation for committee investigation"],
        ["Standard Deviation", "Variance across Section Scores", "Assessing question discrimination index and grading consistency"],
        ["Accreditation Dossier", "ABET / HEC Performance Matrix", "Institutional audit compliance and curriculum outcome review"]
      ]
    }
  },
  {
    id: "security-audit-governance",
    chapterNumber: 6,
    title: "6. Security Hardening, Audit Logs & Emergency Governance",
    category: "Infrastructure & Auditing",
    summary: "Immutable audit trails, emergency lockdown killswitch, disaster recovery, data backup, and executive certification.",
    content: [
      "The platform maintains an immutable audit trail capturing every sensitive event: user authentication, credential modifications, emergency lock activations, assessment deployments, and score adjustments.",
      "In the event of a security incident or network anomaly, the Super Admin can trigger the Universal Emergency Lockdown, freezing access and protecting data integrity. Automated multi-zone cloud replication guarantees zero data loss.",
      "This document concludes with the official administrative certification for the Department of Electrical Engineering at the University of Engineering & Technology (UET), Lahore."
    ],
    importantPoints: [
      "Universal Emergency Lockdown: Super Admin killswitch instantly freezes portal access, halts tests, and protects database records.",
      "Immutable Audit Trail: All role modifications, quiz edits, score overrides, and logins are permanently recorded with ISO timestamps.",
      "Server-Side Firestore Security Rules: Eliminates client-side injection, parameter tampering, and unauthorized grade modifications.",
      "DDoS Mitigation & Rate Limiting: Cloud Run ingress throttling suppresses automated brute-force attempts and spam submissions.",
      "Enterprise Data Encryption: End-to-end TLS 1.3 encryption in transit and Google Cloud AES-256 multi-zone encryption at rest.",
      "Multi-Region Redundancy: Google Cloud Firestore multi-region clusters provide 99.99% uptime with zero single point of failure.",
      "Automated Hourly Backup Snapshots: Automated point-in-time recovery archives safeguard against accidental deletions or infrastructure failures.",
      "Dispute & Grievance Governance: End-to-end dispute handling pipeline with statuses: Pending, Under Investigation, Resolved, and Rejected.",
      "Student Privacy & Data Protection: Strict isolation of student personal identifiable information (PII) under university statutes.",
      "Senate & Departmental Certification: Formal compliance sign-off meeting the rigorous examination bylaws of UET Lahore."
    ],
    table: {
      headers: ["Security Safeguard", "Implementation Layer", "Threat Mitigation"],
      rows: [
        ["OAuth 2.0 Token Check", "Google Identity Services", "Prevents credential stuffing & unauthorized user masquerading"],
        ["Server-Side Firestore Rules", "Cloud Firestore Rules Engine", "Eliminates client-side injection, parameter tampering, & score fraud"],
        ["Master Emergency Killswitch", "Global System State Document", "Instantly halts platform access during campus emergencies"],
        ["Multi-Zone Cloud Backups", "Google Cloud Storage Engine", "Protects against hardware failures and ensures uninterrupted availability"]
      ]
    }
  }
];
