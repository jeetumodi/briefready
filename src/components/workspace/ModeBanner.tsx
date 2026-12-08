"use client";

import { Info } from "lucide-react";
import type { VerifiedAnalysisResult } from "@/lib/pipeline/schema";
import { getModeBannerInfo } from "@/lib/workspace-helpers";

interface ModeBannerProps {
  meta: VerifiedAnalysisResult["meta"];
}

export function ModeBanner({ meta }: ModeBannerProps) {
  const info = getModeBannerInfo(meta);
  if (!info) return null;

  return (
    <div
      role="status"
      className="flex items-start gap-2 rounded border border-info-border bg-info-bg px-3.5 py-2.5 text-xs text-info-text"
    >
      <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <p className="font-medium">{info.message}</p>
    </div>
  );
}
