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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md overflow-hidden">
      <div 
        className="relative w-full max-w-5xl h-[92vh] max-h-[900px] bg-neutral-950 border border-neutral-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-neutral-200 animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="px-6 py-4 border-b border-neutral-800 bg-black flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-neutral-900 border border-neutral-700 flex items-center justify-center text-white">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-black text-white uppercase tracking-tight">
                  Super Admin Portal Documentation
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-neutral-800 text-white border border-neutral-700">
                  WORD MANUAL • 6 PAGES MAX
                </span>
              </div>
              <p className="text-xs text-neutral-400 mt-0.5">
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
              className="flex items-center gap-2 px-3.5 py-2 bg-white hover:bg-neutral-200 text-black border border-white rounded-xl text-xs font-bold transition-all hover:scale-105 active:scale-95 disabled:opacity-50 cursor-pointer shadow-md"
              title="Download Microsoft Word (.docx) 6-page manual with highlighted important points"
            >
              <FileText className="w-3.5 h-3.5 text-black" />
              <span>{isExportingWord ? "Building Manual..." : "Download Word (6 Pages)"}</span>
            </button>

            {/* Download PDF Button */}
            <button
              id="btn-download-pdf-docs"
              onClick={handleDownloadPDF}
              disabled={isExportingPDF}
              className="flex items-center gap-2 px-3 py-2 bg-neutral-900 hover:bg-neutral-800 text-neutral-200 hover:text-white border border-neutral-700 rounded-xl text-xs font-medium transition-all hover:scale-105 active:scale-95 disabled:opacity-50 cursor-pointer shadow-sm"
              title="Download publication-ready 6-page PDF document"
            >
              <Download className="w-3.5 h-3.5 text-white" />
              <span>{isExportingPDF ? "Compiling..." : "PDF (6 Pgs)"}</span>
            </button>

            {/* Close Button */}
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-neutral-900 transition-colors ml-2 cursor-pointer"
              title="Close Manual"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body Layout: Left index + Right Reader */}
        <div className="flex-1 flex overflow-hidden">
          {/* Left Navigation Sidebar */}
          <div className="w-72 border-r border-neutral-800 bg-neutral-950 flex flex-col shrink-0">
            {/* Search Input */}
            <div className="p-3 border-b border-neutral-800">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
                <input
                  type="text"
                  placeholder="Search portal manual..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-neutral-900 border border-neutral-800 rounded-lg py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-white"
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
                        ? "bg-white text-black font-bold border border-white"
                        : "text-neutral-400 hover:bg-neutral-900 hover:text-white border border-transparent"
                    }`}
                  >
                    <div className={`mt-0.5 p-1 rounded ${isSelected ? "bg-black text-white" : "text-neutral-500"}`}>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <span className={`text-xs block truncate ${isSelected ? "text-black font-bold" : "text-neutral-200"}`}>
                        {sec.title}
                      </span>
                      <span className={`text-[10px] font-semibold block uppercase tracking-wider mt-0.5 ${isSelected ? "text-neutral-700" : "text-neutral-500"}`}>
                        {sec.category}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Bottom Quick Info */}
            <div className="p-3 border-t border-neutral-800 text-[10px] text-neutral-500">
              <div className="flex items-center justify-between">
                <span>Version: {PORTAL_METADATA.version}</span>
                <span className="text-white font-bold">UET System</span>
              </div>
              <div className="mt-1 truncate">Admin: {PORTAL_METADATA.ownerEmail}</div>
            </div>
          </div>

          {/* Right Content Viewer */}
          <div className="flex-1 overflow-y-auto p-6 lg:p-8 space-y-6 bg-black">
            {/* Section Header */}
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-neutral-900 text-white border border-neutral-700">
                  {activeSection.category}
                </span>
                <span className="text-xs text-neutral-500">• Section ID: #{activeSection.id}</span>
              </div>
              <h1 className="text-xl lg:text-2xl font-black text-white tracking-tight">
                {activeSection.title}
              </h1>
              <p className="text-sm text-neutral-300 font-medium italic mt-2 leading-relaxed bg-neutral-950 border-l-2 border-white p-3 rounded-r-xl">
                {activeSection.summary}
              </p>
            </div>

            {/* Paragraphs */}
            <div className="space-y-3.5 text-xs lg:text-sm text-neutral-300 leading-relaxed">
              {activeSection.content.map((para, i) => (
                <p key={i} className="text-neutral-300 font-normal">
                  {para}
                </p>
              ))}
            </div>

            {/* Critical Important Points Callout */}
            {(activeSection.importantPoints || (activeSection as any).keyPoints) && (
              <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 space-y-2.5 shadow-sm">
                <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-white">
                  <Sparkles className="w-4 h-4 text-white" />
                  <span>★ Critical Important Points & Policy Takeaways (Page {activeSection.chapterNumber} of 6)</span>
                </div>
                <ul className="space-y-2 pl-1">
                  {(activeSection.importantPoints || (activeSection as any).keyPoints).map((kp: string, idx: number) => {
                    const parts = kp.split(":");
                    const prefix = parts.length > 1 ? parts[0] + ":" : "";
                    const rest = parts.length > 1 ? parts.slice(1).join(":") : kp;
                    return (
                      <li key={idx} className="flex items-start gap-2 text-xs text-neutral-200">
                        <span className="text-white font-bold mt-0.5">•</span>
                        <span>
                          {prefix && <strong className="text-white font-bold">{prefix} </strong>}
                          <span className="text-neutral-300">{rest.trim()}</span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {/* Table (if any) */}
            {activeSection.table && (
              <div className="border border-neutral-800 rounded-xl overflow-hidden mt-4">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-neutral-950 text-white uppercase tracking-wider font-bold border-b border-neutral-800">
                      <tr>
                        {activeSection.table.headers.map((h, idx) => (
                          <th key={idx} className="py-3 px-4 text-white">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-800 bg-neutral-900/40">
                      {activeSection.table.rows.map((r, rIdx) => (
                        <tr key={rIdx} className="hover:bg-neutral-800/30 transition-colors">
                          {r.map((cell, cIdx) => (
                            <td 
                              key={cIdx} 
                              className={`py-3 px-4 ${
                                cIdx === 0 ? "font-bold text-white whitespace-nowrap" : "text-neutral-300 leading-relaxed"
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
            <div className="pt-6 mt-6 border-t border-neutral-800 flex items-center justify-between gap-4">
              {prevSection ? (
                <button
                  onClick={() => setActiveSectionId(prevSection.id)}
                  className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-700 text-xs font-semibold transition-all cursor-pointer"
                >
                  <span>&larr; Prev Module: {prevSection.title.split(".")[0]}</span>
                </button>
              ) : (
                <div />
              )}

              <span className="text-xs font-bold text-white uppercase tracking-wider">
                Module {currentIndex + 1} of {DOCUMENTATION_SECTIONS.length}
              </span>

              {nextSection ? (
                <button
                  onClick={() => setActiveSectionId(nextSection.id)}
                  className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-neutral-300 hover:text-white border border-neutral-700 text-xs font-semibold transition-all cursor-pointer ml-auto"
                >
                  <span>Next: {nextSection.title.split(".")[0]} &rarr;</span>
                </button>
              ) : (
                <div />
              )}
            </div>

            {/* Footer Navigation within Modal */}
            <div className="pt-4 border-t border-neutral-800 flex items-center justify-between">
              <div className="text-xs text-neutral-500">
                UET Portal Assessment System &bull; 20-Module Comprehensive Architecture &bull; {PORTAL_METADATA.version}
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleDownloadPDF}
                  className="px-3 py-1.5 bg-neutral-900 hover:bg-neutral-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer border border-neutral-700"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>PDF Export</span>
                </button>
                <button
                  onClick={handleDownloadWord}
                  className="px-3 py-1.5 bg-white hover:bg-neutral-200 text-black rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer border border-white"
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
