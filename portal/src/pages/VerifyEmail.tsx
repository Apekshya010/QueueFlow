import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ApiError, api } from "../api.js";
import { Banner } from "../ui/banner.js";
import { BrandLogo } from "../ui/brand.js";

export function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [status, setStatus] = useState<"pending" | "ok" | "error">(token ? "pending" : "error");
  const [message, setMessage] = useState(token ? "Verifying your email…" : "This verification link is missing a token.");
  useEffect(() => {
    if (!token) {
      return;
    }

    let cancelled = false;

    api<{ message: string }>("/api/auth/verify-email", {
      method: "POST",
      body: JSON.stringify({ token }),
    })
      .then((body) => {
        if (!cancelled) {
          setStatus("ok");
          setMessage(body.message);
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setStatus("error");
          setMessage(caught instanceof ApiError ? caught.message : "Could not verify this email.");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <div className="w-full max-w-sm rounded-lg border border-line bg-surface p-6">
        <BrandLogo className="h-9 w-auto" />
        <h1 className="mt-4 text-xl font-semibold tracking-tight">Verify email</h1>
        <div className="mt-4">
          {status === "error" ? <Banner>{message}</Banner> : <Banner tone="neutral">{message}</Banner>}
        </div>
        <p className="mt-4 text-sm text-muted">
          {status === "ok" ? (
            <Link className="font-medium text-accent hover:text-accent-hover" to="/login">
              Log in
            </Link>
          ) : (
            <Link className="font-medium text-accent hover:text-accent-hover" to="/check-email">
              Resend verification email
            </Link>
          )}
        </p>
      </div>
    </div>
  );
}
