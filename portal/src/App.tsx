import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth.js";
import { Dashboard } from "./pages/Dashboard.js";
import { JobDetailPage } from "./pages/JobDetail.js";
import { CheckEmail } from "./pages/CheckEmail.js";
import { Jobs } from "./pages/Jobs.js";
import { Login } from "./pages/Login.js";
import { Queues } from "./pages/Queues.js";
import { Register } from "./pages/Register.js";
import { VerifyEmail } from "./pages/VerifyEmail.js";
import { Settings } from "./pages/Settings.js";
import { Users } from "./pages/Users.js";
import { Workers } from "./pages/Workers.js";
import { Shell } from "./shell.js";
import { BrandMark } from "./ui/brand.js";

export function App() {
  return (
    <Routes>
      <Route path="/verify-email" element={<VerifyEmail />} />
      <Route element={<GuestOnly />}>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/check-email" element={<CheckEmail />} />
      </Route>
      <Route element={<RequireAuth />}>
        <Route element={<Shell />}>
          <Route index element={<Dashboard />} />
          <Route path="/jobs" element={<Jobs />} />
          <Route path="/jobs/:id" element={<JobDetailPage />} />
          <Route path="/queues" element={<Queues />} />
          <Route path="/workers" element={<Workers />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/users" element={<AdminOnly />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function GuestOnly() {
  const { user, ready } = useAuth();

  if (!ready) {
    return <Status>Checking session</Status>;
  }

  if (user) {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}

function RequireAuth() {
  const { user, ready } = useAuth();

  if (!ready) {
    return <Status>Checking session</Status>;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}

function AdminOnly() {
  const { user } = useAuth();

  if (user?.role !== "admin") {
    return <Navigate to="/" replace />;
  }

  return <Users />;
}

function Status({ children }: { children: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-canvas text-sm text-muted">
      <BrandMark className="h-10 w-10" />
      {children}
    </div>
  );
}
