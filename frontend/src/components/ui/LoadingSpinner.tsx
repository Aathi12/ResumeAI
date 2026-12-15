import { Loader2 } from "lucide-react";

export interface LoadingSpinnerProps {
  size?: "sm" | "md" | "lg";
  label?: string;
  className?: string;
}

const SIZE_MAP = {
  sm: "h-4 w-4",
  md: "h-6 w-6",
  lg: "h-8 w-8",
};

export function LoadingSpinner({
  size = "md",
  label,
  className = "",
}: LoadingSpinnerProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`inline-flex items-center gap-2.5 text-slate-600 ${className}`}
    >
      <Loader2 className={`animate-spin text-indigo-600 ${SIZE_MAP[size]}`} aria-hidden="true" />
      {label ? <span className="text-sm font-medium">{label}</span> : null}
    </div>
  );
}
