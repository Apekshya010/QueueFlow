export function Banner({
  tone = "danger",
  children,
}: {
  tone?: "danger" | "neutral";
  children: string;
}) {
  const styles =
    tone === "danger"
      ? "border-danger/20 bg-danger-soft text-danger"
      : "border-line bg-surface text-muted";

  return (
    <p className={`rounded-md border px-3 py-2 text-sm ${styles}`} role={tone === "danger" ? "alert" : undefined}>
      {children}
    </p>
  );
}
