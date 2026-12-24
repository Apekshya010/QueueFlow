import { useEffect, useState } from "react";
import { ApiError, api } from "../api.js";
import { useAuth } from "../auth.js";
import { StatusBadge } from "../status.js";
import { Banner } from "../ui/banner.js";
import { Button } from "../ui/button.js";
import { LoadingState } from "../ui/empty.js";
import { Kpi } from "../ui/kpi.js";
import { PageHeader } from "../ui/page-header.js";
import { Panel } from "../ui/panel.js";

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
  ["waiting", "Waiting", "neutral"],
  ["active", "Active", "accent"],
  ["delayed", "Delayed", "warning"],
  ["completed", "Completed", "success"],
  ["failed", "Failed", "danger"],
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
    <section className="grid gap-6">
      <PageHeader
        title="Queues"
        description="Live counts come from Redis. Pause stops workers from taking new jobs."
      />
      {error ? <Banner>{error}</Banner> : null}
      {queue && stats ? (
        <>
          <Panel className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">{queue.name}</p>
                <div className="mt-2">
                  <StatusBadge status={queue.paused ? "paused" : "running"} />
                </div>
              </div>
              {admin ? (
                <Button disabled={pending} onClick={() => setPaused(!queue.paused)}>
                  {pending ? "Saving" : queue.paused ? "Resume" : "Pause"}
                </Button>
              ) : (
                <p className="text-sm text-muted">Only an admin can pause this queue.</p>
              )}
            </div>
          </Panel>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {labels.map(([key, label, tone]) => (
              <Kpi key={key} label={label} value={stats[key]} tone={tone} />
            ))}
          </div>
        </>
      ) : error ? null : (
        <LoadingState label="Loading queue" />
      )}
    </section>
  );
}
