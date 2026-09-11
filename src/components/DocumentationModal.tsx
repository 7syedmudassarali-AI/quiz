import React, { useState } from "react";
import { 
  X, 
  Download, 
  FileText, 
  Search, 
  Check, 
  BookOpen, 
  ShieldCheck, 
  Users, 
  ExternalLink,
  ChevronRight,
  Printer,
  Sparkles
} from "lucide-react";
import { DOCUMENTATION_SECTIONS, PORTAL_METADATA } from "../lib/documentationData";
import { exportDocumentationPDF, exportDocumentationWord, exportDocumentationLegacyDoc } from "../lib/documentationExport";

interface DocumentationModalProps {
  isOpen: boolean;
  onClose: () => void;
  userEmail?: string;
}

export const DocumentationModal: React.FC<DocumentationModalProps> = ({
  isOpen,
  onClose,
  userEmail
}) => {
  const [activeSectionId, setActiveSectionId] = useState<string>(DOCUMENTATION_SECTIONS[0].id);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [isExportingPDF, setIsExportingPDF] = useState<boolean>(false);
  const [isExportingWord, setIsExportingWord] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleDownloadPDF = () => {
    setIsExportingPDF(true);
    setTimeout(() => {
      exportDocumentationPDF();
      setIsExportingPDF(false);
    }, 150);
  };

  const handleDownloadWord = async () => {
    setIsExportingWord(true);
    try {
      await exportDocumentationWord();
    } finally {
      setIsExportingWord(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const filteredSections = DOCUMENTATION_SECTIONS.filter((sec) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      sec.title.toLowerCase().includes(q) ||
      sec.summary.toLowerCase().includes(q) ||
      sec.category.toLowerCase().includes(q) ||
      sec.content.some((c) => c.toLowerCase().includes(q))
    );
  });

  const activeSection = DOCUMENTATION_SECTIONS.find((s) => s.id === activeSectionId) || DOCUMENTATION_SECTIONS[0];
  const currentIndex = DOCUMENTATION_SECTIONS.findIndex((s) => s.id === activeSection.id);
  const prevSection = currentIndex > 0 ? DOCUMENTATION_SECTIONS[currentIndex - 1] : null;
  const nextSection = currentIndex < DOCUMENTATION_SECTIONS.length - 1 ? DOCUMENTATION_SECTIONS[currentIndex + 1] : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-md overflow-hidden">
      <div 
        className="relative w-full max-w-5xl h-[92vh] max-h-[900px] bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-slate-200 animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="px-6 py-4 border-b border-slate-800 bg-slate-950/60 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-black text-slate-100 uppercase tracking-tight">
                  Super Admin Portal Documentation
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-500/20 text-blue-300 border border-blue-500/40">
                  WORD MANUAL • 6 PAGES MAX
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Department of Electrical Engineering • Executive & Technical Operations Manual with Key Policy Takeaways
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Download Word (.docx) Button - Primary */}
            <button
              id="btn-download-word-docs"
              onClick={handleDownloadWord}
              disabled={isExportingWord}
              className="flex items-center gap-2 px-3.5 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white border border-blue-400/50 rounded-xl text-xs font-bold transition-all hover:scale-105 active:scale-95 disabled:opacity-50 cursor-pointer shadow-md shadow-blue-950/40"
              title="Download Microsoft Word (.docx) 6-page manual with highlighted important points"
            >
              <FileText className="w-3.5 h-3.5 text-blue-100" />
              <span>{isExportingWord ? "Building Manual..." : "Download Word (6 Pages)"}</span>
            </button>

            {/* Download PDF Button */}
            <button
              id="btn-download-pdf-docs"
              onClick={handleDownloadPDF}
              disabled={isExportingPDF}
              className="flex items-center gap-2 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 rounded-xl text-xs font-medium transition-all hover:scale-105 active:scale-95 disabled:opacity-50 cursor-pointer shadow-sm"
              title="Download publication-ready 6-page PDF document"
            >
              <Download className="w-3.5 h-3.5 text-rose-400" />
              <span>{isExportingPDF ? "Compiling..." : "PDF (6 Pgs)"}</span>
            </button>

            {/* Close Button */}
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors ml-2 cursor-pointer"
              title="Close Manual"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body Layout: Left index + Right Reader */}
        <div className="flex-1 flex overflow-hidden">
          {/* Left Navigation Sidebar */}
          <div className="w-72 border-r border-slate-800 bg-slate-950/40 flex flex-col shrink-0">
            {/* Search Input */}
            <div className="p-3 border-b border-slate-800/80">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  placeholder="Search portal manual..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-lg py-1.5 pl-8 pr-3 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-amber-500/50"
                />
              </div>
            </div>

            {/* Sections List */}
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {filteredSections.map((sec) => {
                const isSelected = sec.id === activeSectionId;
                return (
                  <button
                    key={sec.id}
                    onClick={() => setActiveSectionId(sec.id)}
                    className={`w-full text-left p-2.5 rounded-xl transition-all flex items-start gap-2.5 ${
                      isSelected
                        ? "bg-amber-500/10 text-amber-200 border border-amber-500/30"
                        : "text-slate-400 hover:bg-slate-800/50 hover:text-slate-200 border border-transparent"
                    }`}
                  >
                    <div className={`mt-0.5 p-1 rounded ${isSelected ? "bg-amber-500/20 text-amber-400" : "text-slate-500"}`}>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <span className="text-xs font-bold block truncate">
                        {sec.title}
                      </span>
                      <span className="text-[10px] text-slate-500 font-semibold block uppercase tracking-wider mt-0.5">
                        {sec.category}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Bottom Quick Info */}
            <div className="p-3 border-t border-slate-800/80 text-[10px] text-slate-500">
              <div className="flex items-center justify-between">
                <span>Version: {PORTAL_METADATA.version}</span>
                <span className="text-amber-400 font-bold">UET System</span>
              </div>
              <div className="mt-1 truncate">Admin: {PORTAL_METADATA.ownerEmail}</div>
            </div>
          </div>

          {/* Right Content Viewer */}
          <div className="flex-1 overflow-y-auto p-6 lg:p-8 space-y-6">
            {/* Section Header */}
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                  {activeSection.category}
                </span>
                <span className="text-xs text-slate-500">• Section ID: #{activeSection.id}</span>
              </div>
              <h1 className="text-xl lg:text-2xl font-black text-slate-100 tracking-tight">
                {activeSection.title}
              </h1>
              <p className="text-sm text-amber-300/80 font-medium italic mt-2 leading-relaxed bg-amber-950/20 border-l-2 border-amber-500/50 p-3 rounded-r-xl">
                {activeSection.summary}
              </p>
            </div>

            {/* Paragraphs */}
            <div className="space-y-3.5 text-xs lg:text-sm text-slate-300 leading-relaxed">
              {activeSection.content.map((para, i) => (
                <p key={i} className="text-slate-300 font-normal">
                  {para}
                </p>
              ))}
            </div>

            {/* Critical Important Points Callout */}
            {(activeSection.importantPoints || (activeSection as any).keyPoints) && (
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2.5 shadow-sm">
                <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-300">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <span>★ Critical Important Points & Policy Takeaways (Page {activeSection.chapterNumber} of 6)</span>
                </div>
                <ul className="space-y-2 pl-1">
                  {(activeSection.importantPoints || (activeSection as any).keyPoints).map((kp: string, idx: number) => {
                    const parts = kp.split(":");
                    const prefix = parts.length > 1 ? parts[0] + ":" : "";
                    const rest = parts.length > 1 ? parts.slice(1).join(":") : kp;
                    return (
                      <li key={idx} className="flex items-start gap-2 text-xs text-slate-200">
                        <span className="text-amber-400 font-bold mt-0.5">•</span>
                        <span>
                          {prefix && <strong className="text-amber-200 font-bold">{prefix} </strong>}
                          <span className="text-slate-300">{rest.trim()}</span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {/* Table (if any) */}
            {activeSection.table && (
              <div className="border border-slate-800 rounded-xl overflow-hidden mt-4">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-950 text-slate-300 uppercase tracking-wider font-bold border-b border-slate-800">
                      <tr>
                        {activeSection.table.headers.map((h, idx) => (
                          <th key={idx} className="py-3 px-4 text-slate-200">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60 bg-slate-900/50">
                      {activeSection.table.rows.map((r, rIdx) => (
                        <tr key={rIdx} className="hover:bg-slate-800/30 transition-colors">
                          {r.map((cell, cIdx) => (
                            <td 
                              key={cIdx} 
                              className={`py-3 px-4 ${
                                cIdx === 0 ? "font-bold text-slate-100 whitespace-nowrap" : "text-slate-300 leading-relaxed"
                              }`}
                            >
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Chapter Step Navigation (Prev / Next) */}
            <div className="pt-6 mt-6 border-t border-slate-800/80 flex items-center justify-between gap-4">
              {prevSection ? (
                <button
                  onClick={() => setActiveSectionId(prevSection.id)}
                  className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800/60 hover:bg-slate-800 text-slate-300 hover:text-slate-100 border border-slate-700/60 text-xs font-semibold transition-all cursor-pointer"
                >
                  <span>&larr; Prev Module: {prevSection.title.split(".")[0]}</span>
                </button>
              ) : (
                <div />
              )}

              <span className="text-xs font-bold text-amber-400/80 uppercase tracking-wider">
                Module {currentIndex + 1} of {DOCUMENTATION_SECTIONS.length}
              </span>

              {nextSection ? (
                <button
                  onClick={() => setActiveSectionId(nextSection.id)}
                  className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800/60 hover:bg-slate-800 text-slate-300 hover:text-slate-100 border border-slate-700/60 text-xs font-semibold transition-all cursor-pointer ml-auto"
                >
                  <span>Next: {nextSection.title.split(".")[0]} &rarr;</span>
                </button>
              ) : (
                <div />
              )}
            </div>

            {/* Footer Navigation within Modal */}
            <div className="pt-4 border-t border-slate-800/60 flex items-center justify-between">
              <div className="text-xs text-slate-500">
                UET Portal Assessment System &bull; 20-Module Comprehensive Architecture &bull; {PORTAL_METADATA.version}
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleDownloadPDF}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>PDF Export</span>
                </button>
                <button
                  onClick={handleDownloadWord}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Word Export</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
