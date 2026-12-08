import React from "react";
import { cn } from "@/lib/utils";

/**
 * Consistent internal page header across all Sankalp modules.
 * Pure White surface with Primary Teal top accent and Midnight Navy headings.
 */
export function PageHeader({
  eyebrow,
  title,
  subtitle,
  icon: Icon,
  actions,
  meta,
  titleTestId = "page-title",
  className,
}) {
  return (
    <header
      className={cn(
        "relative overflow-hidden rounded-2xl border border-[#E1E5E2] border-t-[3px] border-t-[#0D7377] bg-white px-6 py-6 text-[#021227] shadow-card sm:px-8 sm:py-7",
        className
      )}
    >
      <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-4">
          {Icon && (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#B7D3CE] bg-[#DCE9E6] text-[#0D7377]">
              <Icon className="h-6 w-6" aria-hidden="true" />
            </div>
          )}
          <div className="space-y-1.5">
            {eyebrow && (
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D7377]">
                {eyebrow}
              </p>
            )}
            <h1
              className="font-display text-2xl font-bold tracking-tight text-[#021227] sm:text-3xl"
              data-testid={titleTestId}
            >
              {title}
            </h1>
            {subtitle && (
              <p className="max-w-2xl text-sm text-[#667477] sm:text-base">
                {subtitle}
              </p>
            )}
            {meta && <div className="pt-1">{meta}</div>}
          </div>
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2.5 md:shrink-0">
            {actions}
          </div>
        )}
      </div>
    </header>
  );
}
