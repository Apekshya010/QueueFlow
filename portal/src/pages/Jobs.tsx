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
import { Banner } from "../ui/banner.js";
import { Button } from "../ui/button.js";
import { EmptyState, LoadingState } from "../ui/empty.js";
import { Field, Select, TextArea, TextInput } from "../ui/field.js";
import { PageHeader } from "../ui/page-header.js";
import { Panel } from "../ui/panel.js";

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
    <section className="grid gap-6">
      <PageHeader
        title="Jobs"
        description="Submit work, then filter and inspect each job as the worker runs it."
      />
      <SubmitJob />
      <Panel>
        <form
          key={`${id}|${status}|${type}`}
          className="flex flex-wrap items-end gap-3 border-b border-line p-4"
          onSubmit={applyFilters}
        >
          <Field label="Job id" htmlFor="job-id-filter">
            <TextInput
              id="job-id-filter"
              name="id"
              defaultValue={id}
              className="w-64"
              placeholder="Search by id"
            />
          </Field>
          <Field label="Status" htmlFor="job-status-filter">
            <Select id="job-status-filter" name="status" defaultValue={status} className="w-40">
              <option value="">Any</option>
              {JOB_STATUSES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Type" htmlFor="job-type-filter">
            <Select id="job-type-filter" name="type" defaultValue={type} className="w-52">
              <option value="">Any</option>
              {JOB_TYPES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </Select>
          </Field>
          <Button type="submit" variant="secondary">
            Apply
          </Button>
        </form>
        {error ? (
          <div className="p-4">
            <Banner>{error}</Banner>
          </div>
        ) : null}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-canvas/70 text-xs tracking-wide text-muted uppercase">
              <tr>
                <th className="px-4 py-2.5 font-medium">Id</th>
                <th className="px-4 py-2.5 font-medium">Type</th>
                {showOwner ? <th className="px-4 py-2.5 font-medium">Created by</th> : null}
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">Attempts</th>
                <th className="px-4 py-2.5 font-medium">Created</th>
              </tr>
            </thead>
            <tbody>
              {list?.items.map((job) => (
                <tr key={job.id} className="border-b border-line last:border-0 hover:bg-accent-soft/50">
                  <td className="px-4 py-2.5">
                    <Link
                      className="font-mono text-sm font-medium text-accent hover:text-accent-hover"
                      to={`/jobs/${job.id}`}
                    >
                      {job.id.slice(0, 8)}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5 font-medium text-ink">{job.type}</td>
                  {showOwner ? (
                    <td className="px-4 py-2.5">
                      {job.createdBy ? (
                        <span>
                          <span className="block text-ink">{job.createdBy.name}</span>
                          <span className="block text-xs text-muted">{job.createdBy.email}</span>
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                  ) : null}
                  <td className="px-4 py-2.5">
                    <StatusBadge status={job.status} />
                  </td>
                  <td className="px-4 py-2.5 tabular-nums text-muted">
                    {job.attemptsMade}/{job.maxAttempts}
                  </td>
                  <td className="px-4 py-2.5 text-muted">{formatWhen(job.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {list && list.items.length === 0 ? (
            <EmptyState title="No jobs match these filters." detail="Clear a filter or submit a new job." />
          ) : null}
        </div>
        {list ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm text-muted">
            <span>
              Page {list.page} of {pageCount} · {list.total} jobs
            </span>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage(params, page - 1, setParams)}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                disabled={page >= pageCount}
                onClick={() => setPage(params, page + 1, setParams)}
              >
                Next
              </Button>
            </div>
          </div>
        ) : error ? null : (
          <div className="p-4">
            <LoadingState label="Loading jobs" />
          </div>
        )}
      </Panel>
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
    <Panel className="p-4">
      <form className="grid gap-4" onSubmit={onSubmit}>
        <div>
          <h2 className="text-sm font-semibold">Submit a job</h2>
          <p className="mt-1 text-sm text-muted">The API accepts the job immediately. The worker runs it next.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Field label="Type">
            <Select
              className="w-52"
              value={type}
              onChange={(event) => onType(event.target.value as JobTypeName)}
            >
              {JOB_TYPES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </Select>
          </Field>
          <NumberField label="Attempts" value={attempts} onChange={setAttempts} placeholder="3" />
          <NumberField label="Priority" value={priority} onChange={setPriority} placeholder="none" />
          <NumberField label="Delay (ms)" value={delay} onChange={setDelay} placeholder="0" />
        </div>
        <Field label="Payload">
          <TextArea
            required
            rows={6}
            value={payload}
            className="w-full"
            onChange={(event) => setPayload(event.target.value)}
          />
        </Field>
        {error ? <Banner>{error}</Banner> : null}
        <Button type="submit" disabled={pending} className="w-fit">
          {pending ? "Submitting" : "Submit"}
        </Button>
      </form>
    </Panel>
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
    <Field label={label}>
      <TextInput
        value={value}
        inputMode="numeric"
        placeholder={placeholder}
        className="w-28"
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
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
