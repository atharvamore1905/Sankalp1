import React from "react";
import { cn } from "@/lib/utils";

const SIZE_CLASSES = {
  compact: "h-auto w-[62px]",
  sm: "h-9 w-auto",
  md: "h-11 w-auto",
  lg: "h-14 w-auto",
};

/**
 * Sole Sankalp brand mark using the transparent horizontal logo asset.
 * Never appends duplicate wordmark text or wraps the mark in a colored container.
 */
export function BrandMark({ size = "md", compact = false, className }) {
  const resolvedSize = compact ? "compact" : size;

  return (
    <img
      src="/logo.png"
      alt="Sankalp — Map. Mentor. Monitor"
      className={cn(
        "block shrink-0 bg-transparent object-contain select-none",
        SIZE_CLASSES[resolvedSize] || SIZE_CLASSES.md,
        className
      )}
    />
  );
}
