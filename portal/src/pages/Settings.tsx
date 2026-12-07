import { useAuth } from "../auth.js";
import { roleLabel } from "../role.js";
import { Page } from "./page.js";

const jobTypes = ["SEND_EMAIL", "CSV_PROCESSING", "GENERATE_REPORT", "DATA_PROCESSING"];

export function Settings() {
  const { user } = useAuth();
  const apiBase = import.meta.env.VITE_API_URL || "/api (proxied to port 3000)";

  return (
    <Page title="Settings">
      <dl className="grid gap-3">
        <div>
          <dt className="text-zinc-500">Name</dt>
          <dd className="text-zinc-900">{user?.name}</dd>
        </div>
        <div>
          <dt className="text-zinc-500">Email</dt>
          <dd className="text-zinc-900">{user?.email}</dd>
        </div>
        <div>
          <dt className="text-zinc-500">Role</dt>
          <dd className="text-zinc-900">{roleLabel(user?.role)}</dd>
        </div>
        <div>
          <dt className="text-zinc-500">API</dt>
          <dd className="text-zinc-900">{apiBase}</dd>
        </div>
        <div>
          <dt className="text-zinc-500">Job types</dt>
          <dd className="text-zinc-900">{jobTypes.join(", ")}</dd>
        </div>
      </dl>
    </Page>
  );
}
