const tones: Record<string, string> = {
  waiting: "bg-canvas text-muted",
  delayed: "bg-warning-soft text-warning",
  active: "bg-accent-soft text-accent",
  completed: "bg-success-soft text-success",
  failed: "bg-danger-soft text-danger",
  healthy: "bg-success-soft text-success",
  unhealthy: "bg-danger-soft text-danger",
  paused: "bg-warning-soft text-warning",
  running: "bg-success-soft text-success",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-sm px-1.5 py-0.5 text-xs font-medium capitalize ${tones[status] ?? tones.waiting}`}
    >
      {status}
    </span>
  );
}
