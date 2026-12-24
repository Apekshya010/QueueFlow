import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError, api } from "../api.js";
import type { JobOverview } from "../job-types.js";
import { Banner } from "../ui/banner.js";
import { LoadingState } from "../ui/empty.js";
import { Kpi } from "../ui/kpi.js";
import { PageHeader } from "../ui/page-header.js";
import { Panel } from "../ui/panel.js";

const statuses = [
  ["waiting", "Waiting", "bg-line-strong"],
  ["delayed", "Delayed", "bg-warning"],
  ["active", "Active", "bg-accent"],
  ["completed", "Completed", "bg-success"],
  ["failed", "Failed", "bg-danger"],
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

  const tracked = counts
    ? counts.waiting + counts.delayed + counts.active + counts.completed + counts.failed
    : 0;

  return (
    <section className="grid gap-6">
      <PageHeader
        title="Dashboard"
        description="Current job volume and outcomes across the queue."
        actions={
          <Link
            to="/jobs"
            className="inline-flex h-9 items-center rounded-md border border-line-strong bg-surface px-3 text-sm font-medium text-ink hover:bg-canvas"
          >
            View jobs
          </Link>
        }
      />
      {error ? <Banner>{error}</Banner> : null}
      {counts ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
            <Kpi label="Total" value={counts.total} />
            <Kpi label="Waiting" value={counts.waiting} />
            <Kpi label="Delayed" value={counts.delayed} tone="warning" />
            <Kpi label="Active" value={counts.active} tone="accent" />
            <Kpi label="Completed" value={counts.completed} tone="success" />
            <Kpi label="Failed" value={counts.failed} tone="danger" />
          </div>
          <Panel className="p-4">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-sm font-semibold">Status mix</h2>
              <p className="text-xs text-muted">{tracked} jobs in these states</p>
            </div>
            <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-canvas">
              {tracked === 0 ? null : (
                statuses.map(([key, , color]) => {
                  const width = (counts[key] / tracked) * 100;
                  if (width === 0) {
                    return null;
                  }

                  return <div key={key} className={color} style={{ width: `${width}%` }} />;
                })
              )}
            </div>
            <ul className="mt-4 grid gap-2 sm:grid-cols-5">
              {statuses.map(([key, label, color]) => (
                <li key={key} className="flex items-center justify-between gap-2 text-sm sm:block">
                  <span className="flex items-center gap-2 text-muted">
                    <span className={`h-2 w-2 rounded-full ${color}`} />
                    {label}
                  </span>
                  <span className="font-medium tabular-nums text-ink sm:mt-1 sm:block">
                    {counts[key]}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        </>
      ) : error ? null : (
        <LoadingState label="Loading dashboard" />
      )}
    </section>
  );
}
