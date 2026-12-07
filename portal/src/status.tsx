const tones: Record<string, string> = {
  waiting: "bg-zinc-100 text-zinc-700",
  delayed: "bg-amber-50 text-amber-800",
  active: "bg-sky-50 text-sky-800",
  completed: "bg-emerald-50 text-emerald-800",
  failed: "bg-red-50 text-red-800",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${tones[status] ?? tones.waiting}`}>
      {status}
    </span>
  );
}
