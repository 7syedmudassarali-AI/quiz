import React from "react";

interface DeveloperFooterProps {
  userEmail?: string;
  variant?: "login" | "dashboard";
}

export default function DeveloperFooter({
  variant = "dashboard",
}: DeveloperFooterProps) {
  if (variant === "login") {
    return null;
  }

  return (
    <footer className="w-full border-t border-neutral-800/80 bg-black/95 backdrop-blur-md py-4 px-4 sm:px-8 mt-auto z-20">
      <div className="max-w-7xl mx-auto w-full flex flex-col sm:flex-row items-center justify-between gap-2.5 text-neutral-400 text-xs sm:text-sm">
        <p className="font-medium tracking-wide text-neutral-300">
          University of Engineering &amp; Technology, Lahore &bull; Quiz Platform
        </p>
        <p className="text-neutral-500 text-xs">
          Institutional Examination &amp; Evaluation System
        </p>
      </div>
    </footer>
  );
}
