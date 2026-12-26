import React, { useState, useEffect, useMemo } from "react";
import { fetchEvidenceList } from "../lib/evidenceClient";
import { UserProfile, EvidenceRecord, EvidenceStage } from "../types";
import SecureEvidenceImage from "./SecureEvidenceImage";
import {
  Camera,
  Folder,
  ArrowLeft,
  Search,
  Loader2,
  RefreshCw,
  X,
  ShieldAlert,
  Lock,
  AlertTriangle
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { format } from "date-fns";

interface ImageVerificationViewProps {
  currentUser: UserProfile;
}

interface ActivePhotoModal {
  record: EvidenceRecord;
  stage: EvidenceStage;
}

export default function ImageVerificationView({ currentUser }: ImageVerificationViewProps) {
  const isAuthorizedAdmin = currentUser.role === "admin";
  const [loading, setLoading] = useState(true);
  const [driveConfigured, setDriveConfigured] = useState(true);
  const [records, setRecords] = useState<EvidenceRecord[]>([]);
  const [selectedQuizId, setSelectedQuizId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [activePhoto, setActivePhoto] = useState<ActivePhotoModal | null>(null);
  const [statusBanner, setStatusBanner] = useState<{ text: string; type: "error" | "info" } | null>(null);

  const loadData = async () => {
    if (!isAuthorizedAdmin) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setStatusBanner(null);
      const data = await fetchEvidenceList();
      setDriveConfigured(data.configured);
      setRecords(data.items);
    } catch (err: any) {
      console.error("Failed to load evidence records:", err);
      setStatusBanner({ text: err?.message || "Failed to load verification records.", type: "error" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [isAuthorizedAdmin]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActivePhoto(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Group evidence metadata records by quiz_id into folders
  const quizFolders = useMemo(() => {
    const map = new Map<
      string,
      {
        quizId: string;
        quizTitle: string;
        items: EvidenceRecord[];
        latestAt: number;
        uploadedCount: number;
        failedCount: number;
      }
    >();

    for (const rec of records) {
      const latest = Math.max(rec.end_photo_uploaded_at || 0, rec.start_photo_uploaded_at || 0);
      const isFailed = rec.upload_status === "failed";
      const uploadedDelta = (rec.hasStartPhoto ? 1 : 0) + (rec.hasEndPhoto ? 1 : 0);

      const existing = map.get(rec.quiz_id);
      if (existing) {
        existing.items.push(rec);
        existing.latestAt = Math.max(existing.latestAt, latest);
        existing.uploadedCount += uploadedDelta;
        existing.failedCount += isFailed ? 1 : 0;
      } else {
        map.set(rec.quiz_id, {
          quizId: rec.quiz_id,
          quizTitle: rec.quizTitle || rec.quiz_id,
          items: [rec],
          latestAt: latest,
          uploadedCount: uploadedDelta,
          failedCount: isFailed ? 1 : 0
        });
      }
    }

    return Array.from(map.values())
      .map((folder) => ({
        ...folder,
        items: folder.items.sort((a, b) => a.rollNo.localeCompare(b.rollNo))
      }))
      .sort((a, b) => b.latestAt - a.latestAt);
  }, [records]);

  const filteredFolders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return quizFolders;
    return quizFolders.filter(
      (f) => f.quizTitle.toLowerCase().includes(q) || f.quizId.toLowerCase().includes(q)
    );
  }, [quizFolders, searchQuery]);

  const selectedFolder = useMemo(
    () => (selectedQuizId ? quizFolders.find((f) => f.quizId === selectedQuizId) || null : null),
    [quizFolders, selectedQuizId]
  );

  const filteredStudentRows = useMemo(() => {
    if (!selectedFolder) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return selectedFolder.items;
    return selectedFolder.items.filter(
      (r) => r.rollNo.toLowerCase().includes(q) || (r.studentEmail || "").toLowerCase().includes(q)
    );
  }, [selectedFolder, searchQuery]);

  if (!isAuthorizedAdmin) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4 p-8 text-center bg-neutral-900/60 border border-neutral-800 rounded-2xl">
        <div className="p-4 bg-white/10 text-white rounded-2xl border border-white/20">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h3 className="text-lg font-bold text-white">Access Restricted</h3>
        <p className="text-xs text-neutral-400 max-w-md">
          Image Verification folders are restricted to authorized administrators.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-white" />
        <p className="text-neutral-400 text-sm font-medium">Loading verification folders...</p>
      </div>
    );
  }

  return (
    <div id="image-verification-container" className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-neutral-800 pb-5">
        <div className="flex items-center gap-3 min-w-0">
          {selectedFolder ? (
            <button
              type="button"
              onClick={() => {
                setSelectedQuizId(null);
                setSearchQuery("");
              }}
              className="p-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-200 transition-colors cursor-pointer shrink-0"
              title="Back to quiz folders"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          ) : (
            <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center text-white shrink-0">
              <Camera className="w-5 h-5" />
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight truncate">
              {selectedFolder ? selectedFolder.quizTitle : "Image Verification"}
            </h1>
            <p className="text-neutral-400 text-xs mt-0.5 flex items-center gap-1.5">
              <Lock className="w-3 h-3 shrink-0" />
              {selectedFolder
                ? `${selectedFolder.items.length} student${selectedFolder.items.length !== 1 ? "s" : ""} • Private Google Drive evidence`
                : "Quiz folders stored privately in Google Drive"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={loadData}
            className="px-3.5 py-2 bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border border-neutral-800 rounded-xl text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* Backend Drive configuration notice */}
      {!driveConfigured && (
        <div className="px-4 py-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-200 text-xs flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold">Google Drive server storage is not connected yet.</p>
            <p className="text-amber-200/80">
              Configure your server-side Google Drive credentials in environment secrets so student start and end photos upload directly to{" "}
              <span className="font-mono text-white">UET Quiz Portal Evidence / Student ID / Quiz ID</span>.
            </p>
          </div>
        </div>
      )}

      {/* Status Banner */}
      {statusBanner && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 ${
            statusBanner.type === "error"
              ? "bg-red-500/10 border-red-500/30 text-red-300"
              : "bg-neutral-900 border-neutral-700 text-neutral-300"
          }`}
        >
          <span>{statusBanner.text}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search Bar */}
      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={selectedFolder ? "Search student roll no..." : "Search quiz folder..."}
          className="w-full pl-10 pr-4 py-2 bg-neutral-950 border border-neutral-800 rounded-xl text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-neutral-600"
        />
      </div>

      {/* View 1: Quiz Folders */}
      {!selectedFolder ? (
        filteredFolders.length === 0 ? (
          <div className="p-12 rounded-2xl border border-dashed border-neutral-800 bg-neutral-950/60 text-center space-y-2">
            <Folder className="w-10 h-10 text-neutral-600 mx-auto" />
            <p className="text-sm font-semibold text-neutral-300">No quiz photo folders found</p>
            <p className="text-xs text-neutral-500">
              Folders appear here automatically once students start and submit quizzes with camera capture.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredFolders.map((folder) => (
              <button
                key={folder.quizId}
                type="button"
                onClick={() => {
                  setSelectedQuizId(folder.quizId);
                  setSearchQuery("");
                }}
                className="group p-5 rounded-2xl border border-neutral-800 bg-neutral-950 hover:bg-neutral-900 hover:border-neutral-600 transition-all text-left flex items-center gap-4 cursor-pointer"
              >
                <div className="w-12 h-12 rounded-xl bg-white/10 border border-white/15 group-hover:bg-white group-hover:text-black flex items-center justify-center text-white transition-colors shrink-0">
                  <Folder className="w-6 h-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-white truncate">{folder.quizTitle}</p>
                  <p className="text-[11px] text-neutral-400 mt-0.5">
                    {folder.items.length} student{folder.items.length !== 1 ? "s" : ""} • {folder.uploadedCount} photo{folder.uploadedCount !== 1 ? "s" : ""}
                    {folder.failedCount > 0 ? ` • ${folder.failedCount} failed` : ""}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )
      ) : (
        /* View 2: Student Roll No Bars with Start & Submit Buttons ONLY */
        <div className="space-y-2">
          {filteredStudentRows.length === 0 ? (
            <div className="p-10 rounded-2xl border border-dashed border-neutral-800 bg-neutral-950/60 text-center text-xs text-neutral-500">
              No student roll number matches your search.
            </div>
          ) : (
            filteredStudentRows.map((rec) => (
              <div
                key={rec.evidence_id}
                className="px-5 py-3.5 rounded-xl border border-neutral-800 bg-neutral-950 hover:border-neutral-700 transition-colors flex items-center justify-between gap-4"
              >
                <span className="font-mono text-sm font-bold text-white tracking-wider truncate">
                  {rec.rollNo}
                </span>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={!rec.hasStartPhoto}
                    onClick={() => setActivePhoto({ record: rec, stage: "START" })}
                    className="px-4 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider bg-white hover:bg-neutral-200 disabled:bg-neutral-900 disabled:text-neutral-600 disabled:border-neutral-800 text-black border border-white transition-all cursor-pointer disabled:cursor-not-allowed"
                  >
                    Start
                  </button>
                  <button
                    type="button"
                    disabled={!rec.hasEndPhoto}
                    onClick={() => setActivePhoto({ record: rec, stage: "END" })}
                    className="px-4 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider bg-neutral-800 hover:bg-neutral-700 disabled:bg-neutral-900 disabled:text-neutral-600 disabled:border-neutral-800 text-white border border-neutral-700 transition-all cursor-pointer disabled:cursor-not-allowed"
                  >
                    Submit
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Secure Backend-Proxied Photo Preview Modal */}
      <AnimatePresence>
        {activePhoto && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm"
            onClick={() => setActivePhoto(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-2xl border border-neutral-800 bg-neutral-950 overflow-hidden shadow-2xl"
            >
              <div className="px-5 py-4 border-b border-neutral-800 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-white">{activePhoto.record.rollNo}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-white/10 text-white border border-white/20">
                      {activePhoto.stage === "START" ? "START" : "SUBMIT"}
                    </span>
                  </div>
                  <p className="text-[11px] text-neutral-400 truncate mt-0.5">{activePhoto.record.quizTitle}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePhoto(null)}
                  className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 bg-black flex items-center justify-center min-h-[220px]">
                <SecureEvidenceImage
                  evidenceId={activePhoto.record.evidence_id}
                  stage={activePhoto.stage}
                  alt={`${activePhoto.record.rollNo} ${activePhoto.stage} evidence`}
                  className="max-h-[65vh] w-auto rounded-xl border border-neutral-800 object-contain"
                />
              </div>

              <div className="px-5 py-3.5 border-t border-neutral-800 flex items-center justify-between gap-3 flex-wrap">
                <span className="text-[11px] font-mono text-neutral-400">
                  {(() => {
                    const ts =
                      activePhoto.stage === "START"
                        ? activePhoto.record.start_photo_uploaded_at
                        : activePhoto.record.end_photo_uploaded_at;
                    return ts ? format(new Date(ts), "MMM d, yyyy h:mm:ss a") : "Uploaded";
                  })()}
                </span>
                <span className="text-[10px] uppercase tracking-wider font-bold text-neutral-400 inline-flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  Private Drive Proxy
                </span>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
