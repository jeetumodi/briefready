"use client";

import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  Flag,
  HelpCircle,
} from "lucide-react";
import type { AuditStatus, QuestionPriority } from "@/lib/pipeline/schema";

const STATUS_STYLES: Record<
  AuditStatus,
  {
    bg: string;
    text: string;
    border: string;
    Icon: typeof CheckCircle2;
  }
> = {
  Confirmed: {
    bg: "bg-[#DCFCE7]",
    text: "text-[#14532D]",
    border: "border-[#86EFAC]",
    Icon: CheckCircle2,
  },
  Unclear: {
    bg: "bg-[#FEF3C7]",
    text: "text-[#78350F]",
    border: "border-[#FCD34D]",
    Icon: AlertTriangle,
  },
  Missing: {
    bg: "bg-[#FEE2E2]",
    text: "text-[#7F1D1D]",
    border: "border-[#FCA5A5]",
    Icon: CircleDashed,
  },
};

export function StatusBadge({
  status,
  compact = false,
}: {
  status: AuditStatus;
  compact?: boolean;
}) {
  const style = STATUS_STYLES[status];
  const Icon = style.Icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border font-mono text-xs font-medium ${style.bg} ${style.text} ${style.border} ${
        compact ? "px-1.5 py-0.5" : "px-2 py-0.5"
      }`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: QuestionPriority }) {
  const isP1 = priority === "P1";
  const Icon = isP1 ? Flag : HelpCircle;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-xs font-medium ${
        isP1
          ? "border-[#FCA5A5] bg-[#FEE2E2] text-[#7F1D1D]"
          : "border-[#FCD34D] bg-[#FEF3C7] text-[#78350F]"
      }`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{isP1 ? "P1 Blocker" : "P2 Scope"}</span>
    </span>
  );
}
