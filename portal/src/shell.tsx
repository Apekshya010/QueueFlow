import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "./auth.js";
import { Button } from "./ui/button.js";

const links = [
  { to: "/", label: "Dashboard", end: true },
  { to: "/jobs", label: "Jobs", end: false },
  { to: "/queues", label: "Queues", end: false },
  { to: "/workers", label: "Workers", end: false },
  { to: "/settings", label: "Settings", end: false },
];

export function Shell() {
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-canvas text-ink md:grid md:grid-cols-[232px_minmax(0,1fr)]">
      <header className="flex items-center justify-between border-b border-line bg-surface px-4 py-3 md:hidden">
        <p className="text-sm font-semibold tracking-tight">QueueFlow</p>
        <Button
          variant="secondary"
          aria-expanded={menuOpen}
          aria-controls="app-nav"
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? "Close" : "Menu"}
        </Button>
      </header>
      <aside
        id="app-nav"
        className={`${menuOpen ? "flex" : "hidden"} min-h-0 flex-col border-b border-line bg-surface px-3 py-4 md:flex md:min-h-screen md:border-r md:border-b-0 md:py-5`}
      >
        <div className="hidden px-3 md:block">
          <p className="text-sm font-semibold tracking-tight">QueueFlow</p>
          <p className="mt-0.5 text-xs text-muted">Job processing</p>
        </div>
        <nav className="mt-0 flex flex-col gap-0.5 md:mt-6">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) => navClass(isActive)}
              onClick={() => setMenuOpen(false)}
            >
              {link.label}
            </NavLink>
          ))}
          {user?.role === "admin" ? (
            <NavLink
              to="/users"
              className={({ isActive }) => navClass(isActive)}
              onClick={() => setMenuOpen(false)}
            >
              Users
            </NavLink>
          ) : null}
        </nav>
        <div className="mt-4 border-t border-line pt-3 md:mt-auto">
          <p className="truncate px-3 text-xs text-muted">{user?.name}</p>
          <p className="truncate px-3 text-xs text-faint">{user?.email}</p>
          <Button
            variant="ghost"
            className="mt-2 w-full justify-start"
            onClick={() => {
              void logout();
            }}
          >
            Log out
          </Button>
        </div>
      </aside>
      <main className="min-w-0 px-4 py-6 md:px-8 md:py-7">
        <Outlet />
      </main>
    </div>
  );
}

function navClass(isActive: boolean): string {
  return isActive
    ? "rounded-md bg-accent-soft px-3 py-2 text-sm font-medium text-accent"
    : "rounded-md px-3 py-2 text-sm text-muted hover:bg-canvas hover:text-ink";
}
