import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ApiError, api } from "../api.js";
import { useAuth } from "../auth.js";
import {
  JOB_STATUSES,
  JOB_TYPES,
  SAMPLE_PAYLOADS,
  formatWhen,
  type JobList,
  type JobTypeName,
} from "../job-types.js";
import { StatusBadge } from "../status.js";

const PAGE_SIZE = 20;

export function Jobs() {
  const { user } = useAuth();
  const showOwner = user?.role === "admin";
  const [params, setParams] = useSearchParams();
  const id = params.get("id") ?? "";
  const status = params.get("status") ?? "";
  const type = params.get("type") ?? "";
  const page = positivePage(params.get("page"));
  const [list, setList] = useState<JobList | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const query = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });

    if (id) {
      query.set("id", id);
    }

    if (status) {
      query.set("status", status);
    }

    if (type) {
      query.set("type", type);
    }

    let cancelled = false;

    api<{ data: JobList }>(`/api/jobs?${query.toString()}`)
      .then((body) => {
        if (!cancelled) {
          setList(body.data);
          setError("");
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(caught instanceof ApiError ? caught.message : "Could not load jobs.");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [id, status, type, page]);

  function applyFilters(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const next = new URLSearchParams();
    const nextId = String(form.get("id") ?? "").trim();
    const nextStatus = String(form.get("status") ?? "");
    const nextType = String(form.get("type") ?? "");

    if (nextId) {
      next.set("id", nextId);
    }

    if (nextStatus) {
      next.set("status", nextStatus);
    }

    if (nextType) {
      next.set("type", nextType);
    }

    setParams(next);
  }

  const pageCount = list ? Math.max(1, Math.ceil(list.total / list.pageSize)) : 1;

  return (
    <section>
      <div className="flex items-end justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Jobs</h1>
      </div>
      <SubmitJob />
      <form key={`${id}|${status}|${type}`} className="mt-6 flex flex-wrap items-end gap-3" onSubmit={applyFilters}>
        <label className="grid gap-1 text-sm">
          <span className="text-zinc-600">Job id</span>
          <input
            name="id"
            defaultValue={id}
            className="w-64 rounded-md border border-zinc-300 px-3 py-2"
            placeholder="Search by id"
          />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-zinc-600">Status</span>
          <select name="status" defaultValue={status} className="rounded-md border border-zinc-300 px-3 py-2">
            <option value="">Any</option>
            {JOB_STATUSES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-zinc-600">Type</span>
          <select name="type" defaultValue={type} className="rounded-md border border-zinc-300 px-3 py-2">
            <option value="">Any</option>
            {JOB_TYPES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm">
          Apply
        </button>
      </form>
      {error ? <p className="mt-4 text-sm text-red-700">{error}</p> : null}
      <div className="mt-4 overflow-x-auto rounded-lg border border-zinc-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zinc-200 text-zinc-500">
            <tr>
              <th className="px-3 py-2 font-medium">Id</th>
              <th className="px-3 py-2 font-medium">Type</th>
              {showOwner ? <th className="px-3 py-2 font-medium">Created by</th> : null}
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 font-medium">Attempts</th>
              <th className="px-3 py-2 font-medium">Created</th>
            </tr>
          </thead>
          <tbody>
            {list?.items.map((job) => (
              <tr key={job.id} className="border-b border-zinc-100 last:border-0">
                <td className="px-3 py-2">
                  <Link className="font-mono text-zinc-900 underline" to={`/jobs/${job.id}`}>
                    {job.id.slice(0, 8)}
                  </Link>
                </td>
                <td className="px-3 py-2">{job.type}</td>
                {showOwner ? (
                  <td className="px-3 py-2">
                    {job.createdBy ? (
                      <span>
                        {job.createdBy.name}
                        <span className="block text-zinc-500">{job.createdBy.email}</span>
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                ) : null}
                <td className="px-3 py-2">
                  <StatusBadge status={job.status} />
                </td>
                <td className="px-3 py-2">
                  {job.attemptsMade}/{job.maxAttempts}
                </td>
                <td className="px-3 py-2 text-zinc-600">{formatWhen(job.createdAt)}</td>
              </tr>
            ))}
            {list && list.items.length === 0 ? (
              <tr>
                <td className="px-3 py-6 text-zinc-500" colSpan={showOwner ? 6 : 5}>
                  No jobs match these filters.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      {list ? (
        <div className="mt-3 flex items-center gap-3 text-sm text-zinc-600">
          <span>
            Page {list.page} of {pageCount} · {list.total} jobs
          </span>
          <button
            type="button"
            className="rounded border border-zinc-300 px-2 py-1 disabled:opacity-40"
            disabled={page <= 1}
            onClick={() => setPage(params, page - 1, setParams)}
          >
            Previous
          </button>
          <button
            type="button"
            className="rounded border border-zinc-300 px-2 py-1 disabled:opacity-40"
            disabled={page >= pageCount}
            onClick={() => setPage(params, page + 1, setParams)}
          >
            Next
          </button>
        </div>
      ) : error ? null : (
        <p className="mt-4 text-sm text-zinc-500">Loading jobs</p>
      )}
    </section>
  );
}

function SubmitJob() {
  const navigate = useNavigate();
  const [type, setType] = useState<JobTypeName>("SEND_EMAIL");
  const [payload, setPayload] = useState(SAMPLE_PAYLOADS.SEND_EMAIL);
  const [attempts, setAttempts] = useState("");
  const [priority, setPriority] = useState("");
  const [delay, setDelay] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  function onType(next: JobTypeName): void {
    setPayload((current) => (current.trim() === SAMPLE_PAYLOADS[type].trim() ? SAMPLE_PAYLOADS[next] : current));
    setType(next);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setError("");

    let parsed: unknown;

    try {
      parsed = JSON.parse(payload);
    } catch {
      setError("Payload must be a JSON object.");
      return;
    }

    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      setError("Payload must be a JSON object.");
      return;
    }

    const options: { attempts?: number; priority?: number; delay?: number } = {};
    const attemptsValue = readOptionalNumber(attempts, 1, 5, "Attempts");
    const priorityValue = readOptionalNumber(priority, 1, 2097151, "Priority");
    const delayValue = readOptionalNumber(delay, 0, 86400000, "Delay");

    if (attemptsValue instanceof Error) {
      setError(attemptsValue.message);
      return;
    }

    if (priorityValue instanceof Error) {
      setError(priorityValue.message);
      return;
    }

    if (delayValue instanceof Error) {
      setError(delayValue.message);
      return;
    }

    if (attemptsValue !== undefined) {
      options.attempts = attemptsValue;
    }

    if (priorityValue !== undefined) {
      options.priority = priorityValue;
    }

    if (delayValue !== undefined) {
      options.delay = delayValue;
    }

    setPending(true);

    api<{ data: { jobId: string } }>("/api/jobs", {
      method: "POST",
      body: JSON.stringify({
        type,
        payload: parsed,
        ...(Object.keys(options).length > 0 ? { options } : {}),
      }),
    })
      .then((body) => {
        navigate(`/jobs/${body.data.jobId}`);
      })
      .catch((caught: unknown) => {
        setError(caught instanceof ApiError ? caught.message : "Could not submit the job.");
      })
      .finally(() => {
        setPending(false);
      });
  }

  return (
    <form className="mt-6 grid gap-3 rounded-lg border border-zinc-200 bg-white p-4" onSubmit={onSubmit}>
      <h2 className="text-sm font-semibold">Submit a job</h2>
      <div className="flex flex-wrap gap-3">
        <label className="grid gap-1 text-sm">
          <span className="text-zinc-600">Type</span>
          <select
            className="rounded-md border border-zinc-300 px-3 py-2"
            value={type}
            onChange={(event) => onType(event.target.value as JobTypeName)}
          >
            {JOB_TYPES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
        <NumberField label="Attempts" value={attempts} onChange={setAttempts} placeholder="3" />
        <NumberField label="Priority" value={priority} onChange={setPriority} placeholder="none" />
        <NumberField label="Delay (ms)" value={delay} onChange={setDelay} placeholder="0" />
      </div>
      <label className="grid gap-1 text-sm">
        <span className="text-zinc-600">Payload</span>
        <textarea
          required
          rows={6}
          value={payload}
          className="rounded-md border border-zinc-300 px-3 py-2 font-mono text-xs"
          onChange={(event) => setPayload(event.target.value)}
        />
      </label>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <button
        type="submit"
        disabled={pending}
        className="w-fit rounded-md bg-zinc-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
      >
        {pending ? "Submitting" : "Submit"}
      </button>
    </form>
  );
}

function NumberField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <label className="grid gap-1 text-sm">
      <span className="text-zinc-600">{label}</span>
      <input
        value={value}
        inputMode="numeric"
        placeholder={placeholder}
        className="w-28 rounded-md border border-zinc-300 px-3 py-2"
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function readOptionalNumber(value: string, min: number, max: number, label: string): number | undefined | Error {
  const trimmed = value.trim();

  if (!trimmed) {
    return undefined;
  }

  const parsed = Number(trimmed);

  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    return new Error(`${label} must be an integer from ${min} to ${max}.`);
  }

  return parsed;
}

function positivePage(value: string | null): number {
  const parsed = Number(value ?? "1");

  if (!Number.isInteger(parsed) || parsed < 1) {
    return 1;
  }

  return parsed;
}

function setPage(params: URLSearchParams, page: number, setParams: (next: URLSearchParams) => void): void {
  const next = new URLSearchParams(params);

  if (page <= 1) {
    next.delete("page");
  } else {
    next.set("page", String(page));
  }

  setParams(next);
}
