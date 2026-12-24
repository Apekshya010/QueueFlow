import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ApiError, api } from "../api.js";
import { Banner } from "../ui/banner.js";
import { Button } from "../ui/button.js";
import { BrandLogo } from "../ui/brand.js";
import { Field, TextInput } from "../ui/field.js";

export function CheckEmail() {
  const [params] = useSearchParams();
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  function onSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setError("");
    setMessage("");
    setPending(true);

    api<{ message: string }>("/api/auth/resend-verification", {
      method: "POST",
      body: JSON.stringify({ email }),
    })
      .then((body) => {
        setMessage(body.message);
      })
      .catch((caught: unknown) => {
        setError(caught instanceof ApiError ? caught.message : "Could not resend the email.");
      })
      .finally(() => {
        setPending(false);
      });
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <div className="w-full max-w-sm rounded-lg border border-line bg-surface p-6">
        <BrandLogo className="h-9 w-auto" />
        <h1 className="mt-4 text-xl font-semibold tracking-tight">Check your email</h1>
        <p className="mt-1 text-sm text-muted">
          We sent a verification link. Open it, then log in.
        </p>
        <form className="mt-6 grid gap-4" onSubmit={onSubmit}>
          <Field label="Email" htmlFor="check-email">
            <TextInput
              id="check-email"
              required
              type="email"
              value={email}
              autoComplete="email"
              className="w-full"
              onChange={(event) => setEmail(event.target.value)}
            />
          </Field>
          {error ? <Banner>{error}</Banner> : null}
          {message ? <Banner tone="neutral">{message}</Banner> : null}
          <Button type="submit" disabled={pending} className="w-full">
            {pending ? "Please wait" : "Resend verification email"}
          </Button>
        </form>
        <p className="mt-4 text-sm text-muted">
          Already verified?{" "}
          <Link className="font-medium text-accent hover:text-accent-hover" to="/login">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
