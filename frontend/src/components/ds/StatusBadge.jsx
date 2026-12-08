import React from "react";
import { cn } from "@/lib/utils";

const VARIANT_CLASSES = {
  teal: "bg-[#DCE9E6] text-[#0D7377] border-[#B7D3CE]",
  navy: "bg-[#E8EEF5] text-[#021227] border-[#CBD6E2]",
  warning: "bg-[#FEF6E6] text-[#9A5B13] border-[#F2D59B]",
  danger: "bg-[#FCECEB] text-[#A22C28] border-[#F0C1BF]",
  neutral: "bg-[#F5F2EA] text-[#667477] border-[#E1E5E2]",
  // Legacy variant aliases mapped cleanly onto the updated palette
  forest: "bg-[#DCE9E6] text-[#0D7377] border-[#B7D3CE]",
  green: "bg-[#DCE9E6] text-[#0D7377] border-[#B7D3CE]",
  gold: "bg-[#F5F2EA] text-[#021227] border-[#E1E5E2]",
};

/**
 * Accessible status / tag badge with clear contrast and optional icon.
 */
export function StatusBadge({
  children,
  variant = "neutral",
  icon: Icon,
  className,
  ...props
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold leading-5",
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.neutral,
        className
      )}
      {...props}
    >
      {Icon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      <span>{children}</span>
    </span>
  );
}
