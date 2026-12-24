import { useEffect, useState } from "react";
import { ApiError, api, type User } from "../api.js";
import { formatWhen } from "../job-types.js";
import { roleLabel } from "../role.js";
import { Banner } from "../ui/banner.js";
import { Button } from "../ui/button.js";
import { EmptyState, LoadingState } from "../ui/empty.js";
import { Select } from "../ui/field.js";
import { PageHeader } from "../ui/page-header.js";
import { Panel } from "../ui/panel.js";

export function Users() {
  const [users, setUsers] = useState<User[] | null>(null);
  const [roles, setRoles] = useState<Record<string, User["role"]>>({});
  const [error, setError] = useState("");
  const [pendingId, setPendingId] = useState("");

  function load(): void {
    api<{ data: User[] }>("/api/users")
      .then((body) => {
        setUsers(body.data);
        setRoles(Object.fromEntries(body.data.map((user) => [user.id, user.role])));
        setError("");
      })
      .catch((caught: unknown) => {
        setError(caught instanceof ApiError ? caught.message : "Could not load users.");
      });
  }

  useEffect(() => {
    load();
  }, []);

  function save(user: User): void {
    const role = roles[user.id];

    if (!role || role === user.role) {
      return;
    }

    setPendingId(user.id);
    setError("");

    api(`/api/users/${user.id}`, {
      method: "PATCH",
      body: JSON.stringify({ role }),
    })
      .then(() => {
        load();
      })
      .catch((caught: unknown) => {
        setError(caught instanceof ApiError ? caught.message : "Could not update that role.");
      })
      .finally(() => {
        setPendingId("");
      });
  }

  return (
    <section className="grid gap-6">
      <PageHeader
        title="Users"
        description="A new role is used on the next request. The last admin cannot be demoted."
      />
      {error ? <Banner>{error}</Banner> : null}
      {users ? (
        <Panel>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-canvas/70 text-xs tracking-wide text-muted uppercase">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Name</th>
                  <th className="px-4 py-2.5 font-medium">Email</th>
                  <th className="px-4 py-2.5 font-medium">Role</th>
                  <th className="px-4 py-2.5 font-medium">Created</th>
                  <th className="px-4 py-2.5 font-medium"> </th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id} className="border-b border-line last:border-0 hover:bg-accent-soft/50">
                    <td className="px-4 py-2.5 font-medium">{user.name}</td>
                    <td className="px-4 py-2.5 text-muted">{user.email}</td>
                    <td className="px-4 py-2.5">
                      <Select
                        className="w-36"
                        aria-label={`Role for ${user.name}`}
                        value={roles[user.id] ?? user.role}
                        onChange={(event) => {
                          const role = event.target.value === "admin" ? "admin" : "developer";
                          setRoles((current) => ({ ...current, [user.id]: role }));
                        }}
                      >
                        <option value="admin">{roleLabel("admin")}</option>
                        <option value="developer">{roleLabel("developer")}</option>
                      </Select>
                    </td>
                    <td className="px-4 py-2.5 text-muted">{formatWhen(user.createdAt)}</td>
                    <td className="px-4 py-2.5 text-right">
                      <Button
                        variant="secondary"
                        disabled={pendingId === user.id || (roles[user.id] ?? user.role) === user.role}
                        onClick={() => save(user)}
                      >
                        {pendingId === user.id ? "Saving" : "Save"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {users.length === 0 ? <EmptyState title="No users yet." /> : null}
          </div>
        </Panel>
      ) : error ? null : (
        <LoadingState label="Loading users" />
      )}
    </section>
  );
}
