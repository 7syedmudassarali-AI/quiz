import React, { useState, useEffect } from "react";
import { Pencil, Check, X } from "lucide-react";

interface SocialLinks {
  linkedin: string;
  github: string;
  facebook: string;
}

const DEFAULT_SOCIAL_LINKS: SocialLinks = {
  linkedin: "https://www.linkedin.com/in/7syedmudassarali",
  github: "https://github.com/7syedmudassarali",
  facebook: "https://www.facebook.com/7syedmudassarali",
};

const STORAGE_KEY = "uet_portal_dev_social_links";

interface DeveloperFooterProps {
  userEmail?: string;
  variant?: "login" | "dashboard";
}

export default function DeveloperFooter({
  userEmail,
  variant = "dashboard",
}: DeveloperFooterProps) {
  const [links, setLinks] = useState<SocialLinks>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        return { ...DEFAULT_SOCIAL_LINKS, ...JSON.parse(saved) };
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_SOCIAL_LINKS;
  });

  const [isEditing, setIsEditing] = useState(false);
  const [draftLinks, setDraftLinks] = useState<SocialLinks>(links);

  useEffect(() => {
    setDraftLinks(links);
  }, [links]);

  const isOwner =
    userEmail?.trim().toLowerCase() === "7syedmudassarali@gmail.com" ||
    userEmail?.trim().toLowerCase() === "syed.mudassaralishah13@gmail.com";

  const handleSaveLinks = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned: SocialLinks = {
      linkedin: draftLinks.linkedin.trim() || DEFAULT_SOCIAL_LINKS.linkedin,
      github: draftLinks.github.trim() || DEFAULT_SOCIAL_LINKS.github,
      facebook: draftLinks.facebook.trim() || DEFAULT_SOCIAL_LINKS.facebook,
    };
    setLinks(cleaned);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
    } catch {
      // ignore
    }
    setIsEditing(false);
  };

  return (
    <footer
      className={
        variant === "login"
          ? "w-full mt-4 pt-3.5 border-t border-white/15 flex flex-col items-center justify-center text-center"
          : "w-full border-t border-neutral-800/80 bg-black/95 backdrop-blur-md py-4 px-4 sm:px-8 mt-auto z-20"
      }
    >
      <div
        className={
          variant === "login"
            ? "w-full flex flex-col items-center justify-center gap-2.5"
            : "max-w-7xl mx-auto w-full flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-5"
        }
      >
        <p
          className={
            variant === "login"
              ? "text-[10px] sm:text-xs text-slate-300 font-bold tracking-[0.14em] uppercase"
              : "text-xs sm:text-sm text-neutral-300 font-medium tracking-wide"
          }
        >
          MADE BY{" "}
          <span className="font-black text-white bg-gradient-to-r from-amber-300 via-white to-indigo-200 bg-clip-text text-transparent">
            SYED MUDASSAR ALI
          </span>
        </p>

        <div className="flex items-center gap-2.5">
          {/* LinkedIn */}
          <a
            href={links.linkedin}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Syed Mudassar Ali LinkedIn"
            title="LinkedIn - Syed Mudassar Ali"
            className="w-8 h-8 rounded-lg bg-neutral-900/90 hover:bg-[#0A66C2] text-neutral-300 hover:text-white border border-neutral-700/80 hover:border-[#0A66C2] flex items-center justify-center transition-all duration-200 hover:scale-110 shadow-sm"
          >
            <svg
              className="w-4 h-4 fill-current"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
            </svg>
          </a>

          {/* GitHub */}
          <a
            href={links.github}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Syed Mudassar Ali GitHub"
            title="GitHub - Syed Mudassar Ali"
            className="w-8 h-8 rounded-lg bg-neutral-900/90 hover:bg-white text-neutral-300 hover:text-black border border-neutral-700/80 hover:border-white flex items-center justify-center transition-all duration-200 hover:scale-110 shadow-sm"
          >
            <svg
              className="w-4 h-4 fill-current"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                clipRule="evenodd"
                d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
              />
            </svg>
          </a>

          {/* Facebook */}
          <a
            href={links.facebook}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Syed Mudassar Ali Facebook"
            title="Facebook - Syed Mudassar Ali"
            className="w-8 h-8 rounded-lg bg-neutral-900/90 hover:bg-[#1877F2] text-neutral-300 hover:text-white border border-neutral-700/80 hover:border-[#1877F2] flex items-center justify-center transition-all duration-200 hover:scale-110 shadow-sm"
          >
            <svg
              className="w-4 h-4 fill-current"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" />
            </svg>
          </a>

          {isOwner && (
            <button
              type="button"
              onClick={() => setIsEditing(!isEditing)}
              className="w-7 h-7 rounded-lg bg-neutral-900/80 hover:bg-neutral-800 text-neutral-400 hover:text-white border border-neutral-800 flex items-center justify-center transition-colors cursor-pointer ml-1"
              title="Customize Social Links"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {isEditing && isOwner && (
        <form
          onSubmit={handleSaveLinks}
          className="mt-3 p-3 rounded-xl bg-neutral-950 border border-neutral-800 max-w-xl w-full mx-auto flex flex-col sm:flex-row items-center gap-2 shadow-xl"
        >
          <input
            type="url"
            value={draftLinks.linkedin}
            onChange={(e) =>
              setDraftLinks((prev) => ({ ...prev, linkedin: e.target.value }))
            }
            placeholder="LinkedIn URL"
            className="w-full sm:flex-1 bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-white"
          />
          <input
            type="url"
            value={draftLinks.github}
            onChange={(e) =>
              setDraftLinks((prev) => ({ ...prev, github: e.target.value }))
            }
            placeholder="GitHub URL"
            className="w-full sm:flex-1 bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-white"
          />
          <input
            type="url"
            value={draftLinks.facebook}
            onChange={(e) =>
              setDraftLinks((prev) => ({ ...prev, facebook: e.target.value }))
            }
            placeholder="Facebook URL"
            className="w-full sm:flex-1 bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-white"
          />
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="submit"
              className="p-1.5 rounded-lg bg-white text-black hover:bg-neutral-200 transition-colors cursor-pointer"
              title="Save Links"
            >
              <Check className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="p-1.5 rounded-lg bg-neutral-900 text-neutral-400 hover:text-white border border-neutral-700 transition-colors cursor-pointer"
              title="Cancel"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>
      )}
    </footer>
  );
}
