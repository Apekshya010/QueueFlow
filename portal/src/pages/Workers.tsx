import { useEffect, useState } from "react";
import { ApiError, api } from "../api.js";
import { formatWhen } from "../job-types.js";
import { StatusBadge } from "../status.js";
import { Banner } from "../ui/banner.js";
import { EmptyState, LoadingState } from "../ui/empty.js";
import { PageHeader } from "../ui/page-header.js";
import { Panel } from "../ui/panel.js";

type WorkerRow = {
  id: string;
  name: string;
  pid: number;
  concurrency: number;
  lastSeenAt: string;
  healthy: boolean;
};

export function Workers() {
  const [workers, setWorkers] = useState<WorkerRow[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    function load(silent: boolean): void {
      api<{ data: WorkerRow[] }>("/api/workers")
        .then((body) => {
          if (!cancelled) {
            setWorkers(body.data);
            setError("");
          }
        })
        .catch((caught: unknown) => {
          if (!cancelled && !silent) {
            setError(caught instanceof ApiError ? caught.message : "Could not load workers.");
          }
        });
    }

    load(false);
    const timer = window.setInterval(() => {
      load(true);
    }, 5000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  return (
    <section className="grid gap-6">
      <PageHeader
        title="Workers"
        description="A worker is healthy when it was seen in the last 30 seconds."
      />
      {error ? <Banner>{error}</Banner> : null}
      {workers ? (
        <Panel>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-canvas/70 text-xs tracking-wide text-muted uppercase">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Name</th>
                  <th className="px-4 py-2.5 font-medium">Health</th>
                  <th className="px-4 py-2.5 font-medium">PID</th>
                  <th className="px-4 py-2.5 font-medium">Concurrency</th>
                  <th className="px-4 py-2.5 font-medium">Last seen</th>
                </tr>
              </thead>
              <tbody>
                {workers.map((worker) => (
                  <tr key={worker.id} className="border-b border-line last:border-0 hover:bg-accent-soft/50">
                    <td className="px-4 py-2.5 font-medium">{worker.name}</td>
                    <td className="px-4 py-2.5">
                      <StatusBadge status={worker.healthy ? "healthy" : "unhealthy"} />
                    </td>
                    <td className="px-4 py-2.5 tabular-nums text-muted">{worker.pid}</td>
                    <td className="px-4 py-2.5 tabular-nums text-muted">{worker.concurrency}</td>
                    <td className="px-4 py-2.5 text-muted">{formatWhen(worker.lastSeenAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {workers.length === 0 ? (
              <EmptyState title="No workers have reported yet." detail="Start the worker process to see it here." />
            ) : null}
          </div>
        </Panel>
      ) : error ? null : (
        <LoadingState label="Loading workers" />
      )}
    </section>
  );
}
