import { useState, useMemo, ReactNode } from "react";
import { UserProfile, NavTab } from "../types";
import { 
  HelpCircle, 
  Search, 
  ChevronDown, 
  MessageSquareWarning, 
  ArrowRight,
  X
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface Props {
  currentUser: UserProfile;
  onNavigateTab?: (tab: NavTab) => void;
}

interface FaqItem {
  id: string;
  category: "student" | "lockdown" | "access" | "faculty" | "system";
  categoryLabel: string;
  question: string;
  answer: string | ReactNode;
  tags: string[];
  roleBadge?: "All Users" | "Students" | "Professors" | "Admins";
}

export default function FaqsView({ currentUser, onNavigateTab }: Props) {
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set(["faq-1", "faq-2"]));

  const toggleFaq = (id: string) => {
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const expandAll = () => {
    setExpandedIds(new Set(faqList.map(f => f.id)));
  };

  const collapseAll = () => {
    setExpandedIds(new Set());
  };

  const faqList: FaqItem[] = [
    {
      id: "faq-1",
      category: "lockdown",
      categoryLabel: "Lockdown & Proctoring",
      question: "What triggers a Security Breach or Cheating Infraction during an exam?",
      answer: "The platform's secure test-taking environment actively monitors your session for academic integrity. The following actions are logged in real time: (1) Exiting Fullscreen mode, (2) Switching browser tabs or minimizing the browser window, (3) Clicking outside the examination window (window blur), (4) Pressing the Escape key, (5) Using OS shortcut keys (such as Windows key, Alt+Tab, or Command+Tab), or (6) Significant voice/audio activity detected via the microphone (processed locally via Web Audio as an acoustic indicator; raw audio is never recorded, stored, or uploaded). Violations are recorded with exact timestamps and flagged on the faculty and administrative audit dashboard.",
      tags: ["lockdown", "fullscreen", "cheating", "breach", "violations", "rules", "audio", "microphone"],
      roleBadge: "Students"
    },
    {
      id: "faq-2",
      category: "student",
      categoryLabel: "Taking Assessments",
      question: "What happens when the assessment timer expires?",
      answer: "When the allotted assessment countdown timer reaches 00:00, your exam is automatically saved, locked, and submitted to the server immediately with all your answered questions preserved. You do not need to worry about losing progress if time runs out.",
      tags: ["timer", "submit", "timeout", "auto-submit", "clock"],
      roleBadge: "Students"
    },
    {
      id: "faq-3",
      category: "access",
      categoryLabel: "Access Codes & Permissions",
      question: "Where do I get the Dynamic Access Code to start a quiz?",
      answer: "When a professor deploys an assessment with access code protection enabled, a 6-digit dynamic rolling code is generated on their dashboard. Your course instructor or invigilator will provide this code at the start of the testing session.",
      tags: ["code", "dynamic code", "otp", "start test", "password"],
      roleBadge: "Students"
    },
    {
      id: "faq-4",
      category: "student",
      categoryLabel: "Taking Assessments",
      question: "Why does a quiz say 'Not Enrolled in Target Section'?",
      answer: "Quizzes can be targeted to specific class sections (e.g. Section A, Section B, Section CS-101). If your student profile has not been assigned to that section by your professor or administrator, you will not be able to access the exam. If you believe this is an error, please tell your professor or instructor to submit a complaint.",
      tags: ["section", "target section", "enrollment", "restricted"],
      roleBadge: "Students"
    },
    {
      id: "faq-5",
      category: "student",
      categoryLabel: "Taking Assessments",
      question: "Can I retake a quiz after submitting it?",
      answer: "By default, students can only submit an assessment once. If you faced a verified technical outage or emergency, your professor or administrator can reset your submission from the Submissions or 'Average and Cheating' analytics view, allowing you to retake the test.",
      tags: ["retake", "multiple attempts", "reset", "re-test"],
      roleBadge: "Students"
    },
    {
      id: "faq-6",
      category: "faculty",
      categoryLabel: "Faculty & Test Creation",
      question: "How do professors deploy a quiz and broadcast dynamic access codes?",
      answer: "Professors can create quizzes with multiple question types (Single Choice, Multiple Choice, True/False, and Short Text). Once created, click 'Deploy / Launch Test'. You can toggle Dynamic Code generation, set custom time limits, and assign target sections. The live code updates automatically for invigilators.",
      tags: ["professor", "create quiz", "deploy", "launch", "mcq"],
      roleBadge: "Professors"
    },
    {
      id: "faq-7",
      category: "faculty",
      categoryLabel: "Faculty & Test Creation",
      question: "How do professors pardon a student's accidental security breach?",
      answer: "In the 'Average and Cheating' analytics tab or the Submissions drawer, professors can review each candidate's violation history. Click 'Pardon Breach' to clear the infraction record while keeping the student's evaluated answers and grades intact.",
      tags: ["pardon", "clear breach", "cheating review", "infraction"],
      roleBadge: "Professors"
    },
    {
      id: "faq-8",
      category: "lockdown",
      categoryLabel: "Lockdown & Proctoring",
      question: "Does the platform require installing external proctoring software or extensions?",
      answer: "No external browser extensions or software downloads are required. The lockdown and integrity monitoring are built directly into the web platform utilizing the Fullscreen HTML5 API, Page Visibility API, and window focus tracking.",
      tags: ["extension", "software", "install", "compatibility"],
      roleBadge: "All Users"
    },
    {
      id: "faq-9",
      category: "access",
      categoryLabel: "Access Codes & Permissions",
      question: "What is the Emergency System Access Lockout in Access Management?",
      answer: "Administrators can activate an Emergency System Lockout to freeze non-admin logins across the institution during system maintenance, security audits, or semester transitions. Broadcast popups can also be scheduled to inform students upon logging in.",
      tags: ["lockout", "emergency", "maintenance", "admin", "access"],
      roleBadge: "Admins"
    },
    {
      id: "faq-10",
      category: "system",
      categoryLabel: "System & Support",
      question: "How do I report a technical issue or dispute an evaluation?",
      answer: "Direct complaint filing is disabled for student accounts. If you encounter any technical glitch, timer issue, or grading dispute, please tell your professor or course instructor to submit a complaint ticket with the administration on your behalf.",
      tags: ["complaint", "support", "help", "ticket", "dispute"],
      roleBadge: "All Users"
    },
    {
      id: "faq-11",
      category: "faculty",
      categoryLabel: "Faculty & Test Creation",
      question: "Where can I view class averages and section performance comparisons?",
      answer: "Click on the 'Average and Cheating' button in the side menu. You can view overall class averages, filter by individual assessment protocols or class sections, and inspect detailed breakdowns of average points scored per test.",
      tags: ["average", "section analytics", "class performance", "stats"],
      roleBadge: "Professors"
    },
    {
      id: "faq-12",
      category: "system",
      categoryLabel: "System & Support",
      question: "What browsers are recommended for taking quizzes?",
      answer: "Modern desktop versions of Google Chrome, Microsoft Edge, Mozilla Firefox, or Apple Safari are strongly recommended. We advise disabling conflicting extensions (e.g. ad blockers, window managers) before initiating a proctored assessment.",
      tags: ["browser", "chrome", "edge", "firefox", "safari"],
      roleBadge: "All Users"
    }
  ];

  const filteredFaqs = useMemo(() => {
    return faqList.filter(item => {
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesQ = item.question.toLowerCase().includes(query);
        const matchesA = typeof item.answer === "string" && item.answer.toLowerCase().includes(query);
        const matchesTags = item.tags.some(t => t.toLowerCase().includes(query));
        const matchesCat = item.categoryLabel.toLowerCase().includes(query);
        if (!matchesQ && !matchesA && !matchesTags && !matchesCat) {
          return false;
        }
      }
      return true;
    });
  }, [faqList, searchQuery]);

  return (
    <div id="faqs-view-container" className="space-y-8 animate-in fade-in duration-300 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-800 pb-6">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-white/10 text-white rounded-2xl border border-white/20 shadow-lg shadow-white/5">
            <HelpCircle className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-2xl font-black tracking-tight text-white uppercase">
              Frequently Asked <span className="text-neutral-400">Questions</span>
            </h2>
            <p className="text-xs text-neutral-400 mt-0.5">
              Everything you need to know about exam protocols, proctoring security & system usage
            </p>
          </div>
        </div>

        {/* Global Expand / Collapse All Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={expandAll}
            className="px-3 py-1.5 bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white rounded-xl border border-neutral-800 text-xs font-bold transition-all cursor-pointer"
          >
            Expand All
          </button>
          <button
            onClick={collapseAll}
            className="px-3 py-1.5 bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-white rounded-xl border border-neutral-800 text-xs font-bold transition-all cursor-pointer"
          >
            Collapse All
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-5 h-5 text-neutral-500 absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          placeholder="Search questions by keyword (e.g. 'lockdown', 'timer', 'breach', 'retake', 'access code')..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full bg-black border border-neutral-800 rounded-2xl pl-12 pr-10 py-3.5 text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-white transition-all shadow-inner font-mono"
        />
        {searchQuery && (
          <button
            onClick={() => setSearchQuery("")}
            className="absolute right-4 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-white p-1"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Filter Stats */}
      <div className="flex items-center justify-between text-xs text-neutral-500 font-mono px-1">
        <span>Showing {filteredFaqs.length} of {faqList.length} questions</span>
        {searchQuery && (
          <span>Filtered by &ldquo;{searchQuery}&rdquo;</span>
        )}
      </div>

      {/* FAQ Accordion List */}
      {filteredFaqs.length === 0 ? (
        <div className="bg-neutral-900/40 border border-neutral-800 rounded-2xl p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-neutral-800 flex items-center justify-center mx-auto text-neutral-400">
            <Search className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-white">No matching questions found</h3>
          <p className="text-xs text-neutral-400 max-w-sm mx-auto">
            Try adjusting your search keywords to explore relevant topics.
          </p>
          <button
            onClick={() => setSearchQuery("")}
            className="px-4 py-2 bg-neutral-900 hover:bg-white text-neutral-300 hover:text-black rounded-xl text-xs font-bold border border-neutral-700 hover:border-white transition-all cursor-pointer"
          >
            Reset Search
          </button>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredFaqs.map((faq) => {
            const isExpanded = expandedIds.has(faq.id);
            return (
              <div
                key={faq.id}
                id={faq.id}
                className={`bg-neutral-950/70 border rounded-2xl transition-all overflow-hidden ${
                  isExpanded 
                    ? "border-white/40 shadow-lg shadow-white/5" 
                    : "border-neutral-800 hover:border-neutral-700"
                }`}
              >
                <button
                  onClick={() => toggleFaq(faq.id)}
                  className="w-full p-5 text-left flex items-start justify-between gap-4 cursor-pointer"
                  aria-expanded={isExpanded}
                >
                  <div className="space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-white bg-white/10 px-2.5 py-0.5 rounded-md border border-white/20">
                        {faq.categoryLabel}
                      </span>
                      {faq.roleBadge && (
                        <span className="text-[10px] font-mono text-neutral-300 bg-neutral-900 px-2 py-0.5 rounded-md border border-neutral-800">
                          {faq.roleBadge}
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-white leading-snug">
                      {faq.question}
                    </h3>
                  </div>

                  <div className={`p-1.5 rounded-xl border transition-all mt-0.5 ${
                    isExpanded 
                      ? "bg-white text-black border-white rotate-180" 
                      : "bg-neutral-900 text-neutral-400 border-neutral-800"
                  }`}>
                    <ChevronDown className="w-4 h-4" />
                  </div>
                </button>

                <AnimatePresence initial={false}>
                  {isExpanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="border-t border-neutral-800 bg-black/60"
                    >
                      <div className="p-5 text-xs text-neutral-300 leading-relaxed font-sans space-y-3">
                        <p>{faq.answer}</p>
                        
                        {/* Tags */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-neutral-800">
                          <span className="text-[10px] text-neutral-500 font-mono">Related:</span>
                          {faq.tags.map(tag => (
                            <span 
                              key={tag}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSearchQuery(tag);
                              }}
                              className="text-[10px] font-mono text-neutral-400 hover:text-white bg-neutral-900 hover:bg-neutral-800 px-2 py-0.5 rounded border border-neutral-800 cursor-pointer transition-colors"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      )}

      {/* Still Have Questions / Help Desk Banner */}
      <div className="bg-neutral-950 border border-neutral-800 rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6 shadow-xl">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center text-white flex-shrink-0">
            <MessageSquareWarning className="w-6 h-6" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-white uppercase tracking-tight">
              Can&apos;t find what you&apos;re looking for?
            </h4>
            <p className="text-xs text-neutral-400 mt-1">
              Submit a support ticket or dispute directly to your course instructor and administrators.
            </p>
          </div>
        </div>

        {onNavigateTab && (
          <button
            onClick={() => onNavigateTab("complaints")}
            className="w-full sm:w-auto px-5 py-3 bg-white hover:bg-neutral-200 text-black border border-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer shrink-0"
          >
            <span>Go to Help & Complaints</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
