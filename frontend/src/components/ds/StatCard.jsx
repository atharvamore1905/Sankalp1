import React from "react";
import { cn } from "@/lib/utils";

const TONE_MAP = {
  teal: "bg-[#DCE9E6] text-[#0D7377] border-[#B7D3CE]",
  navy: "bg-[#E8EEF5] text-[#021227] border-[#CBD6E2]",
  neutral: "bg-[#F5F2EA] text-[#021227] border-[#E1E5E2]",
  // Legacy tone aliases mapped cleanly onto the updated palette
  forest: "bg-[#DCE9E6] text-[#0D7377] border-[#B7D3CE]",
  green: "bg-[#DCE9E6] text-[#0D7377] border-[#B7D3CE]",
  gold: "bg-[#DCE9E6] text-[#0D7377] border-[#B7D3CE]",
};

/**
 * Clean KPI / summary metric card with tabular numeric alignment.
 */
export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "teal",
  valueTestId,
  className,
}) {
  return (
    <div
      className={cn(
        "surface-card flex items-center gap-4 p-5 transition-colors hover:border-[#B7D3CE]",
        className
      )}
    >
      {Icon && (
        <div
          className={cn(
            "flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border",
            TONE_MAP[tone] || TONE_MAP.teal
          )}
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#667477]">
          {label}
        </p>
        <p
          className="mt-0.5 font-display text-2xl font-bold text-[#021227] tabular-nums sm:text-[1.75rem]"
          data-testid={valueTestId}
        >
          {value}
        </p>
        {hint && (
          <p className="mt-0.5 text-xs leading-snug text-[#667477]">{hint}</p>
        )}
      </div>
    </div>
  );
}
