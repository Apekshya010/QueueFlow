import { useEffect, useState } from "react";
import { ApiError, api } from "../api.js";
import { useAuth } from "../auth.js";

type QueueInfo = {
  id: string;
  name: string;
  paused: boolean;
};

type QueueStats = {
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
};

const labels = [
  ["waiting", "Waiting"],
  ["active", "Active"],
  ["delayed", "Delayed"],
  ["completed", "Completed"],
  ["failed", "Failed"],
] as const;

export function Queues() {
  const { user } = useAuth();
  const [queue, setQueue] = useState<QueueInfo | null>(null);
  const [stats, setStats] = useState<QueueStats | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const admin = user?.role === "admin";

  function load(silent: boolean): void {
    Promise.all([
      api<{ data: QueueInfo[] }>("/api/queues"),
      api<{ data: QueueStats }>("/api/queues/default/stats"),
    ])
      .then(([listBody, statsBody]) => {
        setQueue(listBody.data[0] ?? null);
        setStats(statsBody.data);
        setError("");
      })
      .catch((caught: unknown) => {
        if (!silent) {
          setError(caught instanceof ApiError ? caught.message : "Could not load the queue.");
        }
      });
  }

  useEffect(() => {
    load(false);
    const timer = window.setInterval(() => {
      load(true);
    }, 5000);

    return () => {
      window.clearInterval(timer);
    };
  }, []);

  function setPaused(paused: boolean): void {
    setPending(true);
    setError("");

    api(`/api/queues/default/${paused ? "pause" : "resume"}`, { method: "POST" })
      .then(() => {
        load(false);
      })
      .catch((caught: unknown) => {
        setError(caught instanceof ApiError ? caught.message : "Could not update the queue.");
      })
      .finally(() => {
        setPending(false);
      });
  }

  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">Queues</h1>
      {error ? <p className="mt-4 text-sm text-red-700">{error}</p> : null}
      {queue && stats ? (
        <div className="mt-6 grid gap-4">
          <div className="rounded-lg border border-zinc-200 bg-white px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-medium">{queue.name}</p>
                <p className="text-sm text-zinc-500">{queue.paused ? "Paused" : "Running"}</p>
              </div>
              {admin ? (
                <button
                  type="button"
                  disabled={pending}
                  className="rounded-md bg-zinc-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
                  onClick={() => setPaused(!queue.paused)}
                >
                  {pending ? "Saving" : queue.paused ? "Resume" : "Pause"}
                </button>
              ) : (
                <p className="text-sm text-zinc-500">Only an admin can pause this queue.</p>
              )}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {labels.map(([key, label]) => (
              <div key={key} className="rounded-lg border border-zinc-200 bg-white px-4 py-3">
                <p className="text-2xl font-semibold">{stats[key]}</p>
                <p className="text-sm text-zinc-500">{label}</p>
              </div>
            ))}
          </div>
        </div>
      ) : error ? null : (
        <p className="mt-4 text-sm text-zinc-500">Loading queue</p>
      )}
    </section>
  );
}
