import type { ReactNode } from "react";
import { Card } from "./Card";

export interface StatCardProps {
  label: string;
  value: string | number;
  helperText?: string;
  icon: ReactNode;
  accentClass?: string;
}

export function StatCard({
  label,
  value,
  helperText,
  icon,
  accentClass = "bg-indigo-50 text-indigo-600",
}: StatCardProps) {
  return (
    <Card padding="md" className="transition-shadow duration-150 hover:shadow-xs">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            {label}
          </p>
          <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            {value}
          </p>
          {helperText ? (
            <p className="mt-1.5 text-xs text-slate-500">{helperText}</p>
          ) : null}
        </div>
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${accentClass}`}
        >
          {icon}
        </div>
      </div>
    </Card>
  );
}
