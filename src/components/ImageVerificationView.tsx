import React, { useState, useEffect, useMemo } from "react";
import { api, isSuperAdminEmail } from "../lib/api";
import { UserProfile, Quiz, Submission, ProctoringPhotoMeta } from "../types";
import {
  connectGoogleDrive,
  DriveAuthError,
  getDriveAccessToken,
  getDriveConnectedEmail,
  getDriveRootFolderUrl,
  uploadQuizPhotoToDrive
} from "../lib/googleDrive";
import {
  Camera,
  Folder,
  ArrowLeft,
  Search,
  CloudUpload,
  ExternalLink,
  Loader2,
  RefreshCw,
  X,
  ShieldAlert
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { format } from "date-fns";

interface ImageVerificationViewProps {
  currentUser: UserProfile;
}

interface ActivePhotoModal {
  submission: Submission;
  rollNo: string;
  quizTitle: string;
  stage: "START" | "SUBMIT";
  photo: ProctoringPhotoMeta;
}

function getRollNo(sub: Submission): string {
  if (sub.studentEmail && sub.studentEmail.includes("@")) {
    return sub.studentEmail.split("@")[0].toUpperCase();
  }
  return (sub.studentEmail || sub.studentId || "UNKNOWN").toUpperCase();
}

export default function ImageVerificationView({ currentUser }: ImageVerificationViewProps) {
  const isSuperAdmin = isSuperAdminEmail(currentUser.email);
  const [loading, setLoading] = useState(true);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [quizTitleMap, setQuizTitleMap] = useState<Record<string, string>>({});
  const [selectedQuizId, setSelectedQuizId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [activePhoto, setActivePhoto] = useState<ActivePhotoModal | null>(null);

  const [isSyncing, setIsSyncing] = useState(false);
  const [driveFolderUrl, setDriveFolderUrl] = useState<string | null>(getDriveRootFolderUrl());
  const [statusBanner, setStatusBanner] = useState<{ text: string; type: "success" | "error" | "info" } | null>(null);

  const loadData = async () => {
    if (!isSuperAdmin) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const [quizzesList, subsList] = await Promise.all([
        api.getQuizzes(undefined, true),
        api.getSubmissions({}, true)
      ]);
      const titles: Record<string, string> = {};
      quizzesList.forEach((q: Quiz) => {
        titles[q.id] = q.title;
      });
      setQuizTitleMap(titles);
      setSubmissions(
        subsList.filter((s) =>
          Boolean(s.proctoringPhotos?.startPhoto?.dataUrl || s.proctoringPhotos?.submitPhoto?.dataUrl)
        )
      );
    } catch (err) {
      console.error("Failed to load image verification records:", err);
      setStatusBanner({ text: "Failed to load verification photos.", type: "error" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [isSuperAdmin]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActivePhoto(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const activeDriveEmail = (getDriveConnectedEmail() || currentUser.email || "").trim().toLowerCase();

  const countPendingForSub = (sub: Submission, targetEmail: string): number => {
    const p = sub.proctoringPhotos;
    if (!p) return 0;
    const owner = targetEmail.trim().toLowerCase();
    let count = 0;
    if (p.startPhoto?.dataUrl && !(p.startPhoto.driveFileId && p.startPhoto.driveUploadedBy === owner)) count++;
    if (p.submitPhoto?.dataUrl && !(p.submitPhoto.driveFileId && p.submitPhoto.driveUploadedBy === owner)) count++;
    return count;
  };

  // Group submissions by quizId into folders
  const quizFolders = useMemo(() => {
    const map = new Map<
      string,
      {
        quizId: string;
        quizTitle: string;
        items: Submission[];
        latestAt: number;
        totalPhotos: number;
        pendingCount: number;
      }
    >();

    for (const sub of submissions) {
      const existing = map.get(sub.quizId);
      const startOk = sub.proctoringPhotos?.startPhoto?.dataUrl ? 1 : 0;
      const submitOk = sub.proctoringPhotos?.submitPhoto?.dataUrl ? 1 : 0;
      const pending = countPendingForSub(sub, activeDriveEmail);

      if (existing) {
        existing.items.push(sub);
        existing.latestAt = Math.max(existing.latestAt, sub.submittedAt || 0);
        existing.totalPhotos += startOk + submitOk;
        existing.pendingCount += pending;
      } else {
        map.set(sub.quizId, {
          quizId: sub.quizId,
          quizTitle: quizTitleMap[sub.quizId] || sub.quizId,
          items: [sub],
          latestAt: sub.submittedAt || 0,
          totalPhotos: startOk + submitOk,
          pendingCount: pending
        });
      }
    }

    return Array.from(map.values())
      .map((folder) => ({
        ...folder,
        items: folder.items.sort((a, b) => getRollNo(a).localeCompare(getRollNo(b)))
      }))
      .sort((a, b) => b.latestAt - a.latestAt);
  }, [submissions, quizTitleMap, activeDriveEmail]);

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
      (s) => getRollNo(s).toLowerCase().includes(q) || (s.studentEmail || "").toLowerCase().includes(q)
    );
  }, [selectedFolder, searchQuery]);

  const totalPendingGlobal = useMemo(
    () => submissions.reduce((sum, s) => sum + countPendingForSub(s, activeDriveEmail), 0),
    [submissions, activeDriveEmail]
  );

  const syncListToDrive = async (targetSubs: Submission[], singleStage?: "START" | "SUBMIT") => {
    try {
      setIsSyncing(true);
      setStatusBanner(null);

      const existingToken = getDriveAccessToken();
      const { accessToken, email: driveEmail } = existingToken
        ? { accessToken: existingToken, email: getDriveConnectedEmail() || activeDriveEmail }
        : await connectGoogleDrive();

      let uploadedCount = 0;
      let latestFolderUrl: string | undefined;
      const updatedMap = new Map<string, Submission>();

      for (const sub of targetSubs) {
        const photos = { ...(sub.proctoringPhotos || {}) };
        const quizTitle = quizTitleMap[sub.quizId] || sub.quizId;
        let changed = false;

        if (
          (!singleStage || singleStage === "START") &&
          photos.startPhoto?.dataUrl &&
          !(photos.startPhoto.driveFileId && photos.startPhoto.driveUploadedBy === driveEmail)
        ) {
          const uploaded = await uploadQuizPhotoToDrive({
            dataUrl: photos.startPhoto.dataUrl,
            quizTitle,
            quizId: sub.quizId,
            studentEmail: sub.studentEmail || sub.studentId,
            stage: "START",
            capturedAt: photos.startPhoto.capturedAt,
            accessToken
          });
          latestFolderUrl = uploaded.folderUrl;
          photos.startPhoto = {
            ...photos.startPhoto,
            driveFileId: uploaded.fileId,
            driveWebViewLink: uploaded.webViewLink,
            driveUploadedBy: uploaded.uploadedBy || driveEmail
          };
          uploadedCount++;
          changed = true;
        }

        if (
          (!singleStage || singleStage === "SUBMIT") &&
          photos.submitPhoto?.dataUrl &&
          !(photos.submitPhoto.driveFileId && photos.submitPhoto.driveUploadedBy === driveEmail)
        ) {
          const uploaded = await uploadQuizPhotoToDrive({
            dataUrl: photos.submitPhoto.dataUrl,
            quizTitle,
            quizId: sub.quizId,
            studentEmail: sub.studentEmail || sub.studentId,
            stage: "SUBMIT",
            capturedAt: photos.submitPhoto.capturedAt,
            accessToken
          });
          latestFolderUrl = uploaded.folderUrl || latestFolderUrl;
          photos.submitPhoto = {
            ...photos.submitPhoto,
            driveFileId: uploaded.fileId,
            driveWebViewLink: uploaded.webViewLink,
            driveUploadedBy: uploaded.uploadedBy || driveEmail
          };
          uploadedCount++;
          changed = true;
        }

        if (changed) {
          const updatedSub: Submission = { ...sub, proctoringPhotos: photos };
          await api.saveSubmission(updatedSub);
          updatedMap.set(updatedSub.id, updatedSub);

          if (activePhoto && activePhoto.submission.id === updatedSub.id) {
            const nextPhoto =
              activePhoto.stage === "START" ? updatedSub.proctoringPhotos?.startPhoto : updatedSub.proctoringPhotos?.submitPhoto;
            if (nextPhoto) {
              setActivePhoto({ ...activePhoto, submission: updatedSub, photo: nextPhoto });
            }
          }
        }
      }

      if (updatedMap.size > 0) {
        setSubmissions((prev) => prev.map((s) => updatedMap.get(s.id) || s));
      }

      const rootUrl = latestFolderUrl || getDriveRootFolderUrl();
      if (rootUrl) setDriveFolderUrl(rootUrl);

      setStatusBanner({
        text:
          uploadedCount > 0
            ? `Saved ${uploadedCount} photo${uploadedCount !== 1 ? "s" : ""} to Google Drive (${driveEmail}).`
            : `All selected photos are already saved in Google Drive (${driveEmail}).`,
        type: uploadedCount > 0 ? "success" : "info"
      });
    } catch (err: any) {
      if (err?.code === "auth/popup-closed-by-user" || err?.code === "auth/cancelled-popup-request") {
        return;
      }
      setStatusBanner({
        text: err instanceof DriveAuthError ? err.message : err?.message || "Failed to save photos to Google Drive.",
        type: "error"
      });
    } finally {
      setIsSyncing(false);
    }
  };

  if (!isSuperAdmin) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4 p-8 text-center bg-neutral-900/60 border border-neutral-800 rounded-2xl">
        <div className="p-4 bg-white/10 text-white rounded-2xl border border-white/20">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h3 className="text-lg font-bold text-white">Access Restricted</h3>
        <p className="text-xs text-neutral-400 max-w-md">
          Image Verification folders are restricted to the Super Administrator.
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
            <p className="text-neutral-400 text-xs mt-0.5">
              {selectedFolder
                ? `${selectedFolder.items.length} student${selectedFolder.items.length !== 1 ? "s" : ""} • Click Start or Submit to view photo`
                : "Select a quiz folder to view student start and submission photos"}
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

          {driveFolderUrl && (
            <a
              href={driveFolderUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 bg-neutral-900 hover:bg-neutral-800 text-white border border-neutral-700 rounded-xl text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open Drive
            </a>
          )}

          <button
            type="button"
            onClick={() => syncListToDrive(selectedFolder ? selectedFolder.items : submissions)}
            disabled={isSyncing || (selectedFolder ? selectedFolder.totalPhotos === 0 : submissions.length === 0)}
            className="px-4 py-2 bg-white hover:bg-neutral-200 disabled:bg-neutral-900 disabled:text-neutral-500 disabled:border-neutral-800 text-black border border-white rounded-xl text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed"
          >
            {isSyncing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CloudUpload className="w-3.5 h-3.5" />}
            {isSyncing
              ? "Saving..."
              : selectedFolder
                ? selectedFolder.pendingCount > 0
                  ? `Save Folder to Drive (${selectedFolder.pendingCount})`
                  : "Saved to Drive"
                : totalPendingGlobal > 0
                  ? `Save All to Drive (${totalPendingGlobal})`
                  : "All Saved"}
          </button>
        </div>
      </div>

      {/* Status Banner */}
      {statusBanner && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 ${
            statusBanner.type === "success"
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
              : statusBanner.type === "error"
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
              Folders will appear automatically when students start and submit quizzes with photo capture.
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
                    {folder.items.length} student{folder.items.length !== 1 ? "s" : ""}
                    {folder.pendingCount > 0 ? ` • ${folder.pendingCount} pending Drive` : " • Saved"}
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
            filteredStudentRows.map((sub) => {
              const rollNo = getRollNo(sub);
              const startPhoto = sub.proctoringPhotos?.startPhoto;
              const submitPhoto = sub.proctoringPhotos?.submitPhoto;
              const hasStart = Boolean(startPhoto?.dataUrl);
              const hasSubmit = Boolean(submitPhoto?.dataUrl);

              return (
                <div
                  key={sub.id}
                  className="px-5 py-3.5 rounded-xl border border-neutral-800 bg-neutral-950 hover:border-neutral-700 transition-colors flex items-center justify-between gap-4"
                >
                  <span className="font-mono text-sm font-bold text-white tracking-wider truncate">
                    {rollNo}
                  </span>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={!hasStart}
                      onClick={() =>
                        startPhoto &&
                        setActivePhoto({
                          submission: sub,
                          rollNo,
                          quizTitle: selectedFolder.quizTitle,
                          stage: "START",
                          photo: startPhoto
                        })
                      }
                      className="px-4 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider bg-white hover:bg-neutral-200 disabled:bg-neutral-900 disabled:text-neutral-600 disabled:border-neutral-800 text-black border border-white transition-all cursor-pointer disabled:cursor-not-allowed"
                    >
                      Start
                    </button>
                    <button
                      type="button"
                      disabled={!hasSubmit}
                      onClick={() =>
                        submitPhoto &&
                        setActivePhoto({
                          submission: sub,
                          rollNo,
                          quizTitle: selectedFolder.quizTitle,
                          stage: "SUBMIT",
                          photo: submitPhoto
                        })
                      }
                      className="px-4 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider bg-neutral-800 hover:bg-neutral-700 disabled:bg-neutral-900 disabled:text-neutral-600 disabled:border-neutral-800 text-white border border-neutral-700 transition-all cursor-pointer disabled:cursor-not-allowed"
                    >
                      Submit
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Photo Preview Modal */}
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
                    <span className="font-mono text-sm font-bold text-white">{activePhoto.rollNo}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-white/10 text-white border border-white/20">
                      {activePhoto.stage}
                    </span>
                  </div>
                  <p className="text-[11px] text-neutral-400 truncate mt-0.5">{activePhoto.quizTitle}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePhoto(null)}
                  className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 bg-black flex items-center justify-center">
                {activePhoto.photo.dataUrl ? (
                  <img
                    src={activePhoto.photo.dataUrl}
                    alt={`${activePhoto.rollNo} ${activePhoto.stage} photo`}
                    className="max-h-[65vh] w-auto rounded-xl border border-neutral-800 object-contain"
                  />
                ) : (
                  <p className="text-xs text-neutral-500 py-12">Photo not available.</p>
                )}
              </div>

              <div className="px-5 py-3.5 border-t border-neutral-800 flex items-center justify-between gap-3 flex-wrap">
                <span className="text-[11px] font-mono text-neutral-400">
                  {activePhoto.photo.capturedAt
                    ? format(new Date(activePhoto.photo.capturedAt), "MMM d, yyyy h:mm:ss a")
                    : "Captured"}
                </span>

                <div className="flex items-center gap-2">
                  {activePhoto.photo.driveWebViewLink ? (
                    <a
                      href={activePhoto.photo.driveWebViewLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider bg-neutral-800 hover:bg-neutral-700 text-white border border-neutral-700 inline-flex items-center gap-1.5"
                    >
                      Open in Drive
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled={isSyncing}
                      onClick={() => syncListToDrive([activePhoto.submission], activePhoto.stage)}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider bg-white hover:bg-neutral-200 text-black border border-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {isSyncing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CloudUpload className="w-3.5 h-3.5" />}
                      Save to Drive
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
