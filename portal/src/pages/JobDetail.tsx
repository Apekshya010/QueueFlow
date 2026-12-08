import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiError, api } from "../api.js";
import { formatValue, formatWhen, type JobAttempt, type JobDetail } from "../job-types.js";
import { StatusBadge } from "../status.js";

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

    api(`/api/jobs/${id}/retry`, { method: "POST" }).then(() => {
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
    <section className="max-w-3xl">
      <Link className="text-sm text-zinc-600 underline" to="/jobs">
        Jobs
      </Link>
      <div className="mt-3 flex items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Job</h1>
        {job ? <StatusBadge status={job.status} /> : null}
      </div>
      {error ? <p className="mt-4 text-sm text-red-700">{error}</p> : null}
      {loading && !job ? <p className="mt-4 text-sm text-zinc-500">Loading job</p> : null}
      {job ? (
        <div className="mt-6 grid gap-6">
          <dl className="grid gap-2 text-sm">
            <Row label="Id" value={job.id} />
            <Row label="Type" value={job.type} />
            {job.createdBy !== undefined ? (
              <Row
                label="Created by"
                value={job.createdBy ? `${job.createdBy.name} (${job.createdBy.email})` : "—"}
              />
            ) : null}
            <Row label="Attempts" value={`${job.attemptsMade}/${job.maxAttempts}`} />
            <Row label="Created" value={formatWhen(job.createdAt)} />
            <Row label="Started" value={formatWhen(job.startedAt)} />
            <Row label="Completed" value={formatWhen(job.completedAt)} />
          </dl>
          <button
            type="button"
            disabled={job.status !== "failed" || retrying}
            className="w-fit rounded-md bg-zinc-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-40"
            onClick={retry}
          >
            {retrying ? "Retrying" : "Retry"}
          </button>
          <Block title="Payload" text={formatValue(job.payload)} />
          <Block title="Result" text={formatValue(job.result)} />
          <Block title="Error" text={job.error && job.error.length > 0 ? job.error : "—"} />
          <div>
            <h2 className="text-sm font-semibold">Attempts</h2>
            {attempts.length === 0 ? <p className="mt-2 text-sm text-zinc-500">No attempts yet.</p> : null}
            <ol className="mt-3 grid gap-3">
              {attempts.map((attempt) => (
                <li key={attempt.id} className="rounded-lg border border-zinc-200 bg-white px-4 py-3 text-sm">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">Attempt {attempt.attemptNumber}</span>
                    <StatusBadge status={attempt.status} />
                  </div>
                  <p className="mt-2 text-zinc-600">
                    {formatWhen(attempt.startedAt)} to {formatWhen(attempt.completedAt)}
                  </p>
                  {attempt.error ? <pre className="mt-2 whitespace-pre-wrap text-xs text-red-800">{attempt.error}</pre> : null}
                </li>
              ))}
            </ol>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[8rem_1fr] gap-3">
      <dt className="text-zinc-500">{label}</dt>
      <dd className="break-all text-zinc-900">{value}</dd>
    </div>
  );
}

function Block({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <h2 className="text-sm font-semibold">{title}</h2>
      <pre className="mt-2 overflow-x-auto rounded-lg border border-zinc-200 bg-white p-3 text-xs whitespace-pre-wrap">{text}</pre>
    </div>
  );
}
