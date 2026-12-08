import { useEffect, useState } from "react";
import { ApiError, api } from "../api.js";
import { formatWhen } from "../job-types.js";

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
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">Workers</h1>
      <p className="mt-2 text-sm text-zinc-500">A worker is healthy when it was seen in the last 30 seconds.</p>
      {error ? <p className="mt-4 text-sm text-red-700">{error}</p> : null}
      {workers ? (
        <div className="mt-6 grid gap-3">
          {workers.map((worker) => (
            <article key={worker.id} className="rounded-lg border border-zinc-200 bg-white px-4 py-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <p className="font-medium">{worker.name}</p>
                <span className={worker.healthy ? "text-emerald-800" : "text-red-700"}>
                  {worker.healthy ? "Healthy" : "Unhealthy"}
                </span>
              </div>
              <p className="mt-2 text-zinc-600">
                pid {worker.pid} · concurrency {worker.concurrency}
              </p>
              <p className="text-zinc-600">Last seen {formatWhen(worker.lastSeenAt)}</p>
            </article>
          ))}
          {workers.length === 0 ? <p className="text-sm text-zinc-500">No workers have reported yet.</p> : null}
        </div>
      ) : error ? null : (
        <p className="mt-4 text-sm text-zinc-500">Loading workers</p>
      )}
    </section>
  );
}
