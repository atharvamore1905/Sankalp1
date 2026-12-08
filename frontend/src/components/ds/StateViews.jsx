import React from "react";
import { AlertCircle, RefreshCw, Sparkles, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function LoadingState({ cards = 6, columns = 3, label = "Loading content..." }) {
  const gridCols =
    columns === 1
      ? "grid-cols-1"
      : columns === 2
      ? "grid-cols-1 md:grid-cols-2"
      : "grid-cols-1 md:grid-cols-2 lg:grid-cols-3";

  return (
    <div aria-busy="true" aria-label={label} className="space-y-4">
      <div className={cn("grid gap-5", gridCols)}>
        {Array.from({ length: cards }).map((_, idx) => (
          <div key={idx} className="surface-card space-y-3 p-5">
            <div className="flex items-center justify-between">
              <Skeleton className="h-5 w-28 bg-[#DCE9E6]/60" />
              <Skeleton className="h-5 w-16 rounded-full bg-[#DCE9E6]/60" />
            </div>
            <Skeleton className="h-6 w-3/4 bg-[#E1E5E2]" />
            <Skeleton className="h-4 w-full bg-[#F5F2EA]" />
            <Skeleton className="h-4 w-2/3 bg-[#F5F2EA]" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action, className }) {
  return (
    <div
      className={cn(
        "surface-card flex flex-col items-center justify-center px-6 py-12 text-center",
        className
      )}
    >
      {Icon && (
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-[#B7D3CE] bg-[#DCE9E6] text-[#0D7377]">
          <Icon className="h-6 w-6" aria-hidden="true" />
        </div>
      )}
      <h3 className="font-display text-lg font-semibold text-[#021227]">{title}</h3>
      {description && (
        <p className="mt-1.5 max-w-md text-sm text-[#667477]">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ title = "Unable to load data", message, onRetry, className }) {
  return (
    <div
      role="alert"
      className={cn(
        "surface-card flex flex-col items-center justify-center border-[#F0C1BF] bg-white px-6 py-10 text-center",
        className
      )}
    >
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#FCECEB] text-[#A22C28]">
        <AlertCircle className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="font-display text-lg font-semibold text-[#021227]">{title}</h3>
      {message && <p className="mt-1 max-w-md text-sm text-[#667477]">{message}</p>}
      {onRetry && (
        <Button
          type="button"
          variant="outline"
          onClick={onRetry}
          className="mt-4 border-[#0D7377] text-[#0D7377] hover:bg-[#DCE9E6]/50"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Try Again
        </Button>
      )}
    </div>
  );
}

export function GuestBanner({
  title = "Guest Demo Mode Active",
  description,
  onSignup,
  testId = "guest-banner",
  ctaTestId,
  className,
}) {
  return (
    <div
      data-testid={testId}
      className={cn(
        "flex flex-col justify-between gap-4 rounded-xl border border-[#B7D3CE] bg-[#DCE9E6]/65 px-5 py-4 sm:flex-row sm:items-center",
        className
      )}
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0D7377] text-white">
          <Sparkles className="h-4 w-4" aria-hidden="true" />
        </div>
        <div>
          <p className="text-sm font-semibold text-[#021227]">{title}</p>
          <p className="mt-0.5 text-sm text-[#2E3B3F]">{description}</p>
        </div>
      </div>
      {onSignup && (
        <Button
          type="button"
          onClick={onSignup}
          data-testid={ctaTestId}
          className="shrink-0 bg-[#0D7377] text-white hover:bg-[#0A5C60]"
        >
          Create Account to Save
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}
