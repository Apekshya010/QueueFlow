import { useAuth } from "../auth.js";
import { roleLabel } from "../role.js";
import { Page } from "./page.js";

export function Dashboard() {
  const { user } = useAuth();

  return (
    <Page title="Dashboard">
      <p>
        Signed in as {user?.name} ({roleLabel(user?.role)}). Job totals for waiting, active,
        completed, and failed work will be summarized here.
      </p>
    </Page>
  );
}
