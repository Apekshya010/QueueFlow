import { useEffect, useState } from "react";
import { ApiError, api, type User } from "../api.js";
import { formatWhen } from "../job-types.js";
import { roleLabel } from "../role.js";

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
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">Users</h1>
      <p className="mt-2 text-sm text-zinc-500">A new role is used on the next request. The last admin cannot be demoted.</p>
      {error ? <p className="mt-4 text-sm text-red-700">{error}</p> : null}
      {users ? (
        <div className="mt-6 overflow-x-auto rounded-lg border border-zinc-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 text-zinc-500">
              <tr>
                <th className="px-3 py-2 font-medium">Name</th>
                <th className="px-3 py-2 font-medium">Email</th>
                <th className="px-3 py-2 font-medium">Role</th>
                <th className="px-3 py-2 font-medium">Created</th>
                <th className="px-3 py-2 font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id} className="border-b border-zinc-100 last:border-0">
                  <td className="px-3 py-2">{user.name}</td>
                  <td className="px-3 py-2">{user.email}</td>
                  <td className="px-3 py-2">
                    <select
                      className="rounded-md border border-zinc-300 px-2 py-1"
                      value={roles[user.id] ?? user.role}
                      onChange={(event) => {
                        const role = event.target.value === "admin" ? "admin" : "developer";
                        setRoles((current) => ({ ...current, [user.id]: role }));
                      }}
                    >
                      <option value="admin">{roleLabel("admin")}</option>
                      <option value="developer">{roleLabel("developer")}</option>
                    </select>
                  </td>
                  <td className="px-3 py-2 text-zinc-600">{formatWhen(user.createdAt)}</td>
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      disabled={pendingId === user.id || (roles[user.id] ?? user.role) === user.role}
                      className="rounded-md border border-zinc-300 px-2 py-1 disabled:opacity-40"
                      onClick={() => save(user)}
                    >
                      {pendingId === user.id ? "Saving" : "Save"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : error ? null : (
        <p className="mt-4 text-sm text-zinc-500">Loading users</p>
      )}
    </section>
  );
}
