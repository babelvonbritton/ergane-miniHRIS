import type { PayrollStatus } from "@/generated/client";

export default function StatusPill({
  status,
  label,
}: {
  status: PayrollStatus;
  label: string;
}) {
  const dot = status === "DRAFT" ? "bg-ergane-gold" : "bg-status-active";
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border px-2.5 py-0.5 text-xs font-medium">
      <span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden="true" />
      {label}
    </span>
  );
}
