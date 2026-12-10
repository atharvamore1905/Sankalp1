import React from "react";
import { Clock, AlertTriangle, CheckCircle2, Database } from "lucide-react";
import { StatusBadge } from "./StatusBadge";
import { cn } from "@/lib/utils";

export function formatIntelligenceTimestamp(isoString) {
  if (!isoString) return "Not yet updated";
  try {
    const dt = new Date(isoString);
    if (Number.isNaN(dt.getTime())) return "Unknown";
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(dt);
  } catch {
    return "Unknown";
  }
}

export function FreshnessBanner({ freshness, className }) {
  if (!freshness) return null;

  const isStale = Boolean(freshness.is_stale);
  const hasTimestamp = Boolean(freshness.last_successful_update);
  const healthy = freshness.sources_healthy ?? 0;
  const total = freshness.sources_total ?? 0;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="freshness-banner"
      className={cn(
        "flex flex-col justify-between gap-2.5 rounded-xl border px-4 py-3 text-xs sm:flex-row sm:items-center",
        isStale
          ? "border-[#F2D59B] bg-[#FEF6E6]/85 text-[#7D490E]"
          : "border-[#B7D3CE] bg-[#DCE9E6]/45 text-[#021227]",
        className
      )}
    >
      <div className="flex items-start gap-2.5 sm:items-center">
        {isStale ? (
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#9A5B13] sm:mt-0" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0D7377] sm:mt-0" aria-hidden="true" />
        )}
        <div>
          <span className="font-semibold">
            {isStale ? "Data Freshness Notice: " : "Live Career Intelligence: "}
          </span>
          <span>
            {isStale
              ? freshness.stale_reason || "Market intelligence has not been refreshed recently."
              : `Updated ${formatIntelligenceTimestamp(freshness.last_successful_update)}.`}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {hasTimestamp && (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#667477]">
            <Clock className="h-3.5 w-3.5 text-[#0D7377]" aria-hidden="true" />
            <span>{formatIntelligenceTimestamp(freshness.last_successful_update)}</span>
          </span>
        )}
        {total > 0 && (
          <StatusBadge variant={healthy > 0 ? "teal" : "neutral"} icon={Database}>
            {healthy}/{total} sources active
          </StatusBadge>
        )}
      </div>
    </div>
  );
}
