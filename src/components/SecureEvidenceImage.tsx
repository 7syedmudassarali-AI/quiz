import React, { useEffect, useState } from "react";
import { Loader2, ImageOff } from "lucide-react";
import { fetchEvidenceImageObjectUrl } from "../lib/evidenceClient";
import type { EvidenceStage } from "../types";

interface SecureEvidenceImageProps {
  evidenceId: string;
  stage: EvidenceStage;
  alt: string;
  className?: string;
}

export default function SecureEvidenceImage({
  evidenceId,
  stage,
  alt,
  className = "w-full h-44 object-cover rounded-lg border border-slate-800 bg-black"
}: SecureEvidenceImageProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    setLoading(true);
    setError(null);
    setObjectUrl(null);

    fetchEvidenceImageObjectUrl(evidenceId, stage)
      .then((url) => {
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        setObjectUrl(url);
      })
      .catch((err: any) => {
        if (!active) return;
        setError(err?.message || "Unable to load photograph.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [evidenceId, stage]);

  if (loading) {
    return (
      <div className="w-full h-44 rounded-lg border border-neutral-800 bg-black/60 flex items-center justify-center text-neutral-400">
        <Loader2 className="w-5 h-5 animate-spin" />
      </div>
    );
  }

  if (error || !objectUrl) {
    return (
      <div className="w-full h-44 rounded-lg border border-dashed border-neutral-800 bg-black/40 flex flex-col items-center justify-center gap-1.5 px-3 text-center">
        <ImageOff className="w-5 h-5 text-neutral-600" />
        <p className="text-[11px] text-neutral-500">{error || "Photo unavailable"}</p>
      </div>
    );
  }

  return <img src={objectUrl} alt={alt} className={className} />;
}
