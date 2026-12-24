import { useAuth } from "../auth.js";
import { JOB_TYPES } from "../job-types.js";
import { roleLabel } from "../role.js";
import { PageHeader } from "../ui/page-header.js";
import { Panel } from "../ui/panel.js";

export function Settings() {
  const { user } = useAuth();
  const apiBase = import.meta.env.VITE_API_URL || "/api (proxied to port 3000)";

  return (
    <section className="grid max-w-3xl gap-6">
      <PageHeader title="Settings" description="Account details and the job types this portal can submit." />
      <Panel className="p-4">
        <dl className="grid gap-4 sm:grid-cols-2">
          <Item label="Name" value={user?.name ?? "—"} />
          <Item label="Email" value={user?.email ?? "—"} />
          <Item label="Role" value={roleLabel(user?.role) || "—"} />
          <Item label="API" value={apiBase} />
          <div className="sm:col-span-2">
            <dt className="text-xs font-medium tracking-wide text-muted uppercase">Job types</dt>
            <dd className="mt-2 flex flex-wrap gap-2">
              {JOB_TYPES.map((type) => (
                <span key={type} className="rounded-sm bg-canvas px-2 py-1 font-mono text-xs text-ink">
                  {type}
                </span>
              ))}
            </dd>
          </div>
        </dl>
      </Panel>
    </section>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium tracking-wide text-muted uppercase">{label}</dt>
      <dd className="mt-1 text-sm text-ink">{value}</dd>
    </div>
  );
}
