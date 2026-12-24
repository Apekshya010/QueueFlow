import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiError, api } from "../api.js";
import { formatValue, formatWhen, type JobAttempt, type JobDetail } from "../job-types.js";
import { StatusBadge } from "../status.js";
import { Banner } from "../ui/banner.js";
import { Button } from "../ui/button.js";
import { EmptyState, LoadingState } from "../ui/empty.js";
import { PageHeader } from "../ui/page-header.js";
import { Panel } from "../ui/panel.js";

const LIVE_STATUSES = new Set(["waiting", "delayed", "active"]);

export function JobDetailPage() {
  const { id = "" } = useParams();
  const [job, setJob] = useState<JobDetail | null>(null);
  const [attempts, setAttempts] = useState<JobAttempt[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const [watch, setWatch] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let timer = 0;

    function load(silent: boolean): void {
      Promise.all([
        api<{ data: JobDetail }>(`/api/jobs/${id}`),
        api<{ data: JobAttempt[] }>(`/api/jobs/${id}/attempts`),
      ])
        .then(([jobBody, attemptBody]) => {
          if (cancelled) {
            return;
          }

          setJob(jobBody.data);
          setAttempts(attemptBody.data);
          setError("");

          if (LIVE_STATUSES.has(jobBody.data.status)) {
            timer = window.setTimeout(() => {
              load(true);
            }, 3000);
          }
        })
        .catch((caught: unknown) => {
          if (!cancelled) {
            setError(caught instanceof ApiError ? caught.message : "Could not load this job.");
          }
        })
        .finally(() => {
          if (!cancelled && !silent) {
            setLoading(false);
          }
        });
    }

    load(false);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [id, watch]);

  function retry(): void {
    setRetrying(true);
    setError("");

    api(`/api/jobs/${id}/retry`, { method: "POST" })
      .then(() => {
        setWatch((value) => value + 1);
      })
      .catch((caught: unknown) => {
        setError(caught instanceof ApiError ? caught.message : "Could not retry this job.");
      })
      .finally(() => {
        setRetrying(false);
      });
  }

  return (
    <section className="grid max-w-4xl gap-6">
      <div>
        <Link className="text-sm font-medium text-accent hover:text-accent-hover" to="/jobs">
          Back to jobs
        </Link>
        <div className="mt-3">
          <PageHeader
            title="Job"
            description={job ? job.id : "Payload, result, and execution attempts."}
            actions={
              job ? (
                <>
                  <StatusBadge status={job.status} />
                  <Button
                    disabled={job.status !== "failed" || retrying}
                    onClick={retry}
                  >
                    {retrying ? "Retrying" : "Retry"}
                  </Button>
                </>
              ) : null
            }
          />
        </div>
      </div>
      {error ? <Banner>{error}</Banner> : null}
      {loading && !job ? <LoadingState label="Loading job" /> : null}
      {job ? (
        <>
          <Panel className="p-4">
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <Row label="Type" value={job.type} />
              <Row label="Attempts" value={`${job.attemptsMade}/${job.maxAttempts}`} />
              {job.createdBy !== undefined ? (
                <Row
                  label="Created by"
                  value={job.createdBy ? `${job.createdBy.name} (${job.createdBy.email})` : "—"}
                />
              ) : null}
              <Row label="Priority" value={job.priority ? String(job.priority) : "None"} />
              <Row label="Delay" value={job.delayMs ? `${job.delayMs} ms` : "None"} />
              <Row label="Scheduled" value={formatWhen(job.scheduledFor)} />
              <Row label="Created" value={formatWhen(job.createdAt)} />
              <Row label="Started" value={formatWhen(job.startedAt)} />
              <Row label="Completed" value={formatWhen(job.completedAt)} />
            </dl>
          </Panel>
          <div className="grid gap-4 lg:grid-cols-2">
            <Block title="Payload" text={formatValue(job.payload)} />
            <Block title="Result" text={formatValue(job.result)} />
          </div>
          <Block title="Error" text={job.error && job.error.length > 0 ? job.error : "—"} tone={job.error ? "danger" : "neutral"} />
          <Panel>
            <div className="border-b border-line px-4 py-3">
              <h2 className="text-sm font-semibold">Attempts</h2>
            </div>
            {attempts.length === 0 ? (
              <EmptyState title="No attempts yet." detail="The worker has not started this job." />
            ) : (
              <ol>
                {attempts.map((attempt) => (
                  <li key={attempt.id} className="border-b border-line px-4 py-3 last:border-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium">Attempt {attempt.attemptNumber}</span>
                      <StatusBadge status={attempt.status} />
                    </div>
                    <p className="mt-1 text-sm text-muted">
                      {formatWhen(attempt.startedAt)} to {formatWhen(attempt.completedAt)}
                    </p>
                    {attempt.error ? (
                      <pre className="mt-2 whitespace-pre-wrap font-mono text-xs text-danger">{attempt.error}</pre>
                    ) : null}
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </>
      ) : null}
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium tracking-wide text-muted uppercase">{label}</dt>
      <dd className="mt-1 break-all text-ink">{value}</dd>
    </div>
  );
}

function Block({
  title,
  text,
  tone = "neutral",
}: {
  title: string;
  text: string;
  tone?: "neutral" | "danger";
}) {
  return (
    <Panel>
      <div className="border-b border-line px-4 py-3">
        <h2 className="text-sm font-semibold">{title}</h2>
      </div>
      <pre
        className={`overflow-x-auto px-4 py-3 font-mono text-xs leading-5 whitespace-pre-wrap ${tone === "danger" ? "text-danger" : "text-ink"}`}
      >
        {text}
      </pre>
    </Panel>
  );
}
