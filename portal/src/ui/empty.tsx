export function EmptyState({ title, detail }: { title: string; detail?: string }) {
  return (
    <div className="px-4 py-10 text-center">
      <p className="text-sm font-medium text-ink">{title}</p>
      {detail ? <p className="mt-1 text-sm text-muted">{detail}</p> : null}
    </div>
  );
}

export function LoadingState({ label }: { label: string }) {
  return (
    <div className="grid gap-2" aria-live="polite" aria-busy="true">
      <span className="sr-only">{label}</span>
      <div className="h-9 animate-pulse rounded-md bg-line/70" />
      <div className="h-9 animate-pulse rounded-md bg-line/50" />
      <div className="h-9 animate-pulse rounded-md bg-line/40" />
    </div>
  );
}
