import { useEffect, useState } from "react";
import { ApiError, api } from "../api.js";
import type { JobOverview } from "../job-types.js";

const labels = [
  ["total", "Total"],
  ["waiting", "Waiting"],
  ["delayed", "Delayed"],
  ["active", "Active"],
  ["completed", "Completed"],
  ["failed", "Failed"],
] as const;

export function Dashboard() {
  const [counts, setCounts] = useState<JobOverview | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ data: JobOverview }>("/api/analytics/overview")
      .then((body) => {
        setCounts(body.data);
      })
      .catch((caught: unknown) => {
        setError(caught instanceof ApiError ? caught.message : "Could not load the dashboard.");
      });
  }, []);

  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
      {error ? <p className="mt-4 text-sm text-red-700">{error}</p> : null}
      {counts ? (
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {labels.map(([key, label]) => (
            <div key={key} className="rounded-lg border border-zinc-200 bg-white px-4 py-3">
              <p className="text-2xl font-semibold">{counts[key]}</p>
              <p className="text-sm text-zinc-500">{label}</p>
            </div>
          ))}
        </div>
      ) : error ? null : (
        <p className="mt-4 text-sm text-zinc-500">Loading jobs</p>
      )}
    </section>
  );
}
