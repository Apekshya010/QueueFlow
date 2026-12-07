import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "./auth.js";

const links = [
  { to: "/", label: "Dashboard", end: true },
  { to: "/jobs", label: "Jobs", end: false },
  { to: "/queues", label: "Queues", end: false },
  { to: "/workers", label: "Workers", end: false },
  { to: "/settings", label: "Settings", end: false },
];

export function Shell() {
  const { user, logout } = useAuth();

  return (
    <div className="grid min-h-screen grid-cols-[220px_1fr] bg-zinc-50 text-zinc-900">
      <aside className="flex min-h-screen flex-col border-r border-zinc-200 bg-white px-4 py-6">
        <p className="px-3 text-sm font-semibold">QueueFlow</p>
        <nav className="mt-6 flex flex-col gap-1">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) => navClass(isActive)}
            >
              {link.label}
            </NavLink>
          ))}
          {user?.role === "admin" ? (
            <NavLink to="/users" className={({ isActive }) => navClass(isActive)}>
              Users
            </NavLink>
          ) : null}
        </nav>
        <div className="mt-auto border-t border-zinc-200 pt-4">
          <p className="truncate px-3 text-xs text-zinc-500">{user?.email}</p>
          <button
            type="button"
            className="mt-2 w-full rounded-md px-3 py-2 text-left text-sm text-zinc-700 hover:bg-zinc-50"
            onClick={() => {
              void logout();
            }}
          >
            Log out
          </button>
        </div>
      </aside>
      <main className="px-8 py-8">
        <Outlet />
      </main>
    </div>
  );
}

function navClass(isActive: boolean): string {
  return isActive
    ? "rounded-md bg-zinc-100 px-3 py-2 text-sm font-medium text-zinc-900"
    : "rounded-md px-3 py-2 text-sm text-zinc-600 hover:bg-zinc-50";
}
